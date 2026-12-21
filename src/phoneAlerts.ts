export type Settings = {
  applicationServerKey: Uint8Array<ArrayBuffer>
  registration: ServiceWorkerRegistration
  subscription: PushSubscription | null
  active: boolean
}

export function support() {
  const appleMobile =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 && !/Android/.test(navigator.userAgent))
  const installed =
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone
  if (appleMobile && !installed) return 'install'
  if (
    !window.isSecureContext ||
    !('Notification' in window) ||
    typeof Notification.requestPermission !== 'function' ||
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
  | { action: 'status' | 'unsubscribe' | 'testSound'; endpoint: string }

export async function request(actor: string, command?: Command) {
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

// A failed activation can leave serviceWorker.ready pending indefinitely.
async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: number | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(Error('Notification setup timed out')), ms)
  })
  try {
    return await Promise.race([work, timeout])
  } finally {
    clearTimeout(timer)
  }
}

// Local to the device. Replacing the last check should still request the
// system tone. A successful call says nothing about volume or Silent mode.
export async function checkSound() {
  try {
    if (Notification.permission !== 'granted') return false
    const registration = await withTimeout(navigator.serviceWorker.ready, 5000)
    const options = {
      body: 'This test alert is just for this device.',
      icon: '/icon-192.png',
      silent: false,
      tag: 'mj-sound-check',
      renotify: true,
    }
    await registration.showNotification('Sound check', options)
    return true
  } catch {
    return false
  }
}

// Only call from an explicit opt-in. Start the check immediately, without
// waiting for GPS, a guest session or the remote push subscription.
export async function allowNotifications(onCheck?: (sent: boolean) => void) {
  const permission = Notification.permission === 'default'
    ? await Notification.requestPermission()
    : Notification.permission
  if (permission === 'granted') void checkSound().then(onCheck)
  return permission
}

export function settings(actor: string): Promise<Settings | null> {
  return withTimeout(loadSettings(actor), 20000)
}

async function loadSettings(actor: string): Promise<Settings | null> {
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

export async function enable(actor: string, current: Settings) {
  // Completing a room sign-in must never trigger a second prompt or tone.
  if (Notification.permission !== 'granted') return null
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
