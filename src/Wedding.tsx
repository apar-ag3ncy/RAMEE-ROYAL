import { useLayoutEffect, useRef, useState } from 'react'
import { BellRinging, BellSimple, CalendarBlank, CalendarPlus, CaretRight } from './icons'
import { findPlace, type Place } from './places'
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

export function Invitation() {
  return (
    <div className="invitation">
      <div className="watercolour" aria-hidden />
      <h1>
        Mahima <span>&amp;</span> Jay
      </h1>
      <div className="wedding-date">15–17 February 2027</div>
    </div>
  )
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

export function Sections({
  current,
  open,
  inPlanner = false,
}: {
  current?: Section
  inPlanner?: boolean
  open: (s: Section) => void
}) {
  return (
    <nav className={inPlanner ? 'planner-tabs' : 'guide-nav'} aria-label="Wedding guide">
      <button aria-pressed={current && current === 'event'} onClick={() => open('event')}>
        <CalendarBlank size={21} />
        Events
      </button>
      {!inPlanner && (
        <span className="seal" aria-hidden>
          <img className="monogram" src="/wedding/mj.svg" alt="" />
        </span>
      )}
      <button aria-pressed={current && current === 'meal'} onClick={() => open('meal')}>
        <Cloche />
        Meals
      </button>
    </nav>
  )
}

function Pin() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden
    >
      <path d="M20 10c0 5-5.5 9.8-8 12-2.5-2.2-8-7-8-12a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.6" />
    </svg>
  )
}
const days = [
  { date: '2027-02-15', name: 'Haldi & Sangeet' },
  { date: '2027-02-16', name: 'The Wedding Day' },
  { date: '2027-02-17', name: 'Farewell & Checkout' },
]

function Entry({
  item,
  data,
  select,
}: {
  item: ResortEvent
  data: Schedule
  select: (place: Place) => void
}) {
  const venue = findPlace(item.placeId)
  const saved = data.reminders.includes(item.id)
  const timed = item.start !== undefined && item.start > Date.now()
  const pending = item.timeLabel === 'To be confirmed'
  return (
    <article className="event">
      <div className={'event-time' + (pending ? ' tbc' : '')}>{item.timeLabel}</div>
      <span className="bloom" aria-hidden />
      <div className="event-body">
        <h3>{item.title}</h3>
        {item.description && <p>{item.description}</p>}
        {venue ? (
          <button className="venue" onClick={() => select(venue)}>
            <Pin />
            <span>{item.venue}</span>
            <CaretRight size={13} />
          </button>
        ) : (
          <span className="unmapped">{item.venue}</span>
        )}
        {timed && (
          <div className="event-tools">
            <button aria-pressed={saved} onClick={() => data.toggleReminder(item)}>
              {saved ? <BellRinging size={16} weight="fill" /> : <BellSimple size={16} />}
              {saved ? 'Reminder on' : 'Remind me'}
            </button>
            <button onClick={() => downloadCalendar(item)}>
              <CalendarPlus size={16} />
              Calendar
            </button>
          </div>
        )}
      </div>
    </article>
  )
}

export function Planner({
  from,
  data,
  close,
  visit,
  toast,
}: {
  from: Bookmark
  data: Schedule
  close: () => void
  visit: (p: Place, at: Bookmark) => void
  toast: string
}) {
  const [page, setPage] = useState(from)
  useLayoutEffect(() => setPage(from), [from])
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
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => setPage({ section, reminders: !reminders, offset: 0 })}
    >
      {reminders ? <BellRinging weight="fill" /> : <BellSimple />}
      {data.reminders.length > 0 && <span>{data.reminders.length}</span>}
    </button>
  )
  const tabs = (
    <Sections
      inPlanner
      current={reminders ? undefined : section}
      open={(next) => setPage({ section: next, reminders: false, offset: 0 })}
    />
  )
  return (
    <Sheet
      title="Wedding itinerary"
      close={close}
      toast={toast}
      wedding={{ reminders: bell, sections: tabs }}
    >
      <div className="programme" ref={content} key={reminders ? 'saved' : section}>
        <div className="watercolour" aria-hidden />
        {reminders && (
          <div className="reminder-heading">
            <h3>My reminders</h3>
            <p>
              {!list.length
                ? 'Tap Remind me on an event with a confirmed time.'
                : 'Keep this guide open for alerts 10 minutes before each event.'}
            </p>
            {data.notificationStatus === 'denied' && (
              <p>Device notifications are off. Alerts will appear here.</p>
            )}
          </div>
        )}
        {data.error && <p role="status">Couldn’t refresh the itinerary. Check your connection.</p>}
        {data.loading && <p role="status">Opening the itinerary…</p>}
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
                <time dateTime={date}>{date.slice(-2)} February</time>
                <div>{name}</div>
              </div>
              {entries.map((item) => (
                <Entry
                  key={item.id}
                  item={item}
                  data={data}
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
            <p className="programme-foot">All times are local to Udaipur (IST).</p>
          </>
        )}
      </div>
    </Sheet>
  )
}
