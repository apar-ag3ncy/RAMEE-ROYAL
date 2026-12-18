import { createHash, randomBytes } from 'node:crypto'
import { ServiceError } from './validation.mjs'
import { requestOtp, verifyOtp } from './otp.mjs'
import { RoomService } from './room-service.mjs'
import { phoneSeconds } from './staff-phone.mjs'

const MAX_BODY = 16 * 1024
const localClient = /^(::ffff:)?127\.0\.0\.1$|^::1$/
const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/

function send(res, code, data) {
  res.statusCode = code
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (code === 304) return res.end()
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}

export function unavailable(res) {
  send(res, 503, { error: 'Room service is unavailable. Please contact reception.' })
}

// Vite passes through the Node request stream. Vercel can also supply a parsed body.
async function jsonBody(req) {
  if (Number(req.headers['content-length']) > MAX_BODY)
    throw new ServiceError(413, 'Request too large.')
  let body
  try {
    body = req.body
    if (body === undefined) {
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > MAX_BODY) throw new ServiceError(413, 'Request too large.')
        chunks.push(chunk)
      }
      body = Buffer.concat(chunks)
    }
    if (Buffer.isBuffer(body) || typeof body === 'string') body = JSON.parse(body.toString())
    if (
      body &&
      typeof body === 'object' &&
      !Array.isArray(body) &&
      Buffer.byteLength(JSON.stringify(body)) <= MAX_BODY
    )
      return body
  } catch (e) {
    if (e instanceof ServiceError) throw e
  }
  throw new ServiceError(400, 'Invalid request.')
}

export function createService({ db, adminSecret, demo, teamSecrets, otpProvider }) {
  const store = new RoomService(db, adminSecret, demo, teamSecrets, otpProvider)
  const cookie = demo ? 'royal_demo' : '__Host-royal_service'
  const phoneCookie = '__Host-royal_phone'
  const setCookie = (res, value, seconds, device) => {
    const flags = 'Path=/; HttpOnly; SameSite=Strict' + (demo ? '' : '; Secure')
    const session = `${cookie}=${value}; Max-Age=${seconds}; ${flags}`
    res.setHeader(
      'Set-Cookie',
      device ? [session, `${phoneCookie}=${device}; Max-Age=${phoneSeconds}; ${flags}`] : session,
    )
  }

  return async function handle(req, res) {
    try {
      const { host, origin } = req.headers
      if (demo && (!localHost.test(host) || !localClient.test(req.socket.remoteAddress)))
        return send(res, 403, { error: 'Preview is only available on localhost.' })
      const catalog = new URL(req.url || '/', 'https://localhost').searchParams.get('catalog') === '1'
      if (req.method !== 'GET' && (catalog || req.method !== 'POST')) {
        res.setHeader('Allow', catalog ? 'GET' : 'GET, POST')
        return send(res, 405, { error: 'Method not allowed.' })
      }
      if (catalog) return send(res, 200, await store.publicCatalog())
      if (req.method === 'POST') {
        // The production endpoint is HTTPS only, even behind a TLS-terminating proxy.
        const protocol = demo && !req.socket.encrypted ? 'http' : 'https'
        if (!host || origin !== `${protocol}://${host}`)
          return send(res, 403, { error: 'Invalid origin.' })
        if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
          return send(res, 415, { error: 'JSON required.' })
      }
      const cookies = (req.headers.cookie || '').split(';').map((pair) => pair.trim())
      const readCookie = (name) => {
        const value = cookies.find((pair) => pair.startsWith(name + '='))?.slice(name.length + 1)
        return /^[a-zA-Z0-9_-]{43}$/.test(value || '') ? value : ''
      }
      const token = readCookie(cookie)
      const data = req.method === 'POST' ? await jsonBody(req) : null
      let result
      if (['login', 'requestOtp', 'verifyOtp'].includes(data?.action)) {
        const ip = demo
          ? req.socket.remoteAddress
          : req.headers['x-vercel-forwarded-for'] || req.socket.remoteAddress
        const key = createHash('sha256').update(String(ip).split(',')[0].trim()).digest('hex')
        if (data.action === 'requestOtp') return send(res, 200, await requestOtp(store, data, key))
        const newToken = randomBytes(32).toString('base64url')
        const login =
          data.action === 'verifyOtp'
            ? await verifyOtp(store, data, key, newToken, token)
            : await store.login(data, key, newToken, token, readCookie(phoneCookie))
        if (login.needsGuestName) return send(res, 200, { role: null, needsGuestName: true })
        setCookie(res, newToken, login.seconds, login.device)
        result = (await store.snapshot(newToken)).body
      } else if (data) {
        const extra = await store.write(token, data, req.headers['x-service-actor'])
        if (data.action === 'logout') {
          setCookie(res, '', 0)
          result = await store.anonymous()
        } else result = { ...(await store.snapshot(token)).body, ...extra }
      } else {
        const { etag, body } = await store.snapshot(token, req.headers['if-none-match'])
        if (etag) res.setHeader('ETag', etag)
        if (!body) return send(res, 304)
        result = body
      }
      send(res, 200, result)
    } catch (error) {
      if (error instanceof ServiceError) return send(res, error.status, { error: error.message })
      // Database errors can contain SQL, personal data or connection strings.
      console.error('Room service unavailable', error.code || error.name)
      unavailable(res)
    }
  }
}
