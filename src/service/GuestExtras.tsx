import { useEffect, useRef, useState } from 'react'
import { revealResults } from './scroll'
import { CaretRight, MagnifyingGlass, VenuePin, Phone } from '../icons'
import {
  requestTime,
  roomLabel,
  stages,
  stageLabel,
  type GuestSnapshot,
  type Send,
  type Order,
} from './model'
import { time } from './ShopControls'

type Props = { data: GuestSnapshot; send: Send; busy: boolean }

// No second guest credential. Only the requesting device can see private
// information once hospitality has checked the guest in person.
export function PrivateDetails({ data, send, busy }: Props) {
  const requested = data.accessRequestedAt
  const [expired, setExpired] = useState<number>()
  useEffect(() => {
    if (!requested) return
    const timer = setTimeout(() => setExpired(requested), requested + 600_000 - Date.now())
    return () => clearTimeout(timer)
  }, [requested])
  return (
    <section className="guide-card private-details">
      <h2>Private details</h2>
      {requested && requested !== expired ? (
        <p role="status">
          Requested at <strong>{requestTime.format(requested)} IST</strong>. Show this screen to
          hospitality within 10 minutes so they can match the time and approve this device.
        </p>
      ) : (
        <>
          <p>
            For the directory, transfers and past activity, ask reception for the hospitality team.
            Tap below when you’re with them. They have 10 minutes to approve this device.
          </p>
          <button
            className="guide-action"
            disabled={busy}
            onClick={() => send({ action: 'requestAccess' })}
          >
            Request access
          </button>
        </>
      )}
    </section>
  )
}

function Search({
  value,
  setValue,
  label,
}: {
  value: string
  setValue: (v: string) => void
  label: string
}) {
  return (
    <div className="rs-search">
      <MagnifyingGlass size={19} aria-hidden />
      <input
        aria-label={label}
        type="search"
        placeholder="Name or family"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
    </div>
  )
}

export function OrderCard({ order, send, busy }: { order: Order; send: Send; busy: boolean }) {
  const [confirm, setConfirm] = useState(false)
  const step = stages.findIndex((label) => label === order.status)
  const closed = order.status === 'Cancelled' || order.status === 'Delivered'
  return (
    <article className="rs-order" data-state={order.status}>
      <header>
        <strong>#{order.id.slice(0, 6).toUpperCase()}</strong>
        <time>
          {closed && order.updatedAt
            ? 'Closed · ' + time.format(order.updatedAt)
            : time.format(order.createdAt)} IST
        </time>
      </header>
      <h3 role="status">{stageLabel[order.status]}</h3>
      {order.status === 'Cancelled' && (
        <p>
          {order.cancelReason && <strong>{order.cancelReason} </strong>}You can place a new order
          from the menu.
        </p>
      )}
      {step >= 0 && (
        <div className="rs-progress" aria-hidden>
          {stages.map((s, i) => (
            <i key={s} className={i <= step ? 'done' : ''} />
          ))}
        </div>
      )}
      <p className="rs-location">
        <VenuePin size={17} aria-hidden />
        <span>
          <strong>{order.destination}</strong>
          {order.name && ' · ' + order.name}
        </span>
      </p>
      {!closed && order.scheduledFor && <p>Requested for {time.format(order.scheduledFor)} IST</p>}
      {order.note && <p>{order.note}</p>}
      <ul>
        {order.items.map((item) => (
          <li key={item.id}>
            {item.quantity} × {item.name}
          </li>
        ))}
      </ul>
      {order.status === 'Placed' &&
        (confirm ? (
          <div className="rs-confirm">
            <button onClick={() => setConfirm(false)}>Keep order</button>
            <button
              disabled={busy}
              onClick={() => send({ action: 'status', id: order.id, status: 'Cancelled' })}
            >
              Confirm cancellation
            </button>
          </div>
        ) : (
          <button className="rs-cancel" onClick={() => setConfirm(true)}>
            Cancel order
          </button>
        ))}
    </article>
  )
}

export function Directory({ back, ...props }: Props & { back: () => void }) {
  return (
    <>
      <header className="guide-head">
        <button onClick={back} aria-label="Back to My Stay">
          <CaretRight size={16} aria-hidden />
          My Stay
        </button>
        <h1>Guest directory</h1>
      </header>
      {props.data.roomOnly ? <PrivateDetails {...props} /> : <GuestList {...props} />}
    </>
  )
}

function GuestList({ data, send, busy }: Props) {
  const [term, setTerm] = useState('')
  const [side, setSide] = useState('all')
  const filters = useRef<HTMLDivElement>(null)
  const { guest } = data
  const people = data.directory.filter(
    (g) =>
      (side === 'all' || g.side === side || g.side === 'both') &&
      [g.name, g.family, g.intro, g.room]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(term.toLowerCase().trim()),
  )
  const prefs = {
    listed: guest.listed,
    shareContact: !!guest.stay?.shareContact,
    shareRoom: !!guest.stay?.shareRoom,
  }
  const toggle = (key: keyof typeof prefs, label: string) => (
    <label>
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        disabled={busy}
        checked={prefs[key]}
        onChange={(e) => send({ action: 'listing', ...prefs, [key]: e.target.checked })}
      />
    </label>
  )
  return (
    <div className="people">
      <section className="guide-card sharing">
        <h2>{guest.name}</h2>
        {toggle('listed', 'Show me in the directory')}
        {guest.listed && (
          <>
            {guest.room && toggle('shareRoom', 'Show my room')}
            {guest.stay?.mobile && toggle('shareContact', 'Share my phone number')}
            <p>Other verified guests can see your name, family and introduction.</p>
          </>
        )}
      </section>
      <div className="people-filters" ref={filters}>
        <Search
          label="Search by name or family"
          value={term}
          setValue={(next) => {
            revealResults(filters.current!)
            setTerm(next)
          }}
        />
        <div className="side-filter">
          {[
            ['all', 'All'],
            ['bride', 'Bride’s side'],
            ['groom', 'Groom’s side'],
          ].map(([key, label]) => (
            <button
              key={key}
              aria-pressed={side === key}
              onClick={() => {
                revealResults(filters.current!)
                setSide(key)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ul className="guide-card guest-rows">
        {people.map((p, i) => (
          <li key={i}>
            <div>
              <b>{p.name}</b>
              {p.family && <small>{p.family}</small>}
              {p.intro && <p>{p.intro}</p>}
              {p.room && <small>{roomLabel(p.room)}</small>}
            </div>
            {p.mobile && (
              <a aria-label={'Call ' + p.name} href={'tel:' + p.mobile}>
                <Phone size={21} />
              </a>
            )}
          </li>
        ))}
        {!people.length && (
          <li>{term || side !== 'all' ? 'No matching guests.' : 'No guests have opted in yet.'}</li>
        )}
      </ul>
    </div>
  )
}
