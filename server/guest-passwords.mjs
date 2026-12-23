import { guestMobile } from '../src/service/guestPassword.mjs'
import { roomKey } from '../src/service/room.mjs'
import { requireValue } from './validation.mjs'

const invalidLogin = 'Check your room number and registered mobile number.'

// Match one active assignment. Sharing a room never shares a guest session.
export async function guestLogin(store, data, ipHash, token, previous) {
  const mobile = guestMobile(data.mobile)
  const room = typeof data.room === 'string' && data.room.length <= 32 && roomKey(data.room.trim())
  requireValue(mobile && room && Object.keys(data).every(k => ['action', 'mobile', 'room'].includes(k)),
    invalidLogin, 401)

  const account = 'guest:' + store.sessionHash(mobile)
  const session = await store.transaction(async tx => {
    const now = Date.now()
    const [, attempts, result] = await tx.batch([
      { sql: 'DELETE FROM attempts WHERE expires<=?', args: [now] },
      { sql: 'SELECT ipHash,failures FROM attempts WHERE ipHash IN (?,?)', args: [ipHash, account] },
      { sql: `SELECT g.id,g.room FROM guests g JOIN stays s ON s.guestId=g.id
              WHERE s.mobile=? AND g.active=1 AND g.room<>''`, args: [mobile] },
    ])
    for (const attempt of attempts.rows) {
      requireValue(attempt.failures < (attempt.ipHash === ipHash ? 15 : 5),
        'Too many tries. Wait five minutes before signing in again.', 429)
    }

    const guest = result.rows[0]
    if (result.rows.length === 1 && roomKey(guest.room) === room) {
      await tx.execute({ sql: 'DELETE FROM attempts WHERE ipHash=?', args: [account] })
      return store.startSession(tx, token, previous, guest.id, undefined, { named: false })
    }

    // Charge wrong rooms and unknown phones alike. Never retain a submitted
    // phone in the attempts log or disclose which half of the pair matched.
    await tx.batch([ipHash, account].map(hash => ({
      sql: `INSERT INTO attempts(ipHash,failures,expires) VALUES(?,1,?)
            ON CONFLICT(ipHash) DO UPDATE SET failures=failures+1`,
      args: [hash, now + 300_000],
    })))
  })
  requireValue(session, invalidLogin, 401)
  return session
}
