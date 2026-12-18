import { useState, type FormEvent } from 'react'
import { CaretRight, landmarkIcons } from '../icons'
import { isRoomNumber, roomNumber } from './room.mjs'
import {
  categories,
  photos,
  photoUrl,
  requestTime,
  roomLabel,
  stageLabel,
  type Guest,
  type Order,
  type Product,
} from './model'
import {
  changed,
  ChangedRecord,
  Empty,
  FormTitle,
  matches,
  Search,
  textField,
  time,
  type DeskProps as Props,
} from './DeskControls'
import { Contacts, Hours, GuestDetails, guestStay } from './DeskSupport'
import { Requests, Transfers, requestActive, teamLabels } from './DeskDispatch'
import Planner from './DeskPlanner'
import type { Team } from './weddingModel'
import './admin.css'

const tools = { Orders, Products, Guests, Requests, Transfers, Events: Planner }
type Tab = keyof typeof tools
const permissions: Record<Team | 'owner', Tab[]> = {
  owner: ['Orders', 'Products', 'Guests', 'Requests', 'Transfers', 'Events'],
  hospitality: ['Requests', 'Guests'],
  mart: ['Orders', 'Products'],
  transport: ['Requests', 'Transfers'],
  planner: ['Events'],
  hotel: ['Requests'],
  medical: ['Requests'],
}
const active = (order: Order) => order.status !== 'Cancelled' && order.status !== 'Delivered'

export default function Admin(props: Props) {
  const team = props.data.team ?? 'owner'
  const tabs = permissions[team]
  const [selected, setTab] = useState<Tab>(tabs[0])
  const tab = tabs.includes(selected) ? selected : tabs[0]
  const Tool = tools[tab]
  const counts: Partial<Record<Tab, number>> = {
    Orders: props.data.orders.filter(active).length,
    Guests: props.data.guests.filter((g) => g.accessRequests?.length).length,
    Requests: props.data.requests?.filter(requestActive).length,
  }
  return (
    <div className="desk">
      {team !== 'owner' && <div className="desk-team">{teamLabels[team]}</div>}
      {tabs.length > 1 && (
        <nav className="desk-tabs" aria-label="Staff tools">
          {tabs.map((t) => {
            const pending = counts[t] ?? 0
            return (
              <button
                key={t}
                aria-pressed={tab === t}
                disabled={props.busy}
                onClick={() => setTab(t)}
              >
                {t}
                {pending > 0 && <span aria-hidden>{pending > 99 ? '99+' : pending}</span>}
              </button>
            )
          })}
        </nav>
      )}
      <section key={team + tab} className="desk-scroll" aria-label={tab}>
        <Tool {...props} />
      </section>
    </div>
  )
}

const advances = {
  Placed: ['Preparing', 'Start packing'],
  Preparing: ['On the way', 'Send for delivery'],
  'On the way': ['Delivered', 'Mark delivered'],
} as const

type TicketProps = Pick<Props, 'send' | 'busy'> & { order: Order }
function Assignment({ order, send, busy }: TicketProps) {
  const [editing, setEditing] = useState(false)
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const assignee = textField(new FormData(e.currentTarget), 'assignee')
    if (await send({ action: 'assign', id: order.id, assignee })) setEditing(false)
  }
  if (editing)
    return (
      <form onSubmit={save} autoComplete="off" className="desk-access">
        <fieldset disabled={busy}>
          <label>
            Delivery staff
            <input name="assignee" maxLength={70} defaultValue={order.assignee} required />
          </label>
          <div className="desk-actions">
            <button type="button" className="desk-light" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button className="desk-primary">Assign</button>
          </div>
        </fieldset>
      </form>
    )
  return (
    <div className="desk-bar">
      <small>{order.assignee ? 'Assigned to ' + order.assignee : 'Unassigned'}</small>
      <button className="desk-light" disabled={busy} onClick={() => setEditing(true)}>
        {order.assignee ? 'Reassign' : 'Assign delivery'}
      </button>
    </div>
  )
}

