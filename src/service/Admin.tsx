import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Bag, CaretRight, landmarkIcons, line } from '../icons'
import { roomLocation } from '../roomLocations'
import { prepareProductPhoto } from './productPhoto'
import { validGuestPassword, guestMobile } from './guestPassword.mjs'
import { isRoomNumber, roomNumber } from './room.mjs'
import {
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
  useDeskListPosition,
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
  const pane = useRef<HTMLElement>(null)
  const urgent = props.data.requests?.filter((r) => r.kind === 'medical' && requestActive(r)).length
  const counts: Partial<Record<Tab, number>> = {
    Orders: props.data.orders.filter(active).length,
    Guests:
      props.data.guests.filter((g) => g.accessRequests?.length).length +
      (props.data.signups?.length ?? 0),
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
                onClick={() => (tab === t ? pane.current?.scrollTo({ top: 0 }) : setTab(t))}
              >
                {t}
                {pending > 0 && <span aria-hidden>{pending > 99 ? '99+' : pending}</span>}
              </button>
            )
          })}
        </nav>
      )}
      {!!urgent && tab !== 'Requests' && (
        <button className="desk-priority" disabled={props.busy} onClick={() => setTab('Requests')}>
          Medical help · {urgent} open
          <CaretRight size={15} aria-hidden />
        </button>
      )}
      <section key={team + tab} className="desk-scroll" aria-label={tab} ref={pane}>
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

const correctionWindow = 15 * 60_000
function Ticket({ order, send, busy, now }: TicketProps & { now: number }) {
  const [confirm, setConfirm] = useState<'cancel' | 'early' | 'undo'>()
  const [reason, setReason] = useState('')
  const { id, status } = order
  const next = status === 'Cancelled' || status === 'Delivered' ? null : advances[status]
  const code = '#' + id.slice(0, 6).toUpperCase()
  const early = !!order.scheduledFor && order.scheduledFor > now
  const needsAssignee = early && status !== 'Placed' && !order.assignee
  const canUndo = status === 'Delivered' && (order.updatedAt ?? 0) + correctionWindow > now
  const undo = confirm === 'undo'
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
      {order.cancelReason && <p className="desk-message">{order.cancelReason}</p>}
      {next ? (
        <Assignment key={order.assignee} order={order} send={send} busy={busy} />
      ) : (
        <>
          {order.assignee && <small>Assigned to {order.assignee}</small>}
          {order.updatedAt && <small>Closed · {time.format(order.updatedAt)}</small>}
        </>
      )}
      {(next || canUndo) && (
        <div className="desk-actions">
          {confirm === 'early' && next ? (
            <>
              <p>Requested for {time.format(order.scheduledFor)} IST. {next[1]} early?</p>
              <button className="desk-light" disabled={busy} onClick={() => setConfirm(undefined)}>
                Go back
              </button>
              <button
                className="desk-danger"
                disabled={busy || needsAssignee}
                onClick={() => send({ action: 'status', id, status: next[0], confirmEarly: true })}
              >
                Confirm early
              </button>
            </>
          ) : confirm ? (
            <>
              <label>
                {undo ? 'Why reopen this delivery? · Staff only' : 'Cancellation reason for the guest'}
                <textarea
                  rows={2}
                  maxLength={180}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                />
              </label>
              {undo && <p>The order will return to Out for delivery.</p>}
              <button className="desk-light" disabled={busy} onClick={() => setConfirm(undefined)}>
                Go back
              </button>
              <button
                className="desk-danger"
                disabled={busy || !reason.trim()}
                onClick={() => send(undo
                  ? { action: 'status', id, status: 'On the way', correction: true, correctionReason: reason }
                  : { action: 'status', id, status: 'Cancelled', cancelReason: reason })}
              >
                {undo ? 'Reopen delivery' : 'Yes, cancel'}
              </button>
            </>
          ) : next ? (
            <>
              {needsAssignee && <p>Assign delivery before sending this scheduled order early.</p>}
              <button disabled={busy} onClick={() => setConfirm('cancel')}>
                Cancel order
              </button>
              <button
                className="desk-primary"
                disabled={busy || needsAssignee}
                onClick={() => early
                  ? setConfirm('early')
                  : send({ action: 'status', id, status: next[0] })}
              >
                {next[1]}
              </button>
            </>
          ) : (
            <button className="desk-light" disabled={busy} onClick={() => setConfirm('undo')}>
              Undo delivery
            </button>
          )}
        </div>
      )}
    </article>
  )
}

