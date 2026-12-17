import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { createClient } from '@libsql/client'
import { createService } from '../server/http.mjs'
import { createStaffSetup } from '../server/staff-phone.mjs'
import production from '../api/service.mjs'

const host = 'wedding.example'
const origin = 'https://' + host
const tea = {
  name: 'Tea',
  price: 0,
  category: 'Drinks',
  description: 'One pot',
  photo: 'chai',
  available: true,
}
const staples = [
  ['kurkure', 'Kurkure', 'Snacks'],
  ['dairymilk', 'Dairy Milk', 'Snacks'],
  ['bhujia', 'Bhujia', 'Snacks'],
  ['aampanna', 'Aam Panna', 'Drinks'],
  ['goodday', 'Good Day', 'Snacks'],
  ['coffee', 'Coffee', 'Drinks'],
  ['tictac', 'Tic Tac', 'Snacks'],
  ['wipes', 'Wet Wipes', 'Essentials'],
  ['lipbalm', 'Lip Balm', 'Essentials'],
  ['bandaid', 'Band-Aid', 'Essentials'],
  ['crocin', 'Crocin', 'Essentials'],
  ['ors', 'ORS', 'Essentials'],
]

async function request(handler, data, headers = {}, ip = '127.0.0.1') {
  const req = Readable.from(data ? [Buffer.from(JSON.stringify(data))] : [])
  req.body = undefined
  req.method = data ? 'POST' : 'GET'
  req.socket = { remoteAddress: ip }
  req.headers = { host, origin, 'content-type': 'application/json', ...headers }
  const meta = {}
  let body
  const response = {
    setHeader(name, value) {
      meta[name] = value
    },
    end(raw) {
      if (raw) body = JSON.parse(raw)
    },
  }
  await handler(req, response)
  assert.equal(meta['Cache-Control'], 'private, no-store')
  return { body, status: response.statusCode, cookie: meta['Set-Cookie'], etag: meta.ETag }
}

// Independent callers share the file, exactly as a guest and the desk do.
// Temporary data is isolated from the local demo and any configured remote service.
function fixture(t) {
  const path = mkdtempSync(join(tmpdir(), 'service-'))
  const url = pathToFileURL(join(path, 'test.db')).href
  const db = createClient({ url })
  const adminSecret = randomUUID()
  t.after(() => {
    db.close()
    rmSync(path, { recursive: true, force: true })
  })
  const handler = createService({ db, adminSecret })
  const client = () => {
    let actor, cookie
    const send = async (data, status = 200, headers) => {
      const response = await request(handler, data, {
        cookie,
        'x-service-actor': actor,
        ...headers,
      })
      assert.equal(response.status, status, JSON.stringify(response.body))
      if (response.cookie) cookie = response.cookie.split(';')[0]
      const body = response.body
      if (body.role) actor = body.guest?.id || body.role
      if (status !== 200) assert.deepEqual(Object.keys(body), ['error'])
      return body
    }
    return {
      send,
      login: (code = adminSecret, status) => send({ action: 'login', code }, status),
      get cookie() {
        return cookie
      },
    }
  }
  return { url, db, adminSecret, handler, client }
}

async function setup(t) {
  const f = fixture(t)
  const staff = f.client()
  const guest = f.client()
  const admin = await staff.login()
  assert.equal(admin.role, 'admin')
  assert.deepEqual(admin.guests, [])
  const added = await staff.send({ action: 'saveGuest', name: 'Guest one', room: 'Suite 42' })
  const info = await guest.login(added.issuedCode.toLowerCase().replaceAll('-', ' '))
  const id = info.guest.id
  const saved = await staff.send({ action: 'saveProduct', product: tea })
  const product = saved.products.find((p) => p.name === tea.name)
  const order = {
    action: 'order',
    key: randomUUID(),
    room: 'Suite 42',
    destination: 'room',
    note: 'Knock once',
    items: [{ id: product.id, name: product.name, price: product.price, quantity: 2 }],
  }
  return { ...f, staff, guest, id, code: added.issuedCode, product, order }
}

