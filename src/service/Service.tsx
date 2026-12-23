import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ServiceBell, X, Phone, Profile, line } from '../icons'
import { desk } from '../places'
import type { Command, Send, Snapshot } from './model'
import { guestMobile } from './guestPassword.mjs'
import { isRoomNumber } from './room.mjs'
import { useOrderAlerts } from './orderAlerts'
import './service.css'

export function unavailable() {
  return {
    default: () => (
      <div className="rs-empty" role="alert">
        Check your connection and reopen the guide.
        <a href={desk}>
          <Phone size={18} />
          Call reception
        </a>
        <button onClick={() => location.reload()}>Retry</button>
      </div>
    ),
  }
}
const GuestShop = lazy(() => import('./GuestShop').catch(unavailable))
const Admin = lazy(() => import('./Admin').catch(unavailable))

class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

async function request(signal: AbortSignal, tag: string, command?: Command, actor?: string) {
  const upload = command?.action === 'saveProduct' && command.image
  const endpoint = upload ? '/api/service?image=1' : command?.action === 'importGuests'
    ? '/api/service?guests=1' : '/api/service'
  const response = await fetch(endpoint, {
    cache: 'no-store',
    credentials: 'same-origin',
    signal,
    headers: tag ? { 'If-None-Match': tag } : {},
    ...(command && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(actor && { 'X-Service-Actor': actor }) },
      body: JSON.stringify(command),
    }),
  })
  if (response.status === 304 && tag && !command) return null
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new RequestError('Room service is unavailable. Please contact reception.', 503)
  }
  const result = await response.json()
  if (!response.ok) throw new RequestError(result.error || 'Please try again.', response.status)
  return { data: result as Snapshot, etag: response.headers.get('ETag') || '' }
}

// Checkout notes belong to a single guest session. Preserve public drafts
// only until the guest signs in and the storefront takes ownership.
function clearOtherBaskets(keep?: string, keepPublic = false) {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (keepPublic && key === 'royal.basket.public') continue
      if (key.startsWith('royal.basket.') && key !== 'royal.basket.' + keep)
        sessionStorage.removeItem(key)
    }
  } catch {
    // The storefront works in memory when storage is unavailable.
  }
}

export function useService() {
  const disconnected = 'You’re offline. Reconnect to use guest services.'
  const [data, setData] = useState<Snapshot>()
  const orderAlerts = useOrderAlerts(data)
  const { prepare: prepareSound, release: releaseSound } = orderAlerts
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const active = useRef<AbortController | null>(null)
  const writing = useRef(false)
  const revision = useRef('')
  const actor = data?.role === 'admin' ? 'admin' : data?.role === 'guest' ? data.guest.id : ''
  // A stale background refresh must never overwrite a checkout or staff action.
  const sync = useCallback(
    async (command?: Command): Promise<Snapshot | null> => {
      if (writing.current || (!command && active.current)) return null
      if (!command && !navigator.onLine) {
        if (!actor) setError(disconnected)
        setOffline(true)
        return null
      }
      const staffLogin = command?.action === 'login' && 'unified' in command
      if (staffLogin) prepareSound()
      active.current?.abort()
      const controller = new AbortController()
      active.current = controller
      const uploading = command?.action === 'saveProduct' && command.image
      const timeout = setTimeout(() => controller.abort(), uploading || command?.action === 'importGuests' ? 45000 : 15000)
      if (command) {
        revision.current = ''
        writing.current = true
        setBusy(true)
        setError('')
      }
      try {
        const response = await request(controller.signal, revision.current, command, actor)
        if (active.current !== controller) return null
        setOffline(false)
        setError((message) => (message === disconnected ? '' : message))
        if (!response) return null
        const { orderId, ...snapshot } = response.data
        revision.current = !command && snapshot.role ? response.etag : ''
        // Order confirmations belong only to the initiating screen.
        const signedOut = !!actor && snapshot.role === null && !command
        if (!actor || command?.action === 'login' || command?.action === 'logout' || signedOut) {
          clearOtherBaskets(
            snapshot.role === 'guest' ? snapshot.deviceId : undefined,
            !actor && snapshot.role !== 'admin' && command?.action !== 'logout',
          )
        }
        setData(snapshot)
        if (signedOut) setError('Your session ended. Please sign in again.')
        else if (command) setError('')
        return response.data
      } catch (err) {
        if (active.current !== controller) return null
        if (staffLogin) releaseSound()
        const status = err instanceof RequestError ? err.status : 0
        if (status === 401 && actor && command?.action !== 'login') {
          revision.current = ''
          clearOtherBaskets()
          // Refresh the login mode before offering a new sign-in.
          setData(undefined)
        }
        if (command || !actor || status === 401) {
          setError(
            status === 401 && command?.action === 'login'
              ? 'mobile' in command
                ? 'Check your room number and registered mobile number. If your room changed, use the new number.'
                : 'Check your staff access code and try again.'
              : err instanceof RequestError
                ? err.message
                : command?.action === 'order'
                  ? 'Couldn’t confirm your order. Check Orders or retry the same order.'
                  : command?.action === 'request'
                    ? 'Confirmation unavailable. Check My Stay or retry this same request.'
                    : 'Couldn’t connect. Please check your connection and try again.',
          )
        }
        if (!command && actor) setOffline(true)
        return null
      } finally {
        clearTimeout(timeout)
        if (active.current === controller) {
          active.current = null
          writing.current = false
          setBusy(false)
        }
      }
    },
    [actor, prepareSound, releaseSound],
  )

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void sync()
    }
    if (!actor) refresh()
    const timer = setInterval(refresh, actor === 'admin' ? 6000 : actor ? 10000 : 30000)
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
      clearInterval(timer)
      active.current?.abort()
      active.current = null
      writing.current = false
    }
  }, [sync, actor])
  useEffect(() => {
    if (actor !== 'admin' || !navigator.serviceWorker) return
    const receive = ({ data }: MessageEvent) => {
      if (data?.type === 'open-orders') {
        // Use the same route as a cold start. This also switches back to
        // Orders when a staff member is working in another part of the app.
        location.hash = '#admin?order=' + encodeURIComponent(data.orderId ?? 'test')
        void sync()
      } else if (data?.type === 'order-received' && !document.hidden) {
        void sync()
      }
    }
    navigator.serviceWorker.addEventListener('message', receive)
    return () => navigator.serviceWorker.removeEventListener('message', receive)
  }, [actor, sync])

  return { data, busy, error, offline, sync, orderAlerts, dismiss: () => setError('') }
}

