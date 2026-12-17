import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, BookmarkSimple, CaretRight, MagnifyingGlass, Phone, Play, X } from './icons'
import { categories, desk, places, type Place, type Category } from './places'
import { VenueIcon } from './Wayfinding'

export function Sheet({
  title,
  children,
  close,
  toast,
  wedding,
}: {
  title: string
  children: ReactNode
  close: () => void
  toast: string
  wedding?: { reminders: ReactNode; sections: ReactNode }
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const y = useRef<number | null>(null)
  function slide(delta: number | null) {
    const sheet = ref.current?.querySelector<HTMLElement>('.sheet')
    if (!sheet || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    sheet.style.transition = delta === null ? 'transform .32s var(--spring)' : 'none'
    sheet.style.transform =
      delta === null ? '' : 'translateY(' + Math.max(-5, delta < 0 ? delta * 0.09 : delta) + 'px)'
  }
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    const focus =
      el.querySelector<HTMLElement>('[data-search-focus]') ??
      el.querySelector<HTMLElement>('#panel-title')
    focus?.focus({ preventScroll: true })
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wedding ? 'planner' : undefined}
      aria-labelledby="panel-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="sheet">
        <header
          onPointerDown={(e) => {
            y.current = e.clientY
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (y.current !== null) slide(e.clientY - y.current)
          }}
          onPointerCancel={() => {
            slide(null)
            y.current = null
          }}
          onPointerUp={(e) => {
            if (y.current !== null && e.clientY - y.current > 55) close()
            else slide(null)
            y.current = null
          }}
        >
          {wedding?.reminders}
          <div className="panel-heading">
            {wedding && <img src="/wedding/mj.svg" alt="Mahima and Jay" className="monogram" />}
            <h2 id="panel-title" tabIndex={-1}>
              {title}
            </h2>
            {wedding && (
              <small>
                15–17 February 2027 <span>·</span> Udaipur, Rajasthan
              </small>
            )}
          </div>
          <button
            className="soft round"
            onPointerDown={(e) => e.stopPropagation()}
            aria-label="Close"
            onClick={close}
          >
            <X />
          </button>
        </header>
        {wedding?.sections}
        <div className="sheet-content">{children}</div>
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </div>
    </dialog>
  )
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[- &]/g, '')
const aliases: Record<string, string> = {
  fitness: 'Fitness Center',
  tanatan: 'restaurant',
  reception: 'lobby front desk',
  imperial: 'banquet wedding hall',
  games: 'kids',
  lawn: 'aravalli lawn aravali lawns',
  garden: 'santorini gardens',
  amangiri: 'upper amangiri garden',
  radda: 'aradda club',
  pool: 'poolside',
  amritam: 'amritam restaurant first floor',
}
export function Directory({
  select,
  saved,
  toggle,
}: {
  select: (place: Place) => void
  saved: string[]
  toggle: (place: Place) => void
}) {
  const [q, query] = useState('')
  const [category, setCategory] = useState<Category>('All')
  const text = normalize(q)
  const list = places.filter((p) => {
    const matches =
      category === 'Saved' ? saved.includes(p.id) : category === 'All' || category === p.category
    if (!matches || !text) return matches
    return normalize([p.name, p.area, p.category, p.about, p.id, aliases[p.id]].join(' ')).includes(
      text,
    )
  })
  const emptySaved = category === 'Saved' && saved.length === 0
  return (
    <>
      <div className="field">
        <MagnifyingGlass size={20} />
        <input
          data-search-focus
          aria-label="Search places"
          placeholder="Search the resort"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        {q && (
          <button aria-label="Clear search" onClick={() => query('')}>
            <X />
          </button>
        )}
      </div>
      <div className="categories">
        {categories.map((c) => (
          <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>
      {list.map((p) => (
        <div className="result" key={p.id}>
          <button className="item" onClick={() => select(p)}>
            <span className="spot">
              <VenueIcon place={p} size={22} />
            </span>
            <span>
              {p.name}
              <small>{p.area}</small>
            </span>
          </button>
          <button
            className="like"
            aria-label={'Save ' + p.name}
            aria-pressed={saved.includes(p.id)}
            onClick={() => toggle(p)}
          >
            <BookmarkSimple weight={saved.includes(p.id) ? 'fill' : 'regular'} />
          </button>
        </div>
      ))}
      {!list.length && (
        <div className="empty">
          {emptySaved ? (
            <>
              <BookmarkSimple size={36} />
              <h3>No saved places yet</h3>
              <p>Tap the bookmark beside a place to save it on this phone.</p>
            </>
          ) : (
            <h3>No matching places</h3>
          )}
          <button
            className="primary"
            onClick={() => {
              query('')
              setCategory('All')
            }}
          >
            {emptySaved ? 'Explore the resort' : 'Show all places'}
          </button>
        </div>
      )}
      <a className="text-action" href={desk}>
        <Phone /> Call reception
      </a>
    </>
  )
}

export function Tour({ retry }: { retry?: () => void }) {
  const [film, setFilm] = useState('')
  return (
    <>
      {retry && (
        <button className="tour-row" onClick={retry}>
          Retry 3D map <CaretRight />
        </button>
      )}
      {!film ? (
        <button className="film" onClick={() => setFilm('IY8sZW0ljGg')}>
          <span>
            <Play weight="fill" /> Play resort film
          </span>
        </button>
      ) : (
        <div className="player">
          <iframe
            title="Resort tour"
            src={
              'https://www.youtube-nocookie.com/embed/' + film + '?autoplay=1&mute=1&playsinline=1'
            }
            allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
          <a href={'https://www.youtube.com/watch?v=' + film} target="_blank" rel="noreferrer">
            Open on YouTube <ArrowUpRight />
          </a>
        </div>
      )}
      <button className="tour-row" onClick={() => setFilm('IY8sZW0ljGg')}>
        <Play /> Architect’s tour <CaretRight />
      </button>
      <button className="tour-row" onClick={() => setFilm('TjjoulK-07I')}>
        <Play /> Guest walkthrough <CaretRight />
      </button>
      <a
        className="tour-row"
        href="https://www.rameehotels.com/ramee-royal-resort-spa-balicha-udaipur-hotels/gallery"
        target="_blank"
        rel="noreferrer"
      >
        Official photo gallery <ArrowUpRight />
      </a>
      <h3>Resort information</h3>
      <p>Near IIM, Udaipur–Ahmedabad Highway, Balicha, Udaipur, Rajasthan 313002</p>
      <a className="text-action" href={desk}>
        <Phone /> +91 294 266 9001
      </a>
      <p className="note">Map locations are approximate. Videos play through YouTube.</p>
    </>
  )
}
