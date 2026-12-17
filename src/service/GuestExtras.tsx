import { useState } from 'react'
import { MagnifyingGlass, VenuePin, Phone } from '../icons'
import {
  priceLabel,
  roomLabel,
  stages,
  stageLabel,
  type GuestSnapshot,
  type Send,
  type Order,
} from './model'
import { time } from './ShopControls'

type Props = { data: GuestSnapshot; send: Send; busy: boolean }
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
  return (
    <article className="rs-order">
      <header>
        <strong>#{order.id.slice(0, 6).toUpperCase()}</strong>
        <time>{time.format(order.createdAt)}</time>
      </header>
      <h3 role="status">{stageLabel[order.status]}</h3>
      {step >= 0 && (
        <div className="rs-progress" aria-hidden>
          {stages.map((s, i) => (
            <i key={s} className={i <= step ? 'done' : ''} />
          ))}
        </div>
      )}
      <p className="rs-location">
        <VenuePin size={17} aria-hidden />
        {order.destination}
      </p>
      {order.scheduledFor && <p>Requested for {time.format(order.scheduledFor)} IST</p>}
      {order.priority && <p>Priority requested</p>}
      {order.note && <p>{order.note}</p>}
      <ul>
        {order.items.map((item) => (
          <li key={item.id}>
            <span>
              {item.quantity} × {item.name}
            </span>
            <span>{priceLabel(item.price * item.quantity)}</span>
          </li>
        ))}
      </ul>
      <footer>
        <strong>Total</strong>
        <strong>{priceLabel(order.total)}</strong>
      </footer>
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

export function Directory({
  data,
  send,
  busy,
  room,
}: Props & { room: (id: string, number: string) => void }) {
  const [term, setTerm] = useState('')
  const [side, setSide] = useState('all')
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
      <h2>Guest directory</h2>
      <Search label="Search by name or family" value={term} setValue={setTerm} />
      <div className="side-filter">
        {[
          ['all', 'All'],
          ['bride', 'Bride’s side'],
          ['groom', 'Groom’s side'],
        ].map(([key, label]) => (
          <button key={key} aria-pressed={side === key} onClick={() => setSide(key)}>
            {label}
          </button>
        ))}
      </div>
      <ul className="guide-card guest-rows">
        {people.map((p, i) => (
          <li key={i}>
            <div>
              <b>{p.name}</b>
              {p.family && <small>{p.family}</small>}
              {p.intro && <p>{p.intro}</p>}
            </div>
            {p.room && (
              <button onClick={() => room(p.roomPlaceId || 'rooms', p.room!)}>
                <VenuePin size={18} />
                {roomLabel(p.room)}
              </button>
            )}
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
