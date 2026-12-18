import { useRef, useState, useEffect, useLayoutEffect } from 'react'
import { Clock, UsersThree, Rotate, Profile } from '../icons'
import { categories, type Product, type Order } from './model'
import { Photo, Quantity, SaveItem, Sheet, type CartActions } from './ShopControls'

const stickers = {
  kurkure: 'For your midnight cravings.',
  dairymilk: 'Kuch meetha ho jaaye!',
  bhujia: 'A little taste of Rajasthan.',
  aampanna: 'Sip, sip, baraat!',
  goodday: 'Good day, better wedding.',
  coffee: 'Because the baraat is at 9 AM!',
  tictac: 'For those close-up conversations.',
  wipes: 'Haldi happens.',
  lipbalm: 'Udaipur winters are no joke.',
  bandaid: 'For when your juttis betray you.',
  crocin: 'Takes care of them all, paracetamol.',
  ors: 'Thank us later.',
  chai: 'Chai before the dance floor.',
  breakfast: 'Dosa, then dhol.',
  tacos: 'A little fiesta!',
  lunch: 'The royal spread.',
  water: 'Hydrate between dances.',
  towels: 'A fresh start.',
  dental: 'Ready for the close-up.',
  pads: 'A little backup.',
  hairties: 'For the dance floor.',
  pins: 'Keep the pleats in place.',
  tape: 'For a secure fit.',
  sewing: 'A stitch in time.',
  cable: 'Stay connected.',
  powerbank: 'On loan for the celebrations.',
  none: 'A little wedding treat.',
}

function Sticker({ item }: { item: Product }) {
  const label =
    item.photo === 'none' && /menu/i.test(item.name) ? 'What’s cooking?' : stickers[item.photo]
  return (
    <span className="shop-sticker" data-photo={item.photo}>
      {label}
    </span>
  )
}

function Categories() {
  return (
    <svg
      width="23"
      height="23"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      <rect x="2.5" y="2.5" width="7.5" height="7.5" rx="2.4" />
      <rect x="14" y="2.5" width="7.5" height="7.5" rx="2.4" fill="currentColor" />
      <rect x="2.5" y="14" width="7.5" height="7.5" rx="2.4" />
      <rect x="14" y="14" width="7.5" height="7.5" rx="2.4" />
    </svg>
  )
}

const filters = ['All Items', ...categories] as const
export type Filter = (typeof filters)[number]
type Props = {
  cart: CartActions
  products: Product[]
  orders: Order[]
  filter: Filter
  select: (s: Filter) => void
  favourites: boolean
  buyAgain: boolean
  saved: string[]
  toggle: (id: string) => void
  term: string
  signedIn: boolean
  open: (tab: 'Cart' | 'Orders' | 'Directory' | 'Buy Again') => void
  account: () => void
  busy: boolean
  reset: () => void
  scrollY: { current: number }
}