export type Session = ReturnType<typeof useService>

const Eye = line(
  'M2 12s3.4-7 10-7 10 7 10 7-3.4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
)
const EyeOff = line(
  'M3 3l18 18M9.5 5.3A10 10 0 0 1 12 5c6.6 0 10 7 10 7s-.9 1.9-2.7 3.7M6 7C3.4 9 2 12 2 12s3.4 7 10 7c1.8 0 3.4-.5 4.8-1.2M10 10a3 3 0 0 0 4 4',
)

function Login({
  busy,
  send,
  dismiss,
}: {
  busy: boolean
  send: Send
  dismiss: () => void
}) {
  const [staff, setStaff] = useState(false)
  const [issue, setIssue] = useState<'room' | 'mobile' | 'code'>()
  const [visible, setVisible] = useState(false)
  const label = staff ? 'Staff code' : 'Mobile number'
  function clearIssue() {
    setIssue(undefined)
    dismiss()
  }
  return (
    <div className="rs-login">
      <form
        key={label}
        onInput={clearIssue}
        onSubmit={e => {
          e.preventDefault()
          if (busy) return
          // Read the native fields so browser autofill works without an input event.
          const fields = new FormData(e.currentTarget)
          const room = String(fields.get('room') ?? '').trim()
          const mobile = guestMobile(String(fields.get('mobile') ?? ''))
          const code = String(fields.get('code') ?? '').trim()
          const invalid = staff ? !code && 'code' : !isRoomNumber(room) ? 'room' : !mobile && 'mobile'
          clearIssue()
          if (invalid) {
            setIssue(invalid)
            e.currentTarget.querySelector<HTMLInputElement>(`input[name="${invalid}"]`)?.focus()
            return
          }
          setVisible(false)
          if (staff) void send({ action: 'login', unified: true, code })
          else void send({ action: 'login', room, mobile })
        }}
      >
        <h3>{staff ? 'Staff sign-in' : 'Guest sign-in'}</h3>
        {!staff && (
          <>
            <p className="rs-login-hint">Use the mobile number registered for your room.</p>
            <label htmlFor="rs-room">Room number <span aria-hidden="true">User ID</span></label>
            <input
              id="rs-room"
              aria-label="Room number"
              name="room"
              autoComplete="username"
              autoCapitalize="characters"
              enterKeyHint="next"
              required
              autoFocus
              readOnly={busy}
              maxLength={32}
              placeholder="e.g. 204"
              aria-invalid={issue === 'room'}
              aria-describedby={issue === 'room' ? 'rs-room-help' : undefined}
            />
            {issue === 'room' && (
              <small id="rs-room-help" role="alert">Enter the room number from your assignment.</small>
            )}
          </>
        )}
        <label htmlFor="rs-code">{label}{!staff && <span aria-hidden="true">Password</span>}</label>
        <div className="rs-code">
          <input
            id="rs-code"
            aria-label={label}
            name={staff ? 'code' : 'mobile'}
            type={visible ? 'text' : 'password'}
            inputMode={staff ? 'text' : 'tel'}
            autoComplete={staff ? 'off' : 'current-password'}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            autoFocus={staff}
            required
            maxLength={staff ? 256 : 32}
            placeholder={staff ? 'Enter staff code' : 'Registered mobile number'}
            readOnly={busy}
            aria-invalid={issue === 'mobile' || issue === 'code'}
            aria-describedby={issue === 'mobile' ? 'rs-mobile-help' : issue === 'code' ? 'rs-code-help' : undefined}
          />
          <button
            type="button"
            disabled={busy}
            aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={21} aria-hidden /> : <Eye size={21} aria-hidden />}
          </button>
        </div>
        {issue === 'mobile' && (
          <small id="rs-mobile-help" role="alert">Enter 10 digits for India or include + and your country code.</small>
        )}
        {issue === 'code' && <small id="rs-code-help" role="alert">Enter your staff code.</small>}
        <button className="rs-action" type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <button
          type="button"
          className="rs-switch-login"
          disabled={busy}
          onClick={() => {
            clearIssue()
            setStaff(!staff)
            setVisible(false)
          }}
        >
          {staff ? 'Guest sign-in' : 'Use staff code'}
        </button>
      </form>
    </div>
  )
}

