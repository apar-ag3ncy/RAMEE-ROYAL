import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Bag, CaretRight, ServiceBell, X, line } from '../icons'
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
      strokeWidth="1.65"
      strokeLinejoin="round"
    >
      <path d="M12 20.7C10.6 19.7 2 14.1 2 8.8a5.4 5.4 0 0 1 10-2.9 5.4 5.4 0 0 1 10 2.9c0 5.3-8.6 10.9-10 11.9Z" />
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

export function CartBar({ count, open }: { count: number; open: () => void }) {
  const summary = count === 1 ? '1 item' : count + ' items'
  return (
    <>
      {count > 0 && (
        <div className="shop-cart-bar">
          <button className="shop-cta" aria-label={`View cart, ${summary}`} onClick={open}>
            <Bag size={21} aria-hidden />
            <span>{summary}</span>
            View cart
            <CaretRight size={17} aria-hidden />
          </button>
        </div>
      )}
      <span className="shop-sr" role="status">
        {summary} in cart
      </span>
    </>
  )
}

type ItemAction = { item: Product; cart: CartActions; onAdd?: () => void }

export function Quantity({ item, cart, onAdd }: ItemAction) {
  const plus = useRef<HTMLButtonElement>(null)
  const quantity = cart.lines.find((line) => line.id === item.id)?.quantity ?? 0
  const limit =
    cart.count >= 25 ? 'Cart limit reached' : quantity >= 10 ? 'Item limit reached' : undefined
  const set = (value: number) =>
    cart.update({ id: item.id, name: item.name, price: 0, quantity: value })

  // Keep the plus in place so repeated taps and keyboard input stay on the same button.
  return (
    <div className="rs-quantity" role="group" aria-label={item.name} data-empty={!quantity}>
      {quantity > 0 && (
        <>
          <button
            aria-label={'Decrease ' + item.name}
            onClick={(e) => {
              if (quantity === 1 && e.currentTarget.matches(':focus-visible')) {
                plus.current?.focus({ preventScroll: true })
              }
              set(quantity - 1)
            }}
          >
            <Minus size={18} aria-hidden />
          </button>
          <strong aria-live="polite">{quantity}</strong>
        </>
      )}
      <button
        ref={plus}
        aria-label={(quantity ? 'Increase ' : 'Add ') + item.name}
        title={limit}
        disabled={!!limit}
        onClick={() => {
          set(quantity + 1)
          if (!quantity) onAdd?.()
        }}
      >
        <Plus size={quantity ? 18 : 21} aria-hidden />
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