function Ticket({ order, send, busy }: TicketProps) {
  const [cancel, setCancel] = useState(false)
  const { id, status } = order
  const next = status === 'Cancelled' || status === 'Delivered' ? null : advances[status]
  const code = '#' + id.slice(0, 6).toUpperCase()
  return (
    <article className="desk-ticket" aria-label={'Order ' + code}>
      <div className="desk-row">
        <small>
          {code} · {time.format(order.createdAt)}
        </small>
        <strong className="desk-state" data-state={status}>
          {stageLabel[status]}
        </strong>
      </div>
      <h3>{order.destination}</h3>
      <p>
        {order.name}
        {order.destination !== roomLabel(order.room) && ' · ' + roomLabel(order.room)}
      </p>
      {order.scheduledFor && (
        <div className="desk-request">
          <time dateTime={new Date(order.scheduledFor).toISOString()}>
            Requested for {time.format(order.scheduledFor)} IST
          </time>
        </div>
      )}
      <ul>
        {order.items.map((item) => (
          <li className="desk-row" key={item.id}>
            {item.quantity} × {item.name}
          </li>
        ))}
      </ul>
      {order.note && <p className="desk-message">{order.note}</p>}
      {next ? (
        <Assignment key={order.assignee} order={order} send={send} busy={busy} />
      ) : (
        <>
          {order.assignee && <small>Assigned to {order.assignee}</small>}
          {order.updatedAt && <small>Closed · {time.format(order.updatedAt)}</small>}
        </>
      )}
      {next && (
        <div className="desk-actions">
          {cancel ? (
            <>
              <p>
                Cancel order {code} for {order.name}?
              </p>
              <button className="desk-light" disabled={busy} onClick={() => setCancel(false)}>
                Keep order
              </button>
              <button
                className="desk-danger"
                disabled={busy}
                onClick={() => send({ action: 'status', id, status: 'Cancelled' })}
              >
                Yes, cancel
              </button>
            </>
          ) : (
            <>
              <button disabled={busy} onClick={() => setCancel(true)}>
                Cancel order
              </button>
              <button
                className="desk-primary"
                disabled={busy}
                onClick={() => send({ action: 'status', id, status: next[0] })}
              >
                {next[1]}
              </button>
            </>
          )}
        </div>
      )}
    </article>
  )
}

function Orders({ data, send, busy }: Props) {
  const [history, setHistory] = useState(false)
  const [query, setQuery] = useState('')
  const show = data.orders.filter((o) => active(o) !== history)
  const tickets = show
    .filter((o) =>
      matches(query, '#' + o.id, o.name, roomLabel(o.room), o.destination, o.assignee ?? ''),
    )
    .sort((a, b) =>
      history
        ? (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt)
        : (a.scheduledFor ?? a.createdAt) - (b.scheduledFor ?? b.createdAt),
    )
  return (
    <>
      <div className="desk-bar">
        <h3>
          {history ? 'History' : 'Active'} · {show.length}
        </h3>
        <button
          className="desk-light"
          onClick={() => {
            setHistory(!history)
            setQuery('')
          }}
        >
          {history ? 'View active' : 'History'} <CaretRight size={14} aria-hidden />
        </button>
      </div>
      {(show.length > 0 || query) && (
        <Search label="Order, name or room" value={query} change={setQuery} />
      )}
      {tickets.length === 0 && (
        <Empty
          query={query}
          message={history ? 'No completed or cancelled orders.' : 'New orders will appear here.'}
        />
      )}
      {tickets.map((o) => (
        <Ticket key={o.id + o.status} order={o} busy={busy} send={send} />
      ))}
    </>
  )
}

