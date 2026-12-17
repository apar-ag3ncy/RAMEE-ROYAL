import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { CaretRight, MagnifyingGlass, X, Clock } from '../icons'
import { martHours } from '../guide'
import { roomLabel, type GuestSnapshot, type Send } from './model'
import { Heart, type Line } from './ShopControls'
import ShopMenu, { type Filter } from './ShopMenu'
import { OrderCard } from './GuestExtras'
import { Cart, AddressSheet, defaults, labelFor, deliverTo, type Address } from './Cart'
import './shop.css'

type Tab = 'Menu' | 'Orders' | 'Directory' | 'Cart' | 'Favourites' | 'Buy Again'
type Basket = { key: string; lines: Line[] }
type Props = {
  data: GuestSnapshot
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
    const ids = JSON.parse(localStorage.getItem(key) || '[]')
    if (Array.isArray(ids) && ids.every((id) => typeof id === 'string')) return ids
  } catch {
    /* Storage may be disabled. */
  }
  return []
}

export default function GuestShop({
  data,
  send,
  busy,
  refresh,
  close,
  directory,
  wrongRoom,
}: Props) {
  const { guest, products, orders } = data
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(tick)
  }, [])
  const hours = martHours(data.settings, now)
  const storageKey = 'royal.basket.' + guest.id
  const favouritesKey = 'royal.favourites.' + guest.id
  const [saved, setSaved] = useState(() => readFavourites(favouritesKey))
  const [basket, setBasket] = useState(() => readBasket(storageKey))
  const [tab, setTab] = useState<Tab>('Menu')
  const [returnTo, setReturnTo] = useState<'Cart' | 'Menu'>('Menu')
  const [filter, setFilter] = useState<Filter>('All Items')
  const [term, setTerm] = useState('')
  const [searching, setSearching] = useState(false)
  const [options, setOptions] = useState(defaults)
  const deliveryClosed = martHours(data.settings, options.scheduledFor ?? now).closed
  const [address, setAddress] = useState<Address>()
  const [chooseAddress, setChooseAddress] = useState(false)
  const [confirmed, setConfirmed] = useState('')
  const scrollY = useRef(0)
  const head = useRef<HTMLElement>(null)
  const favourites = tab === 'Favourites'
  const browsing = tab === 'Menu' || favourites || tab === 'Buy Again'
  const initialAddress = {
    venue: 'room',
    room: guest.room,
    detail: '',
  }
  const roomChanged = !!address && address.room !== guest.room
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
      localStorage.setItem(favouritesKey, JSON.stringify(saved))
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
    if (next === 'Cart' && !address) setAddress(initialAddress)
    if (next === 'Favourites' || next === 'Buy Again') {
      setReturnTo(tab === 'Cart' ? 'Cart' : 'Menu')
      reset()
    }
    setConfirmed('')
    setTab(next)
  }
  function back() {
    if (busy) return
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
    if (searching && browsing) head.current?.querySelector('input')?.focus()
    else head.current?.querySelector('h2')?.focus({ preventScroll: true })
  }, [tab, searching, browsing])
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
      !guest.room ||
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
  const title = tab === 'Menu' ? 'MJ Mart' : tab
  return (
    <div className="rs-shop">
      <header ref={head} className={'shop-head' + (tab === 'Cart' ? ' cart-head' : '')}>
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
        <h2 id="rs-title" tabIndex={-1} className={browsing && searching ? 'shop-sr' : ''}>
          {title}
        </h2>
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
      </header>
      {(browsing || tab === 'Cart') && (
        <div className="mart-hours" role="status">
          <span>{hours.label}</span>
          <span>10 per item · 25 total</span>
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
          room={roomChanged ? roomLabel(guest.room) : labelFor(current)}
          changeAddress={() => setChooseAddress(true)}
          open={go}
          logout={() => send({ action: 'logout' })}
          busy={busy}
          reset={reset}
          scrollY={scrollY}
        />
      )}
      {tab === 'Cart' && (
        <Cart
          closed={deliveryClosed}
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
      {chooseAddress && (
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
