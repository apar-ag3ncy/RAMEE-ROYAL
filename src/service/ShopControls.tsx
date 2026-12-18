import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { ServiceBell, X, line } from '../icons'
import { photoUrl, type Product, type Order } from './model'

export const time = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})
export type Line = Order['items'][number]
export type CartActions = { lines: Line[]; count: number; update: (line: Line) => void }

export function Photo({ product }: { product?: Product }) {
  const src =
    product &&
    (photoUrl(product.photo) || (/menu/i.test(product.name) ? '/service/shop/menu.webp' : ''))
  return src ? (
    <img alt="" width={240} height={240} src={src} decoding="async" loading="lazy" />
  ) : (
    <ServiceBell size={36} aria-hidden />
  )
}

export function Heart({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      width="23"
      height="23"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="M12 21.1 3.4 12.6C-2.2 6.3 5.8-.8 11 4.6L12 5.7 13 4.6C18.2-.8 26.2 6.3 20.6 12.6Z" />
    </svg>
  )
}

export function SaveItem({
  item,
  saved,
  toggle,
}: {
  item: Product
  saved: boolean
  toggle: () => void
}) {
  return (
    <button
      className="shop-save"
      aria-label={(saved ? 'Unsave ' : 'Save ') + item.name}
      aria-pressed={saved}
      onClick={toggle}
    >
      <Heart filled={saved} />
    </button>
  )
}

const Plus = line('M4 12h16M12 4v16')
const Minus = line('M4 12h16')

const CartOutline = line(
  'M2 3h2.2l2.7 12a1.4 1.4 0 0 0 1.4 1.1h9.9a1.5 1.5 0 0 0 1.4-1.1L22 6.5H5.1 M10 20a1.15 1.15 0 1 1-2.3 0 1.15 1.15 0 1 1 2.3 0 M19.4 20a1.15 1.15 0 1 1-2.3 0 1.15 1.15 0 1 1 2.3 0',
)
export function CartIcon({ count, open }: { count: number; open: () => void }) {
  const summary = count === 1 ? '1 item' : count + ' items'
  return (
    <>
      <button className="shop-cart-icon" aria-label={`View cart, ${summary}`} onClick={open}>
        <CartOutline size={24} aria-hidden />
        {count > 0 && (
          <b key={count} aria-hidden>
            {count}
          </b>
        )}
      </button>
      <span className="shop-sr" role="status">
        {summary} in cart
      </span>
    </>
  )
}

// Animate a copy so scrolling and subsequent taps don't move the product tile.
function flyToCart(button: HTMLButtonElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !button.animate) return
  const target = button.closest('.rs-shop')?.querySelector('.shop-cart-icon')
  const photo = button.parentElement?.querySelector('img') ?? button.querySelector('svg')
  if (!target || !photo) return
  const from = button.getBoundingClientRect()
  const to = target.getBoundingClientRect()
  const x = from.left + from.width / 2
  const y = from.top + from.height / 2
  const dx = to.left + to.width / 2 - x
  const dy = to.top + to.height / 2 - y
  const copy = photo.cloneNode(true) as HTMLImageElement | SVGSVGElement
  copy.classList.add('shop-flight')
  if (copy instanceof HTMLImageElement) copy.loading = 'eager'
  copy.style.left = x + 'px'
  copy.style.top = y + 'px'
  document.body.append(copy)
  const flight = copy.animate(
    [
      { transform: 'scale(.62)', opacity: 0.85 },
      { transform: `translate(${dx * 0.25}px, ${dy * 0.42}px) scale(1)`, offset: 0.36, opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) scale(.23)`, opacity: 0 },
    ],
    { duration: 410, easing: 'cubic-bezier(.3,.08,.24,1)' },
  )
  flight.onfinish = flight.oncancel = () => copy.remove()
}

type ItemAction = { item: Product; cart: CartActions }

export function AddItem({ item, cart, close }: ItemAction & { close?: () => void }) {
  const quantity = cart.lines.find((line) => line.id === item.id)?.quantity ?? 0
  const limit =
    cart.count >= 25 ? 'Cart limit reached' : quantity >= 10 ? 'Item limit reached' : undefined
  return (
    <button
      className="rs-add"
      aria-label={'Add ' + item.name}
      title={limit}
      disabled={!!limit}
      onClick={(e) => {
        cart.update({ id: item.id, name: item.name, price: 0, quantity: quantity + 1 })
        flyToCart(e.currentTarget)
        close?.()
      }}
    >
      <Plus size={22} aria-hidden />
    </button>
  )
}

export function Quantity({ item, cart }: ItemAction) {
  const quantity = cart.lines.find((line) => line.id === item.id)?.quantity || 0
  const set = (value: number) =>
    cart.update({ id: item.id, name: item.name, price: 0, quantity: value })
  return (
    <div className="rs-quantity" role="group" aria-label={item.name}>
      <button aria-label={'Decrease ' + item.name} onClick={() => set(quantity - 1)}>
        <Minus size={18} aria-hidden />
      </button>
      <strong aria-live="polite">{quantity}</strong>
      <button
        aria-label={'Increase ' + item.name}
        disabled={cart.count >= 25 || quantity >= 10}
        onClick={() => set(quantity + 1)}
      >
        <Plus size={18} aria-hidden />
      </button>
    </div>
  )
}

export function Sheet({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="shop-sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section>
        <header>
          <h3>{title}</h3>
          <button aria-label="Close" onClick={close}>
            <X size={20} aria-hidden />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  )
}
