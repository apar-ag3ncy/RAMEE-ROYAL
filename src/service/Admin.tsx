import { useState, type FormEvent } from 'react'
import { CaretRight, MagnifyingGlass, landmarkIcons } from '../icons'
import {
  categories,
  photos,
  photoUrl,
  priceLabel,
  roomLabel,
  type AdminSnapshot,
  type Guest,
  type Order,
  type Product,
  type Send,
} from './model'
import './admin.css'

type Props = { data: AdminSnapshot; busy: boolean; send: Send }
const tabs = ['Orders', 'Products', 'Guests'] as const
const active = (order: Order) => order.status !== 'Cancelled' && order.status !== 'Delivered'
const time = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})

export default function Admin(props: Props) {
  const [tab, setTab] = useState<(typeof tabs)[number]>('Orders')
  const pending = props.data.orders.filter(active).length
  return (
    <div className="desk">
      <nav className="desk-tabs" aria-label="Staff tools">
        {tabs.map((t) => (
          <button key={t} aria-pressed={tab === t} disabled={props.busy} onClick={() => setTab(t)}>
            {t}
            {t === 'Orders' && pending > 0 && (
              <span aria-hidden>{pending > 99 ? '99+' : pending}</span>
            )}
          </button>
        ))}
      </nav>
      <section key={tab} className="desk-scroll" aria-label={tab}>
        {tab === 'Orders' && <Orders {...props} />}
        {tab === 'Products' && <Products {...props} />}
        {tab === 'Guests' && <Guests {...props} />}
      </section>
    </div>
  )
}

function matches(query: string, ...fields: string[]) {
  return fields.join(' ').toLowerCase().includes(query.trim().toLowerCase())
}

// Keep an open editor from silently overwriting a change picked up by polling.
function changed<T extends Guest | Product>(initial: T, records: T[]) {
  const latest = records.find((record) => record.id === initial.id)
  return !latest || (Object.keys(initial) as (keyof T)[]).some((k) => initial[k] !== latest[k])
}

function ChangedRecord({ close }: { close: () => void }) {
  return (
    <div className="desk-empty" role="alert">
      <p>These details have changed. Open the entry again to see the latest version.</p>
      <button className="desk-light" onClick={close}>
        Back to list
      </button>
    </div>
  )
}

function Search({
  label,
  value,
  change,
}: {
  label: string
  value: string
  change: (q: string) => void
}) {
  return (
    <label className="desk-search">
      <MagnifyingGlass size={19} aria-hidden />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => change(e.target.value)}
        autoComplete="off"
      />
    </label>
  )
}

function Empty({ query, message }: { query: string; message: string }) {
  return (
    <div className="desk-empty" role="status">
      {query ? (
        <MagnifyingGlass size={32} aria-hidden />
      ) : (
        <landmarkIcons.reception size={36} aria-hidden />
      )}
      <p>{query ? 'No matches. Try a different search.' : message}</p>
    </div>
  )
}

const advances = {
  Placed: ['Preparing', 'Start preparing'],
  Preparing: ['On the way', 'Send for delivery'],
  'On the way': ['Delivered', 'Mark delivered'],
} as const

