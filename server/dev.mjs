// Vite-only preview. Production does not import this module or its fixtures.
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createService } from './http.mjs'
import { localPhotos } from './product-photos.mjs'
import { RoomService } from './room-service.mjs'
import { deliverPush, queueOptions } from './delivery.mjs'

import { teams } from './wedding.mjs'

const mobile = '+12025550104'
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
      mobile,
      { wing: 'Main wing', roomPlaceId: 'rooms', family: 'Mehta', side: 'bride' },
    ],
    [
      'guest-307',
      '+12025550107',
      { wing: 'Main wing', roomPlaceId: 'rooms', family: 'Rao', side: 'groom', shareRoom: true },
    ],
  ].map(([id, phone, profile]) => ({
    sql: 'INSERT OR IGNORE INTO stays(guestId,mobile,profile) VALUES(?,?,?)',
    args: [id, phone, JSON.stringify(profile)],
  })),
  ...[
    ['chai', 'Masala chai', 'Cardamom & ginger · 1 cup', 'Drinks'],
    ['breakfast', 'Dosa breakfast', 'Sambar & chutneys · Serves 1', 'Food'],
    ['tacos', 'Garden tacos', 'Vegetables & salsa · 2 pieces', 'Food'],
    ['lunch', 'Rajasthani thali', 'Dal, roti & rice · Serves 1', 'Food'],
    ['water', 'Drinking water', 'Sealed bottle · 1 litre', 'Drinks'],
    ['towels', 'Fresh towels', 'Set of 2 bath towels', 'Essentials'],
    ['dental', 'Dental kit', 'Toothbrush & toothpaste', 'Essentials'],
  ].map(([photo, name, description, category]) => ({
    sql: `INSERT OR IGNORE INTO products(id,name,description,category,photo,price,available)
      SELECT ?,?,?,?,?,0,1 WHERE NOT EXISTS (SELECT 1 FROM serviceMigrations WHERE name='demo-products')`,
    args: [photo, name, description, category, photo],
  })),
  "INSERT OR IGNORE INTO serviceMigrations VALUES ('demo-products')",
]

async function preview() {
  const { createClient } = await import('@libsql/client')
  const testFile = process.env.ROOM_SERVICE_TEST_DB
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
  const demo = { fixtures }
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
