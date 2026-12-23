import { randomUUID } from 'node:crypto'
import { guestLogin, hashGuestPassword } from './guest-passwords.mjs'
import { mobileNumber, requireValue, row, text } from './validation.mjs'
import { isRoomNumber } from '../src/service/room.mjs'

// A self-chosen password proves control of a request only. It can never
// claim a room that's already assigned to a mobile number.
export const signupSchema = `CREATE TABLE IF NOT EXISTS guestSignups (
  id TEXT PRIMARY KEY, mobile TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  salt TEXT NOT NULL, verifier TEXT NOT NULL, tokenHash TEXT UNIQUE,
  createdAt INTEGER NOT NULL, expires INTEGER NOT NULL
)`
const lifetime = 72 * 3600
const stale = 'This request or guest has changed. Refresh Guests and check again.'

export async function registerGuest(store, data, ip, token, previous) {
  requireValue(Object.keys(data).every(k => ['action','name','mobile','password'].includes(k)))
  const name = text(data.name, 70)
  const mobile = mobileNumber(data.mobile)
  const now = Date.now()
  const bucket = 'signup:' + ip
  // Budget the expensive password work separately from normal sign-in. Do
  // not reveal whether a number is on the guest list or has a password.
  await store.transaction(async tx => {
    await tx.execute({ sql: 'DELETE FROM attempts WHERE expires<=?', args: [now] })
    const limit = await row(tx, 'SELECT failures FROM attempts WHERE ipHash=?', bucket)
    requireValue(!limit || limit.failures < 20, 'Too many sign-ups. Try again in five minutes.', 429)
    await tx.execute({
      sql: `INSERT INTO attempts VALUES(?,1,?)
        ON CONFLICT(ipHash) DO UPDATE SET failures=failures+1`,
      args: [bucket, now + 300_000],
    })
  })
  // Guests sometimes use the first-visit form with the password shared by
  // their host. Verify it normally before creating any unverified request.
  const { salt, verifier } = await hashGuestPassword(data.password)
  const session = await guestLogin(store, { mobile, password: data.password }, ip, token, previous, async tx => {
    const [_, count] = await tx.batch([
      { sql: 'DELETE FROM guestSignups WHERE expires<=?', args: [Date.now()] },
      'SELECT count(*) AS n FROM guestSignups',
    ])
    if (count.rows[0].n >= 1000) return { full: true }
    const created = await tx.execute({
      sql: `INSERT INTO guestSignups(id,mobile,name,salt,verifier,tokenHash,createdAt,expires)
        VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(mobile) DO NOTHING`,
      args: [randomUUID(), mobile, name, salt, verifier, store.sessionKeys(token)[1], now, now + lifetime * 1000],
    })
    if (!created.rowsAffected) return
    await tx.execute('UPDATE serviceFeed SET revision=revision+1 WHERE id=1')
    return { seconds: lifetime }
  })
  // A full queue or duplicate request must not roll back failed login attempts.
  requireValue(!session?.full, 'Sign-up is busy. Please ask hospitality for help.', 429)
  requireValue(session, 'A request is pending. Sign in with your password.', 409)
  return session
}

export async function reviewSignup(tx, data, team, saveGuest) {
  const id = text(data.id, 64)
  const signup = await row(tx, 'SELECT * FROM guestSignups WHERE id=? AND expires>?', id, Date.now())
  requireValue(signup, stale, 409)
  if (data.action === 'approveSignup') {
    const room = text(data.room, 32)
    requireValue(isRoomNumber(room), 'Check the room assignment.')
    const existing = await row(tx, `SELECT g.id,g.name,g.room,g.active,p.guestId AS hasPassword
      FROM stays s JOIN guests g ON s.guestId=g.id
      LEFT JOIN guestPasswords p ON p.guestId=g.id WHERE s.mobile=?`, signup.mobile)
    requireValue((existing?.id ?? null) === data.guestId &&
      (!existing || (existing.active && !existing.hasPassword && !existing.room)), stale, 409)
    // Use normal duplicate, room-change and privacy checks. Never overwrite
    // an existing password or let a submitted name rename an invited guest.
    const guestId = await saveGuest(tx, {
      action: 'saveGuest', id: existing?.id, name: existing?.name ?? signup.name, room,
      stay: { mobile: signup.mobile },
    }, team)
    await tx.execute({
      sql: 'INSERT INTO guestPasswords(guestId,salt,verifier) VALUES(?,?,?)',
      args: [guestId, signup.salt, signup.verifier],
    })
    if (signup.tokenHash) {
      await tx.batch([
        { sql: 'INSERT INTO sessions(tokenHash,guestId,expires) VALUES(?,?,?)',
          args: [signup.tokenHash, guestId, signup.expires] },
        { sql: 'INSERT INTO martSessions(tokenHash,id,named) VALUES(?,?,0)',
          args: [signup.tokenHash, randomUUID()] },
      ])
    }
  }
  await tx.execute({ sql: 'DELETE FROM guestSignups WHERE id=?', args: [id] })
}