function Ticket({ order, send, busy }: Pick<Props, 'send' | 'busy'> & { order: Order }) {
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
          {status}
        </strong>
      </div>
      <h3>{order.destination}</h3>
      <p>
        {order.name}
        {order.destination !== roomLabel(order.room) && ' · ' + roomLabel(order.room)}
      </p>
      {(order.scheduledFor || order.priority) && (
        <div className="desk-request">
          {order.priority && <strong>Priority requested</strong>}
          {order.scheduledFor && (
            <time dateTime={new Date(order.scheduledFor).toISOString()}>
              Requested for {time.format(order.scheduledFor)} IST
            </time>
          )}
        </div>
      )}
      <ul>
        {order.items.map((item) => (
          <li className="desk-row" key={item.id}>
            <span>
              {item.quantity} × {item.name}
            </span>
            <span>{item.price ? priceLabel(item.price * item.quantity) : 'Included'}</span>
          </li>
        ))}
      </ul>
      <div className="desk-row">
        <span>Total</span>
        <strong>{priceLabel(order.total)}</strong>
      </div>
      {order.note && <p className="desk-message">{order.note}</p>}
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
  const now = Date.now()
  const urgent = (order: Order) => Number(!!order.priority && (order.scheduledFor ?? 0) <= now)
  const tickets = show
    .filter((o) => matches(query, '#' + o.id, o.name, roomLabel(o.room), o.destination))
    .sort((a, b) =>
      history
        ? b.createdAt - a.createdAt
        : urgent(b) - urgent(a) ||
          (a.scheduledFor ?? a.createdAt) - (b.scheduledFor ?? b.createdAt),
    )
  return (
    <>
      <div className="desk-bar">
        <h3>
          {history ? 'History' : 'Active orders'} · {show.length}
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

function focusTitle(title: HTMLHeadingElement | null) {
  title?.focus()
}

function FormTitle({ title, close, busy }: { title: string; close: () => void; busy: boolean }) {
  return (
    <div className="desk-bar">
      <h3 tabIndex={-1} ref={focusTitle}>
        {title}
      </h3>
      <button className="desk-light" type="button" disabled={busy} onClick={close}>
        Cancel
      </button>
    </div>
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
        <small>
          {product?.deskOnly
            ? 'Guests contact the hospitality desk for this item.'
            : 'All items and delivery are complimentary.'}
        </small>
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
              {photos
                .filter((p) => p !== 'crocin' || product?.deskOnly)
                .map((p) => (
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
              <small>
                {p.category} · {p.deskOnly ? 'Hospitality desk' : priceLabel(p.price)}
              </small>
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

// Never cache an issued sign-in code in local or session storage.
function Issued({
  code,
  name,
  room,
  close,
}: {
  code: string
  name: string
  room: string
  close: () => void
}) {
  const [copyLabel, setCopyLabel] = useState('Copy code')
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopyLabel('Copied')
    } catch {
      setCopyLabel('Select the code to copy it')
    }
  }
  return (
    <div className="desk-issued">
      <landmarkIcons.rooms size={34} aria-hidden />
      <h3 tabIndex={-1} ref={focusTitle}>
        Guest access code
      </h3>
      <p>
        {name} · {roomLabel(room)}
      </p>
      <code>{code}</code>
      <p>Give this code privately to the guest. It only appears here once.</p>
      <div className="desk-actions">
        <button className="desk-light" onClick={copy} aria-live="polite">
          {copyLabel}
        </button>
        <button className="desk-primary" onClick={close}>
          Done
        </button>
      </div>
    </div>
  )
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
  const [code, setCode] = useState('')
  const [confirm, setConfirm] = useState<'resetCode' | 'revoke' | null>(null)
  const modified = name !== guest?.name || room !== guest?.room
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const result = await send({
      action: 'saveGuest',
      id: guest?.id,
      name: name.trim(),
      room: room.trim(),
    })
    if (result?.issuedCode) setCode(result.issuedCode)
    else if (result) close()
  }
  async function updateAccess() {
    if (!guest || !confirm) return
    const result = await send({ action: confirm, id: guest.id })
    if (result?.issuedCode) setCode(result.issuedCode)
    else if (result) close()
  }
  if (code) return <Issued code={code} name={name} room={room} close={close} />
  if (guest && changed(guest, guests)) return <ChangedRecord close={close} />
  const accessLabel = guest?.active ? 'Reset code' : 'Restore access'
  return (
    <>
      <form onSubmit={save} autoComplete="off">
        <FormTitle title={guest ? 'Guest details' : 'Add guest'} close={close} busy={busy} />
        <fieldset disabled={busy || !!confirm}>
          <label>
            Guest name
            <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={70} />
          </label>
          <label>
            Room or suite
            <input
              required
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              maxLength={32}
              placeholder="204, Suite 12 or Cottage 7"
            />
          </label>
          {!guest && (
            <p>
              Saving creates a private sign-in code. Guests choose whether to share their room in
              the directory.
            </p>
          )}
          {guest?.listed && modified && (
            <p>Saving changes makes this entry private until the guest shares it again.</p>
          )}
          {modified && (
            <button className="desk-primary" type="submit">
              Save guest
            </button>
          )}
        </fieldset>
      </form>
      {guest && !modified && (
        <div className="desk-access">
          <strong>{guest.active ? 'Guest access' : 'Access revoked'}</strong>
          {confirm ? (
            <>
              <p>
                {confirm === 'revoke'
                  ? 'Sign this guest out and remove them from the shared directory?'
                  : guest.active
                    ? 'Sign this guest out and replace their current code?'
                    : 'Create a new code so this guest can sign in again?'}
              </p>
              <div className="desk-actions">
                <button className="desk-light" disabled={busy} onClick={() => setConfirm(null)}>
                  Go back
                </button>
                <button
                  className={confirm === 'revoke' ? 'desk-danger' : 'desk-primary'}
                  disabled={busy}
                  onClick={updateAccess}
                >
                  {confirm === 'revoke' ? 'Yes, revoke' : 'Create code'}
                </button>
              </div>
            </>
          ) : (
            <>
              {guest.active && (
                <p>
                  {guest.listed ? 'Visible in the guest directory.' : 'Hidden from other guests.'}
                </p>
              )}
              <div className="desk-actions">
                <button
                  disabled={busy}
                  className="desk-light"
                  onClick={() => setConfirm('resetCode')}
                >
                  {accessLabel}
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
  const list = data.guests.filter((g) => matches(query, g.name, roomLabel(g.room)))
  return (
    <>
      <div className="desk-bar">
        <h3>Directory · {data.guests.length}</h3>
        <button className="desk-primary" disabled={busy} onClick={() => setEdit('new')}>
          Add guest
        </button>
      </div>
      <Search label="Find a guest or room" value={query} change={setQuery} />
      {!list.length && (
        <Empty query={query} message="Add a guest to assign a room and issue a sign-in code." />
      )}
      {list.map((g) => (
        <button className="desk-guest" key={g.id} disabled={busy} onClick={() => setEdit(g)}>
          <span>
            {g.name}
            <small>{roomLabel(g.room)}</small>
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
