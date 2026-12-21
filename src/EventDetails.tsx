import type { ReactNode } from 'react'
import {
  BellSimple,
  CalendarPlus,
  CaretRight,
  Clock,
  ForkKnife,
  Hanger,
  VenuePin,
} from './icons'
import { looks, eventArt, type Look } from './Outfits'
import { Sheet } from './Sheets'
import { findPlace, type Place } from './places'
import { downloadCalendar, type useEvents, type ResortEvent } from './events'

type Schedule = ReturnType<typeof useEvents>
type Visit = (p: Place) => void
function WhatToWear({ item, open }: { item: ResortEvent; open: (look: Look) => void }) {
  const { look } = eventArt(item.id)
  if (item.wardrobeUrl?.startsWith('https://'))
    return (
      <a
        rel="noopener noreferrer"
        target="_blank"
        href={item.wardrobeUrl}
        aria-description="Opens in a new tab"
      >
        <Hanger size={20} />
        What to wear
      </a>
    )
  if (!look) return null
  return (
    <button onClick={() => open(look)}>
      <Hanger size={20} />
      What to wear
    </button>
  )
}

export function EventDetails({
  item,
  data,
  visit,
  back,
  toast,
  openLook,
}: {
  item: ResortEvent
  data: Schedule
  visit: Visit
  back: () => void
  toast: ReactNode
  openLook: (look: Look) => void
}) {
  const art = eventArt(item.id)
  const suggested = looks.find((l) => l.photo === art.look)
  const venue = findPlace(item.placeId)
  const saved = data.reminders.includes(item.id)
  const upcoming = item.start !== undefined && item.start > data.now
  const meal = data.events.find(
    (e) =>
      e.id ===
      (
        { haldi: 'mexican-lunch', sangeet: 'dinner', pheras: 'wedding-dinner' } as Record<
          string,
          string
        >
      )[item.id],
  )
  return (
    <Sheet cover={art.cover} title={item.title} close={back} toast={toast}>
      <article className="event-details">
        <div className="agenda-intro">
          <b>{item.date.slice(-2)} February</b>
          <p>
            <Clock size={16} />
            {item.timeLabel}
            {item.endLabel && ' – ' + item.endLabel}
          </p>
        </div>
        {item.description && <p>{item.description}</p>}
        {venue ? (
          <button className="guide-action" onClick={() => visit(venue)}>
            <VenuePin size={20} />
            {item.venue}
            <CaretRight size={16} />
          </button>
        ) : (
          <p>{item.venue}</p>
        )}
        {(item.kind === 'meal' || meal || item.menu) && (
          <>
            <h3>
              <ForkKnife size={18} /> {meal?.title || 'Menu'}
            </h3>
            <p>{item.menu || meal?.menu || 'Menu to be confirmed.'}</p>
          </>
        )}
        {(suggested || item.dressCode) && (
          <>
            <h3>{item.dressCode ? 'Dress code' : 'Suggested colours'}</h3>
            {item.dressCode ? (
              <p>{item.dressCode}</p>
            ) : (
              suggested && (
                <div className="palette">
                  {Object.entries(suggested.colours).map(([name, color]) => (
                    <span key={name}>
                      <i style={{ background: color }} />
                      {name}
                    </span>
                  ))}
                </div>
              )
            )}
          </>
        )}
        {upcoming && (
          <small className="reminder-guide">
            {data.notificationStatus === 'denied' && 'Device notifications are off. '}
            Keep this guide open for a 10-minute reminder, or add the event to your calendar.
          </small>
        )}
        <div className="guide-actions">
          <WhatToWear item={item} open={openLook} />
          {upcoming && (
            <>
              <button aria-pressed={saved} onClick={() => data.toggleReminder(item)}>
                <BellSimple size={19} />
                {saved ? 'Reminder on' : 'Remind me'}
              </button>
              <button
                className="calendar-action"
                aria-label="Calendar"
                onClick={() => downloadCalendar(item)}
              >
                <CalendarPlus size={20} aria-hidden />
              </button>
            </>
          )}
        </div>
        {!item.start && <small>Reminders open once the time is confirmed.</small>}
      </article>
    </Sheet>
  )
}
