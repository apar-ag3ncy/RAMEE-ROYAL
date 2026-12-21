import { useEffect, useState } from 'react'
import { BellRinging, BellSimple } from './icons'

type Settings = {
  applicationServerKey: Uint8Array<ArrayBuffer>
  registration: ServiceWorkerRegistration
  subscription: PushSubscription | null
  active: boolean
}

function support() {
  const appleMobile =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const installed =
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone
  if (appleMobile && !installed) return 'install'
  if (
    !window.isSecureContext ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('ServiceWorkerRegistration' in window) ||
    !('showNotification' in ServiceWorkerRegistration.prototype)
  )
    return 'unsupported'
  return Notification.permission === 'denied' ? 'blocked' : 'supported'
}

type Command =
  | { action: 'subscribe'; subscription: PushSubscriptionJSON }
  | { action: 'status' | 'unsubscribe'; endpoint: string }

async function request(actor: string, command?: Command) {
  const response = await fetch('/api/push', {
    method: command ? 'POST' : 'GET',
    headers: { 'X-Service-Actor': actor, ...(command && { 'Content-Type': 'application/json' }) },
    body: command && JSON.stringify(command),
    cache: 'no-store',
    credentials: 'same-origin',
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw Error()
  return response.json()
}

async function settings(actor: string): Promise<Settings | null> {
  // Register again if the guide was opened offline. Wait for activation before
  // showing the button so permission can be requested directly from the tap.
  const [config] = await Promise.all([request(actor), navigator.serviceWorker.register('/sw.js')])
  if (!config.enabled || !config.publicKey) return null
  const key = config.publicKey.replace(/-/g, '+').replace(/_/g, '/')
  const applicationServerKey = Uint8Array.from(atob(key), (char) => char.charCodeAt(0))
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.getSubscription()
  const current = { applicationServerKey, registration, subscription, active: false }
  // A device can stay subscribed beyond the guest's sign-in. Check the
  // endpoint as well as this session before showing the on/off state.
  if (subscription && Notification.permission === 'granted' && sameKey(current)) {
    const saved = await request(actor, { action: 'status', endpoint: subscription.endpoint })
    current.active = saved.subscribed === true
  }
  return current
}

function sameKey({ subscription, applicationServerKey }: Settings) {
  const previous = subscription?.options?.applicationServerKey
  if (!previous) return true
  return previous.byteLength === applicationServerKey.byteLength &&
    new Uint8Array(previous).every((byte, i) => byte === applicationServerKey[i])
}

async function enable(actor: string, current: Settings) {
  if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted')
    return null
  const { applicationServerKey } = current
  let subscription = current.subscription
  if (subscription && !sameKey(current)) {
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ??= await current.registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey,
  })
  const saved = await request(actor, { action: 'subscribe', subscription: subscription.toJSON() })
  if (saved.subscribed !== true) throw Error()
  return subscription
}

export default function WeddingAlerts({ actor }: { actor: string }) {
  const [platform, setPlatform] = useState(support)
  const [current, setCurrent] = useState<Settings | null>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [soundCheck, setSoundCheck] = useState<'idle' | 'testing' | 'sent' | 'failed'>('idle')
  const [attempt, retry] = useState(0)

  useEffect(() => {
    if (busy) return
    function refresh() {
      if (!document.hidden) setPlatform(support())
    }
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [busy])

  useEffect(() => {
    if (platform !== 'supported') return
    setCurrent(undefined)
    setError('')
    let cancelled = false
    const failed = () => {
      if (!cancelled) setError('Couldn’t check notifications. Check your connection and try again.')
      cancelled = true
    }
    // serviceWorker.ready can stay pending if the worker fails to activate.
    const timeout = setTimeout(failed, 20000)
    settings(actor)
      .then((value) => {
        if (!cancelled) setCurrent(value)
      })
      .catch(failed)
      .finally(() => clearTimeout(timeout))
    return () => {
      cancelled = true
      clearTimeout(timeout)
    }
  }, [actor, attempt, platform])

  async function toggle() {
    if (!current || busy) return
    setBusy(true)
    setSoundCheck('idle')
    setError('')
    try {
      if (current.active && current.subscription) {
        const { endpoint } = current.subscription
        const saved = await request(actor, { action: 'unsubscribe', endpoint })
        if (saved.subscribed !== false) throw Error()
        await current.subscription.unsubscribe().catch(() => false)
        setCurrent({ ...current, active: false, subscription: null })
      } else {
        const subscription = await enable(actor, current)
        if (subscription) setCurrent({ ...current, active: true, subscription })
        else if (Notification.permission === 'default') setError('Choose Allow to turn on notifications.')
      }
    } catch {
      setError('Couldn’t confirm your settings. Check your connection and retry.')
    } finally {
      setPlatform(support())
      setBusy(false)
    }
  }

  async function testSound() {
    if (!current?.active || busy || soundCheck === 'testing') return
    setSoundCheck('testing')
    try {
      // Use the OS notification channel on this device. No broadcast or media playback.
      const options = {
        body: 'Only this phone received the test alert.',
        icon: '/icon-192.png',
        silent: false,
        tag: 'mj-sound-check',
        renotify: true,
      }
      await current.registration.showNotification('MJ · Sound check', options)
      setSoundCheck('sent')
    } catch {
      setPlatform(support())
      setSoundCheck('failed')
    }
  }

  let message
  if (platform === 'install')
    message = (
      <>
        In Safari, tap <strong>Share</strong> and choose <strong>Add to Home Screen</strong>.
        Open the guide from that icon, sign in and tap <strong>Wedding alerts</strong>.
      </>
    )
  else if (platform === 'unsupported')
    message = 'This browser can’t receive push notifications. Find announcements in Events.'
  else if (platform === 'blocked')
    message = 'Allow notifications for the guest guide in your device or browser settings, then return here.'
  else if (error) message = error
  else if (current === null)
    message = 'Phone alerts are temporarily unavailable. Find announcements in Events.'
  else if (!current) message = 'Checking notifications…'
  else if (current.active && soundCheck === 'sent')
    message = 'Test sent to this phone only. No sound? Check notification volume, Silent mode and Do Not Disturb.'
  else if (current.active && soundCheck === 'failed')
    message = 'Couldn’t show the test alert. Check notification permissions and try again.'
  else if (current.active)
    message = 'Notifications are on, even when the guide is closed. Sound follows your phone’s settings.'
  else message = 'Get announcements from the wedding team even when the guide is closed.'

  return (
    <>
      <div className="message" role="status">
        {current?.active && platform === 'supported' ? (
          <BellRinging size={30} weight="fill" aria-hidden />
        ) : (
          <BellSimple size={30} aria-hidden />
        )}
        <p>{message}</p>
      </div>
      {platform === 'supported' && (
        <div className="row">
          {error || current === null ? (
            <button className="primary" onClick={() => retry((n) => n + 1)}>Retry</button>
          ) : current ? (
            <>
              {current.active && (
                <button className="primary" disabled={busy || soundCheck === 'testing'} onClick={testSound}>
                  {soundCheck === 'testing' ? 'Testing…' : 'Test sound'}
                </button>
              )}
              <button
                className={current.active ? 'soft' : 'primary'}
                disabled={busy || soundCheck === 'testing'}
                onClick={toggle}
              >
                {busy ? 'Saving…' : current.active ? 'Turn off notifications' : 'Turn on notifications'}
              </button>
            </>
          ) : null}
        </div>
      )}
    </>
  )
}
