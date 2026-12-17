import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { requireValue, row, ServiceError, text } from './validation.mjs'

const unavailable = 'SMS sign-in is unavailable. Please contact hospitality for a private code.'
const denied = 'That code is invalid or expired. Please try again or contact hospitality.'

export const otpSchema = [
  `CREATE TABLE IF NOT EXISTS otpChallenges (
    guestId TEXT PRIMARY KEY REFERENCES guests(id), nonce TEXT NOT NULL,
    verifier TEXT, expires INTEGER NOT NULL, checks INTEGER NOT NULL
  )`,
]

export function mobileNumber(input) {
  const digits = text(input, 32).replace(/[ ()-]/g, '')
  const phone = /^\d{10}$/.test(digits)
    ? '+91' + digits
    : /^91\d{10}$/.test(digits)
      ? '+' + digits
      : digits
  requireValue(/^\+[1-9]\d{7,14}$/.test(phone), 'Enter a mobile number with its country code.')
  return phone
}

// The provider owns SMS codes. Only the loopback preview stores a verifier
// for a local challenge. Never send a real SMS inside a retryable transaction.
export function twilioVerify(env, request = fetch) {
  const account = env.TWILIO_ACCOUNT_SID?.trim()
  const token = env.TWILIO_AUTH_TOKEN?.trim()
  const service = env.TWILIO_VERIFY_SERVICE_SID?.trim()
  if (!/^AC[\da-f]{32}$/i.test(account) || !token || !/^VA[\da-f]{32}$/i.test(service)) return
  const auth = Buffer.from(account + ':' + token).toString('base64')
  async function post(endpoint, parameters) {
    const response = await request(
      'https://verify.twilio.com/v2/Services/' + service + '/' + endpoint,
      {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: { Authorization: 'Basic ' + auth },
        body: new URLSearchParams(parameters),
      },
    )
    if (endpoint === 'VerificationCheck' && [400, 404, 429].includes(response.status)) return null
    if (!response.ok) throw new Error('Verification unavailable')
    return response.json()
  }
  return {
    async send(mobile) {
      const result = await post('Verifications', { To: mobile, Channel: 'sms' })
      if (result.status !== 'pending' || result.to !== mobile) throw new Error('SMS unavailable')
    },
    async verify(mobile, code) {
      const result = await post('VerificationCheck', { To: mobile, Code: code })
      return result?.status === 'approved' && result.to === mobile && result.service_sid === service
    },
  }
}

async function limit(tx, key, maximum, lifetime) {
  const updated = await tx.execute({
    sql: `INSERT INTO attempts(ipHash,failures,expires) VALUES (?,1,?)
      ON CONFLICT(ipHash) DO UPDATE SET failures=failures+1 WHERE failures<?`,
    args: [key, Date.now() + lifetime, maximum],
  })
  requireValue(updated.rowsAffected, 'Too many attempts. Wait a few minutes and try again.', 429)
}

export async function requestOtp(store, { mobile }, ip) {
  requireValue(store.demo || store.otpProvider, unavailable, 503)
  const phone = mobileNumber(mobile)
  const key = store.sessionHash('mobile:' + phone)
  const demoOtp = store.demo ? String(randomInt(100000, 1000000)) : undefined
  const nonce = randomUUID()
  const guest = await store.transaction(async (tx) => {
    const now = Date.now()
    await tx.batch([
      { sql: 'DELETE FROM attempts WHERE expires<=?', args: [now] },
      { sql: 'DELETE FROM otpChallenges WHERE expires<=?', args: [now] },
    ])
    // Count absent as well as registered numbers. A hotel may share one IP.
    await limit(tx, 'sms-ip:' + ip, 60, 300_000)
    await limit(tx, 'sms-rate:' + key, 1, 30_000)
    await limit(tx, 'sms-total:' + key, 4, 600_000)
    const active = await row(
      tx,
      `SELECT guestId FROM stays JOIN guests ON guests.id=stays.guestId
      WHERE mobile=? AND guests.active=1`,
      phone,
    )
    if (!active) return
    await tx.execute({
      sql: `INSERT OR REPLACE INTO otpChallenges(guestId,nonce,verifier,expires,checks)
        VALUES(?,?,?,?,0)`,
      args: [
        active.guestId,
        nonce,
        demoOtp ? store.sessionHash(nonce + demoOtp) : null,
        now + 300_000,
      ],
    })
    return active
  })
  if (guest && !store.demo) {
    try {
      await store.otpProvider.send(phone)
    } catch {
      await store.transaction((tx) =>
        tx.execute({
          sql: 'DELETE FROM otpChallenges WHERE nonce=?',
          args: [nonce],
        }),
      )
      throw new ServiceError(503, unavailable)
    }
  }
  return { ...(await store.anonymous()), otpSent: true, ...(guest && demoOtp && { demoOtp }) }
}

export async function verifyOtp(store, { mobile, code }, ip, token, previous) {
  requireValue(store.demo || store.otpProvider, unavailable, 503)
  const phone = mobileNumber(mobile)
  requireValue(typeof code === 'string' && /^\d{6}$/.test(code), 'Enter your six-digit code.')
  // Commit each attempt before checking the code, including failed checks.
  const challenge = await store.transaction(async (tx) => {
    const now = Date.now()
    await tx.execute({ sql: 'DELETE FROM attempts WHERE expires<=?', args: [now] })
    await limit(tx, 'verify-ip:' + ip, 120, 300_000)
    return row(
      tx,
      `UPDATE otpChallenges SET checks=checks+1
      WHERE guestId=(SELECT guestId FROM stays JOIN guests ON guests.id=stays.guestId
        WHERE mobile=? AND active=1)
      AND expires>? AND checks<5 RETURNING guestId,nonce,verifier`,
      phone,
      now,
    )
  })
  requireValue(challenge, denied, 401)
  const { guestId, nonce, verifier } = challenge
  let verified = false
  if (store.demo && verifier) {
    verified = timingSafeEqual(Buffer.from(verifier), Buffer.from(store.sessionHash(nonce + code)))
  } else if (!store.demo && !verifier) {
    try {
      verified = await store.otpProvider.verify(phone, code)
    } catch {
      throw new ServiceError(503, unavailable)
    }
  }
  requireValue(verified === true, denied, 401)
  // A successful check can issue exactly one session. Reject a replaced
  // challenge, revoked guest or changed phone even while the provider runs.
  return store.transaction(async (tx) => {
    const consumed = await tx.execute({
      sql: `DELETE FROM otpChallenges WHERE guestId=? AND nonce=? AND expires>?
        AND guestId=(SELECT guestId FROM stays JOIN guests ON guests.id=stays.guestId
          WHERE mobile=? AND active=1)`,
      args: [guestId, nonce, Date.now(), phone],
    })
    requireValue(consumed.rowsAffected === 1, denied, 401)
    return store.startSession(tx, token, previous, guestId)
  })
}
