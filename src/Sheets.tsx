import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  BellRinging,
  BellSimple,
  BookmarkSimple,
  CalendarPlus,
  CaretRight,
  MagnifyingGlass,
  Phone,
  Play,
  X,
} from './icons'
import { categories, desk, findPlace, places, type Place, type Category } from './places'
import { downloadCalendar, type useEvents } from './events'
import { VenueIcon } from './Wayfinding'

export function Sheet({
  title,
  children,
  close,
  toast,
}: {
  title: string
  children: ReactNode
  close: () => void
  toast: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const y = useRef<number | null>(null)
  function slide(delta: number | null) {
    const sheet = ref.current?.querySelector<HTMLElement>('.sheet')
    if (!sheet || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    sheet.style.transition = delta === null ? 'transform .32s var(--spring)' : 'none'
    sheet.style.transform =
      delta === null ? '' : 'translateY(' + Math.max(-5, delta < 0 ? delta * 0.09 : delta) + 'px)'
  }
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    el.querySelector<HTMLInputElement>('[data-search-focus]')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="panel-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="sheet">
        <header
          onPointerDown={(e) => {
            y.current = e.clientY
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (y.current !== null) slide(e.clientY - y.current)
          }}
          onPointerCancel={() => {
            slide(null)
            y.current = null
          }}
          onPointerUp={(e) => {
            if (y.current !== null && e.clientY - y.current > 55) close()
            else slide(null)
            y.current = null
          }}
        >
          <h2 id="panel-title">{title}</h2>
          <button
            className="soft round"
            onPointerDown={(e) => e.stopPropagation()}
            aria-label="Close"
            onClick={close}
          >
            <X />
          </button>
        </header>
        <div className="sheet-content">{children}</div>
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </div>
    </dialog>
  )
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[- &]/g, '')
const aliases: Record<string, string> = {
  fitness: 'Fitness Center',
  tanatan: 'restaurant',
  reception: 'lobby front desk',
  imperial: 'banquet wedding hall',
  games: 'kids',
  lawn: 'aravalli lawn',
}
export function Directory({
  select,
  saved,
  toggle,
}: {
  select: (place: Place) => void
  saved: string[]
  toggle: (place: Place) => void
}) {
  const [q, query] = useState('')
  const [category, setCategory] = useState<Category>('All')
  const text = normalize(q)
  const list = places.filter((p) => {
    const matches =
      category === 'Saved' ? saved.includes(p.id) : category === 'All' || category === p.category
    if (!matches || !text) return matches
    return normalize([p.name, p.area, p.category, p.about, p.id, aliases[p.id]].join(' ')).includes(
      text,
    )
  })
  const emptySaved = category === 'Saved' && saved.length === 0
  return (
    <>
      <div className="field">
        <MagnifyingGlass size={20} />
        <input
          data-search-focus
          aria-label="Search places"
          placeholder="Search the resort"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        {q && (
          <button aria-label="Clear search" onClick={() => query('')}>
            <X />
          </button>
        )}
      </div>
      <div className="categories">
        {categories.map((c) => (
          <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>
      {list.map((p) => (
        <div className="result" key={p.id}>
          <button className="item" onClick={() => select(p)}>
            <span className="spot">
              <VenueIcon place={p} size={22} />
            </span>
            <span>
              {p.name}
              <small>{p.area}</small>
            </span>
          </button>
          <button
            className="like"
            aria-label={'Save ' + p.name}
            aria-pressed={saved.includes(p.id)}
            onClick={() => toggle(p)}
          >
            <BookmarkSimple weight={saved.includes(p.id) ? 'fill' : 'regular'} />
          </button>
        </div>
      ))}
      {!list.length && (
        <div className="empty">
          {emptySaved ? (
            <>
              <BookmarkSimple size={36} />
              <h3>No saved places yet</h3>
              <p>Tap the bookmark beside a place to save it on this phone.</p>
            </>
          ) : (
            <h3>No matching places</h3>
          )}
          <button
            className="primary"
            onClick={() => {
              query('')
              setCategory('All')
            }}
          >
            {emptySaved ? 'Explore the resort' : 'Show all places'}
          </button>
        </div>
      )}
      <a className="text-action" href={desk}>
        <Phone /> Call reception
      </a>
    </>
  )
}

export const localTime = (n: number) =>
  new Date(n).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  })
const dateKey = (n: number) => new Date(n + 19800000).toISOString().slice(0, 10)
function dateLabel(t: number) {
  if (dateKey(t) === dateKey(Date.now())) return 'Today'
  if (dateKey(t) === dateKey(Date.now() + 86400000)) return 'Tomorrow'
  return new Date(t).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
    day: 'numeric',
  })
}
export function Events({
  data,
  select,
}: {
  data: ReturnType<typeof useEvents>
  select: (p: Place) => void
}) {
  const [only, setOnly] = useState(false)
  const list = data.events.filter((e) => !only || data.reminders.includes(e.id))
  return (
    <>
      <p className="note">
        {data.sample && <strong>Sample schedule · </strong>}Udaipur time (IST). Set a reminder 10
        minutes before an event. Keep the guide open for alerts, or add the event to your calendar.
      </p>
      {data.notificationStatus === 'denied' && (
        <p className="note">Device notifications are off. You can still get alerts here.</p>
      )}
      <div className="categories">
        <button aria-pressed={!only} onClick={() => setOnly(false)}>
          All events
        </button>
        <button aria-pressed={only} onClick={() => setOnly(true)}>
          My reminders ({data.reminders.length})
        </button>
      </div>
      {data.error && <p>Couldn’t refresh the programme. Check your connection.</p>}
      {data.loading ? (
        <p>Checking the schedule…</p>
      ) : (
        !list.length && (
          <p>
            {only ? 'No reminders set. Choose an event to get an alert.' : 'No upcoming events.'}
          </p>
        )
      )}
      {list.map((e) => {
        const p = findPlace(e.placeId),
          active = e.start <= Date.now(),
          subscribed = data.reminders.includes(e.id)
        return (
          <article className="event" key={e.id}>
            <span className="eyebrow">
              {active ? 'Happening now' : dateLabel(e.start)} · {localTime(e.start)} –{' '}
              {localTime(e.end)}
            </span>
            <h3>{e.title}</h3>
            {p ? (
              <button className="venue" onClick={() => select(p)}>
                <VenueIcon place={p} size={17} />
                {p.name}
                <CaretRight size={13} />
              </button>
            ) : (
              <p>{e.venue}</p>
            )}
            <p>{e.description}</p>
            {!active && (
              <div className="row">
                <button
                  className={subscribed ? 'primary' : 'soft'}
                  aria-pressed={subscribed}
                  onClick={() => data.toggleReminder(e)}
                >
                  {subscribed ? <BellRinging weight="fill" /> : <BellSimple />}
                  {subscribed ? 'Reminder on' : 'Remind me'}
                </button>
                <button className="soft" onClick={() => downloadCalendar(e)}>
                  <CalendarPlus /> Calendar
                </button>
              </div>
            )}
          </article>
        )
      })}
    </>
  )
}

