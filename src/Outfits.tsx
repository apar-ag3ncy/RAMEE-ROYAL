import { useLayoutEffect, useRef, useState } from 'react'
import { CaretRight, Hanger, Rotate } from './icons'
import './outfits.css'

// These are suggestions. Times, locations and event themes come from events.json.
export const looks = [
  {
    photo: 'haldi',
    title: 'Fiesta de Haldi',
    occasion: '15 Feb · Haldi & Mexican lunch',
    tip: 'Try a cotton kurta or a floral lehenga you won’t mind splashing with haldi.',
    colours: { Marigold: '#ffb522', Coral: '#ed6444', Fuchsia: '#ca2761' },
  },
  {
    photo: 'sangeet',
    title: 'Aina-e-Ishq',
    occasion: '15 Feb · Sangeet & dinner',
    tip: 'Pair a mirror-work sari or a dark bandhgala with silver accents and dancing shoes.',
    colours: { Sapphire: '#183664', Silver: '#bdc8dc', Midnight: '#161c35' },
  },
  {
    photo: 'wedding',
    title: 'The wedding day',
    occasion: '16 Feb · Baraats, lunch, ceremony & dinner',
    tip: 'Try a silk sari or an embroidered kurta. Bring a shawl for the evening on the lawn.',
    colours: { Rose: '#cb707d', Champagne: '#e4c38d', Emerald: '#126358' },
  },
  {
    photo: 'denim',
    title: 'Denim & Bling',
    occasion: '16 Feb · After-party',
    tip: 'Dress up your favourite denim with crystal earrings or a metallic belt.',
    colours: { Denim: '#366398', Crystal: '#c4d8e8', Ink: '#222439' },
  },
  {
    photo: 'linen',
    title: 'Resort mornings',
    occasion: '16 & 17 Feb · Breakfast & departures',
    tip: 'A cotton dress or a linen shirt with relaxed trousers travels well.',
    colours: { Sky: '#96b4d6', Ivory: '#f6eddb', Sage: '#9aa992' },
  },
] as const
export type Look = (typeof looks)[number]['photo']

// The poster is a short visual cue. The schedule remains the source for
// the full title in details, screen readers, reminders and calendar exports.
type EventCard = { word: string; look?: Look; procession?: string }
const eventCards: Record<string, EventCard> = {
  haldi: { word: 'Haldi', look: 'haldi' },
  'mexican-lunch': { word: 'Fiesta', look: 'haldi' },
  'getting-ready': { word: 'Glam', look: 'sangeet' },
  sangeet: { word: 'Sangeet', look: 'sangeet' },
  dinner: { word: 'Dinner', look: 'sangeet' },
  retire: { word: 'Rest' },
  breakfast: { word: 'Breakfast', look: 'linen' },
  'mahima-baraat': { word: 'Baraat', procession: 'Mahima', look: 'wedding' },
  'jay-baraat': { word: 'Baraat', procession: 'Jay', look: 'wedding' },
  lunch: { word: 'Lunch', look: 'wedding' },
  welcome: { word: 'Welcome', look: 'wedding' },
  varmala: { word: 'Varmala', look: 'wedding' },
  pheras: { word: 'Pheras', look: 'wedding' },
  'wedding-dinner': { word: 'Feast', look: 'wedding' },
  'after-party': { word: 'Bling', look: 'denim' },
  'after-after-party': { word: 'Pyjamas' },
  checkout: { word: 'Checkout', look: 'linen' },
  'farewell-breakfast': { word: 'Farewell', look: 'linen' },
}

export function eventArt(id: string): Partial<EventCard> & { cover?: string } {
  if (!Object.hasOwn(eventCards, id)) return {}
  return { ...eventCards[id], cover: '/itinerary/' + id + '.webp' }
}

const count = looks.length
const turn = 360 / count
const wrap = (n: number) => ((n % count) + count) % count

export function Outfits({ initial, back }: { initial: Look; back: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const [step, setStep] = useState(() => looks.findIndex(({ photo }) => photo === initial))
  const index = wrap(step)
  const look = looks[index]
  function advance(by: number) {
    setStep((s) => s + by)
  }
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    el.querySelector('h2')?.focus({ preventScroll: true })
    return () => el.close()
  }, [])

  return (
    <dialog
      className="lookbook"
      aria-label="Outfit ideas"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        back()
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          advance(e.key === 'ArrowLeft' ? -1 : 1)
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) back()
      }}
    >
      <div
        className="look-layout"
        onTouchStart={(e) => {
          const t = e.touches[0]
          touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null
        }}
        onTouchEnd={(e) => {
          const start = touch.current
          touch.current = null
          if (!start) return
          const end = e.changedTouches[0]
          const dx = end.clientX - start.x
          if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(end.clientY - start.y) * 1.6)
            advance(dx < 0 ? 1 : -1)
        }}
      >
        <div className="look-top">
          <button className="round" aria-label="Back to itinerary" onClick={back}>
            <CaretRight />
          </button>
          <h2 tabIndex={-1}>Outfit ideas</h2>
          <span>
            {index + 1} / {count}
          </span>
        </div>
        <div className="flower-stage">
          <div className="outfit-flower" role="group" aria-label="Choose an occasion">
            <svg className="glass-plate" viewBox="0 0 320 320" aria-hidden>
              <path d="M107 45C126 -11 194 -11 213 45Q220 69 245 73C304 75 325 143 278 181Q259 196 265 219C281 278 225 317 175 286Q160 277 145 286C95 317 39 278 55 219Q61 196 42 181C-5 143 16 75 75 73Q100 69 107 45Z" />
            </svg>
            <div className="petal-ring" style={{ transform: 'rotate(' + -step * turn + 'deg)' }}>
              {looks.map(({ photo, title }, i) => (
                <button
                  key={photo}
                  aria-pressed={i === index}
                  aria-label={title}
                  className="petal"
                  style={{ transform: 'rotate(' + i * turn + 'deg) translateY(-119%)' }}
                  onClick={() => advance(wrap(i - index + 2) - 2)}
                >
                  <img
                    draggable={false}
                    alt=""
                    src={'/looks/' + photo + '.webp'}
                    style={{ transform: 'rotate(' + (step - i) * turn + 'deg)' }}
                  />
                </button>
              ))}
            </div>
            <button className="round turn" aria-label="Next outfit" onClick={() => advance(1)}>
              <Rotate size={26} />
            </button>
          </div>
        </div>
        <div className="look-note" aria-live="polite" aria-atomic>
          <div key={look.photo}>
            <span className="look-occasion">{look.occasion}</span>
            <h3>{look.title}</h3>
            <div className="swatches">
              {Object.entries(look.colours).map(([colour, hex]) => (
                <span key={colour}>
                  <i style={{ backgroundColor: hex }} />
                  {colour}
                </span>
              ))}
            </div>
            <p>{look.tip}</p>
          </div>
          <small>
            <Hanger size={18} /> Optional · Wear what feels right for you.
          </small>
        </div>
      </div>
    </dialog>
  )
}