const photoNames = {
  kurkure: 'Kurkure',
  dairymilk: 'Dairy Milk',
  bhujia: 'Bhujia',
  aampanna: 'Aam Panna',
  goodday: 'Good Day',
  coffee: 'Coffee',
  tictac: 'Tic Tac',
  wipes: 'Wet Wipes',
  lipbalm: 'Lip Balm',
  bandaid: 'Band-Aid',
  crocin: 'Crocin',
  ors: 'ORS',
  chai: 'Chai',
  breakfast: 'Breakfast',
  tacos: 'Tacos',
  lunch: 'Lunch',
  water: 'Water',
  towels: 'Towels',
  dental: 'Dental kit',
  pads: 'Sanitary pads',
  hairties: 'Hair ties',
  pins: 'Safety pins',
  tape: 'Fashion tape',
  sewing: 'Sewing kit',
  cable: 'Charging cable',
  powerbank: 'Powerbank',
  none: 'No photo',
}
function Photo({ photo }: { photo: Product['photo'] }) {
  const url = photoUrl(photo)
  return url ? (
    <img className="desk-photo" src={url} alt="" loading="lazy" />
  ) : (
    <span className="desk-photo">
      <landmarkIcons.reception size={24} aria-hidden />
    </span>
  )
}

function Availability({
  label,
  available,
  change,
  busy,
}: {
  label: string
  available: boolean
  change: () => void
  busy: boolean
}) {
  return (
    <button
      type="button"
      className="desk-switch"
      role="switch"
      aria-label={label}
      aria-checked={available}
      disabled={busy}
      onClick={change}
    >
      <span />
      {available ? 'Available' : 'Hidden'}
    </button>
  )
}

function ProductForm({
  product,
  send,
  busy,
  close,
}: Pick<Props, 'send' | 'busy'> & { product?: Product; close: () => void }) {
  const [photo, setPhoto] = useState<Product['photo']>(product?.photo ?? 'none')
  const [available, setAvailable] = useState(product?.available ?? true)
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    if (
      await send({
        action: 'saveProduct',
        product: {
          id: product?.id,
          name: String(fields.get('name')).trim(),
          category: fields.get('category') as Product['category'],
          photo,
          available,
          price: 0,
          description: String(fields.get('description')).trim(),
        },
      })
    )
      close()
  }
  return (
    <form onSubmit={save} autoComplete="off">
      <FormTitle title={product ? 'Edit product' : 'Add product'} close={close} busy={busy} />
      <fieldset disabled={busy}>
        <label>
          Product name
          <input name="name" required maxLength={70} defaultValue={product?.name} />
        </label>
        <label>
          Category
          <select name="category" aria-label="Category" defaultValue={product?.category}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Description
          <textarea
            name="description"
            rows={2}
            maxLength={140}
            defaultValue={product?.description}
          />
        </label>
        <label>
          Photo
          <span className="desk-row">
            <Photo photo={photo} />
            <select
              aria-label="Photo"
              value={photo}
              onChange={(e) => setPhoto(e.target.value as Product['photo'])}
            >
              {photos.map((p) => (
                <option key={p} value={p}>
                  {photoNames[p]}
                </option>
              ))}
            </select>
          </span>
        </label>
        <div className="desk-row">
          Guest menu
          <Availability
            label="Available to guests"
            available={available}
            busy={busy}
            change={() => setAvailable(!available)}
          />
        </div>
        <button className="desk-primary" type="submit">
          Save product
        </button>
      </fieldset>
    </form>
  )
}