function Orders({ data, send, busy }: Props) {
  const [history, setHistory] = useState(false)
  const [query, setQuery] = useState('')
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000)
    return () => window.clearInterval(timer)
  }, [])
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
  const scheduledFrom = history ? -1 : tickets.findIndex((o) => (o.scheduledFor ?? 0) > now)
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
      {tickets.map((o, index) => (
        <div key={o.id + o.status}>
          {index === scheduledFrom && <h3 className="desk-day">Scheduled · {tickets.length - index}</h3>}
          <Ticket order={o} busy={busy} send={send} now={now} />
        </div>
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
  water: 'Water',
  towels: 'Towels',
  dental: 'Dental Kit',
  pads: 'Sanitary Pads',
  hairties: 'Hair Ties',
  pins: 'Safety Pins',
  tape: 'Fashion Tape',
  sewing: 'Sewing Kit',
  cable: 'Charging Cable',
  powerbank: 'Powerbank',
  none: 'No photo',
}
const Upload = line('M12 15V3m-5 5 5-5 5 5M4 14v4a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-4')
const Trash = line('M3 6h18M9 6V3h6v3M5 6l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7')

function Photo({ photo, preview }: { photo: Product['photo']; preview?: string }) {
  const url = preview || photoUrl(photo)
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
  categories,
  send,
  busy,
  close,
}: Pick<Props, 'send' | 'busy'> & {
  product?: Product
  categories: string[]
  close: (message?: string) => void
}) {
  const [category, setCategory] = useState(product?.category ?? categories[0])
  const [description, setDescription] = useState(product?.description ?? '')
  const validCategory = categories.includes(category)
  const [photo, setPhoto] = useState<Product['photo']>(product?.photo ?? 'none')
  const [image, setImage] = useState<string>()
  const [processing, setProcessing] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const confirmation = useRef<HTMLDialogElement>(null)
  const hasPhoto = !!image || photo !== 'none'
  const [available, setAvailable] = useState(product?.available ?? true)

  function selectPhoto(next: Product['photo'], preview?: string) {
    setImage(preview)
    setPhoto(next)
    setPhotoError('')
  }
  async function upload(file: File) {
    setProcessing(true)
    setPhotoError('')
    try {
      selectPhoto('none', await prepareProductPhoto(file))
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Choose another photo.')
    } finally {
      setProcessing(false)
    }
  }
  async function remove() {
    confirmation.current?.close()
    if (product && (await send({ action: 'deleteProduct', id: product.id, previous: product })))
      close('Product deleted')
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy || processing || !validCategory) return
    const fields = new FormData(e.currentTarget)
    if (
      await send({
        action: 'saveProduct',
        previous: product,
        image,
        product: {
          id: product?.id,
          name: String(fields.get('name')).trim(),
          category,
          photo,
          available,
          price: 0,
          description: description.trim(),
        },
      })
    )
      close(product ? 'Product saved' : 'Product added')
  }
  return (
    <form className="desk-product-form" onSubmit={save} autoComplete="off">
      <div className="desk-product-header">
        <FormTitle title={product ? 'Edit product' : 'Add product'} close={() => close()} busy={busy} />
        <button className="desk-primary" type="submit" disabled={processing || busy}>
          Save product
        </button>
      </div>
      <fieldset disabled={busy}>
        <div className="desk-photo-tools">
          <Photo photo={photo} preview={image} />
          <div>
            <input
              ref={picker}
              type="file"
              hidden
              aria-label="Product photo"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif"
              onChange={(e) => {
                const file = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (file) void upload(file)
              }}
            />
            <button
              className="desk-light"
              type="button"
              disabled={processing}
              onClick={() => picker.current?.click()}
            >
              <Upload size={18} aria-hidden />
              {processing ? 'Preparing…' : hasPhoto ? 'Replace photo' : 'Upload photo'}
            </button>
            {hasPhoto && (
              <button type="button" disabled={processing} onClick={() => selectPhoto('none')}>
                Remove photo
              </button>
            )}
          </div>
          <label>
            Preset photo
            <select
              aria-label="Photo"
              value={image ? 'preview' : photo}
              disabled={processing}
              onChange={(e) => selectPhoto(e.target.value as Product['photo'])}
            >
              {image && <option value="preview">New upload</option>}
              {product && !photos.some((preset) => preset === product.photo) && (
                <option value={product.photo}>
                  {product.photo.startsWith('upload-') ? 'Saved upload' : 'Current photo'}
                </option>
              )}
              {photos.map((p) => (
                <option key={p} value={p}>
                  {photoNames[p]}
                </option>
              ))}
            </select>
          </label>
          {photoError && <p role="alert">{photoError}</p>}
        </div>
        <label>
          Product name
          <input name="name" required pattern=".*\S.*" maxLength={70} defaultValue={product?.name} />
        </label>
        <div className="desk-description">
          <div>
            <label htmlFor="product-description">Description</label>
            <span>{description.length}/140</span>
            <button
              type="button"
              aria-label="Clear description"
              disabled={!description}
              onClick={() => setDescription('')}
            >
              Clear
            </button>
          </div>
          <textarea
            id="product-description"
            name="description"
            rows={2}
            maxLength={140}
            placeholder="Optional blue note below the name"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <label>
          Category
          <select
            name="category"
            aria-label="Category"
            value={validCategory ? category : ''}
            onChange={(e) => setCategory(e.target.value)}
            required
          >
            {!validCategory && (
              <option value="" disabled>
                Choose a category
              </option>
            )}
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          {!validCategory && <small role="alert">This category was removed. Choose another.</small>}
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
        {product && (
          <button
            className="desk-delete-product"
            type="button"
            disabled={processing}
            onClick={() => confirmation.current?.showModal()}
          >
            <Trash size={18} aria-hidden />
            Delete product
          </button>
        )}
      </fieldset>
      {product && (
        <dialog ref={confirmation} className="desk-confirm-delete" aria-labelledby="delete-title">
          <h3 id="delete-title">Delete {product.name}?</h3>
          <p>This removes the item from MJ Mart. Existing orders will stay on record.</p>
          <div className="desk-actions">
            <button type="button" className="desk-light" onClick={() => confirmation.current?.close()}>
              Keep product
            </button>
            <button type="button" className="desk-primary" onClick={remove} disabled={busy}>
              Confirm delete
            </button>
          </div>
        </dialog>
      )}
    </form>
  )
}