test('production fails closed without configuration and never offers local credentials', async (t) => {
  const previous = process.env.ROOM_SERVICE_DB_KEY
  delete process.env.ROOM_SERVICE_DB_KEY
  try {
    const closed = await request(production)
    assert.equal(closed.status, 503)
    assert.deepEqual(Object.keys(closed.body), ['error'])
  } finally {
    if (previous !== undefined) process.env.ROOM_SERVICE_DB_KEY = previous
  }
  const { db, handler, client, adminSecret } = fixture(t)
  assert.deepEqual((await request(handler)).body, { role: null })
  await client().login('ROYAL-DESK', 401)
  await client().login('ROYAL-204', 401)
  const demo = createService({ db, adminSecret, demo: { codes: { staff: 'staff' } } })
  assert.equal((await request(demo)).status, 403)
  assert.equal((await request(demo, null, { host: 'localhost' }, '192.0.2.4')).status, 403)
  assert.equal((await request(demo, null, { host: '[::1]:5174' }, '::1')).body.demo, true)
})

test('login requires a private code, limits failures and enforces HTTPS same-origin writes', async (t) => {
  const { handler, adminSecret } = fixture(t)
  const login = { action: 'login', code: adminSecret }
  for (const bad of [undefined, 'https://other.example', 'http://wedding.example']) {
    assert.equal((await request(handler, login, { origin: bad })).status, 403)
  }
  assert.equal((await request(handler, login, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await request(handler, { ...login, extra: '0'.repeat(17000) })).status, 413)
  const authorized = await request(handler, login)
  assert.match(
    authorized.cookie,
    /^__Host-royal_service=[\w-]{43}; Max-Age=28800; Path=\/; HttpOnly; SameSite=Strict; Secure$/,
  )
  const wrong = { action: 'login', code: '204' }
  for (let i = 0; i < 15; i++) assert.equal((await request(handler, wrong)).status, 401)
  assert.equal((await request(handler, login)).status, 429)
  assert.equal((await request(handler, login, {}, '192.0.2.3')).status, 200)
})

test('staff-only login rejects guest codes and preserves the guest session until success', async (t) => {
  const { handler, guest, code, id, adminSecret } = await setup(t)
  const headers = { cookie: guest.cookie }
  const login = { action: 'login', staff: true, code }
  const denied = await request(handler, login, headers)
  assert.equal(denied.status, 401)
  assert.equal(denied.cookie, undefined)
  assert.equal((await guest.send()).guest.id, id)
  const allowed = await request(handler, { ...login, code: adminSecret }, headers)
  assert.equal(allowed.status, 200)
  assert.equal(allowed.body.role, 'admin')
  assert.deepEqual(await guest.send(), { role: null })
})

test('a private staff setup requires the correct code and can only pair one phone', async (t) => {
  const { adminSecret, handler } = fixture(t)
  const code = randomUUID().slice(0, 6)
  const login = { action: 'login', code }
  const setup = createStaffSetup(adminSecret, code)
  const expired = createStaffSetup(adminSecret, code, Date.now() - 7 * 86400000 - 1000)
  const tampered = setup.slice(0, -2) + (setup.at(-2) === 'A' ? 'B' : 'A') + setup.at(-1)
  for (const attempt of [
    login,
    { ...login, setup, code: code + 'x' },
    { ...login, setup: expired },
    { ...login, setup: tampered },
  ]) {
    const denied = await request(handler, attempt)
    assert.equal(denied.status, 401)
    assert.equal(denied.cookie, undefined)
    assert.deepEqual(Object.keys(denied.body), ['error'])
  }

  const pair = () => request(handler, { ...login, setup })
  const results = await Promise.all([pair(), pair()])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 401])
  assert.equal(results.find((r) => r.status === 401).cookie, undefined)
  assert.equal((await pair()).status, 401)
  assert.equal((await request(handler, login)).status, 401)
})

