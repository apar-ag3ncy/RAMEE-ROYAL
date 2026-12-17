import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookmarkSimple,
  Crosshair,
  MagnifyingGlass,
  PersonSimpleWalk,
  Phone,
  ServiceBell,
  TourIcon,
  X,
} from './icons'
import { WindRose, Locator } from './Wayfinding'
import '@fontsource/cormorant-garamond/latin-600.css'
import './style.css'
import './wedding.css'
import { ResortMap, type MapControls } from './Map'
import { gpsText, useGPS } from './gps'
import { route } from './geo'
import { deliveryPlaces, desk, places, type Place } from './places'
import { useEvents } from './events'
import { Directory, Sheet, Tour } from './Sheets'
import { Sections, Planner, type Section, type Bookmark } from './Wedding'
import { captureStaffLink, clearStaffSetup } from './service/phone'

const Service = lazy(() =>
  import('./service/Service').catch(() => ({
    default: ({ close }: { close: () => void }) => (
      <Sheet title="Room service" close={close} toast="">
        <p role="alert">Room service couldn’t load. Check your connection or call reception.</p>
        <a className="text-action" href={desk}>
          <Phone />
          Call reception
        </a>
      </Sheet>
    ),
  })),
)
captureStaffLink()
const isServiceLink = () => ['#service', '#admin'].includes(location.hash)
const panels = {
  directory: 'Explore',
  events: 'Wedding itinerary',
  tour: 'Resort tour',
  gps: 'My location',
  service: 'Room service',
}
type Panel = keyof typeof panels
const origins = places.filter((p) => p.rank < 3)
function read(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* keep in memory for this visit */
  }
}
function readSaved(): string[] {
  try {
    const parsed = JSON.parse(read('royal.saved') || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}
// Defined in the document head so the very first image already matches the map.
declare function afterDark(now: number): boolean

function App({ preview }: { preview?: typeof import('./simulator/Walk') }) {
  const map = useRef<MapControls>(null)
  const [fallback, setFallback] = useState(false)
  const [night, setNight] = useState(() => afterDark(Date.now()))
  const [panel, setPanel] = useState<Panel | null>(
    isServiceLink() ? 'service' : ['#events', '#meals'].includes(location.hash) ? 'events' : null,
  )
  const [serviceEntry, setServiceEntry] = useState(0)
  const [active, setActive] = useState<Place>()
  const [origin, setOrigin] = useState('')
  const [fitVersion, setFitVersion] = useState(0)
  const [saved, setSaved] = useState(readSaved)
  const [toast, setToast] = useState('')
  const [book, setBook] = useState<Bookmark>({
    section: location.hash === '#meals' ? 'meal' : 'event',
    reminders: false,
    offset: 0,
  })
  const [returnToBook, setReturnToBook] = useState(false)
  const openBook = useCallback((section: Section) => {
    setReturnToBook(false)
    setBook({ section, reminders: false, offset: 0 })
    setPanel('events')
  }, [])
  const timer = useRef(0)
  const notify = useCallback((value: string) => {
    clearTimeout(timer.current)
    setToast(value)
    timer.current = window.setTimeout(() => setToast(''), 4000)
  }, [])
  const events = useEvents(notify)
  const { gps, start, stop } = useGPS(import.meta.env.DEV ? preview?.source : undefined)
  const activeKey = active?.id
  const defaultStart = active?.stop === 'reception' ? 'gate' : 'reception'
  const originKey = origin === 'live' && !gps.fix ? defaultStart : origin
  const from = originKey === 'live' && gps.fix ? gps.fix.point : originKey
  const directions = active && from ? route(from, active.stop) : null
  const reset = useCallback(() => {
    setActive(undefined)
    setOrigin('')
    setPanel(returnToBook ? 'events' : null)
    setReturnToBook(false)
    // Closing a place already reframes the map. Only the compass resets north.
    if (!active) map.current?.home()
  }, [active, returnToBook])
  useEffect(() => {
    const openEvents = () => openBook('event')
    const fromHash = () => {
      captureStaffLink()
      if (location.hash === '#events') openBook('event')
      else if (location.hash === '#meals') openBook('meal')
      else if (isServiceLink()) {
        // A guest, staff and setup link all share the same sheet.
        setServiceEntry((previous) => previous + 1)
        setReturnToBook(false)
        setPanel('service')
      } else if (!location.hash) setPanel((p) => (p === 'events' || p === 'service' ? null : p))
    }
    window.addEventListener('hashchange', fromHash)
    window.addEventListener('open-events', openEvents)
    const refreshLight = () => setNight(afterDark(Date.now()))
    document.addEventListener('visibilitychange', refreshLight)
    const id = setInterval(refreshLight, 15000)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', refreshLight)
      clearTimeout(timer.current)
      window.removeEventListener('open-events', openEvents)
      window.removeEventListener('hashchange', fromHash)
    }
  }, [openBook])
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        panel ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLInputElement
      )
        return
      if (e.key === 'Escape') {
        if (origin) setOrigin('')
        else reset()
      }
      if (e.key === '+' || e.key === '=') map.current?.zoom(1.3)
      if (e.key.toLowerCase() === 't') map.current?.tilt?.()
      if (e.key === '-') map.current?.zoom(1 / 1.3)
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        map.current?.rotate?.(e.key === 'ArrowLeft' ? -35 : 35)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [origin, panel, reset])
  useEffect(() => {
    if (gps.status === 'live') {
      if (panel === 'gps') {
        if (origin) setOrigin('live')
        setPanel(null)
      }
      setToast('')
    }
    if (!['idle', 'waiting', 'live'].includes(gps.status)) {
      setToast('')
      if (!import.meta.env.DEV || !preview) setPanel((p) => (p === 'service' ? p : 'gps'))
    }
  }, [gps.status])
  function select(p: Place) {
    setToast('')
    setPanel(null)
    setOrigin('')
    setActive(p)
    setFitVersion((v) => v + 1)
  }
  function toggle(place: Place) {
    const items = saved.includes(place.id)
      ? saved.filter((id) => id !== place.id)
      : [...saved, place.id]
    setSaved(items)
    save('royal.saved', JSON.stringify(items))
    notify(items.includes(place.id) ? 'Saved to this phone' : 'Removed from saved places')
  }
  const scheduled = returnToBook
    ? events.events.find((e) => e.id === book.itemId && e.placeId === activeKey)
    : undefined
  const opened = activeKey && saved.includes(activeKey)
  const locate = () => {
    if (gps.fix) map.current?.locate()
    else setPanel('gps')
  }
  const closePanel = () => {
    if (panel === 'gps' && !gps.fix) stop()
    if (panel === 'service' && isServiceLink()) {
      clearStaffSetup()
      history.replaceState(history.state, '', location.pathname + location.search)
    }
    setPanel(panel === 'service' && returnToBook && !active ? 'events' : null)
    if (!active) setReturnToBook(false)
    setToast('')
  }
  return (
    <div className={'scene ' + (night ? 'night' : 'day')}>
      <main className={'app' + (active ? ' selected' : '') + (directions ? ' routing' : '')}>
        <ResortMap
          ref={map}
          paused={!!panel}
          fallback={fallback}
          onFallback={() => {
            setFallback(true)
            notify('3D unavailable. Showing the illustrated map.')
          }}
          night={night}
          active={active}
          select={select}
          onGPS={() => setPanel('gps')}
          track={directions?.path}
          origin={originKey}
          fitVersion={fitVersion}
          fix={gps.fix}
        />
        <div className="shade" />
        <button className="north glass" aria-label="Reset map, north up" onClick={reset}>
          <WindRose />
        </button>
        {!active && (
          <>
            <Sections open={openBook} />
            <button className="service-link glass" onClick={() => setPanel('service')}>
              <ServiceBell size={21} aria-hidden />
              Room service
            </button>
            {gps.fix && (
              <button className="glass accuracy" onClick={() => setPanel('gps')}>
                <i />
                GPS ±{gps.fix.accuracy} m
              </button>
            )}
            <div className="controls">
              <div className="glass searchbar">
                <button
                  className="search"
                  aria-label="Search the resort"
                  onClick={() => setPanel('directory')}
                >
                  <MagnifyingGlass size={21} />
                  Search the resort
                </button>
                <button
                  aria-label="Resort tour"
                  className="tour-button"
                  onClick={() => setPanel('tour')}
                >
                  <TourIcon size={22} aria-hidden />
                </button>
              </div>
              <button
                className={'locate round' + (gps.fix ? ' tracking' : '')}
                aria-label={gps.fix ? 'Recenter on my location' : 'Locate me'}
                onClick={locate}
              >
                {gps.status === 'waiting' ? <i className="spinner" /> : <Locator />}
              </button>
            </div>
          </>
        )}
        {active && (
          <section className="detail" aria-label="Place details">
            <div className="detail-top">
              <div>
                <small className="eyebrow">
                  {directions
                    ? 'Route preview'
                    : scheduled
                      ? scheduled.date.slice(-2) + ' February · ' + scheduled.timeLabel
                      : active.category}
                </small>
                <h2>{active.name}</h2>
                {!directions && !scheduled && <small>{active.area}</small>}
              </div>
              {!directions && (
                <button
                  className="round like"
                  aria-label={'Save ' + active.name}
                  aria-pressed={!!opened}
                  onClick={() => toggle(active)}
                >
                  <BookmarkSimple weight={opened ? 'fill' : 'regular'} />
                </button>
              )}
              {directions && (
                <button
                  className="round"
                  aria-label="Fit route on map"
                  onClick={() => setFitVersion((v) => v + 1)}
                >
                  <Crosshair />
                </button>
              )}
              <button
                className="round soft"
                aria-label={directions ? 'End route' : 'Close place'}
                onClick={() => (directions ? setOrigin('') : reset())}
              >
                <X />
              </button>
            </div>
            {directions ? (
              <>
                <label className="from">
                  From
                  <select
                    value={originKey}
                    onChange={(e) => {
                      const v = e.target.value
                      if (v === 'live' && !gps.fix) {
                        setPanel('gps')
                      } else setOrigin(v)
                    }}
                  >
                    <option value="live">My location</option>
                    {origins
                      .filter((p) => p.stop !== active.stop && p.id !== 'tanatan')
                      .map((p) => (
                        <option key={p.id} value={p.stop}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </label>
                <div className="walk">
                  <PersonSimpleWalk />
                  {directions.gap > 25
                    ? 'Route from nearest path'
                    : directions.meters < 6
                      ? 'Near the destination'
                      : 'About ' +
                        Math.max(1, Math.round(directions.meters / 70)) +
                        ' min · ' +
                        Math.round(directions.meters / 5) * 5 +
                        ' m'}
                  <a href={desk}>
                    Reception <Phone />
                  </a>
                </div>
                <small>Estimated outdoor path. Confirm access with the resort.</small>
              </>
            ) : (
              <>
                {scheduled ? (
                  <p className="venue-note">
                    <strong>{scheduled.title}</strong>
                    {scheduled.venue}
                  </p>
                ) : (
                  <p>{active.about}</p>
                )}
                <div className="row">
                  <button
                    className="primary"
                    onClick={() => {
                      setToast('')
                      setOrigin(gps.fix ? 'live' : defaultStart)
                    }}
                  >
                    <PersonSimpleWalk /> View route
                  </button>
                  {deliveryPlaces.includes(active) && (
                    <button className="soft" onClick={() => setPanel('service')}>
                      <ServiceBell size={20} aria-hidden /> Order here
                    </button>
                  )}
                </div>
                <small className="disclaimer">
                  {scheduled
                    ? 'Map shows the venue area. Confirm the exact entrance with your hosts.'
                    : 'Approximate map location'}
                </small>
              </>
            )}
          </section>
        )}
        {panel === 'events' && (
          <Planner
            from={book}
            data={events}
            close={closePanel}
            toast={toast}
            order={(page) => {
              setBook(page)
              setReturnToBook(true)
              setPanel('service')
            }}
            visit={(place, page) => {
              setBook(page)
              setReturnToBook(true)
              select(place)
            }}
          />
        )}
        {panel === 'service' && (
          <Suspense
            fallback={
              <Sheet title="Room service" close={closePanel} toast="">
                <p role="status">Opening room service…</p>
              </Sheet>
            }
          >
            <Service key={serviceEntry} close={closePanel} destination={active?.name} />
          </Suspense>
        )}
        {panel && panel !== 'events' && panel !== 'service' && (
          <Sheet key={panel} title={panels[panel]} close={closePanel} toast={toast}>
            {panel === 'directory' && <Directory select={select} saved={saved} toggle={toggle} />}
            {panel === 'tour' && (
              <Tour
                retry={
                  fallback
                    ? () => {
                        setFallback(false)
                        setPanel(null)
                      }
                    : undefined
                }
              />
            )}
            {panel === 'gps' && (
              <>
                <div className="message">
                  <Crosshair size={34} />
                  <p role="status">
                    {gpsText[gps.status]}
                    {gps.fix && ' of ±' + gps.fix.accuracy + ' m.'}
                  </p>
                </div>
                <div className="row">
                  {gps.fix ? (
                    <button
                      className="primary"
                      onClick={() => {
                        stop()
                        setPanel(null)
                        reset()
                      }}
                    >
                      Stop location
                    </button>
                  ) : (
                    <button className="primary" disabled={gps.status === 'waiting'} onClick={start}>
                      <Locator />
                      {gps.status === 'idle'
                        ? 'Use my location'
                        : gps.status === 'waiting'
                          ? 'Locating…'
                          : 'Try again'}
                    </button>
                  )}
                  <button className="soft" onClick={closePanel}>
                    {gps.fix ? 'Done' : 'Cancel'}
                  </button>
                </div>
                <p className="note">Your position stays on this phone. GPS can drift indoors.</p>
              </>
            )}
          </Sheet>
        )}
        {toast && !panel && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </main>
      {import.meta.env.DEV && preview && <preview.Controls gps={gps} start={start} />}
    </div>
  )
}
const root = createRoot(document.getElementById('root')!)
if (import.meta.hot) import.meta.hot.dispose(() => root.unmount())
if (
  import.meta.env.DEV &&
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) &&
  new URLSearchParams(location.search).get('walk') === 'udaipur'
) {
  import('./simulator/Walk').then((preview) => root.render(<App preview={preview} />))
} else root.render(<App />)
