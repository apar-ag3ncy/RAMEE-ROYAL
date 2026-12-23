import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { guestMobile } from '../src/service/guestPassword.mjs'
import { requireValue } from './validation.mjs'

const derive = promisify(scrypt)
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const invalidLogin = 'Check your mobile number and password.'

function checkLimits(attempts, ipHash) {
  for (const attempt of attempts.rows) {
    requireValue(attempt.failures < (attempt.ipHash === ipHash ? 15 : 5),
      'Too many tries. Wait five minutes before signing in again.', 429)
  }
}

// Only a phone already on the active guest list can enrol. The first sign-in
// establishes a password, but does not establish ownership of the phone.
// Private guest details still require the existing per-device approval.
export async function guestLogin(store, data, ipHash, token, previous) {
  const mobile = guestMobile(data.mobile)
  const { password } = data
  requireValue(mobile && typeof password === 'string' && password.trim() && password.length <= 256 &&
    Object.keys(data).every(k => ['action', 'mobile', 'password'].includes(k)), invalidLogin, 401)

  await store.ready()
  const account = 'guest:' + store.sessionHash(mobile)
  const limits = () => ({
    sql: 'SELECT ipHash,failures FROM attempts WHERE ipHash IN (?,?) AND expires>?',
    args: [ipHash, account, Date.now()],
  })
  const lookup = {
    sql: `SELECT g.id,p.salt,p.verifier FROM stays s JOIN guests g ON g.id=s.guestId
      LEFT JOIN guestLogins p ON p.guestId=g.id WHERE s.mobile=? AND g.active=1`,
    args: [mobile],
  }
  const [attempts, result] = await store.db.batch([limits(), lookup], 'read')
  checkLimits(attempts, ipHash)
  const guest = result.rows[0]
  // Keep the expensive work outside the write lock, including on unknown phones.
  const salt = guest?.salt ?? randomBytes(16).toString('base64url')
  const key = await derive(password.normalize('NFC'), Buffer.from(salt, 'base64url'), 32, options)
  const matches = timingSafeEqual(key, guest?.verifier
    ? Buffer.from(guest.verifier, 'base64url') : Buffer.alloc(32))

  const session = await store.transaction(async tx => {
    const now = Date.now()
    const [, attempts, current] = await tx.batch([
      { sql: 'DELETE FROM attempts WHERE expires<=?', args: [now] },
      limits(),
      lookup,
    ])
    checkLimits(attempts, ipHash)
    // A simultaneous first login, change of phone or desk reset must never
    // overwrite the winner, even when a conditional database write is retried.
    const record = current.rows[0]
    if (guest && record?.id === guest.id && record.salt === guest.salt &&
        record.verifier === guest.verifier && (guest.verifier === null || matches)) {
      if (guest.verifier === null) {
        await tx.execute({
          sql: 'INSERT INTO guestLogins(guestId,salt,verifier) VALUES(?,?,?)',
          args: [guest.id, salt, key.toString('base64url')],
        })
      }
      await tx.execute({ sql: 'DELETE FROM attempts WHERE ipHash=?', args: [account] })
      return store.startSession(tx, token, previous, guest.id, undefined, { named: false })
    }

    await tx.batch([ipHash, account].map(hash => ({
      sql: `INSERT INTO attempts(ipHash,failures,expires) VALUES(?,1,?)
            ON CONFLICT(ipHash) DO UPDATE SET failures=failures+1`,
      args: [hash, now + 300_000],
    })))
  })
  requireValue(session, invalidLogin, 401)
  return session
}
