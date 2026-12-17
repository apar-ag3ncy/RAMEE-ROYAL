import { useState } from 'react'
import { MagnifyingGlass, VenuePin } from '../icons'
import { priceLabel, roomLabel, stages, type GuestSnapshot, type Send, type Order } from './model'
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
        placeholder={label}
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
      <h3 role="status">{order.status}</h3>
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

export function Directory({ data, send, busy }: Props) {
  const [term, setTerm] = useState('')
  const { guest } = data
  const people = data.directory.filter((g) =>
    (g.name + ' ' + roomLabel(g.room)).toLowerCase().includes(term.toLowerCase().trim()),
  )
  return (
    <div className="rs-directory">
      <section className="rs-listing">
        <div>
          <h3>{guest.name}</h3>
          <p>{roomLabel(guest.room)}</p>
        </div>
        <label>
          <span>Share my name and room with signed-in guests</span>
          <input
            type="checkbox"
            role="switch"
            disabled={busy}
            checked={guest.listed}
            onChange={(e) => send({ action: 'listing', listed: e.target.checked })}
          />
        </label>
      </section>
      <h3>Guest directory</h3>
      <p>Only guests who choose to share appear here.</p>
      <Search label="Search by name or room" value={term} setValue={setTerm} />
      <ul>
        {people.map((p, i) => (
          <li key={i}>
            <strong>{p.name}</strong>
            <span>{roomLabel(p.room)}</span>
          </li>
        ))}
      </ul>
      {!people.length && (
        <p className="rs-empty">
          {term ? 'No matching guests.' : 'No guests have shared their room yet.'}
        </p>
      )}
    </div>
  )
}
