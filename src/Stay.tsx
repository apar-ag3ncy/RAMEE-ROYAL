import { useState } from 'react'
import { Car, CaretRight, RoomKey, Phone, ServiceBell, VenuePin, X } from './icons'
import { buggyPlaces, desk } from './places'
import { OrderCard, PrivateDetails } from './service/GuestExtras'
import { time } from './service/ShopControls'
import { roomLabel, type GuestSnapshot, type Send } from './service/model'
import { requestTypes, type RequestKind, type Transfer } from './service/weddingModel'

const types: Record<RequestKind, string> = {
  buggy: 'Request a buggy',
  transfer: 'Transfer help',
  housekeeping: 'Housekeeping',
  towels: 'Extra towels',
  luggage: 'Luggage pickup',
  checkout: 'Checkout help',
  medical: 'Medical help',
  lost: 'Lost property',
  special: 'Special request',
  room: 'Room correction',
}
const contacts = ['reception', 'hospitality', 'transport', 'medical'] as const
type Props = {
  data: GuestSnapshot
  send: Send
  busy: boolean
  room: (id: string, number: string) => void
  initial?: RequestKind | 'help'
}

function TransferInfo({ trip }: { trip?: Transfer }) {
  if (!trip || !Object.values(trip).some(Boolean)) return <p>Awaiting transport details</p>
  return (
    <div className="trip">
      {trip.time && <b>{trip.time}</b>}
      {trip.pickup && <p>Pickup · {trip.pickup}</p>}
      {trip.vehicle && <p>Vehicle · {trip.vehicle}</p>}
      {trip.phone ? (
        <a href={'tel:' + trip.phone}>
          <Phone size={16} />
          {trip.driver || 'Driver'} · {trip.phone}
        </a>
      ) : (
        trip.driver && <p>{trip.driver}</p>
      )}
    </div>
  )
}

