import { useEffect, useState } from 'react'
import { CalendarPlus, CaretRight, Clock, VenuePin } from '../icons'
import { deliveryPlaces as stops } from '../places'
import { roomLabel, type Guest, type Product } from './model'
import { Sheet, Photo, Quantity, time, type CartActions } from './ShopControls'

export type Address = { venue: string; detail: string; room: string }
export const labelFor = (address: Address) =>
  address.venue === 'room'
    ? roomLabel(address.room)
    : address.venue === 'other'
      ? address.detail
      : address.venue
export const deliverTo = (address: Address) =>
  address.venue === 'room'
    ? 'room'
    : address.venue === 'other'
      ? address.detail
      : address.venue + ' · ' + address.detail

export function AddressSheet({
  guest,
  initial,
  save,
  close,
}: {
  guest: Guest
  initial: Address
  save: (a: Address) => void
  close: () => void
}) {
  const [venue, setVenue] = useState(initial.venue)
  const [detail, setDetail] = useState(initial.detail)
  const other = venue === 'other'
  return (
    <Sheet title="Select Address" close={close}>
      <form
        className="rs-delivery"
        onSubmit={(e) => {
          e.preventDefault()
          save({ venue, detail: detail.trim(), room: guest.room })
        }}
      >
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
            {other ? 'Where are you?' : 'Meeting point'}
            <input
              required
              maxLength={other ? 96 : 93 - venue.length}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder={
                other ? 'e.g. West garden, near the fountain' : 'e.g. Table 3, near the steps'
              }
            />
          </label>
        )}
        <button className="shop-cta" disabled={venue !== 'room' && !detail.trim()}>
          Confirm address
        </button>
      </form>
    </Sheet>
  )
}

function useExpired(when?: number) {
  const [, refresh] = useState(0)
  useEffect(() => {
    if (!when || when <= Date.now()) return
    const timer = window.setTimeout(() => refresh(Date.now()), when - Date.now() + 1)
    return () => window.clearTimeout(timer)
  }, [when])
  return !!when && when <= Date.now()
}

// Epoch boundaries are also half-hour boundaries in Udaipur. Format in IST
// even if a visitor's phone still uses their home time zone.
function Schedule({
  value,
  save,
  close,
}: {
  value?: number
  save: (when?: number) => void
  close: () => void
}) {
  const [selected, setSelected] = useState(value)
  const expired = useExpired(selected)
  const now = Date.now()
  const halfHour = 30 * 60 * 1000
  const first = (Math.floor(now / halfHour) + 1) * halfHour
  const slots = Array.from({ length: 48 }, (_, i) => first + i * halfHour)
  return (
    <Sheet title="Schedule delivery" close={close}>
      <p>Request a time in Udaipur (IST). The team will confirm availability.</p>
      <div className="shop-slots">
        {[undefined, ...slots].map((slot) => (
          <label key={slot || 'now'}>
            <input
              type="radio"
              name="slot"
              checked={selected === slot}
              onChange={() => setSelected(slot)}
            />
            {slot ? time.format(slot) : 'As soon as possible'}
          </label>
        ))}
      </div>
      <button className="shop-cta" disabled={expired} onClick={() => save(selected)}>
        Confirm time
      </button>
    </Sheet>
  )
}

function Jewel() {
  return (
    <svg className="shop-jewel" viewBox="0 0 48 48" width="48" height="48" aria-hidden>
      <path fill="#ffdc92" d="M24 4 41 23 24 44 7 23Z" />
      <path fill="#fff6cc" d="M24 4 18 23H7Z" />
      <path fill="#a45017" d="M7 23H18L24 44Z" />
      <path fill="#ffb248" d="M18 23H30L24 44Z" />
      <path fill="#88501c" d="M30 23H41L24 44Z" />
      <path fill="#f6a730" d="M24 4 41 23H30Z" />
      <path fill="#fff" d="m34 5 1.2 5.8L41 12l-5.8 1.2L34 19l-1.2-5.8L27 12l5.8-1.2Z" />
    </svg>
  )
}

