import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ServiceBell, X, Phone } from '../icons'
import { desk } from '../places'
import type { Command, Send, Snapshot } from './model'
import GuestShop from './GuestShop'
import { clearStaffSetup, staffSetup } from './phone'
import './service.css'

const Admin = lazy(() => import('./Admin'))

class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

async function request(signal: AbortSignal, tag: string, command?: Command, actor?: string) {
  const response = await fetch('/api/service', {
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

function useService(staff: boolean) {
  const [data, setData] = useState<Snapshot>()
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const active = useRef<AbortController | null>(null)
  const writing = useRef(false)
  const revision = useRef('')
  const actor =
    data?.role === 'admin' ? 'admin' : !staff && data?.role === 'guest' ? data.guest.id : ''
  // A stale background refresh must never overwrite a checkout or staff action.
  const sync = useCallback(
    async (command?: Command): Promise<Snapshot | null> => {
      if (writing.current || (!command && active.current)) return null
      active.current?.abort()
      const controller = new AbortController()
      active.current = controller
      const timeout = setTimeout(() => controller.abort(), 15000)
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
        if (!response) return null
        const { issuedCode, orderId, ...snapshot } = response.data
        revision.current = !command && snapshot.role ? response.etag : ''
        // One-time codes and placement confirmations belong only to the initiating screen.
        setData(snapshot)
        if (command || !actor) setError('')
        return response.data
      } catch (err) {
        if (active.current !== controller) return null
        const status = err instanceof RequestError ? err.status : 0
        if (status === 401 && actor && command?.action !== 'login') {
          revision.current = ''
          setData({ role: null })
        }
        if (command || !actor || status === 401) {
          setError(
            status === 401 && command?.action === 'login' && command.staff
              ? command.setup
                ? 'Check your short code. If you used this link in another browser, sign in there or use your full staff code.'
                : 'For a short code, open your private setup link in this browser first. You can also enter your full staff code.'
              : err instanceof RequestError
                ? err.message
                : command?.action === 'order'
                  ? 'Couldn’t confirm your order. Check Orders or retry the same order.'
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
    const timer = actor ? setInterval(refresh, actor === 'admin' ? 6000 : 10000) : undefined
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

function Login({ data, busy, send }: { data: Snapshot; busy: boolean; send: Send }) {
  const [code, setCode] = useState('')
  const demo = data.demoCodes
  const staff = location.hash === '#admin'
  const login = async (value: string) => {
    const result = await send({ action: 'login', code: value.trim(), setup: staffSetup(), staff })
    if (result?.role === 'admin') clearStaffSetup()
  }
  return (
    <div className="rs-login">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (code.trim()) void login(code)
        }}
      >
        <img width="54" height="68" src="/wedding/mj.svg" alt="Mahima and Jay" />
        <h3>{staff ? 'Staff sign in' : 'Welcome to your stay'}</h3>
        <p>
          {staffSetup()
            ? 'Enter your short code to pair this browser for 90 days.'
            : staff
              ? 'First time here? Open your private setup link to use a short code. Your full staff code works on any browser.'
              : 'Enter your private code for room service, order updates and the guest directory.'}
        </p>
        <label htmlFor="rs-code">Access code</label>
        <input
          id="rs-code"
          placeholder="Enter your code"
          type="password"
          autoCapitalize="none"
          autoComplete="current-password"
          autoCorrect="off"
          required
          maxLength={256}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <button className="rs-action" disabled={!code.trim() || busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        {staff && data.role === 'guest' && (
          <p>Signing in will replace the guest session in this browser.</p>
        )}
        {!staff && <p>Need a code? Ask your wedding host.</p>}
      </form>
      {demo && (
        <aside className="rs-example">
          <strong>Local preview</strong>
          <p>Sample guests and orders only</p>
          <div>
            {!staff && (
              <button disabled={busy} onClick={() => login(demo.guest)}>
                Try as guest
              </button>
            )}
            <button disabled={busy} onClick={() => login(demo.staff)}>
              Try as staff
            </button>
          </div>
        </aside>
      )}
    </div>
  )
}

export default function Service({
  close,
  destination,
}: {
  close: () => void
  destination?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const staff = location.hash === '#admin'
  const { data, busy, error, offline, sync, dismiss } = useService(staff)
  const showLogin = data?.role === null || (staff && data?.role === 'guest')
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    el.querySelector('h2')?.focus({ preventScroll: true })
    return () => el.close()
  }, [])
  const shopping = !staff && data?.role === 'guest'
  const title = staff || data?.role === 'admin' ? 'Service desk' : 'Room service'
  return (
    <dialog
      ref={dialog}
      className="rs"
      aria-labelledby="rs-title"
      onCancel={(e) => {
        if (e.defaultPrevented || e.target !== e.currentTarget) return
        e.preventDefault()
        if (!busy) close()
      }}
    >
      {!shopping && (
        <header className="rs-head">
          <ServiceBell aria-hidden size={25} />
          <div>
            <h2 tabIndex={-1} id="rs-title">
              {title}
            </h2>
            {data?.role && data.demo && <small>Local preview</small>}
          </div>
          {data?.role && !showLogin && (
            <button disabled={busy} onClick={() => sync({ action: 'logout' })}>
              Sign out
            </button>
          )}
          <button className="round" aria-label="Close room service" disabled={busy} onClick={close}>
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
            <span role="status">Opening room service…</span>
          )}
        </div>
      )}
      {showLogin && <Login data={data} busy={busy} send={sync} />}
      {!staff && data?.role === 'guest' && (
        <GuestShop
          close={close}
          key={data.guest.id}
          data={data}
          busy={busy}
          send={sync}
          refresh={() => sync()}
          destination={destination}
        />
      )}
      {data?.role === 'admin' && (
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