test('a paired staff phone needs its code after logout and loses trust at expiry', async (t) => {
  const { adminSecret, db, handler, client } = fixture(t)
  const code = randomUUID().slice(0, 6)
  const login = { action: 'login', code }
  const setup = createStaffSetup(adminSecret, code)
  const paired = await request(handler, { ...login, setup })
  assert.equal(paired.body.role, 'admin')
  assert.ok(Array.isArray(paired.cookie))
  const [session, phone] = paired.cookie
  assert.match(session, /^__Host-royal_service=/)
  assert.match(
    phone,
    /^__Host-royal_phone=[\w-]+; Max-Age=7776000; Path=\/; HttpOnly; SameSite=Strict; Secure$/,
  )
  const trusted = { cookie: phone.split(';')[0] }
  const both = { cookie: session.split(';')[0] + '; ' + trusted.cookie }
  assert.equal((await request(handler, undefined, trusted)).body.role, null)
  assert.equal((await request(handler, undefined, both)).body.role, 'admin')
  const logout = await request(
    handler,
    { action: 'logout' },
    { ...both, 'x-service-actor': 'admin' },
  )
  assert.equal(logout.status, 200)
  assert.match(logout.cookie, /^__Host-royal_service=; Max-Age=0;/)
  assert.equal((await request(handler, undefined, both)).body.role, null)
  assert.equal((await request(handler, { ...login, code: code + 'x' }, trusted)).status, 401)
  const cold = createService({ db, adminSecret })
  assert.equal((await request(cold, login, trusted)).body.role, 'admin')
  await db.execute('UPDATE staffPhones SET expires=0')
  assert.equal((await request(cold, login, trusted)).status, 401)
  assert.equal((await client().login()).role, 'admin')
})

test('guest opt-in, reassignment, session invalidation and staff-only administration', async (t) => {
  const { staff, guest, client, id, code, db } = await setup(t)
  const second = await staff.send({ action: 'saveGuest', name: 'Guest two', room: '101' })
  const other = client()
  assert.equal((await other.login(second.issuedCode)).directory.length, 0)
  assert.equal((await staff.send()).guests.length, 2)
  assert.equal(JSON.stringify(await staff.send()).includes(code), false)
  assert.notEqual((await db.execute('SELECT codeHash FROM guests LIMIT 1')).rows[0].codeHash, code)
  await guest.send({ action: 'saveGuest', name: 'Imposter', room: '1' }, 403)
  await guest.send({ action: 'saveProduct', product: tea }, 403)
  await guest.send({ action: 'resetCode', id }, 403)
  await guest.send({ action: 'listing', listed: true }, 409, { 'x-service-actor': 'admin' })
  await guest.send({ action: 'listing', listed: true })
  const shared = await other.send()
  assert.deepEqual(shared.directory, [{ name: 'Guest one', room: 'Suite 42' }])
  assert.equal(shared.guests, undefined)
  await staff.send({ action: 'saveGuest', id, room: '204', name: 'Guest one' })
  assert.deepEqual((await other.send()).directory, [])
  assert.equal((await guest.send()).guest.room, '204')
  const changed = await staff.send({ action: 'resetCode', id })
  assert.notEqual(changed.issuedCode, code)
  assert.deepEqual(await guest.send(), { role: null })
  await guest.send({ action: 'listing', listed: true }, 401)
  await guest.login(code, 401)
  await guest.login(changed.issuedCode)
  await staff.send({ action: 'revoke', id })
  assert.deepEqual(await guest.send(), { role: null })
  await guest.login(changed.issuedCode, 401)
  const active = await staff.send({ action: 'resetCode', id })
  assert.equal((await guest.login(active.issuedCode)).guest.active, true)
  const stale = guest.cookie
  await guest.send({ action: 'logout' })
  assert.deepEqual(await guest.send(undefined, 200, { cookie: stale }), { role: null })
  await db.execute('UPDATE sessions SET expires=0')
  assert.deepEqual(await staff.send(), { role: null })
})

test('room delivery is free, idempotent and visible only to the placing guest and staff', async (t) => {
  const { staff, guest, client, order, id, product } = await setup(t)
  const invite = await staff.send({ action: 'saveGuest', name: 'Roommate', room: 'Suite 42' })
  const roommate = client()
  await roommate.login(invite.issuedCode)
  const placed = await guest.send({ ...order, guestId: 'someone-else', total: 180, fee: 100 })
  const saved = placed.orders[0]
  assert.equal(saved.id, placed.orderId)
  assert.equal(saved.guestId, id)
  assert.equal(saved.total, 0)
  assert.equal(saved.items[0].price, 0)
  assert.equal(saved.priority, false)
  assert.equal(saved.scheduledFor, undefined)
  assert.equal(saved.destination, 'Suite 42')
  assert.equal(saved.status, 'Placed')
  assert.equal((await guest.send(order)).orderId, saved.id)
  await guest.send({ ...order, note: 'Different' }, 409)
  assert.deepEqual((await roommate.send()).orders, [])
  const status = (status) => ({ action: 'status', id: saved.id, status })
  await roommate.send(status('Cancelled'), 404)
  await staff.send({ action: 'saveGuest', id, room: '99', name: 'Guest one' }, 409)
  await staff.send({ action: 'saveProduct', product: { ...product, available: false } })
  assert.ok(!(await guest.send()).products.some((p) => p.id === product.id))
  assert.equal((await guest.send(order)).orderId, saved.id)
  assert.deepEqual((await staff.send()).orders, [saved])
  await guest.send(status('Preparing'), 409)
  await staff.send(status('Delivered'), 409)
  await staff.send(status('Preparing'))
  await guest.send(status('Cancelled'), 409)
  await staff.send(status('On the way'))
  await staff.send(status('Delivered'))
  assert.equal((await guest.send()).orders[0].status, 'Delivered')
  await staff.send(status('Cancelled'), 409)
  await staff.send({ action: 'saveGuest', id, room: '99', name: 'Guest one' })
})

