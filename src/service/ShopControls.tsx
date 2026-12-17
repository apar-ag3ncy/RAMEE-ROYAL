import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { ServiceBell, X } from '../icons'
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
      <Heart filled />
    </button>
  )
}

export function Quantity({ item, cart }: { item: Product; cart: CartActions }) {
  const quantity = cart.lines.find((line) => line.id === item.id)?.quantity || 0
  const set = (value: number) =>
    cart.update({ id: item.id, name: item.name, price: 0, quantity: value })
  const full = cart.count >= 25
  return quantity ? (
    <div className="rs-quantity" role="group" aria-label={item.name}>
      <button aria-label={'Decrease ' + item.name} onClick={() => set(quantity - 1)}>
        −
      </button>
      <strong aria-live="polite">{quantity}</strong>
      <button
        aria-label={'Increase ' + item.name}
        disabled={full || quantity >= 10}
        onClick={() => set(quantity + 1)}
      >
        +
      </button>
    </div>
  ) : (
    <button
      className="rs-add"
      aria-label={'Add ' + item.name}
      disabled={full}
      onClick={() => set(1)}
    >
      +
    </button>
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
