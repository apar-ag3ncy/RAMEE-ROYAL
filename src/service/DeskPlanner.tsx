import { useEffect, useState, type FormEvent } from 'react'
import { occurrences, startTime, type ResortEvent } from '../events'
import { BellSimple, CaretRight } from '../icons'
import { findPlace, places } from '../places'
import { changed, ChangedRecord, FormTitle, textField, time, useDeskListPosition, type DeskProps } from './DeskControls'

// Keep dayparts in the itinerary until an exact time has been confirmed.
function clock(value: string) {
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?: (sharp|onwards))?$/i.exec(value)
  if (!match) return value
  const [, digits, minutes, period, suffix] = match
  const hour = Number(digits)
  if (period ? hour < 1 || hour > 12 : !minutes || hour > 23) return value
  const label = period?.toUpperCase() ?? (hour >= 12 ? 'PM' : 'AM')
  return (
    (hour % 12 || 12) +
    ':' +
    (minutes ?? '00') +
    ' ' +
    label +
    (suffix ? ' ' + suffix.toLowerCase() : '')
  )
}
function dateLabel(date: string) {
  return new Date(date + 'T00:00:00Z').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  })
}

function EditEvent({
  entry,
  send,
  busy,
  close,
}: Pick<DeskProps, 'send' | 'busy'> & { entry: ResortEvent; close: (saved?: boolean) => void }) {
  const [venue, setVenue] = useState(entry.venue)
  const [error, setError] = useState('')
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    const timeLabel = clock(textField(fields, 'timeLabel'))
    const endLabel = clock(textField(fields, 'endLabel'))
    try {
      if (!timeLabel) throw Error()
      startTime(entry.date, timeLabel)
      if (endLabel) startTime(entry.date, endLabel)
    } catch {
      setError('Use a time like 7:30 PM or a daypart like Evening.')
      return
    }
    const event = {
      id: entry.id,
      timeLabel,
      endLabel,
      venue: venue.trim(),
      placeId: textField(fields, 'placeId'),
      menu: textField(fields, 'menu'),
      dressCode: textField(fields, 'dressCode'),
      wardrobeUrl: textField(fields, 'wardrobeUrl'),
    }
    if (!event.venue) {
      setError('Enter a venue or write “To be confirmed”.')
      return
    }
    if (
      Object.entries(event).every(
        ([key, value]) => (entry[key as keyof ResortEvent] ?? '') === value,
      )
    ) {
      setError('Change at least one event detail before publishing.')
      return
    }
    const message =
      textField(fields, 'message') ||
      [entry.title, dateLabel(entry.date), timeLabel, event.venue].join(' · ')
    if (await send({ action: 'saveEvent', event, message })) close(true)
  }
  return (
    <form onSubmit={save} autoComplete="off" onChange={() => setError('')}>
      <FormTitle title={entry.title} busy={busy} close={() => close()} />
      <fieldset disabled={busy}>
        <p>
          {dateLabel(entry.date)} · Udaipur{entry.description && ' · ' + entry.description}
        </p>
        <label>
          Start · IST
          <input name="timeLabel" required defaultValue={entry.timeLabel} maxLength={60} />
        </label>
        <label>
          End · IST
          <input name="endLabel" defaultValue={entry.endLabel} maxLength={60} />
        </label>
        <small>Enter a time like 7:30 PM to enable reminders.</small>
        <label>
          Map location
          <select
            name="placeId"
            aria-label="Map location"
            defaultValue={entry.placeId}
            onChange={(e) => {
              const pin = findPlace(e.target.value)
              if (pin) setVenue(pin.name)
            }}
          >
            <option value="">No map pin</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Venue
          <input
            name="venue"
            required
            value={venue}
            maxLength={120}
            onChange={(e) => setVenue(e.target.value)}
          />
        </label>
        <label>
          Menu
          <textarea name="menu" rows={3} defaultValue={entry.menu} maxLength={500} />
        </label>
        <label>
          Dress code and colours
          <textarea name="dressCode" rows={2} defaultValue={entry.dressCode} maxLength={500} />
        </label>
        <label>
          Wardrobe planner link
          <input
            type="url"
            name="wardrobeUrl"
            maxLength={500}
            defaultValue={entry.wardrobeUrl}
            placeholder="https://"
            autoCapitalize="none"
          />
        </label>
        <label>
          Announcement
          <textarea
            rows={2}
            name="message"
            maxLength={300}
            placeholder="Optional message for guests"
          />
        </label>
        <small>Leave blank to announce the event, date, start time and venue.</small>
        {error && (
          <p className="desk-error" role="alert">
            {error}
          </p>
        )}
        <button className="desk-primary">Save and announce</button>
      </fieldset>
    </form>
  )
}

function Announcements({ data, send, busy }: DeskProps) {
  const [message, setMessage] = useState('')
  async function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (await send({ action: 'announce', message: message.trim() })) setMessage('')
  }
  return (
    <details className="desk-fold">
      <summary>
        <BellSimple size={18} aria-hidden /> Announcements
      </summary>
      <form onSubmit={publish}>
        <fieldset disabled={busy}>
          <label>
            Message to all guests
            <textarea
              rows={3}
              maxLength={300}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <button className="desk-primary" disabled={!message.trim()}>
            Send announcement
          </button>
        </fieldset>
      </form>
      <div aria-live="polite">
        {data.announcements?.map((a) => (
          <article className="desk-request" key={a.id}>
            <small>{time.format(a.createdAt)} IST</small>
            {a.message}
          </article>
        ))}
      </div>
    </details>
  )
}

export default function Planner(props: DeskProps) {
  const listHeading = useDeskListPosition()
  const [base, setBase] = useState<ResortEvent[] | null>()
  const [attempt, setAttempt] = useState(0)
  const [edit, setEdit] = useState<ResortEvent>()
  const [published, setPublished] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    setBase(undefined)
    void fetch('/events.json', { cache: 'no-store', signal: controller.signal })
      .then((response) => response.json())
      .then((feed) => {
        if (!controller.signal.aborted) setBase(occurrences(feed))
      })
      .catch(() => {
        if (!controller.signal.aborted) setBase(null)
      })
    return () => controller.abort()
  }, [attempt])
  const events =
    base?.map((entry) => ({
      ...entry,
      ...props.data.updates?.find((change) => change.id === entry.id),
    })) ?? []
  if (edit) {
    const close = (saved = false) => {
      setPublished(saved)
      setEdit(undefined)
    }
    if (changed(edit, events)) return <ChangedRecord close={() => close()} />
    return <EditEvent entry={edit} send={props.send} busy={props.busy} close={close} />
  }
  return (
    <>
      <div className="desk-bar" ref={listHeading}>
        <h3>Wedding schedule</h3>
      </div>
      <Announcements {...props} />
      {published && (
        <p className="desk-request" role="status">
          Event updated and announced.
        </p>
      )}
      {base === undefined && <p role="status">Loading schedule…</p>}
      {base === null && (
        <button className="desk-light" onClick={() => setAttempt(attempt + 1)}>
          Retry schedule
        </button>
      )}
      {events.map((entry, i) => (
        <div key={entry.id}>
          {entry.date !== events[i - 1]?.date && (
            <h4 className="desk-day">{dateLabel(entry.date)}</h4>
          )}
          <button className="desk-guest" disabled={props.busy} onClick={() => setEdit(entry)}>
            <span>
              {entry.title}
              {entry.description && <small>{entry.description}</small>}
              <small>
                {entry.timeLabel} · {entry.venue}
              </small>
            </span>
            <CaretRight size={17} aria-hidden />
          </button>
        </div>
      ))}
    </>
  )
}
