import { useEffect, useRef, useState } from 'react'
import { CaretRight, MagnifyingGlass, ServiceBell, VenuePin, UsersThree, Clock } from '../icons'
import { deliveryPlaces as stops } from '../places'
import {
  categories,
  photoUrl,
  priceLabel,
  roomLabel,
  stages,
  type GuestSnapshot,
  type Product,
  type Send,
  type Order,
  type Guest,
} from './model'

type Tab = 'Menu' | 'Orders' | 'Directory' | 'Basket'
type Line = Pick<Product, 'name' | 'id' | 'price'> & { quantity: number }
type Basket = { key: string; lines: Line[] }
type Props = {
  data: GuestSnapshot
  send: Send
  busy: boolean
  refresh: () => void
  destination?: string
}

const time = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})
const active = (order: Order) => !['Delivered', 'Cancelled'].includes(order.status)

function newBasket(lines: Line[] = []): Basket {
  return { key: crypto.randomUUID(), lines }
}

// Store only product selections in this tab. Never save room, code or delivery notes.
function readBasket(key: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (
      saved?.key &&
      Array.isArray(saved.lines) &&
      saved.lines.every(
        (line: Line) =>
          typeof line?.name === 'string' &&
          typeof line.id === 'string' &&
          Number.isInteger(line.price) &&
          Number.isInteger(line.quantity) &&
          line.quantity > 0 &&
          line.quantity <= 10,
      )
    )
      return saved as Basket
  } catch {
    /* Storage may be disabled. */
  }
  return newBasket()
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
        placeholder={label}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
    </div>
  )
}

function Quantity({
  item,
  quantity,
  update,
  full,
}: {
  item: Pick<Product, 'id' | 'name' | 'price'>
  quantity: number
  full: boolean
  update: (item: Line) => void
}) {
  const set = (value: number) => update({ ...item, quantity: value })
  if (!quantity)
    return (
      <button
        className="rs-add"
        aria-label={'Add ' + item.name}
        disabled={full}
        onClick={() => set(1)}
      >
        Add <span aria-hidden>+</span>
      </button>
    )
  return (
    <div className="rs-quantity" role="group" aria-label={item.name}>
      <button aria-label={'Decrease ' + item.name} onClick={() => set(quantity - 1)}>
        −
      </button>
      <strong aria-live="polite">{quantity}</strong>
      <button
        aria-label={'Increase ' + item.name}
        disabled={full || quantity >= 10}
        onClick={() => set(quantity + 1)}
      >
        +
      </button>
    </div>
  )
}

