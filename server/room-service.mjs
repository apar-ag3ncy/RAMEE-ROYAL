import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { checkStaffPhone } from './staff-phone.mjs'

export class ServiceError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const staples = [
  ['kurkure', 'Kurkure', '1 pack', 'Snacks'],
  ['dairymilk', 'Dairy Milk', '1 bar', 'Snacks'],
  ['bhujia', 'Bhujia', '1 pack', 'Snacks'],
  ['aampanna', 'Aam Panna', '1 serving', 'Drinks'],
  ['goodday', 'Good Day', '1 pack', 'Snacks'],
  ['coffee', 'Coffee', '1 serving', 'Drinks'],
  ['tictac', 'Tic Tac', '1 pack', 'Snacks'],
  ['wipes', 'Wet Wipes', '1 pack', 'Essentials'],
  ['lipbalm', 'Lip Balm', '1 stick', 'Essentials'],
  ['bandaid', 'Band-Aid', '1 strip', 'Essentials'],
]
const additions = [
  ['crocin', 'Crocin', 'Paracetamol · Desk only', 'Essentials'],
  ['ors', 'ORS', '1 sachet', 'Essentials'],
]
const menuOrder = new Map([...staples, ...additions].map(([id], index) => [id, index]))
const rank = ({ id }) => menuOrder.get(id) ?? menuOrder.size
// Crocin is a contact listing, even if staff change its display name.
const deskListing = ({ id, name }) => id === 'crocin' || /^crocin$/i.test(name.trim())
const medicine = (name) =>
  /\b(?:crocin|paracetamol|acetaminophen|medicines?|medications?)\b/i.test(name)

// Apply only the new rows on existing installations. A later release must
// never repopulate items that staff have renamed or made unavailable.
function addMenuItems(version, items) {
  return [
    {
      sql: `WITH menu(id,name,description,category) AS (
        VALUES ${items.map(() => '(?,?,?,?)').join(',')}
      )
      INSERT OR IGNORE INTO products(id,name,description,category,photo,price,available)
        SELECT id,name,description,category,id,0,1 FROM menu
        WHERE NOT EXISTS (SELECT 1 FROM serviceMigrations WHERE name=?)
          AND NOT EXISTS (SELECT 1 FROM products p WHERE trim(p.name)=menu.name COLLATE NOCASE)`,
      args: [...items.flat(), version],
    },
    {
      sql: `UPDATE serviceFeed SET revision=revision+1 WHERE id=1
        AND NOT EXISTS (SELECT 1 FROM serviceMigrations WHERE name=?)`,
      args: [version],
    },
    { sql: 'INSERT OR IGNORE INTO serviceMigrations VALUES (?)', args: [version] },
  ]
}

