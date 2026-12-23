import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { guestMobile, validGuestPassword } from '../src/service/guestPassword.mjs'
import { requireValue, row } from './validation.mjs'

const derive = promisify(scrypt)
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const invalidLogin = 'Check your mobile number and password.'
const tooMany = 'Too many tries. Wait five minutes before signing in again.'

async function key(password, salt) {
  return derive(password.normalize('NFC'), Buffer.from(salt, 'base64url'), 32, options)
}

export async function hashGuestPassword(password) {
  requireValue(
    validGuestPassword(password),
    'Use at least three words and a number, up to 128 characters.',
  )
  const salt = randomBytes(16).toString('base64url')
  return { salt, verifier: (await key(password, salt)).toString('base64url') }
}

export async function setGuestPassword(tx, id, password) {
  const stay = await row(tx, 'SELECT mobile FROM stays WHERE guestId=?', id)
  requireValue(stay?.mobile, 'Add the guest’s mobile number before setting a password.')
  const { salt, verifier } = await hashGuestPassword(password)
  await tx.batch([
    {
      sql: `INSERT INTO guestPasswords(guestId,salt,verifier) VALUES(?,?,?)
        ON CONFLICT(guestId) DO UPDATE SET salt=excluded.salt,verifier=excluded.verifier`,
      args: [id, salt, verifier],
    },
    { sql: 'DELETE FROM pushSubscriptions WHERE guestId=?', args: [id] },
    { sql: 'DELETE FROM sessions WHERE guestId=?', args: [id] },
  ])
}

function checkLimits(attempts, ipHash) {
  for (const { ipHash: hash, failures } of attempts.rows)
    requireValue(failures < (hash === ipHash ? 15 : 5), tooMany, 429)
}

export async function guestLogin(store, data, ipHash, token, previous) {
  const { password, code, staff, unified, roomLogin, name } = data
  const mobile = guestMobile(data.mobile)
  requireValue(
    mobile &&
      validGuestPassword(password) &&
      [code, staff, unified, roomLogin, name].every((v) => v === undefined),
    invalidLogin,
    401,
  )

  await store.ready()
  const account = 'guest:' + store.sessionHash(mobile)
  const limits = () => ({
    sql: 'SELECT ipHash,failures FROM attempts WHERE ipHash IN (?,?) AND expires>?',
    args: [ipHash, account, Date.now()],
  })
  const lookup = () => ({
    sql: `SELECT g.id,p.salt,p.verifier,0 AS pending FROM stays s JOIN guests g ON g.id=s.guestId
      JOIN guestPasswords p ON p.guestId=g.id WHERE s.mobile=? AND g.active=1 AND g.room<>''
      UNION ALL SELECT id,salt,verifier,1 AS pending FROM guestSignups
      WHERE mobile=? AND expires>? ORDER BY pending LIMIT 1`,
    args: [mobile, mobile, Date.now()],
  })
  const [attempts, result] = await store.db.batch([limits(), lookup()], 'read')
  checkLimits(attempts, ipHash)
  const guest = result.rows[0]
  // Do the same work for unknown numbers, outside the database write lock.
  const derived = await key(password, guest?.salt ?? randomBytes(16).toString('base64url'))
  const matches = timingSafeEqual(
    derived,
    guest ? Buffer.from(guest.verifier, 'base64url') : Buffer.alloc(32),
  )

  const session = await store.transaction(async (tx) => {
    // Recheck after a concurrent reset, room change or conditional Blob retry.
    const now = Date.now()
    const [, attempts, current] = await tx.batch([
      { sql: 'DELETE FROM attempts WHERE expires<=?', args: [now] },
      limits(),
      lookup(),
    ])
    checkLimits(attempts, ipHash)
    if (
      matches &&
      guest &&
      current.rows[0]?.id === guest.id &&
      current.rows[0].verifier === guest.verifier
    ) {
      await tx.execute({ sql: 'DELETE FROM attempts WHERE ipHash=?', args: [account] })
      if (guest.pending) {
        // Only the latest device waiting for this request can be promoted.
        await tx.execute({
          sql: 'UPDATE guestSignups SET tokenHash=? WHERE id=?',
          args: [store.sessionKeys(token)[1], guest.id],
        })
        return { seconds: 72 * 3600 }
      }
      return store.startSession(tx, token, previous, guest.id, undefined, { named: false })
    }
    await tx.batch(
      [ipHash, account].map((hash) => ({
        sql: `INSERT INTO attempts(ipHash,failures,expires) VALUES(?,1,?)
        ON CONFLICT(ipHash) DO UPDATE SET failures=failures+1`,
        args: [hash, now + 300_000],
      })),
    )
  })
  requireValue(session, invalidLogin, 401)
  return session
}
