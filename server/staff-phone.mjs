import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export const phoneSeconds = 90 * 24 * 3600
const setupLifetime = 7 * 24 * 3600 * 1000
const sign = (secret, purpose, value, pin) =>
  createHmac('sha256', secret)
    .update(JSON.stringify([purpose, value, pin]))
    .digest('base64url')

// Only the operator with the full staff secret can issue a setup link.
// Keep the link and PIN out of public assets, logs and source control.
export function createStaffSetup(secret, pin, now = Date.now()) {
  if (!secret || secret.length < 24 || !pin || pin.length > 256)
    throw new Error('Missing staff credentials')
  const id = now + setupLifetime + '.' + randomBytes(16).toString('base64url')
  return id + '.' + sign(secret, 'setup', id, pin)
}

export async function checkStaffPhone(tx, secret, pin, setup, phone, now) {
  if (phone) {
    const known = await tx.execute({
      sql: 'SELECT 1 FROM staffPhones WHERE verifier=? AND expires>?',
      args: [sign(secret, 'phone', phone, pin), now],
    })
    if (known.rows.length) return { trusted: true }
  }
  if (typeof setup !== 'string' || !/^\d{13}\.[\w-]{22}\.[\w-]{43}$/.test(setup)) return null
  const [expires, nonce, signature] = setup.split('.')
  const id = expires + '.' + nonce
  const expected = sign(secret, 'setup', id, pin)
  if (Number(expires) <= now || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected)))
    return null

  // Consume the invitation and issue a separate device credential in the
  // login transaction. Two browsers cannot both claim the same invitation.
  const device = randomBytes(32).toString('base64url')
  await tx.execute({ sql: 'DELETE FROM staffPhones WHERE expires<=?', args: [now] })
  const result = await tx.execute({
    sql: 'INSERT OR IGNORE INTO staffPhones (invite,verifier,expires) VALUES (?,?,?)',
    args: [id, sign(secret, 'phone', device, pin), now + phoneSeconds * 1000],
  })
  return result.rowsAffected ? { trusted: true, device } : null
}
