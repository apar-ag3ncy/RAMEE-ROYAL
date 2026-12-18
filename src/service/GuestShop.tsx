import { useLayoutEffect, useEffect, useRef, useState, type ReactNode } from 'react'
import { CaretRight, MagnifyingGlass, X, Clock } from '../icons'
import { martHours } from '../guide'
import { roomLabel, type GuestSnapshot, type Send } from './model'
import { CartIcon, Heart, type Line } from './ShopControls'
import ShopMenu, { type Filter } from './ShopMenu'
import { OrderCard } from './GuestExtras'
import { Cart, AddressSheet, defaults, labelFor, deliverTo, type Address } from './Cart'
import './shop.css'

type Tab = 'Menu' | 'Orders' | 'Directory' | 'Cart' | 'Favourites' | 'Buy Again'
type Basket = { key: string; lines: Line[] }
type Props = {
  data?: GuestSnapshot
  login: ReactNode
  dismiss: () => void
  send: Send
  busy: boolean
  refresh: () => void
  close: () => void
  directory: () => void
  wrongRoom: () => void
}
function newBasket(lines: Line[] = []): Basket {
  return { key: crypto.randomUUID(), lines }
}
// Persist only item selections. Delivery, notes and guest identity stay out of storage.
function readBasket(key: string): Basket {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (
      typeof saved?.key === 'string' &&
      Array.isArray(saved.lines) &&
      saved.lines.every(
        (l: Line) =>
          typeof l?.name === 'string' &&
          typeof l.id === 'string' &&
          Number.isInteger(l.quantity) &&
          l.quantity > 0 &&
          l.quantity <= 10,
      ) &&
      saved.lines.reduce((total: number, line: Line) => total + line.quantity, 0) <= 25
    ) {
      if (saved.lines.some((l: Line) => l.price !== 0))
        return newBasket(saved.lines.map((l: Line) => ({ ...l, price: 0 })))
      return saved
    }
  } catch {
    /* Storage may be disabled. */
  }
  return newBasket()
}
function readFavourites(key: string): string[] {
  try {
    const ids = JSON.parse(
      (key === publicFavourites ? sessionStorage : localStorage).getItem(key) || '[]',
    )
    if (Array.isArray(ids) && ids.every((id) => typeof id === 'string')) return ids
  } catch {
    /* Storage may be disabled. */
  }
  return []
}

type Catalog = Pick<GuestSnapshot, 'products' | 'settings'>
type Draft = {
  basket: Basket
  saved: string[]
  options: typeof defaults
  checkout: boolean
}

const publicBasket = 'royal.basket.public'
const publicFavourites = 'royal.favourites.public'

// Use a separate, cookie-free read. Never reuse a previous guest's snapshot on sign-out.
function useCatalog(enabled: boolean) {
  const [catalog, setCatalog] = useState<Catalog>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled) {
      setCatalog(undefined)
      setFailed(false)
      return
    }
    let active: AbortController | undefined
    const load = async () => {
      if (active || document.hidden) return
      const controller = new AbortController()
      active = controller
      const timeout = setTimeout(() => controller.abort(), 15000)
      try {
        const res = await fetch('/api/service?catalog=1', {
          credentials: 'omit',
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!res.ok) throw new Error()
        const menu: Catalog = await res.json()
        if (!Array.isArray(menu.products)) throw new Error()
        if (active === controller) {
          setCatalog(menu)
          setFailed(false)
        }
      } catch {
        if (active === controller) setFailed(true)
      } finally {
        clearTimeout(timeout)
        active = undefined
      }
    }
    void load()
    const timer = setInterval(load, 30000)
    document.addEventListener('visibilitychange', load)
    window.addEventListener('online', load)
    return () => {
      active?.abort()
      active = undefined
      clearInterval(timer)
      document.removeEventListener('visibilitychange', load)
      window.removeEventListener('online', load)
    }
  }, [enabled, attempt])
  return {
    catalog,
    failed,
    retry: () => {
      setFailed(false)
      setAttempt((n) => n + 1)
    },
  }
}