type Options = { note: string; scheduledFor?: number; priority: boolean }
export const defaults: Options = { note: '', priority: false }
type Props = {
  closed: boolean
  wrongRoom: () => void
  cart: CartActions
  products: Product[]
  address: Address
  addressReady: boolean
  openAddress: () => void
  roomChanged: boolean
  options: Options
  change: (value: Partial<Options>) => void
  back: () => void
  place: () => void
  busy: boolean
}
export function Cart({
  closed,
  wrongRoom,
  cart,
  products,
  address,
  addressReady,
  openAddress,
  roomChanged,
  options,
  change,
  back,
  place,
  busy,
}: Props) {
  const [schedule, setSchedule] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const { count, lines, update } = cart
  const { priority, scheduledFor, note } = options
  const find = (id: string) => products.find((p) => p.id === id)
  const stale = lines.some((l) => find(l.id)?.name !== l.name)
  const expired = useExpired(scheduledFor)
  if (!count)
    return (
      <div className="rs-empty shop-empty">
        <h3>Your cart is empty</h3>
        <button className="shop-cta" onClick={back}>
          Add More Items
        </button>
      </div>
    )
  return (
    <>
      <div className="rs-scroll shop-cart">
        <button
          className="shop-savings"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          Compliments of your hosts
          <CaretRight size={13} aria-hidden />
        </button>
        {expanded && (
          <div className="shop-breakdown">
            <span>Items · ₹0</span>
            <span>Delivery · ₹0</span>
            <b>Total · ₹0</b>
          </div>
        )}
        <fieldset disabled={busy}>
          <section className="shop-card">
            <div className="shop-delivering">
              <span className="shop-time">
                <Clock size={22} aria-hidden />
              </span>
              <div>
                <h3>
                  {scheduledFor
                    ? 'Scheduled request'
                    : addressReady
                      ? 'Delivering to ' + labelFor(address)
                      : 'Resort delivery'}
                </h3>
                <p>
                  {count} {count === 1 ? 'item' : 'items'}
                  {scheduledFor ? ' · ' + time.format(scheduledFor) + ' IST' : ''}
                </p>
              </div>
              <button className="shop-calendar" onClick={() => setSchedule(true)}>
                <CalendarPlus size={18} aria-hidden />
                {scheduledFor ? 'Change time' : 'Schedule'}
              </button>
            </div>
            <div className="shop-priority">
              <span>
                <Jewel />
              </span>
              <div>
                <strong>{priority ? 'Priority requested' : 'Get priority delivery'}</strong>
                <p>Subject to availability</p>
              </div>
              <div>
                <button
                  aria-pressed={priority}
                  aria-label={priority ? 'Remove priority' : 'Add priority'}
                  onClick={() => change({ priority: !priority })}
                >
                  {priority ? 'Remove' : 'Add'}
                </button>
                <b>Free</b>
              </div>
            </div>
            {lines.map((line) => {
              const item = find(line.id)
              return (
                <div className="rs-line" key={line.id}>
                  <span className="shop-thumb">
                    <Photo product={item} />
                  </span>
                  <div>
                    <strong>{line.name}</strong>
                    <p>{item?.description}</p>
                  </div>
                  {!item || item.name !== line.name ? (
                    <div className="shop-change">
                      {item && (
                        <button onClick={() => update({ ...line, name: item.name })}>
                          Accept change to {item.name}
                        </button>
                      )}
                      <button onClick={() => update({ ...line, quantity: 0 })}>
                        {item ? 'Remove' : 'Unavailable · Remove'}
                      </button>
                    </div>
                  ) : (
                    <div>
                      <Quantity item={item} cart={cart} />
                      <b>Free</b>
                    </div>
                  )}
                </div>
              )
            })}
            <button className="shop-more" onClick={back} aria-label="Add More Items">
              Forgot something? <b>Add More Items</b>
            </button>
          </section>
          <section className="shop-card shop-offers">
            <h3>Coupons &amp; offers</h3>
            <div>
              <span className="shop-benefit">%</span>
              <div>
                <strong>100% off your order</strong>
                <p>Compliments of your hosts</p>
              </div>
              <b>Applied</b>
            </div>
            <div>
              <span className="shop-benefit">
                <VenuePin size={22} aria-hidden />
              </span>
              <div>
                <strong>Free resort delivery</strong>
                <p>No minimum order</p>
              </div>
              <b>Applied</b>
            </div>
          </section>
          <section className="shop-card shop-note">
            <label>
              Order note <span>Optional</span>
              <textarea
                value={note}
                rows={2}
                placeholder="Any requests for the team?"
                maxLength={180}
                onChange={(e) => change({ note: e.target.value })}
              />
            </label>
            <div>
              <h3>Total to pay</h3>
              <strong>₹0</strong>
            </div>
          </section>
        </fieldset>
      </div>
      <footer className="rs-checkout">
        <button className="wrong-room" onClick={wrongRoom} disabled={busy}>
          Wrong room? Contact hospitality
        </button>
        {stale && <p role="status">An item changed. Review your cart.</p>}
        {expired && (
          <button className="shop-warning" onClick={() => setSchedule(true)}>
            That time has passed. Choose another time.
          </button>
        )}
        {roomChanged && <p role="status">Your room changed. Confirm your new address.</p>}
        {addressReady && (
          <button className="shop-destination" disabled={busy} onClick={openAddress}>
            <VenuePin size={18} aria-hidden />
            <span>
              {labelFor(address)}
              {address.venue !== 'room' && address.venue !== 'other' ? ' · ' + address.detail : ''}
            </span>
            <b>Change</b>
          </button>
        )}
        <button
          className="shop-cta"
          disabled={!address.room || closed || busy || stale || expired}
          onClick={addressReady ? place : openAddress}
        >
          {!address.room
            ? 'Awaiting room assignment'
            : closed
              ? 'Delivery closed'
              : busy
                ? 'Sending…'
                : addressReady
                  ? 'Place order · ₹0'
                  : 'Select Address'}
        </button>
      </footer>
      {schedule && (
        <Schedule
          value={scheduledFor}
          close={() => setSchedule(false)}
          save={(value) => {
            change({ scheduledFor: value })
            setSchedule(false)
          }}
        />
      )}
    </>
  )
}