function Products({ data, send, busy }: Props) {
  const [query, setQuery] = useState('')
  const [edit, setEdit] = useState<Product | 'new' | null>(null)
  if (edit && edit !== 'new' && changed(edit, data.products))
    return <ChangedRecord close={() => setEdit(null)} />
  if (edit)
    return (
      <ProductForm
        product={edit === 'new' ? undefined : edit}
        busy={busy}
        send={send}
        close={() => setEdit(null)}
      />
    )
  const list = data.products.filter((p) => matches(query, p.name, p.category, p.description))
  return (
    <>
      <div className="desk-bar">
        <h3>Menu · {data.products.length}</h3>
        <button className="desk-primary" disabled={busy} onClick={() => setEdit('new')}>
          Add product
        </button>
      </div>
      <Hours data={data} send={send} busy={busy} />
      <Search label="Find a product" value={query} change={setQuery} />
      {!list.length && <Empty query={query} message="Add a product to start taking orders." />}
      {list.map((p) => (
        <div key={p.id} className="desk-product">
          <button
            className="desk-edit"
            aria-label={'Edit ' + p.name}
            disabled={busy}
            onClick={() => setEdit(p)}
          >
            <Photo photo={p.photo} />
            <span>
              {p.name}
              <CaretRight size={13} aria-hidden />
              <small>{p.category}</small>
            </span>
          </button>
          <Availability
            label={'Available · ' + p.name}
            available={p.available}
            busy={busy}
            change={() =>
              send({ action: 'saveProduct', product: { ...p, available: !p.available } })
            }
          />
        </div>
      ))}
    </>
  )
}

const accessActions = {
  signOutGuest: [
    'Sign this guest out on all devices? They can sign in again with their room number.',
    'Sign out all',
  ],
  revoke: ['Sign this guest out and remove them from the shared directory?', 'Yes, revoke'],
  restore: ['Allow this guest to sign in with their assigned room again?', 'Restore'],
}