export default function GuestShop(props: Props) {
  const { data, close } = props
  const { catalog, failed, retry } = useCatalog(!data)
  const [draft, setDraft] = useState<Draft>()
  const guestId = data?.guest.id

  // Only an explicit in-shop sign-in carries a draft across the account boundary.
  useEffect(() => {
    if (!guestId || !draft) return
    setDraft(undefined)
    try {
      sessionStorage.removeItem(publicBasket)
      sessionStorage.removeItem(publicFavourites)
    } catch {
      // The handoff also works without storage.
    }
  }, [guestId, draft])

  const menu = data ?? catalog
  if (!menu)
    return (
      <>
        <header className="shop-head">
          <button className="shop-back" aria-label="Close MJ Mart" onClick={close}>
            <CaretRight size={20} aria-hidden />
          </button>
          <h2 id="rs-title">MJ Mart</h2>
        </header>
        <div className="rs-empty" role="status">
          {failed ? (
            <>
              Couldn’t load the menu.<button onClick={retry}>Retry</button>
            </>
          ) : (
            'Opening MJ Mart…'
          )}
        </div>
      </>
    )
  return (
    <>
      {failed && !data && (
        <div className="rs-alert" role="status">
          Menu updates paused.<button onClick={retry}>Retry</button>
        </div>
      )}
      <Storefront
        key={guestId ?? 'public'}
        {...props}
        menu={menu}
        draft={draft}
        setDraft={setDraft}
      />
    </>
  )
}