export function Tour({ retry }: { retry?: () => void }) {
  const [film, setFilm] = useState('')
  return (
    <>
      {retry && (
        <button className="tour-row" onClick={retry}>
          Retry 3D map <CaretRight />
        </button>
      )}
      {!film ? (
        <button className="film" onClick={() => setFilm('IY8sZW0ljGg')}>
          <span>
            <Play weight="fill" /> Play resort film
          </span>
        </button>
      ) : (
        <div className="player">
          <iframe
            title="Resort tour"
            src={
              'https://www.youtube-nocookie.com/embed/' + film + '?autoplay=1&mute=1&playsinline=1'
            }
            allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
          <a href={'https://www.youtube.com/watch?v=' + film} target="_blank" rel="noreferrer">
            Open on YouTube <ArrowUpRight />
          </a>
        </div>
      )}
      <button className="tour-row" onClick={() => setFilm('IY8sZW0ljGg')}>
        <Play /> Architect’s tour <CaretRight />
      </button>
      <button className="tour-row" onClick={() => setFilm('TjjoulK-07I')}>
        <Play /> Guest walkthrough <CaretRight />
      </button>
      <a
        className="tour-row"
        href="https://www.rameehotels.com/ramee-royal-resort-spa-balicha-udaipur-hotels/gallery"
        target="_blank"
        rel="noreferrer"
      >
        Official photo gallery <ArrowUpRight />
      </a>
      <h3>Resort information</h3>
      <p>Near IIM, Udaipur–Ahmedabad Highway, Balicha, Udaipur, Rajasthan 313002</p>
      <a className="text-action" href={desk}>
        <Phone /> +91 294 266 9001
      </a>
      <p className="note">Map locations are approximate. Videos play through YouTube.</p>
    </>
  )
}
