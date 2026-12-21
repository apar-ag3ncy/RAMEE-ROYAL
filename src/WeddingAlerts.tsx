import { useEffect, useState } from 'react'
import { BellRinging, BellSimple } from './icons'
import { allowNotifications, checkSound, enable, request, settings, support, type Settings } from './phoneAlerts'

type CheckState = 'idle' | 'testing' | 'sent' | 'failed' | 'scheduling' | 'scheduled' | 'unconfirmed'

export default function WeddingAlerts({ actor, onConfigured }: { actor: string; onConfigured: () => void }) {
  const [platform, setPlatform] = useState(support)
  const [current, setCurrent] = useState<Settings | null>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [soundCheck, setSoundCheck] = useState<CheckState>('idle')
  const testing = soundCheck === 'testing' || soundCheck === 'scheduling'
  const [attempt, retry] = useState(0)

  useEffect(() => {
    if (soundCheck !== 'scheduled') return
    // Only reset the UI. The server sends the test even if this page closes.
    const timer = window.setTimeout(() => setSoundCheck('idle'), 20000)
    return () => clearTimeout(timer)
  }, [soundCheck])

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
    if (!current || busy || testing) return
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
        const permission = await allowNotifications(showCheckResult)
        if (permission !== 'granted') {
          if (permission === 'default') setError('Choose Allow to turn on notifications.')
          return
        }
        const subscription = await enable(actor, current)
        if (!subscription) throw Error()
        setCurrent({ ...current, active: true, subscription })
        onConfigured()
      }
    } catch {
      setError('Couldn’t confirm your settings. Check your connection and retry.')
    } finally {
      setPlatform(support())
      setBusy(false)
    }
  }

  function showCheckResult(sent: boolean) {
    if (!sent) setPlatform(support())
    setSoundCheck(sent ? 'sent' : 'failed')
  }

  async function testSound(delayed: boolean) {
    if (!current?.active || !current.subscription || busy || testing || soundCheck === 'scheduled') return
    if (!delayed) {
      setSoundCheck('testing')
      showCheckResult(await checkSound())
      return
    }
    setSoundCheck('scheduling')
    try {
      const result = await request(actor, { action: 'testSound', endpoint: current.subscription.endpoint })
      if (!Number.isSafeInteger(result.scheduledFor)) throw Error()
      setSoundCheck('scheduled')
    } catch {
      setSoundCheck('unconfirmed')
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
    message = 'Allow notifications for MaJaNiLife in your device or browser settings, then return here.'
  else if (error) message = error
  else if (current === null)
    message = 'Phone alerts are temporarily unavailable. Find announcements in Events.'
  else if (!current) message = 'Checking notifications…'
  else if (current.active && soundCheck === 'scheduling')
    message = 'Scheduling a private test for this phone…'
  else if (current.active && soundCheck === 'scheduled')
    message = 'Close MaJaNiLife now. A test alert will go to this phone only in about 15 seconds.'
  else if (current.active && soundCheck === 'unconfirmed')
    message = 'Couldn’t confirm the test. If no alert arrives, check your connection and try again.'
  else if (current.active && soundCheck === 'sent') {
    const hint = /Android/.test(navigator.userAgent)
      ? 'If quiet, hold the notification and choose Alerting in settings. Check notification volume and Do Not Disturb.'
      : /iPhone|iPad|iPod/.test(navigator.userAgent)
        ? 'If quiet, turn off Silent Mode and check Settings → Notifications → MaJaNiLife → Sounds.'
        : 'If quiet, check browser notification sounds, volume and Do Not Disturb.'
    message = 'Test sent to this phone only. ' + hint
  } else if (current.active && soundCheck === 'failed')
    message = 'Couldn’t show the test alert. Check notification permissions and try again.'
  else if (current.active)
    message = 'Alerts are on. Turn off Silent Mode and Focus, then choose a private test now or in 15 seconds with the app closed.'
  else message = 'Get announcements even when the guide is closed. A private test alert will check the sound.'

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
        <>
          <div className="row">
            {error || current === null ? (
              <button className="primary" onClick={() => retry((n) => n + 1)}>Retry</button>
            ) : current?.active ? (
              <>
                <button className="soft" disabled={busy || testing || soundCheck === 'scheduled'} onClick={() => testSound(false)}>
                  {soundCheck === 'testing' ? 'Testing…' : 'Test sound'}
                </button>
                <button className="primary" disabled={busy || testing || soundCheck === 'scheduled'} onClick={() => testSound(true)}>
                  {soundCheck === 'scheduling' ? 'Scheduling…' : soundCheck === 'scheduled' ? 'Scheduled' : 'Test in 15s'}
                </button>
              </>
            ) : current ? (
              <button className="primary" disabled={busy} onClick={toggle}>
                {busy ? 'Saving…' : 'Turn on notifications'}
              </button>
            ) : null}
          </div>
          {!error && current?.active && (
            <button className="text-action" disabled={busy || testing} onClick={toggle}>
              {busy ? 'Saving…' : 'Turn off notifications'}
            </button>
          )}
        </>
      )}
    </>
  )
}