function OrderCard({ order, send, busy }: { order: Order; send: Send; busy: boolean }) {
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

function Directory({ data, send, busy }: Props) {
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

function Delivery({
  guest,
  venue,
  setVenue,
  detail,
  setDetail,
  note,
  setNote,
}: {
  guest: Guest
  venue: string
  setVenue: (v: string) => void
  detail: string
  setDetail: (v: string) => void
  note: string
  setNote: (v: string) => void
}) {
  return (
    <div className="rs-delivery">
      <label>
        Deliver to
        <select
          value={venue}
          onChange={(e) => {
            setVenue(e.target.value)
            setDetail('')
          }}
        >
          <option value="room">{roomLabel(guest.room)} · My stay</option>
          {stops.map((p) => (
            <option key={p.id} value={p.name}>
              {p.name}
            </option>
          ))}
          <option value="other">Another resort location</option>
        </select>
      </label>
      {venue !== 'room' && (
        <label>
          {venue === 'other' ? 'Where are you?' : 'Meeting point'}
          <input
            value={detail}
            placeholder={
              venue === 'other'
                ? 'e.g. West garden, near the fountain'
                : 'e.g. Table 3, near the steps'
            }
            maxLength={venue === 'other' ? 96 : 93 - venue.length}
            onChange={(e) => setDetail(e.target.value)}
            required
          />
        </label>
      )}
      <label>
        Order note <span>Optional</span>
        <textarea
          rows={2}
          maxLength={180}
          placeholder="Any requests for the team?"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
    </div>
  )
}

export default function GuestShop(props: Props) {
  const { data, send, busy, refresh } = props
  const { guest, products, orders } = data
  const storageKey = 'royal.basket.' + guest.id
  const [basket, setBasket] = useState(() => readBasket(storageKey))
  const [tab, setTab] = useState<Tab>('Menu')
  const [term, setTerm] = useState('')
  const [filter, setFilter] = useState('All')
  const [venue, setVenue] = useState(
    () => stops.find((p) => p.name === props.destination)?.name || 'room',
  )
  const [detail, setDetail] = useState('')
  const [note, setNote] = useState('')
  const [confirmed, setConfirmed] = useState('')
  const [reviewRoom, setReviewRoom] = useState(guest.room)
  const scroll = useRef<HTMLDivElement>(null)
  const lines = basket.lines
  const count = lines.reduce((n, l) => n + l.quantity, 0)
  const total = lines.reduce((n, l) => n + l.price * l.quantity, 0)
  const activeCount = orders.filter(active).length
  const find = (id: string) => products.find((p) => p.id === id)
  const stale = lines.some((l) => find(l.id)?.price !== l.price || find(l.id)?.name !== l.name)
  const review = venue === 'room' && reviewRoom !== guest.room
  const matches = products.filter(
    (p) =>
      (filter === 'All' || p.category === filter) &&
      (p.name + ' ' + p.description + ' ' + p.category)
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  )
  useEffect(() => {
    try {
      if (basket.lines.length) sessionStorage.setItem(storageKey, JSON.stringify(basket))
      else sessionStorage.removeItem(storageKey)
    } catch {
      /* Keep the basket in memory. */
    }
  }, [basket, storageKey])

  function go(next: Tab) {
    setConfirmed('')
    if (next === 'Basket') setReviewRoom(guest.room)
    scroll.current?.scrollTo(0, 0)
    setTab(next)
  }
  function replace(line: Line) {
    const { id, name, price, quantity } = line
    const next = { id, name, price, quantity }
    const items = lines.some((l) => l.id === id)
      ? lines.map((l) => (l.id === id ? next : l))
      : [...lines, next]
    setBasket(newBasket(items.filter((l) => l.quantity > 0)))
  }
  const changed = () => setBasket((b) => newBasket(b.lines))
  const destination =
    venue === 'room' ? 'room' : venue === 'other' ? detail.trim() : venue + ' · ' + detail.trim()
  async function place() {
    if (!count || busy || stale || review || (venue !== 'room' && !detail.trim())) return
    const result = await send({
      action: 'order',
      room: guest.room,
      destination,
      note,
      key: basket.key,
      items: lines,
    })
    if (!result?.orderId) {
      refresh()
      return
    }
    setBasket(newBasket())
    setDetail('')
    setNote('')
    setVenue('room')
    go('Orders')
    setConfirmed(result.orderId)
  }
  return (
    <div className="rs-shop">
      {tab === 'Basket' ? (
        <button className="rs-back" onClick={() => go('Menu')} disabled={busy}>
          <CaretRight size={16} aria-hidden />
          Back to menu
        </button>
      ) : (
        <nav className="rs-tabs" aria-label="Guest services">
          {(['Menu', 'Orders', 'Directory'] as const).map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => go(t)}>
              {t === 'Menu' ? (
                <ServiceBell size={18} aria-hidden />
              ) : t === 'Orders' ? (
                <Clock size={17} aria-hidden />
              ) : (
                <UsersThree size={18} aria-hidden />
              )}
              {t}
              {t === 'Orders' && !!activeCount && <b aria-hidden>{activeCount}</b>}
            </button>
          ))}
        </nav>
      )}
      <div className="rs-scroll" ref={scroll} key={tab}>
        {tab === 'Menu' && (
          <>
            <div className="rs-greeting">
              <h3>Hi, {guest.name.trim().split(/\s+/)[0]}</h3>
              <span>
                <VenuePin size={17} aria-hidden />
                {roomLabel(guest.room)}
              </span>
            </div>
            <p>
              {venue === 'room'
                ? 'Order to your room or a spot around the resort.'
                : venue === 'other'
                  ? 'Delivering to your chosen resort location.'
                  : 'Delivering to ' + venue + '.'}
            </p>
            <Search label="Search food, drinks and essentials" value={term} setValue={setTerm} />
            <div className="rs-filters" role="group" aria-label="Categories">
              {['All', ...categories].map((c) => (
                <button key={c} aria-pressed={filter === c} onClick={() => setFilter(c)}>
                  {c}
                </button>
              ))}
            </div>
            <div className="rs-products">
              {matches.map((item) => {
                const selected = lines.find((l) => l.id === item.id)
                const photo = photoUrl(item.photo)
                return (
                  <article className="rs-item" key={item.id}>
                    <div className="rs-photo">
                      {photo ? (
                        <img
                          alt=""
                          width="176"
                          height="132"
                          src={photo}
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        <ServiceBell size={42} aria-hidden />
                      )}
                    </div>
                    <div className="rs-product-info">
                      <h4>{item.name}</h4>
                      <p>{item.description}</p>
                      <strong>{priceLabel(item.price)}</strong>
                      <Quantity
                        item={selected || item}
                        quantity={selected?.quantity || 0}
                        full={count >= 25}
                        update={replace}
                      />
                    </div>
                  </article>
                )
              })}
            </div>
            {!matches.length && (
              <div className="rs-empty">
                {products.length ? 'No items found.' : 'Nothing is available right now.'}
                {products.length > 0 && (
                  <button
                    onClick={() => {
                      setTerm('')
                      setFilter('All')
                    }}
                  >
                    Show all items
                  </button>
                )}
              </div>
            )}
          </>
        )}
        {tab === 'Basket' && (
          <fieldset disabled={busy} className="rs-basket">
            <h3>Your basket</h3>
            {!count && <p className="rs-empty">Your basket is empty.</p>}
            {lines.map((line) => {
              const product = find(line.id)
              const changedPrice =
                product && (product.price !== line.price || product.name !== line.name)
              return (
                <div className="rs-line" key={line.id}>
                  <div>
                    <strong>{line.name}</strong>
                    <p>{priceLabel(line.quantity * line.price)}</p>
                  </div>
                  {!product ? (
                    <button className="rs-cancel" onClick={() => replace({ ...line, quantity: 0 })}>
                      Unavailable · Remove
                    </button>
                  ) : changedPrice ? (
                    <div className="rs-change">
                      <span>
                        Now {product.name} · {priceLabel(product.price)} each
                      </span>
                      <button onClick={() => replace({ ...product, quantity: line.quantity })}>
                        Accept change
                      </button>
                      <button onClick={() => replace({ ...line, quantity: 0 })}>Remove</button>
                    </div>
                  ) : (
                    <Quantity
                      item={line}
                      quantity={line.quantity}
                      full={count >= 25}
                      update={replace}
                    />
                  )}
                </div>
              )
            })}
            {!!count && (
              <>
                <Delivery
                  guest={guest}
                  venue={venue}
                  setVenue={(v) => {
                    setVenue(v)
                    changed()
                  }}
                  detail={detail}
                  setDetail={(v) => {
                    setDetail(v)
                    changed()
                  }}
                  note={note}
                  setNote={(v) => {
                    setNote(v)
                    changed()
                  }}
                />
                {review && (
                  <button
                    className="rs-change-room"
                    onClick={() => {
                      setReviewRoom(guest.room)
                      changed()
                    }}
                  >
                    Room changed · Confirm {roomLabel(guest.room)}
                  </button>
                )}
                {total > 0 && (
                  <p className="rs-payment">
                    Settle the bill with resort staff. No payment is taken here.
                  </p>
                )}
              </>
            )}
          </fieldset>
        )}
        {tab === 'Orders' && (
          <>
            {confirmed && (
              <div className="rs-success" role="status">
                Order #{confirmed.slice(0, 6).toUpperCase()} sent to the service desk.
              </div>
            )}
            {!orders.length && (
              <div className="rs-empty">
                <Clock size={32} aria-hidden />
                You haven’t ordered yet.<button onClick={() => go('Menu')}>Browse menu</button>
              </div>
            )}
            {orders.map((order) => (
              <OrderCard key={order.id} order={order} send={send} busy={busy} />
            ))}
          </>
        )}
        {tab === 'Directory' && <Directory {...props} />}
      </div>
      {!!count && (tab === 'Menu' || tab === 'Basket') && (
        <footer className="rs-checkout">
          {(count >= 25 || stale) && (
            <small>
              {stale ? 'Your selection changed. Review your basket.' : 'Maximum 25 items per order'}
            </small>
          )}
          <button
            className="rs-action"
            disabled={
              busy ||
              (tab === 'Basket' && (stale || review || (venue !== 'room' && !detail.trim())))
            }
            onClick={() => (tab === 'Menu' ? go('Basket') : place())}
          >
            <span>
              {count} {count === 1 ? 'item' : 'items'} · {priceLabel(total)}
            </span>
            <strong>
              {tab === 'Menu' ? 'View basket' : busy ? 'Sending…' : 'Place order'}
              <CaretRight size={16} aria-hidden />
            </strong>
          </button>
        </footer>
      )}
    </div>
  )
}
