import { useEffect, useState } from 'react'
import { BellRinging, BellSimple } from './icons'
import { enable, request, settings, support, type Settings } from './phoneAlerts'

export default function WeddingAlerts({ actor, onConfigured }: { actor: string; onConfigured: () => void }) {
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
    settings(actor)
      .then((value) => {
        if (!cancelled) setCurrent(value)
      })
      .catch(() => {
        if (!cancelled) setError('Couldn’t check notifications. Check your connection and try again.')
      })
    return () => {
      cancelled = true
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
        onConfigured()
      } else {
        const subscription = await enable(actor, current)
        if (subscription) {
          setCurrent({ ...current, active: true, subscription })
          onConfigured()
        } else if (Notification.permission === 'default') setError('Choose Allow to turn on notifications.')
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