const schema = [
  `CREATE TABLE IF NOT EXISTS guests (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, room TEXT NOT NULL,
    codeHash TEXT UNIQUE, active INTEGER NOT NULL DEFAULT 1, listed INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL,
    category TEXT NOT NULL, photo TEXT NOT NULL, price INTEGER NOT NULL,
    available INTEGER NOT NULL
  )`,
  // Keep the original order details even after the guest or menu changes.
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, guestId TEXT NOT NULL REFERENCES guests(id),
    name TEXT NOT NULL, room TEXT NOT NULL, destination TEXT NOT NULL, note TEXT NOT NULL,
    items TEXT NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL, createdAt INTEGER NOT NULL,
    retryKey TEXT NOT NULL, requestHash TEXT NOT NULL, UNIQUE(guestId, retryKey)
  )`,
  'CREATE INDEX IF NOT EXISTS ordersGuest ON orders(guestId, createdAt DESC)',
  'CREATE INDEX IF NOT EXISTS ordersTime ON orders(createdAt DESC)',
  // Existing databases can add optional delivery preferences without rebuilding orders.
  `CREATE TABLE IF NOT EXISTS deliveryRequests (
    orderId TEXT PRIMARY KEY REFERENCES orders(id), scheduledFor INTEGER, priority INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    tokenHash TEXT PRIMARY KEY, guestId TEXT REFERENCES guests(id), expires INTEGER NOT NULL
  )`,
  'CREATE TABLE IF NOT EXISTS attempts (ipHash TEXT PRIMARY KEY, failures INTEGER NOT NULL, expires INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS staffPhones (invite TEXT PRIMARY KEY, verifier TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS serviceFeed (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL)',
  'INSERT OR IGNORE INTO serviceFeed VALUES (1,1)',
  // Convert old menus only. Historical receipts remain as originally placed.
  'UPDATE serviceFeed SET revision=revision+1 WHERE id=1 AND EXISTS (SELECT 1 FROM products WHERE price<>0)',
  'UPDATE products SET price=0 WHERE price<>0',
  // Seed once, in the same transaction as the revision and migration marker.
  // Leave staff edits and previously added items with matching names intact.
  'CREATE TABLE IF NOT EXISTS serviceMigrations (name TEXT PRIMARY KEY)',
  ...addMenuItems('staples-v1', staples),
  ...addMenuItems('staples-v2', additions),
]

const categories = ['Snacks', 'Food', 'Drinks', 'Essentials']
const photos = [
  ...menuOrder.keys(),
  'chai',
  'breakfast',
  'tacos',
  'lunch',
  'water',
  'towels',
  'dental',
  'none',
]
const stages = ['Placed', 'Preparing', 'On the way', 'Delivered']
const digest = (value) => createHash('sha256').update(value).digest()
export const codeHash = (code) => digest(code.replace(/[ -]/g, '').toUpperCase()).toString('hex')
const invitation = () =>
  Array.from(randomBytes(16), (i) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[i % 32])
    .join('')
    .match(/.{4}/g)
    .join('-')
const row = async (db, sql, ...args) => (await db.execute({ sql, args })).rows[0]

// libSQL may signal contention at transaction creation or at the first statement.
// Only retry an explicit busy error, never an ambiguous network failure.
async function retryBusy(start) {
  for (let i = 0; ; i++) {
    try {
      return await start()
    } catch (e) {
      if (e.code !== 'SQLITE_BUSY' || i >= 6) throw e
      await delay(10 * 2 ** i + Math.random() * 20)
    }
  }
}

function requireValue(ok, message = 'Please check the details and try again.', status = 400) {
  if (!ok) throw new ServiceError(status, message)
}
function text(value, max, required = true) {
  requireValue(
    typeof value === 'string' && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value),
  )
  const clean = value.trim().replace(/\s+/gu, ' ')
  requireValue(clean.length <= max && (!required || clean.length > 0))
  return clean
}
function flag(value) {
  requireValue(typeof value === 'boolean')
  return Number(value)
}
function guestData({ id, name, room, listed, active }) {
  return { id, name, room, listed: !!listed, active: !!active }
}

// Keep reads on one database snapshot. None of the client-provided role or
// directory fields participate in access decisions.
const sessionQuery = `SELECT s.guestId, g.name, g.room, g.listed, g.active,
    (SELECT revision FROM serviceFeed WHERE id=1) AS revision
  FROM sessions s LEFT JOIN guests g ON g.id=s.guestId
  WHERE s.tokenHash=? AND s.expires>? AND (s.guestId IS NULL OR g.active=1)`
const orderFields = 'id,guestId,name,room,destination,note,items,total,status,createdAt'
const orderHistory = `SELECT ${orderFields},scheduledFor,priority FROM orders
  LEFT JOIN deliveryRequests ON orderId=orders.id`

export class RoomService {
  constructor(db, adminSecret, demo) {
    this.db = db
    this.demo = demo
    this.secret = adminSecret
  }

  async ready() {
    this.initialized ??= retryBusy(() =>
      this.db.batch([...schema, ...(this.demo?.fixtures ?? [])], 'write'),
    ).catch((e) => {
      this.initialized = null
      throw e
    })
    await this.initialized
  }

  sessionHash(token) {
    return createHmac('sha256', this.secret).update(token).digest('hex')
  }

  anonymous() {
    return this.demo ? { role: null, demo: true, demoCodes: this.demo.codes } : { role: null }
  }

  async snapshot(token, validator) {
    if (!token) return { body: this.anonymous() }
    await this.ready()
    const args = [this.sessionHash(token), Date.now()]
    // Scope validators to a single login. The first query always checks expiry
    // and revocation. A matching revision makes the three larger queries empty.
    const tag = digest(token).toString('base64url').slice(0, 22)
    const known = /^"([\w-]{22})\.([1-9]\d{0,14})"$/.exec(validator)
    const revision = known?.[1] === tag ? Number(known[2]) : -1
    const query = (sql) => ({
      sql: `WITH me AS (SELECT * FROM (${sessionQuery}) WHERE revision<>?) ${sql}`,
      args: [...args, revision],
    })
    const [session, catalog, directory, history] = await this.db.batch(
      [
        { sql: sessionQuery, args },
        query(`SELECT p.* FROM me CROSS JOIN products p WHERE me.guestId IS NULL OR p.available=1
        ORDER BY p.rowid`),
        query(`SELECT g.id,g.name,g.room,g.listed,g.active FROM me CROSS JOIN guests g
        WHERE me.guestId IS NULL OR (g.listed=1 AND g.active=1)
        ORDER BY g.name COLLATE NOCASE`),
        query(`${orderHistory} WHERE guestId = (SELECT guestId FROM me)
        UNION ALL ${orderHistory} WHERE EXISTS (SELECT 1 FROM me WHERE guestId IS NULL)
        ORDER BY createdAt DESC`),
      ],
      'read',
    )
    const actor = session.rows[0]
    if (!actor) return { body: this.anonymous() }
    const etag = `"${tag}.${actor.revision}"`
    if (actor.revision === revision) return { etag }
    const common = {
      demo: !!this.demo,
      products: catalog.rows
        .filter((p) => !actor.guestId || deskListing(p) || !medicine(p.name))
        .map((p) => ({ ...p, available: !!p.available, ...(deskListing(p) && { deskOnly: true }) }))
        .sort((a, b) => rank(a) - rank(b)),
      orders: history.rows.map(({ scheduledFor, priority, ...o }) => ({
        ...o,
        items: JSON.parse(o.items),
        scheduledFor: scheduledFor ?? undefined,
        priority: !!priority,
      })),
    }
    const body = !actor.guestId
      ? { ...common, role: 'admin', guests: directory.rows.map(guestData) }
      : {
          ...common,
          role: 'guest',
          guest: guestData({ ...actor, id: actor.guestId }),
          directory: directory.rows.map(({ name, room }) => ({ name, room })),
        }
    return { etag, body }
  }

  async transaction(work) {
    await this.ready()
    return retryBusy(async () => {
      const tx = await this.db.transaction('write')
      try {
        const result = await work(tx)
        await tx.commit()
        return result
      } catch (error) {
        // Release a remote write lock even when validation fails mid-order.
        if (!tx.closed) await tx.rollback()
        throw error
      } finally {
        tx.close()
      }
    })
  }

  async login({ code, setup, staff: staffOnly }, ipHash, token, previous, phone) {
    requireValue(typeof code === 'string' && code.length > 0 && code.length <= 256)
    const login = await this.transaction(async (tx) => {
      const now = Date.now()
      const [, , attempts, guests] = await tx.batch([
        { sql: 'DELETE FROM sessions WHERE expires <= ?', args: [now] },
        { sql: 'DELETE FROM attempts WHERE expires <= ?', args: [now] },
        { sql: 'SELECT failures FROM attempts WHERE ipHash=?', args: [ipHash] },
        { sql: 'SELECT id FROM guests WHERE codeHash=? AND active=1', args: [codeHash(code)] },
      ])
      requireValue(
        (attempts.rows[0]?.failures ?? 0) < 15,
        'Too many tries. Wait five minutes before signing in again.',
        429,
      )
      const guest = staffOnly === true ? undefined : guests.rows[0]
      const fullCode = timingSafeEqual(digest(code), digest(this.secret))
      const device =
        !this.demo && !guest && !fullCode
          ? await checkStaffPhone(tx, this.secret, code, setup, phone, now)
          : null
      const staff = fullCode || device?.trusted
      if (!staff && !guest) {
        await tx.execute({
          sql: `INSERT INTO attempts(ipHash, failures, expires) VALUES (?, 1, ?)
            ON CONFLICT(ipHash) DO UPDATE SET failures=failures+1`,
          args: [ipHash, now + 300_000],
        })
        return 0 // Commit the failed attempt before returning a 401.
      }
      const seconds = staff ? 8 * 3600 : 72 * 3600
      await tx.batch([
        { sql: 'DELETE FROM sessions WHERE tokenHash=?', args: [this.sessionHash(previous)] },
        {
          sql: 'INSERT INTO sessions(tokenHash, guestId, expires) VALUES(?,?,?)',
          args: [this.sessionHash(token), staff ? null : guest.id, now + seconds * 1000],
        },
      ])
      return { seconds, device: device?.device }
    })
    requireValue(login, 'That access code is invalid or expired.', 401)
    return login
  }

  async write(token, data, expectedActor) {
    requireValue(token, 'Please sign in again.', 401)
    return this.transaction(async (tx) => {
      const hash = this.sessionHash(token)
      // Every change to the feed and its revision commits or rolls back together.
      const [session] = await tx.batch([
        { sql: sessionQuery, args: [hash, Date.now()] },
        ...(data.action === 'logout'
          ? []
          : ['UPDATE serviceFeed SET revision=revision+1 WHERE id=1']),
      ])
      const me = session.rows[0]
      requireValue(me, 'Please sign in again.', 401)
      requireValue(
        (me.guestId || 'admin') === expectedActor,
        'The signed-in account changed. Refresh to continue.',
        409,
      )
      if (data.action === 'logout') {
        await tx.execute({ sql: 'DELETE FROM sessions WHERE tokenHash=?', args: [hash] })
        return
      }
      if (data.action === 'status') return changeStatus(tx, me, data)
      if (me.guestId) {
        if (data.action === 'order') return placeOrder(tx, me, data)
        if (data.action === 'listing') {
          await tx.execute({
            sql: 'UPDATE guests SET listed=? WHERE id=?',
            args: [flag(data.listed), me.guestId],
          })
          return
        }
        throw new ServiceError(403, 'Staff access required.')
      }
      if (data.action === 'saveProduct') return saveProduct(tx, data.product)
      if (['saveGuest', 'resetCode', 'revoke'].includes(data.action)) return saveGuest(tx, data)
      throw new ServiceError(400, 'Unknown action.')
    })
  }
}

async function saveProduct(tx, p) {
  requireValue(p && categories.includes(p.category) && photos.includes(p.photo))
  requireValue(p.price === 0, 'All menu items are complimentary.')
  const name = text(p.name, 70)
  requireValue(
    !p.available || deskListing(p) || !medicine(name),
    'Medicine requests go through the hospitality desk.',
  )
  requireValue(
    p.photo !== 'crocin' || deskListing(p),
    'This illustration is for the hospitality desk only.',
  )
  const values = [name, text(p.description, 140, false), p.category, p.photo, 0, flag(p.available)]
  if (p.id === undefined) {
    await tx.execute({
      sql: 'INSERT INTO products(name,description,category,photo,price,available,id) VALUES (?,?,?,?,?,?,?)',
      args: [...values, randomUUID()],
    })
  } else {
    const updated = await tx.execute({
      sql: 'UPDATE products SET name=?,description=?,category=?,photo=?,price=?,available=? WHERE id=?',
      args: [...values, text(p.id, 64)],
    })
    requireValue(updated.rowsAffected, 'Product not found.', 404)
  }
}

async function saveGuest(tx, data) {
  if (data.action === 'saveGuest') {
    const name = text(data.name, 70)
    const room = text(data.room, 32)
    if (data.id === undefined) {
      const issuedCode = invitation()
      await tx.execute({
        sql: 'INSERT INTO guests(id,name,room,codeHash) VALUES (?,?,?,?)',
        args: [randomUUID(), name, room, codeHash(issuedCode)],
      })
      return { issuedCode }
    }
    const id = text(data.id, 64)
    const guest = await row(tx, 'SELECT room FROM guests WHERE id=?', id)
    requireValue(guest, 'Guest not found.', 404)
    if (room !== guest.room) {
      const pending = await row(
        tx,
        "SELECT 1 FROM orders WHERE guestId=? AND status NOT IN ('Delivered','Cancelled') LIMIT 1",
        id,
      )
      requireValue(!pending, 'Complete or cancel open orders before changing rooms.', 409)
    }
    await tx.execute({
      sql: 'UPDATE guests SET name=?,room=?,listed=CASE WHEN room=? AND name=? THEN listed ELSE 0 END WHERE id=?',
      args: [name, room, room, name, id],
    })
    return
  }
  const id = text(data.id, 64)
  const issuedCode = data.action === 'resetCode' ? invitation() : undefined
  const [updated] = await tx.batch([
    {
      sql: 'UPDATE guests SET active=?, codeHash=?, listed=0 WHERE id=?',
      args: [Number(!!issuedCode), issuedCode ? codeHash(issuedCode) : null, id],
    },
    { sql: 'DELETE FROM sessions WHERE guestId=?', args: [id] },
  ])
  requireValue(updated.rowsAffected, 'Guest not found.', 404)
  return { issuedCode }
}

async function placeOrder(tx, me, data) {
  const { key, items, scheduledFor, priority = false } = data
  requireValue(typeof priority === 'boolean')
  requireValue(scheduledFor === undefined || Number.isSafeInteger(scheduledFor))
  requireValue(typeof key === 'string' && /^[\w-]{8,80}$/.test(key))
  requireValue(Array.isArray(items) && items.length > 0 && items.length <= 25)
  const room = text(data.room, 32)
  const destination = text(data.destination, 96)
  if (destination !== 'room') {
    const roomNumber =
      /^\d+[a-z]?$/i.test(destination) ||
      /^(?:room|suite|cottage|villa)(?:\b|\d)/i.test(destination) ||
      /\b(?:room|suite|cottage|villa)\s*#?\s*\d/i.test(destination)
    requireValue(!roomNumber, 'Choose your assigned room or a public place at the resort.')
  }
  const note = text(data.note, 180, false)
  const cart = items.map((item) => {
    requireValue(
      item && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 10,
    )
    requireValue(Number.isInteger(item.price))
    return {
      id: text(item.id, 64),
      name: text(item.name, 70),
      quantity: item.quantity,
      price: item.price,
    }
  })
  const ids = cart.map((line) => line.id)
  requireValue(
    new Set(ids).size === ids.length && cart.reduce((n, line) => n + line.quantity, 0) <= 25,
  )
  // Preserve retry keys for ordinary orders placed before scheduling was available.
  const requestHash = digest(
    JSON.stringify({
      room,
      destination,
      note,
      cart,
      scheduledFor,
      priority: priority || undefined,
    }),
  ).toString('hex')
  const [history, catalog] = await tx.batch([
    {
      sql: 'SELECT id,requestHash FROM orders WHERE guestId=? AND retryKey=?',
      args: [me.guestId, key],
    },
    {
      sql: `SELECT id,name FROM products WHERE available=1 AND id IN (${ids.map(() => '?').join(',')})`,
      args: ids,
    },
  ])
  const previous = history.rows[0]
  if (previous) {
    requireValue(
      previous.requestHash === requestHash,
      'This order reference was already used. Review your orders.',
      409,
    )
    return { orderId: previous.id }
  }
  const now = Date.now()
  // A retry of a committed request must still succeed after the selected time passes.
  if (scheduledFor !== undefined)
    requireValue(
      scheduledFor > now && scheduledFor <= now + 86_400_000,
      'Choose a delivery time within the next 24 hours.',
    )
  requireValue(room === me.room, 'Your assigned room changed. Please review your delivery.', 409)
  const lines = cart.map(({ id, name, price, quantity }) => {
    const p = catalog.rows.find((product) => product.id === id)
    requireValue(
      p && p.name === name && !deskListing(p) && !medicine(p.name) && price === 0,
      'An item changed. Review your cart and try again.',
      409,
    )
    return { ...p, price: 0, quantity }
  })
  const assigned = /^(room|suite|cottage|villa)\b/i.test(me.room) ? me.room : 'Room ' + me.room
  const orderId = randomUUID()
  await tx.execute({
    sql: `INSERT INTO orders (${orderFields},retryKey,requestHash) VALUES (?,?,?,?,?,?,?,?,'Placed',?,?,?)`,
    args: [
      orderId,
      me.guestId,
      me.name,
      me.room,
      destination === 'room' ? assigned : destination,
      note,
      JSON.stringify(lines),
      0,
      now,
      key,
      requestHash,
    ],
  })
  if (scheduledFor !== undefined || priority) {
    await tx.execute({
      sql: 'INSERT INTO deliveryRequests(orderId,scheduledFor,priority) VALUES (?,?,?)',
      args: [orderId, scheduledFor ?? null, Number(priority)],
    })
  }
  return { orderId }
}

async function changeStatus(tx, me, { id, status }) {
  const order = await row(tx, 'SELECT guestId,status FROM orders WHERE id=?', text(id, 64))
  requireValue(order && (!me.guestId || order.guestId === me.guestId), 'Order not found.', 404)
  if (me.guestId)
    requireValue(
      status === 'Cancelled' && order.status === 'Placed',
      'Only new orders can be cancelled.',
      409,
    )
  requireValue(
    !['Delivered', 'Cancelled'].includes(order.status) &&
      (status === 'Cancelled' || status === stages[stages.indexOf(order.status) + 1]),
    'That order is at a different stage. Refresh and try again.',
    409,
  )
  await tx.execute({ sql: 'UPDATE orders SET status=? WHERE id=?', args: [status, id] })
}
