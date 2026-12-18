import { useEffect, useState } from 'react'
import { CalendarPlus, Clock, VenuePin } from '../icons'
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

type Options = { note: string; scheduledFor?: number }
export const defaults: Options = { note: '' }
type Props = {
  closed: boolean
  signIn?: () => void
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
  signIn,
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
  const { count, lines, update } = cart
  const { scheduledFor, note } = options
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
                    </div>
                  )}
                </div>
              )
            })}
            <button className="shop-more" onClick={back} aria-label="Add More Items">
              Forgot something? <b>Add More Items</b>
            </button>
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
          </section>
        </fieldset>
      </div>
      <footer className="rs-checkout">
        {!signIn && (
          <button className="wrong-room" onClick={wrongRoom} disabled={busy}>
            Wrong room? Contact hospitality
          </button>
        )}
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
          disabled={(!signIn && !address.room) || closed || busy || stale || expired}
          onClick={signIn ?? (addressReady ? place : openAddress)}
        >
          {!signIn && !address.room
            ? 'Awaiting room assignment'
            : closed
              ? 'Delivery closed'
              : signIn
                ? 'Sign in to order'
                : busy
                  ? 'Sending…'
                  : addressReady
                    ? 'Place order'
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