function GuestForm({
  guest,
  guests,
  send,
  busy,
  close,
}: Pick<Props, 'send' | 'busy'> & { guest?: Guest; guests: Guest[]; close: () => void }) {
  const [name, setName] = useState(guest?.name ?? '')
  const [room, setRoom] = useState(guest?.room ?? '')
  const assigned = room.trim().replace(/\s+/g, ' ')
  const invalidRoom = !!assigned && !isRoomNumber(assigned)
  const [confirm, setConfirm] = useState<keyof typeof accessActions | null>(null)
  const [device, setDevice] = useState<string>()
  const [stayEdited, setStayEdited] = useState(false)
  const modified = stayEdited || name !== guest?.name || room !== guest?.room
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (invalidRoom || !name.trim()) return
    const result = await send({
      action: 'saveGuest',
      id: guest?.id,
      name: name.trim(),
      room: assigned,
      stay: guestStay(new FormData(e.currentTarget)),
    })
    if (result) close()
  }
  async function updateAccess() {
    if (!guest || !confirm) return
    const result = await send({ action: confirm, id: guest.id })
    if (result) close()
  }
  if (guest && changed(guest, guests)) return <ChangedRecord close={close} />
  const pending = guest?.accessRequests?.find((r) => r.id === device)
  return (
    <>
      <form onSubmit={save} autoComplete="off">
        <FormTitle title={guest ? 'Guest details' : 'Add guest'} close={close} busy={busy} />
        <fieldset disabled={busy || !!confirm || !!pending}>
          <label>
            Guest name
            <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={70} />
          </label>
          <label>
            Room or suite
            <input
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              maxLength={32}
              placeholder="Leave blank if unassigned"
              aria-invalid={invalidRoom}
              aria-describedby="room-guidance"
            />
          </label>
          <small id="room-guidance" className={invalidRoom ? 'desk-error' : undefined}>
            {invalidRoom
              ? 'Enter a room number such as 204 or Suite 42.'
              : assigned
                ? `Sign-in number · ${roomNumber(assigned)}. Only shared rooms need a name too.`
                : 'Assign a room to enable guest sign-in.'}
          </small>
          <GuestDetails guest={guest} onEdit={() => setStayEdited(true)} />
          {guest?.listed && (name !== guest.name || room !== guest.room) && (
            <p>Saving changes makes this entry private until the guest shares it again.</p>
          )}
          {modified && (
            <button className="desk-primary" type="submit" disabled={invalidRoom || !name.trim()}>
              Save guest
            </button>
          )}
        </fieldset>
      </form>
      {guest && !modified && (
        <div className="desk-access">
          <strong>{guest.active ? 'Guest access' : 'Access revoked'}</strong>
          {pending ? (
            <>
              <p>
                Check {guest.name}’s identity in person. Match the request time on the guest’s
                phone to {requestTime.format(pending.createdAt)} IST before sharing private details.
              </p>
              <div className="desk-actions">
                <button className="desk-light" disabled={busy} onClick={() => setDevice(undefined)}>
                  Go back
                </button>
                <button
                  className="desk-primary"
                  disabled={busy}
                  onClick={async () => {
                    if (await send({ action: 'approveDevice', id: pending.id })) close()
                  }}
                >
                  Confirm approval
                </button>
              </div>
            </>
          ) : confirm ? (
            <>
              <p>{accessActions[confirm][0]}</p>
              <div className="desk-actions">
                <button className="desk-light" disabled={busy} onClick={() => setConfirm(null)}>
                  Go back
                </button>
                <button
                  className={confirm === 'revoke' ? 'desk-danger' : 'desk-primary'}
                  disabled={busy}
                  onClick={updateAccess}
                >
                  {accessActions[confirm][1]}
                </button>
              </div>
            </>
          ) : (
            <>
              {guest.accessRequests?.map((req) => (
                <div className="desk-bar" key={req.id}>
                  <small>Requested at {requestTime.format(req.createdAt)} IST</small>
                  <button
                    className="desk-primary"
                    disabled={busy}
                    onClick={() => setDevice(req.id)}
                  >
                    Approve device
                  </button>
                </div>
              ))}
              {guest.active && (
                <p>
                  {guest.listed ? 'Visible in the guest directory.' : 'Hidden from other guests.'}
                </p>
              )}
              <div className="desk-actions">
                <button
                  disabled={busy}
                  className="desk-light"
                  onClick={() => setConfirm(guest.active ? 'signOutGuest' : 'restore')}
                >
                  {guest.active ? 'Sign out devices' : 'Restore access'}
                </button>
                {guest.active && (
                  <button
                    disabled={busy}
                    className="desk-danger"
                    onClick={() => setConfirm('revoke')}
                  >
                    Revoke access
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </>
  )
}

function Guests({ data, send, busy }: Props) {
  const [query, setQuery] = useState('')
  const [edit, setEdit] = useState<Guest | 'new' | null>(null)
  if (edit)
    return (
      <GuestForm
        guest={edit === 'new' ? undefined : edit}
        guests={data.guests}
        busy={busy}
        send={send}
        close={() => setEdit(null)}
      />
    )
  const list = data.guests.filter((g) =>
    matches(query, g.name, roomLabel(g.room), g.stay?.mobile ?? '', g.stay?.family ?? ''),
  )
  return (
    <>
      <div className="desk-bar">
        <h3>Guests · {data.guests.length}</h3>
        <button className="desk-primary" disabled={busy} onClick={() => setEdit('new')}>
          Add guest
        </button>
      </div>
      <Contacts data={data} send={send} busy={busy} />
      <Search label="Find a guest or room" value={query} change={setQuery} />
      {!list.length && (
        <Empty query={query} message="Assign a room to let a guest sign in." />
      )}
      {list.map((g) => (
        <button className="desk-guest" key={g.id} disabled={busy} onClick={() => setEdit(g)}>
          <span>
            {g.name}
            <small>
              {roomLabel(g.room)}
              {!!g.accessRequests?.length && ' · Device approval requested'}
              {g.stay?.wing && ' · ' + g.stay.wing}
            </small>
            {g.stay?.rsvp && (
              <small>
                RSVP · {{ yes: 'Attending', no: 'Declined', maybe: 'Maybe' }[g.stay.rsvp]}
              </small>
            )}
          </span>
          {!g.active && (
            <span className="desk-state" data-state="Revoked">
              Revoked
            </span>
          )}
          <CaretRight size={17} aria-hidden />
        </button>
      ))}
    </>
  )
}
