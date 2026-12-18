import { useId, useLayoutEffect, useRef, useState } from 'react'
import {
  Clock,
  Hourglass,
  Hanger,
  Moon,
  Sun,
  Sunrise,
  BellRinging,
  BellSimple,
  ArrowUpRight,
  CalendarDays,
  CaretRight,
  ServiceBell,
} from './icons'
import type { Place } from './places'
import { February } from './February'
import { Outfits, eventArt, type Look } from './Outfits'
import { EventDetails } from './EventDetails'
import type { Announcement } from './service/weddingModel'
import { time } from './service/ShopControls'
import { highlights } from './guide'
import { Sheet } from './Sheets'
import type { ResortEvent, useEvents } from './events'

type Schedule = ReturnType<typeof useEvents>
export type Section = ResortEvent['kind']
export interface Bookmark {
  section: Section
  reminders: boolean
  offset: number
  itemId?: string
}

function Cloche() {
  return (
    <svg
      viewBox="0 0 28 28"
      width="25"
      height="25"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M3 19a11 11 0 0 1 22 0M1.5 19h25l-2.6 3.2H4.1zM14 8V5.5M12.5 5.5h3M7.2 15.3q.9-2.1 3.3-3.4" />
    </svg>
  )
}

function Sections({ current, open }: { current?: Section; open: (s: Section) => void }) {
  return (
    <nav className="planner-tabs" aria-label="Itinerary sections">
      <button aria-pressed={current && current === 'event'} onClick={() => open('event')}>
        <CalendarDays size={21} />
        Events
      </button>
      <button aria-pressed={current && current === 'meal'} onClick={() => open('meal')}>
        <Cloche />
        Meals
      </button>
    </nav>
  )
}

const days = [
  { date: '2027-02-15', weekday: 'Mon', name: 'Haldi & Sangeet', look: 'haldi' },
  { date: '2027-02-16', weekday: 'Tue', name: 'The wedding day', look: 'wedding' },
  { date: '2027-02-17', weekday: 'Wed', name: 'Farewell', look: 'linen' },
] as const

function timeIcon(label: string) {
  if (label === 'To be confirmed') return Hourglass
  if (/morning/i.test(label)) return Sunrise
  if (/afternoon|haldi/i.test(label)) return Sun
  if (/evening|night|sangeet|post /i.test(label)) return Moon
  return Clock
}

// Native lazy loading can request the entire itinerary on a fast connection.
// Prefetch a couple of cards in either direction inside the actual scroll pane.
function EventCover({ src, portrait }: { src: string; portrait?: Look }) {
  const photo = useRef<HTMLImageElement>(null)
  const [nearby, setNearby] = useState(() => !('IntersectionObserver' in window))
  useLayoutEffect(() => {
    if (nearby) return
    const img = photo.current!
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNearby(true)
      },
      { root: img.closest('.sheet-content'), rootMargin: '480px 0px' },
    )
    observer.observe(img)
    return () => observer.disconnect()
  }, [nearby])
  return (
    <>
      <img
        ref={photo}
        className="event-cover"
        src={nearby ? src : undefined}
        alt=""
        decoding="async"
      />
      {portrait && nearby && (
        <img className="cover-portrait" src={'/looks/' + portrait + '.webp'} alt="" decoding="async" />
      )}
    </>
  )
}

function Entry({
  item,
  number,
  live,
  saved,
  details,
}: {
  item: ResortEvent
  number: number
  live: boolean
  saved: boolean
  details: () => void
}) {
  const { cover, word = item.title.split(/\s+/)[0], procession, portrait } = eventArt(item.id)
  const Time = timeIcon(item.timeLabel)
  const id = useId()
  return (
    <article className="event" data-event={item.id}>
      <h3>
        <button
          className="event-more"
          aria-label={'Event details for ' + item.title}
          aria-describedby={id + '-time ' + id + '-place'}
          aria-haspopup="dialog"
          onClick={details}
        >
          <span className={portrait ? 'event-body paired' : 'event-body'}>
            {cover && <EventCover src={cover} portrait={portrait} />}
            <span className="event-time" id={id + '-time'}>
              {saved ? (
                <BellRinging size={15} weight="fill" aria-hidden />
              ) : (
                <Time size={15} aria-hidden />
              )}
              {procession && <strong>{procession} ·</strong>}
              <span>{item.timeLabel}</span>
            </span>
            {live && <b className="event-live">Happening now</b>}
            <span className="event-word" data-letters={word.length}>
              {word}
            </span>
          </span>
          <span className="event-caption">
            <span className="event-number" aria-hidden>{String(number).padStart(2, '0')}</span>
            <span id={id + '-place'}>{item.venue}</span>
            <ArrowUpRight size={19} aria-hidden />
          </span>
        </button>
      </h3>
    </article>
  )
}

