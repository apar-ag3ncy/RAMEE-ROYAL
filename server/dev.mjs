// Vite-only preview. Production does not import this module or its fixtures.
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createService } from './http.mjs'
import { hashGuestPassword } from './guest-passwords.mjs'
import { localPhotos } from './product-photos.mjs'
import { RoomService } from './room-service.mjs'
import { deliverPush, queueOptions } from './delivery.mjs'

import { teams } from './wedding.mjs'

const testFile = process.env.ROOM_SERVICE_TEST_DB
const teamSecrets = Object.fromEntries(teams.map((team) => [team, 'ROYAL-' + team.toUpperCase()]))
const codes = { guest: '204', staff: 'ROYAL-DESK' }
const fixtures = [
  ...[
    ['guest-204', 'Anaya Mehta', codes.guest, 0],
    ['guest-307', 'Kabir Rao', 'Suite 307', 1],
  ].map(([id, name, room, listed]) => ({
    sql: 'INSERT OR IGNORE INTO guests(id,name,room,listed) VALUES(?,?,?,?)',
    args: [id, name, room, listed],
  })),
  ...[
    [
      'guest-204',
      '+919000000204',
      { wing: 'Main wing', roomPlaceId: 'rooms', family: 'Mehta', side: 'bride' },
    ],
    [
      'guest-307',
      testFile ? '+919000000307' : '+12025550107',
      { wing: 'Main wing', roomPlaceId: 'rooms', family: 'Rao', side: 'groom', shareRoom: true },
    ],
  ].map(([id, phone, profile]) => ({
    sql: 'INSERT OR IGNORE INTO stays(guestId,mobile,profile) VALUES(?,?,?)',
    args: [id, phone, JSON.stringify(profile)],
  })),
  ...[
    ['chai', 'Masala Chai', 'Chai before the dance floor.', 'Drinks'],
    ['water', 'Drinking Water', 'Sealed bottle · 1 litre', 'Drinks'],
    ['towels', 'Fresh Towels', 'A fresh start.', 'Essentials'],
    ['dental', 'Dental Kit', 'Toothbrush & toothpaste', 'Essentials'],
  ].map(([photo, name, description, category]) => ({
    sql: `INSERT OR IGNORE INTO products(id,name,description,category,photo,price,available)
      SELECT ?,?,?,?,?,0,1 WHERE NOT EXISTS (SELECT 1 FROM serviceMigrations WHERE name='demo-products')`,
    args: [photo, name, description, category, photo],
  })),
  "INSERT OR IGNORE INTO serviceMigrations VALUES ('demo-products')",
]

// Only the isolated browser-test database needs a second sign-in. Seed once,
// so restarting Vite never restores credentials changed by hospitality.
async function demoPasswords() {
  const accounts = [['guest-204', 'Anaya Mehta', '204', '+919000000204', 'blue lake garden 7']]
  if (testFile)
    accounts.push(['guest-307', 'Kabir Rao', 'Suite 307', '+919000000307', 'white hills sunset 9'])
  const statements = [{
    sql: `UPDATE OR IGNORE stays SET mobile='+919000000204'
      WHERE guestId='guest-204' AND mobile='+12025550104'
      AND EXISTS (SELECT 1 FROM guests WHERE id='guest-204' AND name='Anaya Mehta' AND room='204')
      AND NOT EXISTS (SELECT 1 FROM serviceMigrations WHERE name='demo-login')`,
  }]
  for (const [id, name, room, mobile, password] of accounts) {
    const { salt, verifier } = await hashGuestPassword(password)
    statements.push({
      sql: `INSERT OR IGNORE INTO guestPasswords(guestId,salt,verifier)
        SELECT g.id,?,? FROM guests g JOIN stays s ON s.guestId=g.id
        WHERE g.id=? AND g.name=? AND g.room=? AND s.mobile=?
        AND NOT EXISTS (SELECT 1 FROM serviceMigrations WHERE name='demo-login')`,
      args: [salt, verifier, id, name, room, mobile],
    })
  }
  statements.push("INSERT OR IGNORE INTO serviceMigrations VALUES ('demo-login')")
  return statements
}

async function preview() {
  const { createClient } = await import('@libsql/client')
  if (testFile) {
    const inTemp = [tmpdir(), '/private/tmp'].some((dir) =>
      resolve(testFile).startsWith(resolve(dir) + sep),
    )
    if (!inTemp || !testFile.endsWith('.db'))
      throw new Error('Choose a disposable .db under the temporary directory.')
  } else {
    mkdirSync('.room-service', { recursive: true, mode: 0o700 })
  }
  const db = createClient({ url: pathToFileURL(testFile || '.room-service/local.db').href })
  const demo = { fixtures: [...fixtures, ...await demoPasswords()] }
  const store = new RoomService(db, codes.staff, demo, teamSecrets)
  // Keep the demo isolated from production queues. Resume pending work
  // from the local database on the first request after a restart.
  function enqueue(id, at, hop = 0, attempt = 0) {
    const { delaySeconds } = queueOptions(id, hop, at)
    setTimeout(async () => {
      try {
        await deliverPush(store, { id, hop }, enqueue)
      } catch {
        if (attempt < 5) enqueue(id, Date.now() + 5000, hop, attempt + 1)
      }
    }, delaySeconds * 1000).unref()
  }
  await store.ready()
  const jobs = await db.execute(`SELECT id,scheduledFor FROM pushJobs WHERE state='scheduled'
    OR id IN (SELECT jobId FROM pushDeliveries WHERE state='pending')`)
  for (const job of jobs.rows) enqueue(job.id, job.scheduledFor ?? Date.now())
  const productPhotos = localPhotos(testFile ? testFile + '.photos' : '.room-service/photos')
  return createService({ store, demo, enqueue, productPhotos })
}
let service
export default async function handler(req, res) {
  service ??= preview()
  return (await service)(req, res)
}
