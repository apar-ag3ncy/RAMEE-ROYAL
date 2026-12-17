import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import { BlobPathnameMismatchError, BlobPreconditionFailedError } from '@vercel/blob'
import { createBlobDatabase } from '../server/blob-database.mjs'
import { createService } from '../server/http.mjs'

// Each instance has its own database and cache. Only the private object and
// secrets survive a cold start. Never contact a configured store from this test.
function fixture() {
  const key = randomBytes(32).toString('hex')
  const adminSecret = randomUUID()
  const path = 'orders.sqlite'
  const store = { writes: 0, conflicts: 0, collisions: 0, unchanged: 0 }
  async function get(name, options) {
    assert.equal(name, path)
    assert.equal(options.access, 'private')
    assert.equal(options.useCache, false)
    if (!store.bytes) return null
    const identity = options.headers?.['accept-encoding'] === 'identity'
    const blob = { etag: identity && !store.weak ? store.etag : 'W/' + store.etag }
    if (options.ifNoneMatch === blob.etag) {
      store.unchanged++
      return { statusCode: 304, blob, stream: null }
    }
    return { statusCode: 200, blob, stream: new Blob([store.bytes]).stream() }
  }
  async function put(name, data, options) {
    assert.equal(name, path)
    assert.equal(options.access, 'private')
    assert.ok(!options.addRandomSuffix)
    await store.beforePut?.()
    if (options.ifMatch) {
      assert.notEqual(options.allowOverwrite, false)
      if (options.ifMatch !== store.etag) {
        store.conflicts++
        throw new BlobPreconditionFailedError()
      }
    } else {
      assert.equal(options.allowOverwrite, false)
      if (store.bytes) {
        store.collisions++
        throw new BlobPathnameMismatchError('Blob already exists')
      }
    }
    store.bytes = Buffer.from(data)
    store.etag = '"' + randomUUID() + '"'
    store.writes++
    return { etag: store.etag }
  }
  const instance = (secret = key) =>
    createService({ db: createBlobDatabase({ get, put, key: secret, path }), adminSecret })
  return { instance, store, adminSecret }
}

// Force both writers to start on the same version, regardless of timing.
function raceNextWrites(store) {
  const gate = Promise.withResolvers()
  let waiting = 0
  store.beforePut = () => {
    if (++waiting === 2) gate.resolve()
    return gate.promise
  }
}

function client() {
  let cookie, actor
  return async (handler, body, status = 200) => {
    const req = {
      method: body ? 'POST' : 'GET',
      body,
      socket: { remoteAddress: '192.0.2.1' },
      headers: {
        host: 'wedding.example',
        origin: 'https://wedding.example',
        'content-type': 'application/json',
        'x-service-actor': actor,
        cookie,
      },
    }
    let result
    const res = {
      setHeader(name, value) {
        if (name === 'Set-Cookie') cookie = value.split(';')[0]
      },
      end(value) {
        result = JSON.parse(value)
      },
    }
    await handler(req, res)
    assert.equal(res.statusCode, status, JSON.stringify(result))
    if (status !== 200) assert.deepEqual(Object.keys(result), ['error'])
    if (result.role) actor = result.guest?.id || result.role
    return result
  }
}

test('simultaneous cold starts initialize one store and retain both logins', async () => {
  const { instance, adminSecret, store } = fixture()
  const login = { action: 'login', code: adminSecret }
  const first = client()
  const second = client()
  raceNextWrites(store)
  await Promise.all([first(instance(), login), second(instance(), login)])
  assert.equal(store.collisions, 1)
  const { writes } = store
  const cold = instance()
  assert.equal((await first(cold)).role, 'admin')
  assert.equal((await second(cold)).role, 'admin')
  assert.equal(store.writes, writes, 'Reading an initialized database must not rewrite it')
})

