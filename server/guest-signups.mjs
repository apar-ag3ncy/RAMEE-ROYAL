import { randomUUID } from 'node:crypto'
import { planGuestImport } from '../src/service/guestImport.mjs'
import { requireValue } from './validation.mjs'

// Work from one fresh snapshot. Concurrent desk changes cause the entire
// validation to run again when the private database retries a write.
export async function importGuests(tx, rows, team, saveGuest) {
  const current = await tx.execute(`SELECT g.id,g.name,g.room,g.active,s.mobile FROM guests g
    LEFT JOIN stays s ON s.guestId=g.id`)
  const guests = current.rows.map(g => ({ ...g, stay: { mobile: g.mobile } }))
  const plan = planGuestImport(rows, guests)
  requireValue(!plan.errors.length, plan.errors[0])
  const existing = new Map(guests.map(g => [g.id, g]))
  const additions = []
  for (const item of plan.rows) {
    if (item.status === 'match') continue
    if (item.status === 'assign') {
      const guest = existing.get(item.id)
      // Keep normal checks, consent resets and session invalidation on edits.
      await saveGuest(tx, { action: 'saveGuest', id: guest.id, name: guest.name,
        room: item.room, stay: { mobile: item.mobile } }, team)
      continue
    }
    // The shared plan checked all phone and name/room collisions up front.
    // Batch new guests without re-reading the entire guest list per row.
    const id = randomUUID()
    additions.push(
      { sql: 'INSERT INTO guests(id,name,room) VALUES(?,?,?)', args: [id, item.name, item.room] },
      { sql: "INSERT INTO stays(guestId,mobile,profile) VALUES(?,?,'{}')", args: [id, item.mobile] },
    )
  }
  if (additions.length) await tx.batch(additions)
}
