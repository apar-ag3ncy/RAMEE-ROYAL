import { useState } from 'react'
import {
  ArrowUpRight,
  BellSimple,
  CalendarBlank,
  Car,
  CaretRight,
  Clock,
  ForkKnife,
  Hanger,
  ServiceBell,
  UsersThree,
  VenuePin,
} from './icons'
import { looks, Outfits, pictures, type Look } from './Outfits'
import { Sheet } from './Sheets'
import { findPlace, type Place } from './places'
import { highlights, type Page } from './guide'
import type { useEvents, ResortEvent } from './events'
import type { GuestSnapshot, Send } from './service/model'
import { time } from './service/ShopControls'

type Schedule = ReturnType<typeof useEvents>
type Visit = (p: Place) => void
function WhatToWear({ item, open }: { item: ResortEvent; open: (look: Look) => void }) {
  const look = pictures[item.id]?.look
  if (item.wardrobeUrl?.startsWith('https://'))
    return (
      <a rel="noopener noreferrer" target="_blank" href={item.wardrobeUrl}>
        <Hanger size={20} />
        What to wear <ArrowUpRight size={13} />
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
function EventPicture({ item }: { item: ResortEvent }) {
  const pic = pictures[item.id]
  return pic ? <img alt="" src={'/looks/' + (pic.photo ?? pic.look) + '.webp'} /> : null
}
export function EventDetails({
  item,
  data,
  visit,
  back,
  toast,
}: {
  item: ResortEvent
  data: Schedule
  visit: Visit
  back: () => void
  toast: string
}) {
  const [look, open] = useState<Look>()
  const suggested = looks.find((l) => l.photo === pictures[item.id]?.look)
  const venue = findPlace(item.placeId)
  const saved = data.reminders.includes(item.id)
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
    <>
      <Sheet title={item.title} close={back} toast={toast}>
        <article className="event-details">
          <div className="agenda-intro">
            <EventPicture item={item} />
            <div>
              <b>{item.date.slice(-2)} February</b>
              <p>
                <Clock />
                {item.timeLabel}
                {item.endLabel && ' – ' + item.endLabel}
              </p>
              {item.description && <p>{item.description}</p>}
            </div>
          </div>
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
          <div className="guide-actions">
            <WhatToWear item={item} open={open} />
            {item.start !== undefined && item.start > data.now && (
              <button aria-pressed={saved} onClick={() => data.toggleReminder(item)}>
                <BellSimple size={19} />
                {saved ? 'Reminder on' : 'Remind me'}
              </button>
            )}
          </div>
          {!item.start && <small>Reminders open once the time is confirmed.</small>}
        </article>
      </Sheet>
      {look && <Outfits initial={look} back={() => open(undefined)} />}
    </>
  )
}

function Invitation({
  guest,
  busy,
  send,
  go,
}: {
  guest?: GuestSnapshot
  busy: boolean
  send: Send
  go: (v: Page) => void
}) {
  const rsvp = guest?.guest.stay?.rsvp
  return (
    <section className="invitation">
      <img src="/wedding/mj.svg" alt="" width="53" height="68" />
      <span className="overline">You’re invited</span>
      <h1>
        Mahima <span>&amp;</span> Jay
      </h1>
      <p>15 – 17 February 2027</p>
      <p>
        Ramee Royal Resort &amp; Spa
        <br />
        Udaipur, Rajasthan
      </p>
      {!guest ? (
        <button className="rsvp-button" onClick={() => go('invite')}>
          RSVP <CaretRight size={15} />
        </button>
      ) : (
        <div className="rsvp">
          <p role="status">
            {rsvp
              ? {
                  yes: 'We’ll see you in Udaipur!',
                  no: 'We’ll miss you!',
                  maybe: 'Thank you. Let us know when you can.',
                }[rsvp]
              : 'Will you join us?'}
          </p>
          <div>
            {(['yes', 'maybe', 'no'] as const).map((value) => (
              <button
                key={value}
                aria-pressed={value === rsvp}
                disabled={busy}
                onClick={() => send({ action: 'rsvp', rsvp: value })}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

export function Home({
  data,
  guest,
  busy,
  send,
  go,
  visit,
  toast,
}: {
  data: Schedule
  guest?: GuestSnapshot
  busy: boolean
  send: Send
  go: (view: Page) => void
  visit: Visit
  toast: string
}) {
  const [detail, setDetail] = useState('')
  const [look, open] = useState<Look>()
  const { before, after, live, next } = highlights(data.events, data.now)
  const current = data.events.find((e) => e.id === detail)
  const changes = guest?.announcements ?? []
  const showInvite = before || location.hash === '#invite'
  const first = live ?? next
  const venue = first && findPlace(first.placeId)
  const remaining = first?.start && Math.ceil((first.start - data.now) / 60000)
  return (
    <div className="guide-page guide-home">
      <header className="guide-head">
        <span>All Things MJ</span>
        <button onClick={() => go('stay')}>
          {guest ? guest.guest.name : 'Guest sign in'}
          <CaretRight size={14} />
        </button>
      </header>
      {changes.length > 0 && (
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
      {showInvite ? (
        <Invitation guest={guest} busy={busy} send={send} go={go} />
      ) : (
        <header className="guide-welcome">
          <img src="/wedding/mj.svg" width="42" height="54" alt="" />
          <div>
            <h1>Mahima &amp; Jay</h1>
            <small>15 – 17 February · Udaipur</small>
          </div>
        </header>
      )}
      {after ? (
        <section className="guide-card">
          <h2>Thank you</h2>
          <p>We loved celebrating with you. Safe travels home!</p>
        </section>
      ) : (
        first && (
          <section className="agenda-card">
            <div className="agenda-intro">
              <EventPicture item={first} />
              <div>
                <span className="overline">
                  {live
                    ? 'Happening now'
                    : remaining && remaining > 0 && remaining <= 60
                      ? 'In ' + remaining + ' min'
                      : before
                        ? 'First celebration'
                        : 'Up next'}
                </span>
                <h2>{first.title}</h2>
                <p>
                  {first.date.slice(-2)} Feb · {first.timeLabel}
                </p>
                <p>{first.venue}</p>
              </div>
            </div>
            <div className="guide-actions">
              {venue && (
                <button onClick={() => visit(venue)}>
                  <VenuePin size={20} />
                  Directions
                </button>
              )}
              <WhatToWear item={first} open={open} />
              <button onClick={() => setDetail(first.id)}>
                <CalendarBlank size={19} />
                Event details
              </button>
            </div>
          </section>
        )
      )}
      {live && next && (
        <button className="guide-action upcoming" onClick={() => setDetail(next.id)}>
          <span>Up next</span>
          {next.title} · {next.timeLabel}
          <CaretRight size={16} />
        </button>
      )}
      {data.error && <p role="status">Can’t refresh the schedule. Check your connection.</p>}
      <div className="quick-links">
        <button onClick={() => go('directory')}>
          <UsersThree size={22} />
          Guest directory
        </button>
        <button onClick={() => go('buggy')}>
          <Car size={23} />
          Request a buggy
        </button>
        <button onClick={() => go('help')}>
          <ServiceBell size={23} />
          Get help
        </button>
      </div>
      {current && (
        <EventDetails
          item={current}
          data={data}
          visit={visit}
          back={() => setDetail('')}
          toast={toast}
        />
      )}
      {look && <Outfits initial={look} back={() => open(undefined)} />}
    </div>
  )
}
