import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ServiceBell, X, Phone } from '../icons'
import { desk } from '../places'
import type { Command, Send, Snapshot } from './model'
import { clearStaffSetup, staffSetup } from './phone'
import './service.css'

function unavailable() {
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

export function useService(staff: boolean) {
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
        // A shared-room prompt or an SMS challenge hasn't changed the signed-in account.
        if (response.data.needsGuestName || response.data.otpSent) return response.data
        const { issuedCode, orderId, demoOtp, otpSent, ...snapshot } = response.data
        revision.current = !command && snapshot.role ? response.etag : ''
        // One-time codes and placement confirmations belong only to the initiating screen.
        setData(snapshot)
        if (command) setError('')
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

function Login({
  data,
  busy,
  send,
  mart,
}: {
  data: Snapshot
  busy: boolean
  send: Send
  mart?: boolean
}) {
  const [code, setCode] = useState('')
  const demo = data.demoCodes
  const staff = location.hash === '#admin'
  const [step, setStep] = useState<'room' | 'mobile' | 'verify' | 'code'>(
    mart && !staff ? 'room' : !staff && data.smsAvailable ? 'mobile' : 'code',
  )
  const [room, setRoom] = useState('')
  const [shared, setShared] = useState(false)
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [sample, setSample] = useState('')
  const [resendAfter, setResendAfter] = useState(0)
  useEffect(() => {
    if (resendAfter <= 0) return
    const timer = window.setTimeout(() => setResendAfter((t) => t - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendAfter])
  const hospitality = data.settings?.contacts?.hospitality
  function switchMethod(method: 'room' | 'mobile' | 'code') {
    setCode('')
    setStep(method)
  }
  async function enterRoom() {
    const result = await send({
      action: 'login',
      roomLogin: true,
      code: room.trim(),
      name: shared ? name.trim() : undefined,
    })
    if (result?.needsGuestName) setShared(true)
  }
  async function requestCode() {
    const result = await send({ action: 'requestOtp', mobile: mobile.trim() })
    if (result?.otpSent) {
      setCode('')
      setSample(result.demoOtp || '')
      setResendAfter(30)
      setStep('verify')
    }
  }
  const login = async (value: string) => {
    const result = await send({ action: 'login', code: value.trim(), setup: staffSetup(), staff })
    if (result?.role === 'admin') clearStaffSetup()
  }
  return (
    <div className="rs-login">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (step === 'room') void enterRoom()
          else if (step === 'mobile') void requestCode()
          else if (step === 'verify')
            void send({ action: 'verifyOtp', mobile: mobile.trim(), code })
          else if (code.trim()) void login(code)
        }}
      >
        <h3>
          {staff ? 'Staff sign in' : step === 'verify' ? 'Check your phone' : 'Guest sign in'}
        </h3>
        {!staff && data.role === 'guest' && data.roomOnly && (
          <p>Room access covers MJ Mart. Sign in privately for your guest guide.</p>
        )}
        {step === 'room' ? (
          <>
            <p aria-live="polite">
              {shared
                ? 'This room is shared. Enter your name as registered at check-in.'
                : 'Your room number is your MJ Mart code.'}
            </p>
            <label htmlFor="rs-room">Room number</label>
            <input
              id="rs-room"
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              enterKeyHint="go"
              required
              maxLength={32}
              placeholder="e.g. 204 or A-204"
              value={room}
              readOnly={busy}
              onChange={(e) => {
                setRoom(e.target.value)
                setShared(false)
                setName('')
              }}
            />
            {shared && (
              <>
                <label htmlFor="rs-name">Guest name</label>
                <input
                  id="rs-name"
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
                  onChange={(e) => setName(e.target.value)}
                />
              </>
            )}
            <button className="rs-action" disabled={busy || !room.trim() || (shared && !name.trim())}>
              {busy ? 'Checking…' : 'Sign in'}
            </button>
          </>
        ) : step === 'mobile' ? (
          <>
            <p>
              {mart
                ? 'Use your registered mobile number to confirm your room for delivery.'
                : 'Use the mobile number on your invitation to open your private guest guide.'}
            </p>
            <label htmlFor="rs-mobile">Registered mobile</label>
            <input
              id="rs-mobile"
              type="tel"
              autoComplete="tel"
              required
              maxLength={24}
              placeholder="+91"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
            />
            <button className="rs-action" disabled={busy || !mobile.trim()}>
              {busy ? 'Sending…' : 'Send code'}
            </button>
          </>
        ) : step === 'verify' ? (
          <>
            <p>Enter the six digits for {mobile}.</p>
            <label htmlFor="rs-otp">One-time code</label>
            <input
              key="otp"
              id="rs-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
            <button className="rs-action" disabled={busy || code.length !== 6}>
              Verify & continue
            </button>
            {sample && (
              <p className="demo-otp">
                Local test code <b>{sample}</b>
              </p>
            )}
            <button type="button" disabled={busy || resendAfter > 0} onClick={requestCode}>
              {resendAfter ? `Resend in ${resendAfter}s` : 'Resend code'}
            </button>
          </>
        ) : (
          <>
            <p>
              {staffSetup()
                ? 'Enter your short code to pair this browser for 90 days.'
                : staff
                  ? 'Use your full staff code or open a private setup link to pair this phone.'
                  : 'Use the private code from hospitality.'}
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
          </>
        )}
        {!staff && (
          <>
            {mart && step !== 'room' && (
              <button type="button" disabled={busy} onClick={() => switchMethod('room')}>
                Use room number
              </button>
            )}
            {step !== 'code' && (mart || data.smsAvailable) && (
              <button type="button" disabled={busy} onClick={() => switchMethod('code')}>
                Use a private guest code
              </button>
            )}
            {data.smsAvailable && step !== 'mobile' && (
              <button type="button" disabled={busy} onClick={() => switchMethod('mobile')}>
                {step === 'verify' ? 'Change mobile number' : 'Use mobile number'}
              </button>
            )}
            <a className="guest-phone" href={hospitality ? 'tel:' + hospitality : desk}>
              <Phone size={16} />
              {hospitality ? 'Call hospitality' : 'Hospitality via reception'}
            </a>
          </>
        )}
        {staff && data.role === 'guest' && (
          <p>Signing in will replace the guest session in this browser.</p>
        )}
      </form>
      {demo && (
        <aside className="rs-example">
          <strong>Local preview</strong>
          <p>Sample guests and orders only</p>
          {!staff && step === 'mobile' && data.demoMobile && (
            <button type="button" onClick={() => setMobile(data.demoMobile!)}>
              Use {data.demoMobile}
            </button>
          )}
          <div>
            {!staff && (
              <button disabled={busy} onClick={() => login(demo.guest)}>
                Try as guest
              </button>
            )}
            {staff && (
              <button disabled={busy} onClick={() => login(demo.staff)}>
                Try as staff
              </button>
            )}
          </div>
        </aside>
      )}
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
  const staff = location.hash === '#admin'
  const { data, busy, error, offline, sync, dismiss } = session
  const shopping = mart && data && data.role !== 'admin'
  const showLogin =
    !mart && (data?.role === null || (data?.role === 'guest' && (staff || data.roomOnly)))
  useLayoutEffect(() => {
    const el = dialog.current!
    if (!staff) return
    el.showModal()
    el.querySelector('h2')?.focus({ preventScroll: true })
    return () => el.close()
  }, [staff])
  const title = staff || data?.role === 'admin' ? 'Wedding team' : label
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
      {showLogin && <Login data={data} busy={busy} send={sync} />}
      {shopping && (
        <Suspense fallback={<div className="rs-empty">Opening MJ Mart…</div>}>
          <GuestShop
            close={close}
            data={data.role === 'guest' ? data : undefined}
            login={data.role === null && <Login data={data} busy={busy} send={sync} mart />}
            dismiss={dismiss}
            busy={busy}
            send={sync}
            refresh={() => sync()}
            directory={directory}
            wrongRoom={wrongRoom}
          />
        </Suspense>
      )}
      {!staff && data?.role === 'admin' && (
        <div className="rs-empty">
          You’re signed in as staff. Sign out to use a guest account.
          <a className="guest-phone" href="#admin">
            Open team desk
          </a>
        </div>
      )}
      {staff && data?.role === 'admin' && (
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