test('rejects invalid quantities, unassigned rooms, unavailable items and stale prices', async (t) => {
  const { guest, staff, product, order } = await setup(t)
  const [item] = order.items
  for (const items of [
    [],
    [item, item],
    [null],
    [{ ...item, quantity: 0 }],
    [{ ...item, quantity: 11 }],
    [{ ...item, quantity: 1.5 }],
  ])
    await guest.send({ ...order, items }, 400)
  await guest.send({ ...order, room: '99' }, 409)
  await guest.send({ ...order, destination: 'Room 99' }, 400)
  await guest.send({ ...order, items: [{ ...item, price: 90 }] }, 409)
  await guest.send({ ...order, items: [{ ...item, name: 'Changed item' }] }, 409)
  await staff.send({ action: 'saveProduct', product: { ...product, price: -1 } }, 400)
  await staff.send({ action: 'saveProduct', product: { ...product, price: 100 } }, 400)
  await staff.send({ action: 'saveProduct', product: { ...tea, price: 100 } }, 400)
  await staff.send(
    { action: 'saveProduct', product: { ...product, name: 'Paracetamol', available: true } },
    400,
  )
  assert.deepEqual(
    (await guest.send()).products.find((p) => p.id === product.id),
    product,
  )
  await staff.send({ action: 'saveProduct', product: { ...product, available: false } })
  await guest.send(order, 409)
  assert.equal((await staff.send()).orders.length, 0)
})

test('each approved item is free, editable, and seeded just once across restarts', async (t) => {
  const { db, adminSecret, guest, staff } = await setup(t)
  const products = (await guest.send()).products
  assert.deepEqual(
    products.slice(0, -1).map(({ id, name, category }) => [id, name, category]),
    staples,
  )
  for (const p of products.slice(0, -1)) {
    assert.equal(p.id, p.photo)
    assert.equal(p.available, true)
    assert.equal(p.price, 0)
    await staff.send({ action: 'saveProduct', product: p })
  }
  const edited = { ...products[0], name: 'Evening snack', available: false }
  await staff.send({ action: 'saveProduct', product: edited })
  const cold = createService({ db, adminSecret })
  const after = await request(cold, undefined, { cookie: staff.cookie })
  assert.deepEqual(after.body.products, [edited, ...products.slice(1)])
  assert.deepEqual((await guest.send()).products, products.slice(1))
})

test('the ten-item menu upgrades once, preserves edits and keeps Crocin out of orders', async (t) => {
  const { db, handler, adminSecret, guest, staff, order } = await setup(t)
  await db.batch([
    "DELETE FROM products WHERE id IN ('crocin', 'ors')",
    "DELETE FROM serviceMigrations WHERE name='staples-v2'",
    "UPDATE products SET available=0, description='Custom strip' WHERE id='bandaid'",
  ])
  const headers = { cookie: guest.cookie }
  const before = await request(handler, undefined, headers)
  const cold = createService({ db, adminSecret })
  const after = await request(cold, undefined, { ...headers, 'if-none-match': before.etag })
  assert.equal(after.status, 200)
  assert.notEqual(before.etag, after.etag)
  const products = (await staff.send()).products
  assert.equal(products.filter((p) => p.name === 'Band-Aid').length, 1)
  assert.equal(products.find((p) => p.id === 'bandaid').description, 'Custom strip')
  assert.ok(!after.body.products.some((p) => p.id === 'bandaid'))
  const crocin = after.body.products.find((p) => p.id === 'crocin')
  assert.equal(crocin.deskOnly, true)
  const ors = after.body.products.find((p) => p.id === 'ors')
  const line = (p) => ({ id: p.id, name: p.name, price: 0, quantity: 1 })
  await guest.send({ ...order, items: [line(ors), { ...line(crocin), deskOnly: false }] }, 409)
  assert.equal((await staff.send()).orders.length, 0)
  await guest.send({ ...order, items: [line(ors)] })
  assert.equal((await staff.send()).orders[0].total, 0)
  await staff.send({ action: 'saveProduct', product: { ...crocin, available: false } })
  const restarted = createService({ db, adminSecret })
  const refreshed = await request(restarted, undefined, headers)
  assert.ok(!refreshed.body.products.some((p) => p.id === 'crocin'))
  assert.equal(refreshed.body.products.filter((p) => p.id === 'ors').length, 1)
})

