import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ServiceBell, X, Phone, Profile, line } from '../icons'
import { desk } from '../places'
import type { Command, Send, Snapshot } from './model'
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
  const response = await fetch(upload ? '/api/service?image=1' : '/api/service', {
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
      active.current?.abort()
      const controller = new AbortController()
      active.current = controller
      const uploading = command?.action === 'saveProduct' && command.image
      const timeout = setTimeout(() => controller.abort(), uploading ? 45000 : 15000)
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
        // A name prompt does not replace the current session.
        if (response.data.needsGuestName) return response.data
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
        if (signedOut)
          setError('Your session ended. Sign in again with your current room or staff details.')
        else if (command) setError('')
        return response.data
      } catch (err) {
        if (active.current !== controller) return null
        const status = err instanceof RequestError ? err.status : 0
        if (status === 401 && actor && command?.action !== 'login') {
          revision.current = ''
          clearOtherBaskets()
          setData({ role: null })
        }
        if (command || !actor || status === 401) {
          setError(
            status === 401 && command?.action === 'login'
              ? command.name
                ? 'Check your room number and enter your full name as registered.'
                : 'Check your room number or access code and try again.'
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
    [actor],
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
  return { data, busy, error, offline, sync, dismiss: () => setError('') }
}

export type Session = ReturnType<typeof useService>

const Eye = line(
  'M2 12s3.4-7 10-7 10 7 10 7-3.4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
)
const EyeOff = line(
  'M3 3l18 18M9.5 5.3A10 10 0 0 1 12 5c6.6 0 10 7 10 7s-.9 1.9-2.7 3.7M6 7C3.4 9 2 12 2 12s3.4 7 10 7c1.8 0 3.4-.5 4.8-1.2M10 10a3 3 0 0 0 4 4',
)

function Login({
  data,
  busy,
  send,
  dismiss,
}: {
  data: Snapshot
  busy: boolean
  send: Send
  dismiss: () => void
}) {
  const [code, setCode] = useState('')
  const [visible, setVisible] = useState(false)
  const [shared, setShared] = useState(false)
  const [name, setName] = useState('')
  const hospitality = data.settings?.contacts?.hospitality
  const phone = hospitality || data.settings?.contacts?.reception
  const ready = code.trim() && (!shared || name.trim())
  async function signIn() {
    setVisible(false)
    const result = await send({
      action: 'login',
      unified: true,
      code: code.trim(),
      name: shared ? name.trim() : undefined,
    })
    if (result?.needsGuestName) setShared(true)
  }
  return (
    <div className="rs-login">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (ready && !busy) void signIn()
        }}
      >
        <h3>Welcome</h3>
        <p id="code-hint" aria-live="polite">
          {shared
            ? 'This room is shared. Enter your name as registered at check-in.'
            : 'Use your assigned room number or your staff access code.'}
        </p>
        <label htmlFor="rs-code">Room number or access code</label>
        <div className="rs-code">
          <input
            id="rs-code"
            aria-describedby="code-hint"
            type={visible ? 'text' : 'password'}
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint={shared ? 'next' : 'go'}
            autoFocus
            required
            maxLength={256}
            value={code}
            readOnly={busy}
            onChange={(e) => {
              dismiss()
              setCode(e.target.value)
              setShared(false)
              setName('')
            }}
          />
          <button
            type="button"
            disabled={busy}
            aria-label={visible ? 'Hide code' : 'Show code'}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={21} aria-hidden /> : <Eye size={21} aria-hidden />}
          </button>
        </div>
        {shared && (
          <>
            <label htmlFor="rs-name">Guest name</label>
            <input
              id="rs-name"
              aria-describedby="code-hint"
              autoComplete="name"
              autoCapitalize="words"
              autoCorrect="off"
              enterKeyHint="go"
              autoFocus
              required
              maxLength={70}
              placeholder="Full name"
              value={name}
              readOnly={busy}
              onChange={(e) => {
                dismiss()
                setName(e.target.value)
              }}
            />
          </>
        )}
        <button className="rs-action" type="submit" disabled={busy || !ready}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <a className="guest-phone" href={phone ? 'tel:' + phone : desk}>
          <Phone size={16} aria-hidden />
          {hospitality ? 'Call hospitality' : 'Call reception'}
        </a>
      </form>
    </div>
  )
}

export default function Service({
  close,
  session,
  mart,
  directory,
  wrongRoom,
  label,
}: {
  close: () => void
  session: Session
  mart: boolean
  directory: () => void
  wrongRoom: () => void
  label: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { data, busy, error, offline, sync, dismiss } = session
  const staff = data?.role === 'admin'
  const shopping = mart && data && !staff
  const login = data?.role === null && (
    <Login data={data} busy={busy} send={sync} dismiss={dismiss} />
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
            directory={directory}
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
          <Admin data={data} busy={busy} send={sync} />
        </Suspense>
      )}
    </dialog>
  )
}