test('concurrent guest orders survive a version conflict and stay private across instances', async () => {
  const { instance, adminSecret, store } = fixture()
  const first = instance()
  const second = instance()
  const staff = client()
  await staff(first, { action: 'login', code: adminSecret })
  const product = {
    name: 'Tea',
    category: 'Drinks',
    price: 90,
    description: 'One pot',
    photo: 'chai',
    available: true,
  }
  const {
    products: [{ id }],
  } = await staff(second, { action: 'saveProduct', product })
  async function guest(handler, name, room) {
    const send = client()
    const { issuedCode } = await staff(handler, { action: 'saveGuest', name, room })
    await send(handler, { action: 'login', code: issuedCode })
    const order = {
      action: 'order',
      key: randomUUID(),
      room,
      destination: 'room',
      note: 'Knock once',
      items: [{ id, name: product.name, price: product.price, quantity: 1 }],
    }
    return { send, order }
  }
  const a = await guest(first, 'Guest Alpha', '101')
  const b = await guest(second, 'Guest Beta', '102')

  raceNextWrites(store)
  const [one, two] = await Promise.all([a.send(second, a.order), b.send(first, b.order)])
  assert.equal(store.conflicts, 1)
  assert.notEqual(one.orderId, two.orderId)
  assert.equal((await a.send(first, a.order)).orderId, one.orderId)
  const cold = instance()
  const ids = (snapshot) => snapshot.orders.map((order) => order.id).sort()
  assert.deepEqual(ids(await staff(cold)), [one.orderId, two.orderId].sort())
  assert.deepEqual(ids(await a.send(first)), [one.orderId])
  assert.deepEqual(ids(await b.send(second)), [two.orderId])
  const { writes, unchanged } = store
  await a.send(second, { action: 'status', id: two.orderId, status: 'Cancelled' }, 404)
  await b.send(first, { action: 'saveProduct', product }, 403)
  assert.deepEqual(ids(await staff(cold)), [one.orderId, two.orderId].sort())
  assert.equal(store.writes, writes)
  assert.ok(store.unchanged > unchanged)
  for (const value of ['SQLite format 3', 'Guest Alpha', 'Knock once', one.orderId]) {
    assert.equal(store.bytes.includes(value), false)
  }
  await staff(cold, { action: 'resetCode', id: one.guest.id })
  assert.deepEqual(await a.send(first), { role: null })
  await a.send(second, a.order, 401)
})

test('cold writes use the original storage ETag and reject a weak transfer ETag', async (t) => {
  t.mock.method(console, 'error', () => {})
  const { instance, adminSecret, store } = fixture()
  const staff = client()
  await staff(instance(), { action: 'login', code: adminSecret })
  const previous = store.etag
  await staff(instance(), { action: 'saveGuest', name: 'Guest', room: '101' })
  assert.notEqual(store.etag, previous)
  const writes = store.writes
  store.weak = true
  await staff(instance(), { action: 'saveGuest', name: 'Other guest', room: '102' }, 503)
  assert.equal(store.writes, writes)
  store.weak = false
  assert.deepEqual(
    (await staff(instance())).guests.map((g) => g.room),
    ['101'],
  )
})

test('a wrong encryption key or modified ciphertext fails closed without replacing the database', async (t) => {
  t.mock.method(console, 'error', () => {})
  const { instance, adminSecret, store } = fixture()
  const staff = client()
  const warm = instance()
  await staff(warm, { action: 'login', code: adminSecret })
  const { writes, bytes } = store
  const wrongKey = instance(randomBytes(32).toString('hex'))
  await staff(wrongKey, { action: 'saveGuest', name: 'Guest', room: '201' }, 503)
  assert.equal(store.writes, writes)
  store.bytes = Buffer.from(bytes)
  store.bytes[Math.floor(bytes.length / 2)] ^= 1
  store.etag = randomUUID()
  await staff(warm, undefined, 503)
  await staff(instance(), { action: 'login', code: adminSecret }, 503)
  assert.equal(store.writes, writes)
  store.bytes = bytes
  store.etag = randomUUID()
  assert.deepEqual((await staff(instance())).guests, [])
})