function HelpForm({
  kind,
  setKind,
  busy,
  send,
  done,
}: {
  kind: RequestKind
  setKind: (type: RequestKind) => void
  busy: boolean
  send: Send
  done: () => void
}) {
  const [note, setNote] = useState('')
  const [pickup, from] = useState('')
  const [destination, to] = useState('')
  const buggy = kind === 'buggy'
  function stop(label: string, value: string, choose: (v: string) => void, except?: string) {
    return (
      <label>
        {label}
        <select value={value} required onChange={(e) => choose(e.target.value)}>
          <option value="">Select a location</option>
          {buggyPlaces
            .filter((p) => p.name !== except)
            .map((p) => (
              <option key={p.id}>{p.name}</option>
            ))}
        </select>
      </label>
    )
  }
  return (
    <form
      className="guide-card help-form"
      onSubmit={async (e) => {
        e.preventDefault()
        if (
          await send({
            action: 'request',
            request: { kind, note: note.trim(), ...(buggy ? { pickup, destination } : {}) },
          })
        )
          done()
      }}
    >
      <label>
        How can we help?
        <select value={kind} onChange={(e) => setKind(e.target.value as RequestKind)}>
          {Object.entries(types).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {buggy && (
        <>
          {stop('Pickup point', pickup, (v) => {
            from(v)
            if (destination === v) to('')
          })}
          {stop('Destination', destination, to, pickup)}
          <p>Wait for transport to confirm your pickup here.</p>
        </>
      )}
      {kind === 'medical' && (
        <p>For urgent help, call the desk directly. Requests are reviewed by the medical team.</p>
      )}
      <label>
        Note to {requestTypes[kind]}
        <textarea
          maxLength={300}
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={
            kind === 'lost'
              ? 'What did you lose and where?'
              : kind === 'room'
                ? 'Tell us what needs correcting'
                : 'Add details if needed'
          }
        />
      </label>
      <button className="guide-action" disabled={busy}>
        {busy ? 'Sending…' : 'Send request'}
        <CaretRight size={17} />
      </button>
    </form>
  )
}

export function Stay({ data, send, busy, room, initial }: Props) {
  const { guest, orders, requests = [], settings } = data
  const { stay = {} } = guest
  const [kind, setKind] = useState<RequestKind | undefined>(
    initial === 'help' ? 'special' : initial,
  )
  const [submitted, setSubmitted] = useState(false)
  const ask = (type: RequestKind) => {
    setKind(type)
    setSubmitted(false)
    document.querySelector('.stay-page')?.scrollTo(0, 0)
  }
  const phoneList = (
    <section className="guide-card stay-contacts">
      <h2>Get help</h2>
      <div>
        {contacts.map((name) => {
          const number = settings?.contacts?.[name]
          return (
            <a href={number ? 'tel:' + number : desk} key={name}>
              <Phone size={17} />
              <span>
                {name}
                {!number && name !== 'reception' && <small>Via reception</small>}
              </span>
            </a>
          )
        })}
      </div>
      {!kind && (
        <div>
          {(['special', 'lost', 'medical', 'buggy'] as const).map((k) => (
            <button key={k} onClick={() => ask(k)}>
              {types[k]}
            </button>
          ))}
        </div>
      )}
    </section>
  )
  return (
    <div className="guide-page stay-page">
      <header className="guide-head">
        <h1>{kind ? 'Get help' : 'My stay'}</h1>
        {kind ? (
          <button aria-label="Back to my stay" onClick={() => setKind(undefined)}>
            <X size={21} />
          </button>
        ) : (
          <button disabled={busy} onClick={() => send({ action: 'logout' })}>
            Sign out
          </button>
        )}
      </header>
      {kind ? (
        <>
          <HelpForm
            key={kind}
            kind={kind}
            setKind={ask}
            busy={busy}
            send={send}
            done={() => {
              setKind(undefined)
              setSubmitted(true)
            }}
          />
          {phoneList}
        </>
      ) : (
        <>
          {submitted && (
            <div role="status" className="guide-card">
              Request received. Follow updates below.
            </div>
          )}
          {!submitted && (
            <>
              <section className="guide-card stay-room">
                <span className="overline">
                  <RoomKey size={18} />
                  {guest.name || 'Your room'}
                </span>
                <button
                  disabled={!guest.room}
                  className="room-link"
                  onClick={() => room(stay.roomPlaceId || 'rooms', guest.room)}
                >
                  <VenuePin size={22} />
                  {roomLabel(guest.room)}
                  <CaretRight size={16} />
                </button>
                <p>{stay.wing || 'Wing to be confirmed'}</p>
                <dl>
                  <dt>Checkout</dt>
                  <dd>{stay.checkout || 'To be confirmed'}</dd>
                  {!data.roomOnly && (
                    <>
                      <dt>Wi-Fi</dt>
                      <dd>{stay.wifi || 'Ask reception'}</dd>
                    </>
                  )}
                </dl>
                <button className="quiet" onClick={() => ask('room')}>
                  Wrong room? Contact hospitality <CaretRight size={14} />
                </button>
              </section>
              <section className="guide-card room-actions">
                <h2>
                  <ServiceBell size={20} />
                  Room requests
                </h2>
                <div>
                  {(['housekeeping', 'towels', 'luggage', 'checkout'] as const).map((k) => (
                    <button key={k} onClick={() => ask(k)}>
                      {types[k]}
                    </button>
                  ))}
                </div>
              </section>
              {data.roomOnly ? (
                <PrivateDetails data={data} send={send} busy={busy} />
              ) : (
                <section className="guide-card">
                  <h2>
                    <Car size={21} />
                    My transfers
                  </h2>
                  <h3>Arrival</h3>
                  <TransferInfo trip={stay.arrival} />
                  <h3>Departure</h3>
                  <TransferInfo trip={stay.departure} />
                  <button className="quiet" onClick={() => ask('transfer')}>
                    Contact transport <CaretRight size={16} />
                  </button>
                </section>
              )}
              {phoneList}
            </>
          )}
          <h2 className="stay-activity">My requests &amp; orders</h2>
          {requests.map((r) => (
            <article key={r.id} className="guide-card request-card">
              <small>
                {time.format(r.createdAt)} · {r.team}
              </small>
              <h3>{types[r.kind]}</h3>
              <b data-status={r.status}>{r.status}</b>
              {r.pickup && (
                <p>
                  {r.pickup} → {r.destination}
                </p>
              )}
              {r.note && <p>{r.note}</p>}
              {r.reply && <p className="reply">{r.reply}</p>}
              {r.transport && <TransferInfo trip={r.transport} />}
            </article>
          ))}
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} send={send} busy={busy} />
          ))}
          {!requests.length && !orders.length && (
            <p className="empty-stay">No requests or orders yet.</p>
          )}
          {submitted && (
            <button className="guide-action" onClick={() => setSubmitted(false)}>
              Back to my stay
            </button>
          )}
        </>
      )}
    </div>
  )
}
