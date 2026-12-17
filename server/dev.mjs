// Vite-only preview. Production does not import this module or its fixtures.
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createService } from './http.mjs'
import { codeHash } from './room-service.mjs'

const codes = { guest: 'ROYAL-204', staff: 'ROYAL-DESK' }
const fixtures = [
  ...[
    ['guest-204', 'Anaya Mehta', '204', codes.guest, 0],
    ['guest-307', 'Kabir Rao', 'Suite 307', 'ROYAL-307', 1],
  ].map(([id, name, room, code, listed]) => ({
    sql: 'INSERT OR IGNORE INTO guests(id,name,room,codeHash,listed) VALUES(?,?,?,?,?)',
    args: [id, name, room, codeHash(code), listed],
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
    sql: 'INSERT OR IGNORE INTO products(id,name,description,category,photo,price,available) VALUES(?,?,?,?,?,0,1)',
    args: [photo, name, description, category, photo],
  })),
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
  return createService({ db, adminSecret: codes.staff, demo: { codes, fixtures } })
}
let service
export default async function handler(req, res) {
  service ??= preview()
  return (await service)(req, res)
}