function ProductCategories({ data, send, busy, notify }: Props & { notify: (s: string) => void }) {
  const { categories, products } = data
  const [editing, setEditing] = useState<{ name: string; previous: string[] }>()
  const [removing, setRemoving] = useState('')
  const confirmation = useRef<HTMLDialogElement>(null)
  const counts = new Map<string, number>()
  for (const { category } of products) counts.set(category, (counts.get(category) ?? 0) + 1)
  const count = counts.get(removing) ?? 0
  const canRemove = categories.length > 1
  const confirming = canRemove && categories.includes(removing)
  const stale = editing && (
    editing.previous.length !== categories.length ||
    editing.previous.some((name, i) => categories[i] !== name)
  )

  useEffect(() => {
    if (confirming) confirmation.current?.showModal()
    else confirmation.current?.close()
  }, [confirming])

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy || stale) return
    const form = e.currentTarget
    const fields = new FormData(form)
    const name = textField(fields, 'name')
    if (editing) {
      const position = Number(fields.get('position'))
      if (await send({ action: 'updateCategory', ...editing, nextName: name, position })) {
        setEditing(undefined)
        notify('Category updated')
      }
    } else if (await send({ action: 'addCategory', name })) {
      form.reset()
      notify('Category added')
    }
  }
  async function remove(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy || !confirming) return
    const moveTo = count ? textField(new FormData(e.currentTarget), 'moveTo') : undefined
    confirmation.current?.close()
    if (await send({ action: 'removeCategory', name: removing, moveTo }))
      notify(count ? 'Category removed and products moved' : 'Category removed')
  }
  return (
    <details className="desk-fold desk-categories">
      <summary>
        <Bag size={18} aria-hidden /> Manage categories
      </summary>
      <form
        key={editing?.name ?? ''}
        className={editing ? 'desk-category-editor' : 'desk-row'}
        onSubmit={save}
        autoComplete="off"
      >
        {editing && <strong>Edit {editing.name}</strong>}
        <input
          name="name"
          aria-label="Category name"
          placeholder="Category name"
          defaultValue={editing?.name}
          autoFocus={!!editing}
          maxLength={32}
          pattern=".*\S.*"
          disabled={busy}
          required
        />
        {editing ? (
          <>
            <label>
              Display position
              <select
                name="position"
                aria-label="Display position"
                defaultValue={editing.previous.indexOf(editing.name) + 1}
                disabled={busy || stale}
              >
                <option value="1">1 · First</option>
                {editing.previous.filter((c) => c !== editing.name).map((c, i) => (
                  <option key={c} value={i + 2}>{i + 2} · After {c}</option>
                ))}
              </select>
            </label>
            {stale && <small role="alert">Categories changed. Cancel and reopen to edit.</small>}
            <div className="desk-actions">
              <button type="button" onClick={() => setEditing(undefined)} disabled={busy}>
                Cancel
              </button>
              <button className="desk-primary" disabled={busy || stale}>Save category</button>
            </div>
          </>
        ) : (
          <button className="desk-primary" disabled={busy}>
            Add category
          </button>
        )}
      </form>
      {categories.map((name) => (
        <div key={name} className="desk-row">
          <span>
            {name} · {counts.get(name) ?? 0}
          </span>
          <button
            aria-label={'Edit category ' + name}
            disabled={busy || !!editing}
            onClick={() => setEditing({ name, previous: categories })}
          >
            Edit
          </button>
          {canRemove && (
            <button
              aria-label={'Remove ' + name}
              disabled={busy || !!editing}
              onClick={() => setRemoving(name)}
            >
              <Trash size={16} aria-hidden /> Remove
            </button>
          )}
        </div>
      ))}
      {!canRemove && <small>Add another category before removing this one.</small>}
      <dialog
        ref={confirmation}
        className="desk-confirm-delete"
        aria-labelledby="remove-category-title"
        onClose={() => setRemoving('')}
      >
        <h3 id="remove-category-title">Remove {removing}?</h3>
        <p>
          {count === 0
            ? 'This category is empty.'
            : count === 1
              ? 'Choose a new category for this product.'
              : `Choose where to move all ${count} products. Hidden items will stay hidden.`}
        </p>
        <form key={removing} className="desk-actions" onSubmit={remove}>
          {count > 0 && (
            <label>
              Move products to
              <select name="moveTo" aria-label="Move products to" defaultValue="" required>
                <option value="" disabled>
                  Choose a category
                </option>
                {categories
                  .filter((name) => name !== removing)
                  .map((name) => (
                    <option key={name}>{name}</option>
                  ))}
              </select>
            </label>
          )}
          <button type="button" className="desk-light" onClick={() => confirmation.current?.close()}>
            Keep category
          </button>
          <button className="desk-primary" disabled={busy}>
            Remove category
          </button>
        </form>
      </dialog>
    </details>
  )
}

