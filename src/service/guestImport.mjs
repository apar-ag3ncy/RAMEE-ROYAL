import { guestMobile } from './guestPassword.mjs'
import { roomKey } from './room.mjs'

export const normalizeName = s => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
export const guestIdentity = (name, room) => roomKey(room) + ':' + normalizeName(name)

function field(value, max) {
  if (typeof value !== 'string' || value.length > max || /\p{Cc}/u.test(value)) return ''
  return value.trim().replace(/\s+/gu, ' ')
}

// The browser previews these rules. The service repeats them inside the write
// transaction using fresh records, including revoked and unassigned guests.
export function planGuestImport(input, guests) {
  if (!Array.isArray(input) || !input.length || input.length > 500)
    return { rows: [], errors: ['Choose a sheet with 1 to 500 guests.'] }
  const phones = new Map(), rooms = new Map()
  for (const g of guests) {
    const phone = guestMobile(g.stay?.mobile)
    if (phone) phones.set(phone, g)
    if (g.room && g.active) {
      const key = guestIdentity(g.name, g.room)
      // Reject ambiguous historical matches rather than choosing one guest.
      rooms.set(key, rooms.has(key) ? null : g)
    }
  }
  const seenPhones = new Set(), seenRooms = new Set()
  const errors = []
  const rows = input.map((source, index) => {
    const row = Number.isSafeInteger(source?.row) && source.row > 0 ? source.row : index + 2
    const name = field(source?.name, 70)
    const mobile = guestMobile(source?.mobile)
    const room = field(source?.room ?? '', 32)
    const entry = { row, name, mobile, room }
    function error(message) {
      errors.push('Row ' + row + ' — ' + message)
      return { ...entry, status: 'error', error: message }
    }

    if (!name) return error('Enter a name of up to 70 characters.')
    if (!mobile) return error('Enter 10 digits for India or include + and the country code.')
    if ((source.room && !room) || (room && !roomKey(room)) ||
        (source.room != null && typeof source.room !== 'string'))
      return error('Check the room number or leave it blank.')
    if (seenPhones.has(mobile)) return error('This phone number occurs more than once.')
    seenPhones.add(mobile)
    const key = guestIdentity(name, room)
    if (room && seenRooms.has(key)) return error('This name and room occur more than once.')
    if (room) seenRooms.add(key)

    const byPhone = phones.get(mobile)
    const byRoom = room ? rooms.get(key) : undefined
    if (byRoom === null) return error('Multiple guests match this name and room. Check Guests.')
    if (byPhone) {
      if (!byPhone.active) return error('Guest access is revoked. Check Guests first.')
      if (normalizeName(byPhone.name) !== normalizeName(name))
        return error('This phone belongs to a different name. Check Guests.')
      if (room && byPhone.room && roomKey(room) !== roomKey(byPhone.room))
        return error('Room differs from the saved assignment. Edit it in Guests.')
      if (byRoom && byPhone.id !== byRoom.id)
        return error('The name and room match a different guest.')
      return { ...entry, room: byPhone.room || room, id: byPhone.id,
        status: !byPhone.room && room ? 'assign' : 'match' }
    }
    if (byRoom) {
      if (byRoom.stay?.mobile) return error('This name and room already have a different phone.')
      return { ...entry, room: byRoom.room, status: 'assign', id: byRoom.id }
    }
    return { ...entry, status: 'add' }
  })
  return { rows, errors }
}