export default function ShopMenu({
  cart,
  products,
  orders,
  filter,
  select,
  favourites,
  buyAgain,
  saved,
  toggle,
  term,
  signedIn,
  open,
  account,
  busy,
  reset,
  scrollY,
}: Props) {
  const [selected, setSelected] = useState<string>()
  const product = products.find((p) => p.id === selected)
  const list = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLElement>(null)
  const hasItems = cart.count > 0
  const hadItems = useRef(hasItems)
  const previous = new Set(
    orders.filter((o) => o.status !== 'Cancelled').flatMap((o) => o.items.map((i) => i.id)),
  )
  const active = orders.filter((o) => !['Delivered', 'Cancelled'].includes(o.status)).length
  const query = term.trim().toLowerCase()
  const matches = products.filter((item) => {
    if (favourites && !saved.includes(item.id)) return false
    if (buyAgain && !previous.has(item.id)) return false
    if (filter !== 'All Items' && item.category !== filter) return false
    const search = [
      item.name,
      item.description,
      item.category,
      item.id === 'powerbank' ? 'power bank' : '',
      item.id === 'ors' ? 'oral rehydration salts' : '',
    ].join(' ')
    return search.toLowerCase().replaceAll('-', '').includes(query.replaceAll('-', ''))
  })
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = scrollY.current
    const current = rail.current?.querySelector('[aria-pressed="true"]')
    current?.scrollIntoView({ block: 'nearest' })
  }, [filter, query, favourites, scrollY])
  useLayoutEffect(() => {
    // The first add makes room for the cart bar at the foot of the list.
    if (hasItems && !hadItems.current) {
      list.current
        ?.querySelector('.rs-quantity[data-empty="false"]')
        ?.scrollIntoView({ block: 'nearest' })
    }
    hadItems.current = hasItems
  }, [hasItems])
  useEffect(() => {
    if (!product && selected) setSelected(undefined)
  }, [selected, product])
  return (
    <>
      <div className="shop-browser">
        <nav className="shop-rail" aria-label="Categories and guest services" ref={rail}>
          {filters.map((name) => {
            const cover =
              products.find((p) => p.category === name && p.photo !== 'none') ||
              products.find((p) => p.category === name)
            if (!cover && name !== 'All Items' && name !== filter) return null
            return (
              <button key={name} aria-pressed={filter === name} onClick={() => select(name)}>
                <span>{name === 'All Items' ? <Categories /> : <Photo product={cover} />}</span>
                {name}
              </button>
            )
          })}
          {signedIn && (
            <>
              {!buyAgain && (
                <button onClick={() => open('Buy Again')}>
                  <span>
                    <Rotate size={24} aria-hidden />
                  </span>
                  Buy Again
                </button>
              )}
              <hr />
              <button onClick={() => open('Orders')} aria-label="Orders">
                <span>
                  <Clock size={22} aria-hidden />
                  {!!active && <b>{active}</b>}
                </span>
                Orders
              </button>
              <button onClick={() => open('Directory')}>
                <span>
                  <UsersThree size={23} aria-hidden />
                </span>
                Directory
              </button>
            </>
          )}
          <button className="shop-account" onClick={account} disabled={busy}>
            <span>
              <Profile size={22} aria-hidden />
            </span>
            {signedIn ? 'Sign out' : 'Sign in'}
          </button>
        </nav>
        <div
          className="shop-list"
          ref={list}
          onScroll={(e) => {
            scrollY.current = e.currentTarget.scrollTop
          }}
        >
          <div className="rs-products">
            {matches.map((item) => (
              <article className="rs-item" key={item.id}>
                <div className="rs-photo">
                  <button
                    className="shop-view"
                    aria-label={'View ' + item.name}
                    onClick={() => setSelected(item.id)}
                  >
                    <Photo product={item} />
                  </button>
                  <SaveItem
                    item={item}
                    saved={saved.includes(item.id)}
                    toggle={() => toggle(item.id)}
                  />
                  <Quantity item={item} cart={cart} />
                </div>
                <div className="rs-product-info">
                  <h4>
                    <button onClick={() => setSelected(item.id)}>{item.name}</button>
                  </h4>
                  <p>{item.description}</p>
                  <Sticker item={item} />
                </div>
              </article>
            ))}
          </div>
          {!matches.length && (
            <div className="rs-empty">
              {query
                ? 'No items found.'
                : favourites
                  ? 'No favourites here yet. Tap a heart to save an item.'
                  : buyAgain
                    ? 'Your previous items will appear here.'
                    : 'Nothing is available right now.'}
              <button onClick={reset}>Show all items</button>
            </div>
          )}
        </div>
      </div>
      {product && (
        <Sheet title={product.name} close={() => setSelected(undefined)}>
          <div className="shop-detail">
            <div className="shop-detail-photo">
              <Photo product={product} />
              <SaveItem
                item={product}
                saved={saved.includes(product.id)}
                toggle={() => toggle(product.id)}
              />
              <Quantity item={product} cart={cart} onAdd={() => setSelected(undefined)} />
            </div>
            <p>{product.description}</p>
            <Sticker item={product} />
          </div>
        </Sheet>
      )}
    </>
  )
}
