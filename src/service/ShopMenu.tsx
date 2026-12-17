import { useRef, useState, useEffect, useLayoutEffect } from 'react'
import { Clock, UsersThree, Rotate, Phone, CaretRight } from '../icons'
import { desk } from '../places'
import { categories, type Product, type Order } from './model'
import { Photo, Heart, Quantity, SaveItem, Sheet, type CartActions } from './ShopControls'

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
  room: string
  changeAddress: () => void
  open: (tab: 'Cart' | 'Orders' | 'Directory' | 'Buy Again') => void
  logout: () => void
  busy: boolean
  reset: () => void
  scrollY: { current: number }
}

function CallDesk({ full = false }: { full?: boolean }) {
  return (
    <a href={desk} className={full ? 'shop-cta' : 'desk-call'}>
      <Phone size={16} aria-hidden />
      Call hospitality
    </a>
  )
}

function Desk({ item }: { item?: Product }) {
  return (
    <aside className="shop-desk">
      {item ? <Photo product={item} /> : <span aria-hidden>+</span>}
      <div>
        <h3>{item?.name ?? 'Need medicine?'}</h3>
        {item && <Sticker item={item} />}
        <p>For medicine requests, please contact the hospitality desk.</p>
        <CallDesk />
      </div>
    </aside>
  )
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
  room,
  changeAddress,
  open,
  logout,
  busy,
  reset,
  scrollY,
}: Props) {
  const [selected, setSelected] = useState<string>()
  const [pharmacy, setPharmacy] = useState(false)
  const product = products.find((p) => p.id === selected)
  const deskItem = products.find((p) => p.deskOnly)
  const list = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLElement>(null)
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
      item.id === 'ors' ? 'oral rehydration salts' : '',
    ].join(' ')
    return search.toLowerCase().replaceAll('-', '').includes(query.replaceAll('-', ''))
  })
  const showDesk =
    !favourites &&
    !buyAgain &&
    !matches.some((item) => item.deskOnly) &&
    (filter === 'All Items' || filter === 'Essentials') &&
    'medicines paracetamol health pharmacy first aid hospitality desk'.includes(query)
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = scrollY.current
    const current = rail.current?.querySelector('[aria-pressed="true"]')
    current?.scrollIntoView({ block: 'nearest' })
  }, [filter, query, favourites, scrollY])
  useEffect(() => {
    if (!product && selected) setSelected(undefined)
  }, [selected, product])
  const { count, lines } = cart
  const inCart = product && lines.some((l) => l.id === product.id)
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
                <span>{name === 'All Items' ? <Heart filled /> : <Photo product={cover} />}</span>
                {name}
              </button>
            )
          })}
          {!buyAgain && (
            <button onClick={() => open('Buy Again')}>
              <span>
                <Rotate size={24} aria-hidden />
              </span>
              Buy Again
            </button>
          )}
          <button onClick={() => setPharmacy(true)}>
            <span className="shop-cross" aria-hidden>
              +
            </span>
            Pharmacy
          </button>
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
          <button className="shop-exit" onClick={logout} disabled={busy}>
            Sign out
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
                  {!item.deskOnly && <Quantity item={item} cart={cart} />}
                </div>
                <div className="rs-product-info">
                  <strong className="shop-free">FREE</strong>
                  <h4>
                    <button onClick={() => setSelected(item.id)}>{item.name}</button>
                  </h4>
                  <p>{item.description}</p>
                  <Sticker item={item} />
                  {item.deskOnly ? (
                    <CallDesk />
                  ) : (
                    <small>
                      <Clock size={13} aria-hidden />
                      Free delivery
                    </small>
                  )}
                </div>
              </article>
            ))}
          </div>
          {showDesk && <Desk item={deskItem} />}
          {!matches.length && !showDesk && (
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
      {pharmacy && (
        <Sheet title="Hospitality desk" close={() => setPharmacy(false)}>
          <Desk item={deskItem} />
        </Sheet>
      )}
      <footer className={'shop-dock' + (count ? ' has-items' : '')}>
        {count ? (
          <button className="shop-cta" onClick={() => open('Cart')}>
            <span className="shop-stack">
              {lines.slice(0, 3).map((line) => (
                <span key={line.id}>
                  <Photo product={products.find((p) => p.id === line.id)} />
                </span>
              ))}
            </span>
            <span>
              {count === 25 ? '25 item limit' : count === 1 ? '1 item' : count + ' items'} · Free
            </span>
            <b>
              View cart <CaretRight size={16} aria-hidden />
            </b>
          </button>
        ) : (
          <div>
            <div>
              <b>Free delivery</b>
              <span>{room}</span>
            </div>
            <button onClick={changeAddress}>Change</button>
          </div>
        )}
      </footer>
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
            </div>
            <Sticker item={product} />
            <p>{product.description}</p>
            <div>
              <strong className="shop-free">FREE</strong>
              {!product.deskOnly && inCart && <Quantity item={product} cart={cart} />}
            </div>
            {product.deskOnly ? (
              <CallDesk full />
            ) : (
              <button
                className="shop-cta"
                disabled={!inCart && count >= 25}
                onClick={() => {
                  if (!inCart)
                    cart.update({ id: product.id, name: product.name, price: 0, quantity: 1 })
                  setSelected(undefined)
                  if (inCart) open('Cart')
                }}
              >
                {inCart ? 'View cart' : count >= 25 ? 'Cart full' : 'Add to cart'}
              </button>
            )}
          </div>
        </Sheet>
      )}
    </>
  )
}