export default function Service({
  close,
  session,
  mart,
  wrongRoom,
  label,
}: {
  close: () => void
  session: Session
  mart: boolean
  wrongRoom: () => void
  label: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { data, busy, error, offline, sync, dismiss } = session
  const staff = data?.role === 'admin'
  const shopping = mart && data && !staff
  const login = data?.role === null && (
    <Login busy={busy} send={sync} dismiss={dismiss} />
  )
  useLayoutEffect(() => {
    const el = dialog.current!
    if (!staff) return
    el.showModal()
    el.querySelector('h2')?.focus({ preventScroll: true })
    return () => el.close()
  }, [staff])
  const title = staff ? 'Wedding team' : label
  const Symbol = title === 'Sign in' ? Profile : ServiceBell
  return (
    <dialog
      ref={dialog}
      open={staff ? undefined : true}
      className={staff ? 'rs' : mart ? 'rs tab-panel mart' : 'rs tab-panel'}
      aria-labelledby="rs-title"
      onCancel={(e) => {
        if (e.defaultPrevented || e.target !== e.currentTarget) return
        e.preventDefault()
        if (!busy) close()
      }}
    >
      {!shopping && (
        <header className="rs-head">
          <Symbol aria-hidden size={25} />
          <div>
            <h2 tabIndex={-1} id="rs-title">
              {title}
            </h2>
            {data?.demo && <small>Local preview</small>}
          </div>
          {staff && (
            <button disabled={busy} onClick={() => sync({ action: 'logout' })}>
              Sign out
            </button>
          )}
          <button className="round" aria-label="Close" disabled={busy} onClick={close}>
            <X aria-hidden />
          </button>
        </header>
      )}
      {error && (
        <div className="rs-alert" role="alert">
          <span>{error}</span>
          {data ? (
            <button aria-label="Dismiss message" onClick={dismiss}>
              <X size={16} aria-hidden />
            </button>
          ) : (
            <button
              onClick={() => {
                dismiss()
                void sync()
              }}
            >
              Retry
            </button>
          )}
        </div>
      )}
      {offline && data?.role && (
        <div className="rs-alert" role="status">
          Updates paused. Reconnecting…<button onClick={() => sync()}>Retry</button>
        </div>
      )}
      {!data && (
        <div className="rs-empty">
          {error ? (
            <a href={desk}>
              <Phone />
              Call reception
            </a>
          ) : (
            <span role="status">Opening your guide…</span>
          )}
        </div>
      )}
      {!mart && login}
      {shopping && (
        <Suspense fallback={<div className="rs-empty">Opening MJ Mart…</div>}>
          <GuestShop
            close={close}
            data={data.role === 'guest' ? data : undefined}
            login={login}
            dismiss={dismiss}
            busy={busy}
            send={sync}
            refresh={() => sync()}
            wrongRoom={wrongRoom}
          />
        </Suspense>
      )}
      {staff && (
        <Suspense
          fallback={
            <div className="rs-empty" role="status">
              Opening service desk…
            </div>
          }
        >
          <Admin data={data} busy={busy} send={sync} alerts={session.orderAlerts} />
        </Suspense>
      )}
    </dialog>
  )
}