function Products({ data, send, busy }: Props) {
  const listHeading = useDeskListPosition()
  const [query, setQuery] = useState('')
  const [edit, setEdit] = useState<Product | 'new' | null>(null)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 2400)
    return () => clearTimeout(timer)
  }, [notice])
  if (edit && edit !== 'new' && changed(edit, data.products))
    return <ChangedRecord close={() => setEdit(null)} />
  if (edit)
    return (
      <ProductForm
        product={edit === 'new' ? undefined : edit}
        categories={data.categories}
        busy={busy}
        send={send}
        close={(message) => {
          setEdit(null)
          setNotice(message ?? '')
          if (message && edit === 'new') setQuery('')
        }}
      />
    )
  const list = data.products.filter((p) => matches(query, p.name, p.category, p.description))
  return (
    <>
      <div className="desk-bar" ref={listHeading}>
        <h3>Menu · {data.products.length}</h3>
        <button className="desk-primary" disabled={busy} onClick={() => setEdit('new')}>
          Add product
        </button>
      </div>
      <Hours data={data} send={send} busy={busy} />
      <ProductCategories data={data} send={send} busy={busy} notify={setNotice} />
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
              <small>{p.category}</small>
            </span>
            <span className="desk-edit-label">Edit</span>
          </button>
          <Availability
            label={'Available · ' + p.name}
            available={p.available}
            busy={busy}
            change={() =>
              send({ action: 'saveProduct', previous: p, product: { ...p, available: !p.available } })
            }
          />
        </div>
      ))}
      {notice && <span className="desk-product-notice" role="status">{notice}</span>}
    </>
  )
}

