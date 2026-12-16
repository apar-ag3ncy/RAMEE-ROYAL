import { useEffect, useMemo, useRef, useState } from 'react'

export interface ResortEvent {
  id: string
  title: string
  description: string
  placeId: string
  venue: string
  start: number
  end: number
  sample: boolean
}

interface Entry extends Omit<ResortEvent, 'start' | 'end' | 'sample'> {
  date?: string
  time: string
  minutes: number
}

interface Schedule {
  sample: boolean
  events: Entry[]
}

const minute = 60_000
const day = 1440 * minute
const lead = 10 * minute
const localDate = (time: number) => new Date(time + 330 * minute).toISOString().slice(0, 10)

// Udaipur uses UTC+05:30 all year. Never interpret a guest's phone timezone as IST.
export function occurrences(feed: Schedule, now: number): ResortEvent[] {
  if (typeof feed.sample !== 'boolean' || !Array.isArray(feed.events)) throw Error('Bad schedule')
  const result: ResortEvent[] = []
  const ids = new Set<string>()
  const daily = [localDate(now - day), localDate(now), localDate(now + day)]
  for (const e of feed.events) {
    if (
      ![e.id, e.title, e.placeId, e.venue, e.description].every(
        (s) => typeof s === 'string' && s.trim(),
      ) ||
      !/^[a-z0-9_-]+$/i.test(e.id) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time) ||
      !Number.isInteger(e.minutes) ||
      e.minutes <= 0 ||
      e.minutes > 1440
    )
      throw Error('Bad event')
    for (const date of e.date === undefined ? daily : [e.date]) {
      const start = Date.parse(`${date}T${e.time}:00+05:30`)
      const id = `${feed.sample ? 'sample' : 'live'}-${e.id}-${date}`
      if (!Number.isFinite(start) || localDate(start) !== date || ids.has(id))
        throw Error('Bad event date or duplicate ID')
      ids.add(id)
      const end = start + e.minutes * minute
      if (end > now) result.push({ ...e, id, start, end, sample: feed.sample })
    }
  }
  return result.sort((a, b) => a.start - b.start)
}

const dateStamp = (time: number) =>
  new Date(time)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
const escapeText = (s: string) => s.replace(/[\\,;]/g, '\\$&').replace(/\r\n?|\n/g, '\\n')
const titleFor = (event: ResortEvent) => (event.sample ? '[Sample] ' : '') + event.title

// RFC 5545 folds lines at 75 octets, without splitting a UTF-8 code point.
function fold(line: string) {
  const encoder = new TextEncoder()
  let text = '',
    bytes = 0
  for (const char of line) {
    const size = encoder.encode(char).length
    if (bytes + size > 75) {
      text += '\r\n '
      bytes = 1
    }
    text += char
    bytes += size
  }
  return text
}