test('existing menus become free on startup without changing historical receipts', async (t) => {
  const { db, handler, adminSecret, guest, staff, order, id, product } = await setup(t)
  const { orderId } = await guest.send(order)
  const receipt = order.items.map((item) => ({ ...item, price: 90 }))
  await db.batch([
    'DROP TABLE serviceMigrations',
    { sql: 'DELETE FROM products WHERE id<>?', args: [product.id] },
    'UPDATE products SET price=90',
    `INSERT INTO products VALUES ('custom','COFFEE','House blend','Drinks','none',0,0)`,
    {
      sql: 'UPDATE orders SET items=?, total=180 WHERE id=?',
      args: [JSON.stringify(receipt), orderId],
    },
  ])
  const headers = { cookie: guest.cookie, 'x-service-actor': id }
  const before = await request(handler, undefined, headers)
  await db.execute('DROP TABLE deliveryRequests')
  const cold = createService({ db, adminSecret })
  const migrated = await request(cold, undefined, { ...headers, 'if-none-match': before.etag })
  assert.equal(migrated.status, 200)
  assert.notEqual(migrated.etag, before.etag)
  assert.deepEqual(
    migrated.body.products.map((p) => p.id),
    [...staples.map(([key]) => key).filter((key) => key !== 'coffee'), product.id],
  )
  assert.equal((await db.execute('SELECT MAX(price) AS price FROM products')).rows[0].price, 0)
  const admin = await staff.send()
  assert.equal(admin.products.length, staples.length + 1)
  assert.equal(admin.products.find((p) => p.id === 'custom').description, 'House blend')
  assert.equal(migrated.body.orders[0].total, 180)
  assert.deepEqual(migrated.body.orders[0].items, receipt)
  const placed = await request(cold, { ...order, key: randomUUID() }, headers)
  assert.equal(placed.status, 200)
  const current = (await staff.send()).orders.find((o) => o.id === placed.body.orderId)
  assert.equal(current.total, 0)
  assert.deepEqual(current.items, order.items)
})

test('priority and scheduled requests reach the desk for free and retry exactly once', async (t) => {
  const { guest, staff, order } = await setup(t)
  const now = Date.now()
  t.mock.method(Date, 'now', () => now)
  for (const scheduledFor of [null, 'later', now - 1, now, now + 0.5, now + 86_400_001]) {
    await guest.send({ ...order, scheduledFor }, 400)
  }
  await guest.send({ ...order, priority: 'true' }, 400)
  assert.equal((await staff.send()).orders.length, 0)
  const scheduled = { ...order, priority: true, scheduledFor: now + 60_000 }
  const { orderId, orders } = await guest.send(scheduled)
  assert.equal(orders[0].priority, true)
  assert.equal(orders[0].scheduledFor, scheduled.scheduledFor)
  assert.equal(orders[0].total, 0)
  assert.deepEqual((await staff.send()).orders, orders)
  await guest.send({ ...scheduled, priority: false }, 409)
  await guest.send({ ...scheduled, scheduledFor: now + 120_000 }, 409)
  Date.now.mock.mockImplementation(() => now + 120_000)
  assert.equal((await guest.send(scheduled)).orderId, orderId)
  await guest.send({ ...scheduled, key: randomUUID() }, 400)
  const asap = await guest.send({ ...order, key: randomUUID(), priority: true })
  assert.equal(asap.orders[0].priority, true)
  assert.equal(asap.orders[0].scheduledFor, undefined)
  assert.equal(asap.orders[0].total, 0)
  const nextDay = await guest.send({
    ...order,
    key: randomUUID(),
    scheduledFor: Date.now() + 86_400_000,
  })
  const next = nextDay.orders.find((o) => o.id === nextDay.orderId)
  assert.equal(next.priority, false)
  assert.equal(next.scheduledFor, Date.now() + 86_400_000)
  assert.equal((await staff.send()).orders.length, 3)
})

