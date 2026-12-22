import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  BellSimple,
  Car,
  CaretRight,
  RoomKey,
  Phone,
  ServiceBell,
  UsersThree,
  VenuePin,
  X,
} from './icons'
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
  setup: ReactNode
  connecting: boolean
  data: GuestSnapshot
  send: Send
  busy: boolean
  room: () => void
  directory: () => void
  alerts: () => void
  initial?: RequestKind | 'help'
  buggyStop?: string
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
  stopName,
  urgent,
  busy,
  send,
  done,
}: {
  kind: RequestKind
  stopName?: string
  urgent: string
  setKind: (type: RequestKind) => void
  busy: boolean
  send: Send
  done: () => void
}) {
  const [note, setNote] = useState('')
  const [pickup, from] = useState('')
  const [destination, to] = useState('')
  const buggy = kind === 'buggy'
  const detailsRequired = ['lost', 'special', 'room'].includes(kind)
  const last = useRef<{ body: string; id: string } | null>(null)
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
        if (detailsRequired && !note.trim()) return
        const request = { kind, note: note.trim(), ...(buggy ? { pickup, destination } : {}) }
        const body = JSON.stringify(request)
        if (last.current?.body !== body) last.current = { body, id: crypto.randomUUID() }
        if (await send({ action: 'request', requestId: last.current.id, request })) done()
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
          {stopName && (
            <div className="stop-choice">
              <p>{stopName}</p>
              <div className="guide-actions">
                <button
                  type="button"
                  aria-pressed={pickup === stopName}
                  onClick={() => {
                    from(stopName)
                    if (destination === stopName) to('')
                  }}
                >
                  Pick me up here
                </button>
                <button
                  type="button"
                  aria-pressed={destination === stopName}
                  onClick={() => {
                    to(stopName)
                    if (pickup === stopName) from('')
                  }}
                >
                  Take me here
                </button>
              </div>
            </div>
          )}
          {stop('Pickup point', pickup, (v) => {
            from(v)
            if (destination === v) to('')
          })}
          {stop('Destination', destination, to, pickup)}
          <p>Wait for transport to confirm your pickup here.</p>
        </>
      )}
      {kind === 'medical' && (
        <a className="guide-action" href={urgent}>
          <Phone size={18} aria-hidden />
          Call now for urgent help
        </a>
      )}
      <label>
        Note to {requestTypes[kind]}
        {detailsRequired && ' (required)'}
        <textarea
          required={detailsRequired}
          maxLength={300}
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={
            kind === 'lost'
              ? 'What did you lose and where?'
              : kind === 'room'
                ? 'Tell us what needs correcting'
                : kind === 'special'
                  ? 'What would you like help with?'
                  : 'Add details if needed'
          }
        />
      </label>
      <button className="guide-action" disabled={busy || (detailsRequired && !note.trim())}>
        {busy ? 'Sending…' : 'Send request'}
        <CaretRight size={17} />
      </button>
    </form>
  )
}

export function Stay({
  data,
  send,
  busy,
  room,
  directory,
  alerts,
  initial,
  buggyStop,
  setup,
  connecting,
}: Props) {
  const { guest, orders, requests = [], settings } = data
  const { stay = {} } = guest
  const [kind, setKind] = useState<RequestKind | undefined>(
    initial === 'help' ? 'special' : initial,
  )
  const [submitted, setSubmitted] = useState(false)
  const page = useRef<HTMLDivElement>(null)
  const previousOffset = useRef(0)
  useLayoutEffect(() => {
    // Switching between a request form and the list is a view change. Restore
    // the position before paint rather than sliding through unrelated cards.
    page.current?.scrollTo({
      top: kind || submitted ? 0 : previousOffset.current,
      behavior: 'instant',
    })
  }, [kind, submitted])
  const ask = (type: RequestKind) => {
    if (!kind) previousOffset.current = page.current?.scrollTop ?? 0
    setKind(type)
    setSubmitted(false)
  }
  const reception = settings?.contacts?.reception ? 'tel:' + settings.contacts.reception : desk
  const phoneList = (
    <section className="guide-card stay-contacts">
      <h2>Call the team</h2>
      <div>
        {contacts.map((name) => {
          const number = settings?.contacts?.[name]
          return (
            <a href={number ? 'tel:' + number : reception} key={name}>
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
    <div className="guide-page stay-page" ref={page}>
      <header className="guide-head">
        <h1>{kind ? (kind === 'special' ? 'Get help' : types[kind]) : 'My stay'}</h1>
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
            stopName={buggyStop}
            urgent={settings?.contacts?.medical ? 'tel:' + settings.contacts.medical : reception}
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
          {!submitted && (
            <>
              <section className="guide-card stay-room">
                <span className="overline">
                  <RoomKey size={18} />
                  {guest.name || 'Your room'}
                </span>
                <button disabled={!guest.room} className="room-link" onClick={room}>
                  <VenuePin size={22} />
                  {roomLabel(guest.room)}
                  <CaretRight size={16} />
                </button>
                <p>
                  {guest.room
                    ? [stay.wing, 'Tap your room to see it on the map'].filter(Boolean).join(' · ')
                    : 'Your room number will appear here once assigned.'}
                </p>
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
                <button
                  className="stay-alerts"
                  aria-haspopup="dialog"
                  onClick={alerts}
                  disabled={connecting}
                >
                  <BellSimple size={19} aria-hidden />
                  {connecting ? 'Connecting…' : 'Wedding alerts'}
                  <CaretRight size={15} aria-hidden />
                </button>
                <button className="stay-alerts" onClick={directory}>
                  <UsersThree size={19} aria-hidden />
                  Guest directory
                  <CaretRight size={15} aria-hidden />
                </button>
                <button className="quiet" onClick={() => ask('room')}>
                  Wrong room? Contact hospitality <CaretRight size={14} />
                </button>
              </section>
              {setup}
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
              <b role="status" data-status={r.status}>
                {r.status}
              </b>
              <p>{roomLabel(r.room)}</p>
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
            <p className="empty-stay">
              {data.roomOnly
                ? 'No requests or orders in this session. Request access to see earlier activity.'
                : 'No requests or orders yet.'}
            </p>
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