const accessActions = {
  signOutGuest: [
    'Sign this guest out on all devices? They can sign in again later.',
    'Sign out all',
  ],
  revoke: ['Sign this guest out and remove them from the shared directory?', 'Yes, revoke'],
  restore: ['Allow this guest to sign in again?', 'Restore'],
}

// Only edits to fields this form can overwrite need a conflict warning.
// A device approval, RSVP or transfer can arrive while the desk is typing.
function editableGuest({ name, room, active, hasPassword, stay = {} }: Guest) {
  const { mobile, family, side, intro, wing, roomPlaceId, checkout, wifi } = stay
  return JSON.stringify({ name, room, active, hasPassword, mobile, family, side, intro, wing, roomPlaceId, checkout, wifi })
}

function identity(name: string, room: string) {
  const number = roomNumber(room).replace(/[ -]/g, '')
  return number + ':' + name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
}

function GuestForm({
  guest,
  guests,
  duplicates,
  send,
  busy,
  close,
}: Pick<Props, 'send' | 'busy'> & {
  guest?: Guest
  guests: Guest[]
  duplicates: Map<string, string[]>
  close: () => void
}) {
  const [name, setName] = useState(guest?.name ?? '')
  const [room, setRoom] = useState(guest?.room ?? '')
  const assigned = room.trim().replace(/\s+/g, ' ')
  const invalidRoom = !!assigned && !isRoomNumber(assigned)
  const duplicate = !!assigned && guest?.active !== false &&
    duplicates.get(identity(name, assigned))?.some((id) => id !== guest?.id)
  const latest = guest && guests.find((g) => g.id === guest.id)
  const conflict = guest && (!latest || editableGuest(guest) !== editableGuest(latest))
  const [confirm, setConfirm] = useState<keyof typeof accessActions | null>(null)
  const [device, setDevice] = useState<string>()
  const [mobile, setMobile] = useState(guest?.stay?.mobile ?? '')
  const [password, setPassword] = useState('')
  const phone = guestMobile(mobile)
  const invalidPhone = !!mobile.trim() && !phone
  const hasPassword = guest?.hasPassword && phone === guestMobile(guest.stay?.mobile ?? '')
  const invalidPassword = !!password && (!phone || !validGuestPassword(password))
  const [stayEdited, setStayEdited] = useState(false)
  const modified = stayEdited || name !== guest?.name || room !== guest?.room
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (invalidRoom || !name.trim() || duplicate || conflict || invalidPhone || invalidPassword) return
    const result = await send({
      action: 'saveGuest',
      id: guest?.id,
      name: name.trim(),
      room: assigned,
      stay: guestStay(new FormData(e.currentTarget)),
      ...(password && { password }),
    })
    if (result) close()
  }
  async function updateAccess() {
    if (!guest || !confirm) return
    const result = await send({ action: confirm, id: guest.id })
    if (result) close()
  }
  const pending = latest?.accessRequests?.find((r) => r.id === device)
  return (
    <>
      <form onSubmit={save} autoComplete="off">
        <FormTitle title={guest ? 'Guest details' : 'Add guest'} close={close} busy={busy} />
        {conflict && (
          <p className="desk-error" role="alert">
            Another staff member edited this record. Copy your changes and reopen it before saving.
          </p>
        )}
        {modified && !!latest?.accessRequests?.length && (
          <p role="status">Device approval pending. Finish the edit before reviewing access.</p>
        )}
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
          <small id="room-guidance" className={invalidRoom || duplicate ? 'desk-error' : undefined}>
            {duplicate
              ? 'This name is already assigned to this room. Edit the existing record or include a middle name.'
              : invalidRoom
              ? 'Enter a room number such as 204 or Suite 42.'
              : assigned
                ? 'This room is used for directions and deliveries.'
                : 'Assign a room to enable guest sign-in.'}
          </small>
          {guest?.room && guest.room !== assigned && (
            <label className="desk-check">
              <input type="checkbox" required key={assigned} />
              I’ve checked open requests. They will keep their original room. The guest must sign in again.
            </label>
          )}
          <label>
            Registered mobile
            <input
              name="mobile"
              type="tel"
              value={mobile}
              placeholder="Indian mobile or +country code"
              maxLength={32}
              aria-invalid={invalidPhone}
              onChange={(e) => {
                setMobile(e.target.value)
                setStayEdited(true)
              }}
            />
          </label>
          <small className={invalidPhone ? 'desk-error' : undefined}>
            {invalidPhone
              ? 'Enter 10 digits for India or include a country code.'
              : 'Each guest signs in with their own mobile, even in a shared room.'}
          </small>
          <label>
            {hasPassword ? 'Reset password' : 'Set password'}
            <input
              type="password"
              autoComplete="new-password"
              placeholder={hasPassword ? 'Leave blank to keep current password' : '3 words and a number'}
              value={password}
              maxLength={128}
              aria-invalid={invalidPassword}
              aria-describedby="password-guidance"
              onChange={(e) => {
                setPassword(e.target.value)
                setStayEdited(true)
              }}
            />
          </label>
          <small id="password-guidance" className={invalidPassword ? 'desk-error' : undefined}>
            {password && !phone
              ? 'Enter a mobile number to set a password.'
              : invalidPassword
                ? 'Use at least three words and one digit.'
                : password
                  ? 'Share this password privately. The guest can sign in directly once assigned a room. Saving signs out existing devices.'
                  : hasPassword
                    ? 'Password set. A new password needs at least three words and one digit.'
                    : 'For direct room access, save a mobile, room and password. Share the password privately with the guest.'}
          </small>
          <GuestDetails guest={guest} room={assigned} onEdit={() => setStayEdited(true)} />
          {latest?.listed && guest && (name !== guest.name || room !== guest.room) && (
            <p>Saving changes makes this entry private until the guest shares it again.</p>
          )}
          {modified && (
            <button className="desk-primary" type="submit" disabled={invalidRoom || invalidPhone || invalidPassword || duplicate || !!conflict || !name.trim()}>
              Save guest
            </button>
          )}
        </fieldset>
      </form>
      {guest && !modified && !conflict && (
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
              {latest?.accessRequests?.map((req) => (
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
                  {latest?.listed ? 'Visible in the guest directory.' : 'Hidden from other guests.'}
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

type Signup = NonNullable<Props['data']['signups']>[number]

function SignupRequest({
  signup, guest, duplicates, busy, send, edit,
}: Pick<Props, 'busy' | 'send'> & {
  signup: Signup
  guest?: Guest
  edit: (guest: Guest) => void
  duplicates: Map<string, string[]>
}) {
  const [input, setInput] = useState('')
  const [verified, setVerified] = useState(false)
  const [dismissing, setDismissing] = useState(false)
  const room = guest?.room || input.trim().replace(/\s+/g, ' ')
  const valid = isRoomNumber(room)
  const duplicate = duplicates
    .get(identity(guest?.name ?? signup.name, room))
    ?.some((id) => id !== guest?.id)
  const blocked = guest && (!guest.active || guest.hasPassword || !!guest.room)
  const reference = signup.id.slice(0, 8).toUpperCase()
  return (
    <article className="desk-ticket desk-signup" aria-label={'Sign-up ' + reference}>
      <div className="desk-row">
        <small>{time.format(signup.createdAt)} IST</small>
        <strong className="desk-state">Ref {reference}</strong>
      </div>
      <h3>{signup.name}</h3>
      <p>{signup.mobile}</p>
      <p className="desk-request">
        {guest
          ? 'On file · ' + guest.name + ' · ' + roomLabel(guest.room)
          : 'New guest · No record for this number'}
      </p>
      {dismissing ? (
        <div className="desk-actions">
          <p>Dismiss this request? Existing guest details will stay unchanged.</p>
          <button className="desk-light" disabled={busy} onClick={() => setDismissing(false)}>
            Cancel
          </button>
          <button
            className="desk-danger"
            disabled={busy}
            onClick={() => send({ action: 'rejectSignup', id: signup.id })}
          >
            Confirm dismissal
          </button>
        </div>
      ) : (
        <fieldset disabled={busy}>
          {blocked ? (
            <p>{!guest.active ? 'Guest access is revoked.'
              : !guest.room ? 'Assign a room in Guest details. The guest already has a password.'
              : guest.hasPassword ? 'This guest can sign in with the saved password. No approval is needed.'
              : 'Room already assigned. Set a password and share it privately with the guest.'}</p>
          ) : (
            <>
              <label>
                Room or suite
                <input
                  required
                  autoComplete="off"
                  maxLength={32}
                  value={input}
                  aria-invalid={!!room && (!valid || !!duplicate)}
                  onChange={(e) => {
                    setInput(e.target.value)
                    setVerified(false)
                  }}
                />
              </label>
              {room && (!valid || duplicate || !roomLocation(room).point) && (
                <small className="desk-error" role="status">
                  {!valid ? 'Enter a room such as 204 or Suite 42.'
                    : duplicate ? 'This name already has this room. Check the guest record first.'
                    : 'No pin for this room. Check the resort plan before approving.'}
                </small>
              )}
              <label className="desk-check">
                <input
                  type="checkbox"
                  checked={verified}
                  onChange={(e) => setVerified(e.target.checked)}
                />
                I verified the phone owner in person and matched the reference.
              </label>
            </>
          )}
          <div className="desk-actions">
            <button className="desk-light" onClick={() => setDismissing(true)}>
              Dismiss request
            </button>
            {blocked && guest.active && (
              <button className="desk-primary" onClick={() => edit(guest)}>
                {guest.hasPassword ? 'Guest details' : 'Set guest password'}
              </button>
            )}
            {!blocked && (
              <button
                className="desk-primary"
                disabled={!verified || !valid || !!duplicate}
                onClick={() =>
                  send({ action: 'approveSignup', id: signup.id, room, guestId: guest?.id ?? null })
                }
              >
                Approve sign-up
              </button>
            )}
          </div>
        </fieldset>
      )}
    </article>
  )
}

function Guests({ data, send, busy }: Props) {
  const listHeading = useDeskListPosition()
  const [query, setQuery] = useState('')
  const [edit, setEdit] = useState<Guest | 'new' | null>(null)
  const duplicates = new Map<string, string[]>()
  for (const g of data.guests) {
    if (!g.active || !g.room) continue
    const key = identity(g.name, g.room)
    const ids = duplicates.get(key)
    if (ids) ids.push(g.id)
    else duplicates.set(key, [g.id])
  }
  if (edit)
    return (
      <GuestForm
        guest={edit === 'new' ? undefined : edit}
        guests={data.guests}
        duplicates={duplicates}
        busy={busy}
        send={send}
        close={() => setEdit(null)}
      />
    )
  const list = data.guests.filter((g) =>
    matches(query, g.name, roomLabel(g.room), g.stay?.mobile ?? '', g.stay?.family ?? ''),
  ).sort((a, b) => Number(!!b.accessRequests?.length) - Number(!!a.accessRequests?.length))
  const signups = (data.signups ?? []).filter((s) => matches(query, s.name, s.mobile, s.id.slice(0, 8)))
  const byMobile = new Map<string, Guest>()
  if (signups.length) {
    for (const guest of data.guests) {
      const phone = guestMobile(guest.stay?.mobile ?? '')
      if (phone) byMobile.set(phone, guest)
    }
  }
  return (
    <>
      <div className="desk-bar" ref={listHeading}>
        <h3>Guests · {data.guests.length}</h3>
        <button className="desk-primary" disabled={busy} onClick={() => setEdit('new')}>
          Add guest
        </button>
      </div>
      <div className="desk-guest-tools">
        <Contacts data={data} send={send} busy={busy} />
        <Search label="Find a guest or room" value={query} change={setQuery} />
      </div>
      {!!signups.length && <h3>Pending sign-ups · {signups.length}</h3>}
      {signups.map((signup) => {
        const guest = byMobile.get(guestMobile(signup.mobile))
        // Reset the verification when polling picks up a changed assignment.
        return (
          <SignupRequest
            key={JSON.stringify([signup.id, guest?.id, guest?.name, guest?.room, guest?.active, guest?.hasPassword])}
            signup={signup}
            guest={guest}
            edit={setEdit}
            duplicates={duplicates}
            send={send}
            busy={busy}
          />
        )
      })}
      {!list.length && !signups.length && (
        <Empty query={query} message="Add a guest with a mobile, password and room." />
      )}
      {list.map((g) => (
        <button className="desk-guest" key={g.id} disabled={busy} onClick={() => setEdit(g)}>
          <span>
            {g.name}
            <small>
              {roomLabel(g.room)}
              {g.active && !g.hasPassword &&
                (g.stay?.mobile ? ' · Needs password' : ' · Needs mobile and password')}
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
      {data.team === 'owner' && (
        <details className="desk-fold">
          <summary>Staff access</summary>
          <p>
            Owner access includes all private guest records. Give staff their own team login for
            hospitality, hotel, transport, medical, MJ Mart or planning. Keep owner access for leads.
          </p>
        </details>
      )}
    </>
  )
}