test('simultaneous retries create one venue order and cancellation closes it', async (t) => {
  const { guest, staff, order } = await setup(t)
  const venue = { ...order, destination: 'Infinity Pool · Lounger 3' }
  const placed = await Promise.all([guest.send(venue), guest.send(venue)])
  assert.equal(placed[0].orderId, placed[1].orderId)
  const [saved] = placed[0].orders
  assert.equal(saved.destination, venue.destination)
  assert.equal((await staff.send()).orders.length, 1)
  await guest.send({ action: 'status', id: saved.id, status: 'Cancelled' })
  assert.equal((await staff.send()).orders[0].status, 'Cancelled')
  await staff.send({ action: 'status', id: saved.id, status: 'Preparing' }, 409)
})

test('conditional polling only skips unchanged responses for a still-authorized session', async (t) => {
  const { guest, staff, db, handler, order, product, id, adminSecret } = await setup(t)
  const read = (who, etag) =>
    request(handler, undefined, { cookie: who.cookie, 'if-none-match': etag })
  const first = await read(guest)
  assert.equal(first.status, 200)
  assert.ok(first.etag)
  const second = await read(guest, first.etag)
  assert.equal(second.status, 304)
  assert.equal(second.body, undefined)
  assert.equal(second.etag, first.etag)
  assert.equal((await read(staff, first.etag)).status, 200)
  assert.equal((await read(guest, '"broken"')).status, 200)
  assert.equal((await read(guest, '*')).status, 200)
  await guest.send({ ...order, room: 'Other' }, 409)
  assert.equal((await read(guest, first.etag)).status, 304)
  const admin = await read(staff)
  const { orderId } = await guest.send(order)
  const changed = await read(staff, admin.etag)
  assert.equal(changed.status, 200)
  assert.equal(changed.body.orders[0].id, orderId)
  assert.notEqual(admin.etag, changed.etag)
  const current = await read(guest)
  await staff.send({ action: 'status', id: orderId, status: 'Preparing' })
  const progress = await read(guest, current.etag)
  assert.equal(progress.body.orders[0].status, 'Preparing')
  await staff.send({ action: 'saveProduct', product: { ...product, available: false } })
  const catalog = await read(guest, progress.etag)
  assert.ok(!catalog.body.products.some((p) => p.id === product.id))
  await staff.send({ action: 'revoke', id })
  assert.deepEqual((await read(guest, catalog.etag)).body, { role: null })
  const latest = await read(staff)
  const rotated = createService({ db, adminSecret: adminSecret + '-rotated' })
  const result = await request(rotated, undefined, {
    cookie: staff.cookie,
    'if-none-match': latest.etag,
  })
  assert.deepEqual(result.body, { role: null })
  await db.execute('UPDATE sessions SET expires=0')
  assert.deepEqual((await read(staff, latest.etag)).body, { role: null })
})

test('new server instances share orders and validate existing sessions against the database', async (t) => {
  const { guest, staff, order, adminSecret, handler, url, id } = await setup(t)
  const { orderId } = await guest.send(order)
  const before = await request(handler, undefined, { cookie: guest.cookie })
  const connection = createClient({ url })
  try {
    const fresh = createService({ db: connection, adminSecret })
    const staffReply = await request(
      fresh,
      { action: 'status', id: orderId, status: 'Preparing' },
      { cookie: staff.cookie, 'x-service-actor': 'admin' },
    )
    assert.equal(staffReply.status, 200)
    assert.equal(staffReply.body.orders[0].guestId, id)
    const read = await request(handler, undefined, {
      cookie: guest.cookie,
      'if-none-match': before.etag,
    })
    assert.equal(read.status, 200)
    assert.equal(read.body.orders[0].status, 'Preparing')
    const retry = await request(fresh, order, { cookie: guest.cookie, 'x-service-actor': id })
    assert.equal(retry.body.orderId, orderId)
    assert.equal(retry.body.orders.length, 1)
  } finally {
    connection.close()
  }
})