function DateBar({ openLook }: { openLook: (look: Look) => void }) {
  const dates = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(0)
  const jumping = useRef(false)
  useLayoutEffect(() => {
    const bar = dates.current!
    const programme = bar.parentElement!
    const scroller = programme.parentElement!
    const sections = Array.from(programme.querySelectorAll<HTMLElement>('.celebration-day'))
    let boundaries: number[] = []
    let bottom = 0

    function sync() {
      // A date tap goes straight to the selected day, without highlighting
      // intermediate dates as they pass under the sticky bar.
      if (jumping.current || !boundaries.length) return
      const top = scroller.scrollTop
      let day = 0
      while (day + 1 < boundaries.length && top >= boundaries[day + 1]) day++
      // The farewell may be too short to reach the sticky bar.
      if (top > 1 && top >= bottom - 1) day = sections.length - 1
      setCurrent(day)
    }
    function measure() {
      if (!scroller.clientHeight) return
      const threshold = bar.offsetHeight + scroller.clientHeight * 0.2
      boundaries = sections.map((section) => section.offsetTop - threshold)
      bottom = scroller.scrollHeight - scroller.clientHeight
      sync()
    }
    function release(event: Event) {
      // A scrollend from a previous jump can arrive during the next one.
      // Give control back on user input, including a swipe on the sticky dates.
      if (event.type === 'pointerdown' && bar.contains(event.target as Node)) return
      jumping.current = false
    }

    // Only remeasure when the list, font metrics or viewport actually change.
    const resize = new ResizeObserver(measure)
    for (const el of [scroller, programme, bar, ...sections]) resize.observe(el)
    scroller.addEventListener('scroll', sync, { passive: true })
    const releaseEvents = ['wheel', 'pointerdown', 'touchmove', 'keydown']
    for (const type of releaseEvents) scroller.addEventListener(type, release, { passive: true })
    return () => {
      resize.disconnect()
      scroller.removeEventListener('scroll', sync)
      for (const type of releaseEvents) scroller.removeEventListener(type, release)
    }
  }, [])

  function jump(index: number) {
    const bar = dates.current!
    const programme = bar.parentElement!
    const day = programme.querySelectorAll<HTMLElement>('.celebration-day')[index]
    if (!day) return
    jumping.current = true
    setCurrent(index)
    programme.parentElement!.scrollTo({
      top: index === 0 ? 0 : day.offsetTop - bar.offsetHeight,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  return (
    <>
      <February />
      <div className="programme-title">
        <h3 aria-label="Udaipur, February 2027">Udaipur · 2027</h3>
        <button className="looks-link" onClick={() => openLook(days[current].look)}>
          <Hanger size={21} aria-hidden /> Outfit ideas
        </button>
      </div>
      <div className="dates" data-day={current} role="group" aria-label="Jump to date" ref={dates}>
        {days.map(({ date, weekday }, index) => (
          <button
            key={date}
            aria-label={date.slice(-2) + ' February'}
            aria-pressed={index === current}
            onClick={() => jump(index)}
          >
            <span>{weekday}</span>
            <time dateTime={date}>{date.slice(-2)}</time>
          </button>
        ))}
      </div>
    </>
  )
}

export function Planner({
  from,
  changes = [],
  data,
  close,
  visit,
  order,
  toast,
}: {
  from: Bookmark
  changes?: Announcement[]
  data: Schedule
  close: () => void
  visit: (p: Place, at: Bookmark) => void
  order: (at: Bookmark) => void
  toast: string
}) {
  const [detail, setDetail] = useState('')
  const current = data.events.find((e) => e.id === detail)
  const [page, setPage] = useState(from)
  const [outfit, setOutfit] = useState<Look>()
  useLayoutEffect(() => {
    setPage(from)
    setOutfit(undefined)
  }, [from])
  const { section, reminders } = page
  const { live } = highlights(data.events, data.now)
  const content = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const scroller = content.current!.parentElement!
    scroller.scrollTop = page.offset
  }, [page])
  const list = data.events.filter((item) =>
    reminders ? data.reminders.includes(item.id) : item.kind === section,
  )
  const bell = (
    <button
      className="round reminder-filter"
      aria-label="My reminders"
      aria-pressed={reminders}
      onClick={() => setPage({ section, reminders: !reminders, offset: 0 })}
    >
      {reminders ? <BellRinging weight="fill" /> : <BellSimple />}
      {data.reminders.length > 0 && <span>{data.reminders.length}</span>}
    </button>
  )
  const tabs = (
    <Sections
      current={reminders ? undefined : section}
      open={(next) => setPage({ section: next, reminders: false, offset: 0 })}
    />
  )
  return (
    <>
      <Sheet
        title="Wedding itinerary"
        close={close}
        toast={toast}
        wedding={{ reminders: bell, sections: tabs }}
      >
        <div className="programme" ref={content} key={reminders ? 'saved' : section}>
          {reminders ? (
            <div className="reminder-heading">
              <h3>My reminders</h3>
              <p>
                {!list.length
                  ? 'Open a timed event and tap “Remind me”.'
                  : 'Keep the guide open for alerts 10 minutes before each event.'}
              </p>
              {data.notificationStatus === 'denied' && (
                <p>Device notifications are off. Alerts will appear here.</p>
              )}
            </div>
          ) : (
            list.length > 0 && <DateBar openLook={setOutfit} />
          )}
          {!reminders && section === 'event' && changes.length > 0 && (
            <details className="updates">
              <summary aria-live="polite">
                <BellSimple size={20} />
                <b>{changes[0].message}</b>
                <CaretRight size={16} />
              </summary>
              <small>{time.format(changes[0].createdAt)} IST</small>
              {changes.slice(1).map((a) => (
                <p key={a.id}>
                  <time>{time.format(a.createdAt)}</time>
                  {a.message}
                </p>
              ))}
            </details>
          )}
          {data.error && (
            <p role="status">Couldn’t refresh the itinerary. Check your connection.</p>
          )}
          {data.loading && <p role="status">Opening the itinerary…</p>}
          {section === 'meal' && !reminders && (
            <button
              className="meal-service"
              onClick={() =>
                order({ section, reminders, offset: content.current!.parentElement!.scrollTop })
              }
            >
              <ServiceBell size={22} aria-hidden />
              Open MJ Mart
              <CaretRight size={16} aria-hidden />
            </button>
          )}
          {days.map(({ date, name }) => {
            const entries = list.filter((item) => item.date === date)
            if (!entries.length) return null
            return (
              <section
                key={date}
                className="celebration-day"
                aria-label={date.slice(-2) + ' February'}
              >
                <div className="day-heading">
                  <time dateTime={date}>{date.slice(-2)} Feb</time>
                  <h3>{name}</h3>
                </div>
                {entries.map((item, index) => (
                  <Entry
                    key={item.id}
                    item={item}
                    number={index + 1}
                    live={live?.id === item.id}
                    saved={data.reminders.includes(item.id)}
                    details={() => setDetail(item.id)}
                  />
                ))}
              </section>
            )
          })}
          {!reminders && !data.loading && (
            <>
              {data.pending.length > 0 && (
                <details className="pending">
                  <summary>
                    Pending confirmations <CaretRight size={16} />
                  </summary>
                  <ul>
                    {data.pending.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </details>
              )}
              <p className="programme-foot">
                Udaipur · IST{section === 'meal' && ' · Food photos are for inspiration only.'}
              </p>
            </>
          )}
        </div>
      </Sheet>
      {current && (
        <EventDetails
          item={current}
          data={data}
          toast={toast}
          back={() => setDetail('')}
          visit={(p) =>
            visit(p, {
              section,
              reminders,
              itemId: current.id,
              offset: content.current!.parentElement!.scrollTop,
            })
          }
        />
      )}
      {outfit && <Outfits initial={outfit} back={() => setOutfit(undefined)} />}
    </>
  )
}