export function calendarText(event: ResortEvent) {
  const title = escapeText(titleFor(event))
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ramee Royal//Guest Guide//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@ramee-royal.local`,
    `DTSTAMP:${dateStamp(Date.now())}`,
    `DTSTART:${dateStamp(event.start)}`,
    `DTEND:${dateStamp(event.end)}`,
    `SUMMARY:${title}`,
    `DESCRIPTION:${escapeText(event.description)}`,
    `LOCATION:${escapeText(event.venue + ', Ramee Royal Resort & Spa, Udaipur')}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT10M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${title}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n')
}

export function downloadCalendar(event: ResortEvent) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([calendarText(event)], { type: 'text/calendar;charset=utf-8' }),
  )
  link.download = `${event.id}.ics`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
}

// Each selected ID stores zero until delivered, then the start time it was sent for.
type Selections = Record<string, number>
const key = 'ramee.reminders.v1'
function readSelections(): Selections {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}')
    return Object.fromEntries(
      Object.entries(saved).filter(([, value]) => typeof value === 'number'),
    ) as Selections
  } catch {
    return {}
  }
}

function permission() {
  return typeof window !== 'undefined' &&
    window.isSecureContext &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'ServiceWorkerRegistration' in window &&
    'showNotification' in ServiceWorkerRegistration.prototype
    ? Notification.permission
    : 'unsupported'
}

async function notify(event: ResortEvent, body: string) {
  if (permission() !== 'granted') return
  try {
    const registration = await navigator.serviceWorker.ready
    if (Date.now() < event.start) {
      await registration.showNotification(titleFor(event), {
        body,
        tag: event.id,
        icon: '/icon-192.png',
      })
    }
  } catch {
    /* In-app alert already delivered. */
  }
}

export function useEvents(onAlert: (message: string) => void) {
  const [feed, setFeed] = useState<Schedule>()
  const [error, setError] = useState(false)
  const [now, setNow] = useState(Date.now)
  const [selected, setSelected] = useState(readSelections)
  const [notificationStatus, setStatus] = useState(permission)
  const alert = useRef(onAlert)
  useEffect(() => {
    alert.current = onAlert
  }, [onAlert])

  useEffect(() => {
    let request: AbortController | undefined
    async function refresh() {
      request?.abort()
      const controller = new AbortController()
      request = controller
      const timeout = window.setTimeout(() => controller.abort(), 12_000)
      try {
        const response = await fetch('/events.json', {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!response.ok) throw Error()
        const schedule = await response.json()
        occurrences(schedule, Date.now()) // Validate before replacing the last good feed.
        if (controller === request) {
          setFeed(schedule)
          setError(false)
        }
      } catch {
        if (controller === request) setError(true)
      } finally {
        clearTimeout(timeout)
        if (controller === request) setNow(Date.now())
      }
    }
    function resume() {
      if (!document.hidden) {
        setStatus(permission())
        setNow(Date.now())
        void refresh()
      }
    }
    function sync(e: StorageEvent) {
      if (e.key === key || e.key === null) setSelected(readSelections())
    }
    function open(e: MessageEvent) {
      if (e.data?.type === 'open-events') window.dispatchEvent(new Event('open-events'))
    }
    let worker: ServiceWorkerContainer | undefined
    try {
      if (permission() !== 'unsupported') {
        worker = navigator.serviceWorker
        worker.addEventListener('message', open)
        worker.register('/sw.js').catch(() => setStatus('unsupported'))
      }
    } catch {
      setStatus('unsupported')
    }
    void refresh()
    const interval = window.setInterval(refresh, minute)
    window.addEventListener('storage', sync)
    window.addEventListener('online', resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      request?.abort()
      request = undefined
      clearInterval(interval)
      window.removeEventListener('storage', sync)
      window.removeEventListener('online', resume)
      document.removeEventListener('visibilitychange', resume)
      worker?.removeEventListener('message', open)
    }
  }, [])

  const events = useMemo(() => (feed ? occurrences(feed, now) : []), [feed, now])
  function save(next: Selections) {
    setSelected(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      /* session only */
    }
  }

  useEffect(() => {
    if (!feed) return
    const time = Date.now()
    let wakeAt = time + minute
    const next = { ...selected }
    for (const id of Object.keys(next)) {
      if (!events.some((event) => event.id === id)) delete next[id]
    }
    for (const event of events) {
      if (event.end > time) wakeAt = Math.min(wakeAt, event.end)
      if (event.start <= time) continue
      wakeAt = Math.min(wakeAt, event.start)
      if (!(event.id in next) || next[event.id] === event.start) continue
      if (event.start - lead > time) {
        wakeAt = Math.min(wakeAt, event.start - lead)
        continue
      }
      next[event.id] = event.start
      const remaining = Math.ceil((event.start - time) / minute)
      const body = `${event.venue} · Starts in ${remaining} min`
      alert.current(`${titleFor(event)} · ${body}`)
      void notify(event, body)
    }
    if (JSON.stringify(next) !== JSON.stringify(selected)) save(next)
    const timer = window.setTimeout(() => setNow(Date.now()), wakeAt - time)
    return () => clearTimeout(timer)
  }, [events, selected, feed])

  function toggleReminder(event: ResortEvent) {
    const next = { ...selected }
    if (event.id in next) {
      delete next[event.id]
      save(next)
      alert.current('Reminder removed')
      return
    }
    if (event.start <= Date.now()) {
      alert.current('This event has already started.')
      return
    }
    next[event.id] = 0
    save(next)
    alert.current('Reminder set. Keep the guide open for alerts.')
    if (notificationStatus === 'default') {
      Notification.requestPermission()
        .then(setStatus)
        .catch(() => setStatus('unsupported'))
    }
  }

  return {
    events,
    sample: feed?.sample ?? false,
    loading: !feed && !error,
    error,
    reminders: Object.keys(selected),
    toggleReminder,
    notificationStatus,
  }
}