function Storefront({
  data,
  menu,
  login,
  dismiss,
  draft,
  setDraft,
  send,
  busy,
  refresh,
  close,
  directory,
  wrongRoom,
}: Props & { menu: Catalog; draft?: Draft; setDraft: (draft?: Draft) => void }) {
  const guest = data?.guest
  const orders = data?.orders ?? []
  const products = menu.products
  const signingIn = !guest && !!draft
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(tick)
  }, [])
  const hours = martHours(menu.settings, now)
  const storageKey = guest ? 'royal.basket.' + guest.id : publicBasket
  const favouritesKey = guest ? 'royal.favourites.' + guest.id : publicFavourites
  const [saved, setSaved] = useState(() => [
    ...new Set([...readFavourites(favouritesKey), ...(draft?.saved ?? [])]),
  ])
  const [basket, setBasket] = useState(() =>
    draft?.basket.lines.length ? draft.basket : readBasket(storageKey),
  )
  const [tab, setTab] = useState<Tab>(draft?.checkout ? 'Cart' : 'Menu')
  const [returnTo, setReturnTo] = useState<'Cart' | 'Menu'>('Menu')
  const [filter, setFilter] = useState<Filter>('All Items')
  const [term, setTerm] = useState('')
  const [searching, setSearching] = useState(false)
  const [options, setOptions] = useState(draft?.options ?? defaults)
  const deliveryClosed = martHours(menu.settings, options.scheduledFor ?? now).closed
  const [chooseAddress, setChooseAddress] = useState(false)
  const [confirmed, setConfirmed] = useState('')
  const scrollY = useRef(0)
  const head = useRef<HTMLElement>(null)
  const favourites = tab === 'Favourites'
  const browsing = tab === 'Menu' || favourites || tab === 'Buy Again'
  const initialAddress = {
    venue: 'room',
    room: guest?.room ?? '',
    detail: '',
  }
  const [address, setAddress] = useState<Address | undefined>(
    draft?.checkout ? initialAddress : undefined,
  )
  const roomChanged = !!address && address.room !== guest?.room
  const current = address || initialAddress
  const { lines } = basket
  const count = lines.reduce((n, l) => n + l.quantity, 0)

  useEffect(() => {
    try {
      if (lines.length) sessionStorage.setItem(storageKey, JSON.stringify(basket))
      else sessionStorage.removeItem(storageKey)
    } catch {
      /* In-memory cart remains usable. */
    }
  }, [basket, storageKey, lines])
  useEffect(() => {
    try {
      const storage = favouritesKey === publicFavourites ? sessionStorage : localStorage
      storage.setItem(favouritesKey, JSON.stringify(saved))
    } catch {
      /* In-memory favourites remain usable. */
    }
  }, [saved, favouritesKey])
  function reset() {
    scrollY.current = 0
    setFilter('All Items')
    setTerm('')
    setSearching(false)
    setTab('Menu')
  }
  function go(next: Tab) {
    if (next === 'Directory') return directory()
    if (guest && next === 'Cart' && !address) setAddress(initialAddress)
    if (next === 'Favourites' || next === 'Buy Again') {
      setReturnTo(tab === 'Cart' ? 'Cart' : 'Menu')
      reset()
    }
    setConfirmed('')
    setTab(next)
  }
  function signIn() {
    setDraft({ basket, saved, options, checkout: tab === 'Cart' })
  }
  function back() {
    if (busy) return
    if (signingIn) {
      setDraft(undefined)
      dismiss()
      return
    }
    if (browsing && searching) {
      setSearching(false)
      setTerm('')
      scrollY.current = 0
    } else if (favourites) {
      reset()
      go(returnTo)
    } else if (tab === 'Menu') close()
    else go('Menu')
  }
  useLayoutEffect(() => {
    if (!signingIn && searching && browsing) head.current?.querySelector('input')?.focus()
    else head.current?.querySelector('h2')?.focus({ preventScroll: true })
  }, [tab, searching, browsing, signingIn])
  useEffect(() => {
    const dialog = head.current?.closest('dialog')
    const cancel = (e: Event) => {
      if (e.target !== dialog) return
      e.preventDefault()
      back()
    }
    dialog?.addEventListener('cancel', cancel)
    return () => dialog?.removeEventListener('cancel', cancel)
  })
  function changed() {
    setBasket((b) => newBasket(b.lines))
  }
  function update(line: Line) {
    if (line.quantity < 0 || line.quantity > 10 || busy) return
    const next = lines.some((l) => l.id === line.id)
      ? lines.map((l) => (l.id === line.id ? line : l))
      : [...lines, line]
    const items = next.filter((l) => l.quantity > 0)
    if (items.reduce((n, l) => n + l.quantity, 0) > 25) return
    setBasket(newBasket(items))
    if (!items.length) {
      setOptions(defaults)
      setAddress(undefined)
    }
  }
  const cart = { lines, count, update }
  async function place() {
    if (
      !guest?.room ||
      deliveryClosed ||
      !count ||
      busy ||
      !address ||
      roomChanged ||
      lines.some((l) => !products.some((p) => l.id === p.id && l.name === p.name))
    )
      return
    const result = await send({
      action: 'order',
      room: guest.room,
      destination: deliverTo(address),
      key: basket.key,
      items: lines,
      ...options,
    })
    if (!result?.orderId) {
      refresh()
      return
    }
    setBasket(newBasket())
    setAddress(undefined)
    setOptions(defaults)
    reset()
    go('Orders')
    setConfirmed(result.orderId)
  }
  if (signingIn)
    return (
      <>
        <header ref={head} className="shop-head">
          <button
            className="shop-back"
            disabled={busy}
            onClick={back}
            aria-label={draft.checkout ? 'Back to cart' : 'Back to menu'}
          >
            <CaretRight size={20} aria-hidden />
          </button>
          <h2 id="rs-title" tabIndex={-1}>
            {draft.checkout ? 'Checkout' : 'MJ Mart'}
          </h2>
        </header>
        {login}
      </>
    )

  const title = tab === 'Menu' ? 'MJ Mart' : tab
  return (
    <div className="rs-shop">
      <header ref={head} className="shop-head">
        <button
          className="shop-back"
          disabled={busy}
          aria-label={
            browsing && searching
              ? 'Close search'
              : tab === 'Menu'
                ? 'Close MJ Mart'
                : 'Back to menu'
          }
          onClick={back}
        >
          <CaretRight size={20} aria-hidden />
        </button>
        <div className={browsing && searching ? 'shop-sr' : 'shop-heading'}>
          <h2 id="rs-title" tabIndex={-1}>
            {title}
          </h2>
          {browsing && !searching && guest && (
            <button className="shop-room" onClick={() => setChooseAddress(true)}>
              <span>{roomChanged ? roomLabel(guest.room) : labelFor(current)}</span>
              <CaretRight size={13} aria-hidden />
            </button>
          )}
        </div>
        {browsing && searching ? (
          <>
            <input
              type="search"
              aria-label="Search food, drinks and essentials"
              placeholder="Search items"
              value={term}
              onChange={(e) => {
                setTerm(e.target.value)
                scrollY.current = 0
              }}
            />
            {!!term && (
              <button
                aria-label="Clear search"
                onClick={() => {
                  setTerm('')
                  scrollY.current = 0
                  head.current?.querySelector('input')?.focus()
                }}
              >
                <X size={19} aria-hidden />
              </button>
            )}
          </>
        ) : (
          <>
            {(browsing || tab === 'Cart') && (
              <button
                className="shop-favs"
                aria-label="Favourites"
                aria-pressed={favourites}
                disabled={busy}
                onClick={() => (favourites ? back() : go('Favourites'))}
              >
                <Heart filled={favourites} />
              </button>
            )}
            {browsing && (
              <button
                aria-label="Search"
                onClick={() => {
                  setSearching(true)
                  setFilter('All Items')
                  scrollY.current = 0
                }}
              >
                <MagnifyingGlass size={24} aria-hidden />
              </button>
            )}
          </>
        )}
        {browsing && <CartIcon count={count} open={() => go('Cart')} />}
      </header>
      {(browsing || tab === 'Cart') && (hours.closed || count >= 25) && (
        <div className="mart-hours" role="status">
          {hours.closed ? hours.label : 'Cart limit reached · 25 items'}
        </div>
      )}
      {browsing && (
        <ShopMenu
          cart={cart}
          products={products}
          orders={orders}
          filter={filter}
          select={(name) => {
            setTerm('')
            setSearching(false)
            setFilter(name)
            scrollY.current = 0
          }}
          favourites={favourites}
          buyAgain={tab === 'Buy Again'}
          saved={saved}
          toggle={(id) =>
            setSaved((old) => (old.includes(id) ? old.filter((i) => i !== id) : [...old, id]))
          }
          term={term}
          signedIn={!!guest}
          open={go}
          account={guest ? () => send({ action: 'logout' }) : signIn}
          busy={busy}
          reset={reset}
          scrollY={scrollY}
        />
      )}
      {tab === 'Cart' && (
        <Cart
          closed={deliveryClosed}
          signIn={guest ? undefined : signIn}
          wrongRoom={wrongRoom}
          cart={cart}
          products={products}
          address={current}
          addressReady={!!address && !roomChanged}
          roomChanged={roomChanged}
          openAddress={() => setChooseAddress(true)}
          options={options}
          change={(v) => {
            setOptions((prev) => ({ ...prev, ...v }))
            changed()
          }}
          place={place}
          back={() => go('Menu')}
          busy={busy}
        />
      )}
      {tab === 'Orders' && (
        <div className="rs-scroll">
          {confirmed && (
            <div className="rs-success" role="status">
              Order #{confirmed.slice(0, 6).toUpperCase()} received by MJ Mart.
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
        </div>
      )}
      {guest && chooseAddress && (
        <AddressSheet
          guest={guest}
          initial={current}
          save={(a) => {
            setAddress(a)
            setChooseAddress(false)
            changed()
          }}
          close={() => setChooseAddress(false)}
        />
      )}
    </div>
  )
}
