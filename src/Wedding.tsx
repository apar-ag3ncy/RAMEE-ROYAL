import { useLayoutEffect, useRef, useState } from 'react'
import {
  Clock,
  Hourglass,
  Hanger,
  Moon,
  Sun,
  Sunrise,
  VenuePin,
  landmarkIcons,
  BellRinging,
  BellSimple,
  CalendarBlank,
  CalendarPlus,
  CaretRight,
  ServiceBell,
} from './icons'
import { findPlace, type Place } from './places'
import { Outfits, pictures, type Look } from './Outfits'
import { EventDetails } from './Home'
import { Sheet } from './Sheets'
import { downloadCalendar, type ResortEvent, type useEvents } from './events'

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
        <CalendarBlank size={21} />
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

function Entry({
  item,
  data,
  select,
  suggest,
  details,
}: {
  item: ResortEvent
  data: Schedule
  select: (place: Place) => void
  suggest: (look: Look) => void
  details: () => void
}) {
  const venue = findPlace(item.placeId)
  const saved = data.reminders.includes(item.id)
  const timed = item.start !== undefined && item.start > Date.now()
  const picture = pictures[item.id]
  const look = picture?.look
  const thumbnail = picture && (
    <img
      width="60"
      height="60"
      alt=""
      loading="lazy"
      src={'/looks/' + (picture.photo ?? look) + '.webp'}
    />
  )
  const Time = timeIcon(item.timeLabel)
  const Room = landmarkIcons.rooms
  return (
    <article className="event">
      <div className="event-body">
        <div className="event-time">
          <Time size={16} aria-hidden />
          <span>{item.timeLabel}</span>
        </div>
        <div className="event-copy">
          <h3>
            <button
              className="event-more"
              aria-label={'Event details for ' + item.title}
              onClick={details}
            >
              {item.title}
              <CaretRight size={13} />
            </button>
          </h3>
          {item.description && <p>{item.description}</p>}
          {venue ? (
            <button className="venue" onClick={() => select(venue)}>
              <VenuePin size={16} aria-hidden />
              <span>
                {item.venue
                  .replace(' — Starting Point', ' · Start')
                  .replace('Amritam Restaurant, First Floor', 'Amritam · 1st floor')}
              </span>
              <CaretRight size={13} aria-hidden />
            </button>
          ) : (
            <span className="unmapped">
              {item.venue === 'Respective Rooms' ? (
                <>
                  <Room size={17} aria-hidden />
                  Your room
                </>
              ) : (
                item.venue
              )}
            </span>
          )}
        </div>
        {look ? (
          <button
            className="look-photo"
            aria-label={'Outfit ideas for ' + item.title}
            onClick={() => suggest(look)}
          >
            {thumbnail}
            <span>
              <Hanger size={15} aria-hidden />
            </span>
          </button>
        ) : (
          thumbnail && <div className="look-photo">{thumbnail}</div>
        )}
        {timed && (
          <div className="event-tools">
            <button
              aria-pressed={saved}
              aria-label={saved ? 'Reminder on' : 'Remind me'}
              onClick={() => data.toggleReminder(item)}
            >
              {saved ? <BellRinging size={19} weight="fill" /> : <BellSimple size={19} />}
              {saved ? 'Reminder on' : 'Remind me'}
            </button>
            <button onClick={() => downloadCalendar(item)}>
              <CalendarPlus size={19} aria-hidden />
              Calendar
            </button>
          </div>
        )}
      </div>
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
      <div className="programme-title">
        <h3>
          February <span>2027</span>
        </h3>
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
  data,
  close,
  visit,
  order,
  toast,
}: {
  from: Bookmark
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
                  ? 'Tap the bell on an event with a confirmed time.'
                  : 'Keep the guide open for alerts 10 minutes before each event.'}
              </p>
              {data.notificationStatus === 'denied' && (
                <p>Device notifications are off. Alerts will appear here.</p>
              )}
            </div>
          ) : (
            list.length > 0 && <DateBar openLook={setOutfit} />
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
                {entries.map((item) => (
                  <Entry
                    key={item.id}
                    item={item}
                    data={data}
                    details={() => setDetail(item.id)}
                    suggest={setOutfit}
                    select={(p) =>
                      visit(p, {
                        section,
                        reminders,
                        itemId: item.id,
                        offset: content.current!.parentElement!.scrollTop,
                      })
                    }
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
