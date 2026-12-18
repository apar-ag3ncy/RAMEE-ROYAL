import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookmarkSimple,
  Crosshair,
  MagnifyingGlass,
  PersonSimpleWalk,
  Phone,
  Car,
  TourIcon,
  X,
} from './icons'
import { WindRose, Locator } from './Wayfinding'
import './style.css'
import './wedding.css'
import { ResortMap, type MapControls } from './Map'
import { gpsText, useGPS } from './gps'
import { isLocalPreview, isLocalWalk } from './simulator/local'
import { route } from './geo'
import { findPlace, desk, places, type Place } from './places'
import { useEvents } from './events'
import { Directory, Sheet, Tour } from './Sheets'
import { Planner, type Bookmark } from './Wedding'
import { roomLabel } from './service/model'
import Service, { useService } from './service/Service'
import { Home } from './Home'
import { Stay } from './Stay'
import { Directory as People } from './service/GuestExtras'
import { pageFromHash, type Page } from './guide'
import { Dock, ExploreTabs, MapTools } from './Navigation'
import './guide.css'

// Old staff bookmarks can contain a retired pairing token. Never submit it.
function cleanAdminLink() {
  if (location.hash.startsWith('#admin/'))
    history.replaceState(history.state, '', location.pathname + location.search + '#admin')
}
cleanAdminLink()
// Preview the Android fallback on a Mac without changing the guest font stack.
if (import.meta.env.DEV && isLocalPreview('font', 'android')) {
  document.documentElement.style.setProperty('--body', 'var(--android-body)')
}
const panels = {
  directory: 'Explore',
  tour: 'Resort tour',
  gps: 'My location',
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
  const [panel, setPanel] = useState<Panel | null>(null)
  const [page, setPage] = useState<Page>(() =>
    preview || (!location.hash && !navigator.onLine) ? 'map' : pageFromHash(location.hash),
  )
  const session = useService(page === 'admin')
  const guest = session.data?.role === 'guest' && !session.data.roomOnly ? session.data : undefined
  const isMap = page === 'map'
  const planner = page === 'events' || page === 'meals'
  const requiresGuest = !['home', 'map', 'events', 'meals'].includes(page)
  const service = page === 'admin' || page === 'mart' || (requiresGuest && !guest)
  const [mapStarted, setMapStarted] = useState(isMap)
  useEffect(() => {
    if (isMap) setMapStarted(true)
  }, [isMap])
  const [roomFocus, setRoomFocus] = useState<{ id: string; number: string }>()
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
  const [backPage, setBackPage] = useState<Page>()
  function go(next: Page, push = true) {
    if (push && location.hash !== '#' + next) history.pushState(null, '', '#' + next)
    setPage(next)
    setPanel(null)
    setToast('')
    session.dismiss()
    setOrigin('')
    setRoomFocus(undefined)
    setActive(undefined)
    setBackPage(undefined)
    if (next === 'events' || next === 'meals')
      setBook({ section: next === 'meals' ? 'meal' : 'event', reminders: false, offset: 0 })
  }
  const timer = useRef(0)
  const notify = useCallback((value: string) => {
    clearTimeout(timer.current)
    setToast(value)
    timer.current = window.setTimeout(() => setToast(''), 4000)
  }, [])
  const events = useEvents(notify, session.data?.updates, !!session.data || !!session.error)
  const lastAnnouncement = useRef<string | undefined>(undefined)
  useEffect(() => {
    const latest = guest?.announcements?.[0]
    if (
      page !== 'home' &&
      page !== 'invite' &&
      latest &&
      lastAnnouncement.current !== undefined &&
      latest.id !== lastAnnouncement.current
    )
      notify(latest.message)
    lastAnnouncement.current = guest ? (latest?.id ?? '') : undefined
  }, [guest, notify, page])
  const { gps, start, stop } = useGPS(import.meta.env.DEV ? preview?.source : undefined)
  const activeKey = active?.id
  const defaultStart = active?.stop === 'reception' ? 'gate' : 'reception'
  const originKey = origin === 'live' && !gps.fix ? defaultStart : origin
  const from = originKey === 'live' && gps.fix ? gps.fix.point : originKey
  const directions = active && from ? route(from, active.stop) : null
  const reset = useCallback(() => {
    setRoomFocus(undefined)
    setActive(undefined)
    setOrigin('')
    setPanel(null)
    if (backPage) {
      setPage(backPage)
      setBackPage(undefined)
      history.replaceState(null, '', '#' + backPage)
    }
    if (!active) map.current?.home()
  }, [active, backPage])
  useEffect(() => {
    const openEvents = () => go('events')
    const fromHash = () => {
      cleanAdminLink()
      go(pageFromHash(location.hash), false)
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
  }, [])
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        !isMap ||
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
  }, [isMap, origin, panel, reset])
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
      if (isMap && (!import.meta.env.DEV || !preview)) setPanel('gps')
    }
  }, [gps.status])
  function select(p: Place) {
    setToast('')
    setPanel(null)
    setOrigin('')
    setRoomFocus(undefined)
    setActive(p)
    setFitVersion((v) => v + 1)
  }
  function visit(place: Place) {
    setBackPage(page)
    setPage('map')
    history.pushState(null, '', '#map')
    select(place)
  }
  function openRoom(id: string, number: string) {
    const area = findPlace(id)
    const location = area?.category === 'Stay' ? area : findPlace('rooms')!
    visit(location)
    setRoomFocus({ id: location.id, number })
  }
  const sharedRoom =
    guest &&
    roomFocus &&
    roomFocus.id === activeKey &&
    (guest.guest.room === roomFocus.number ||
      guest.directory.some((p) => p.room === roomFocus.number))
      ? roomFocus.number
      : undefined
  function toggle(place: Place) {
    const items = saved.includes(place.id)
      ? saved.filter((id) => id !== place.id)
      : [...saved, place.id]
    setSaved(items)
    save('royal.saved', JSON.stringify(items))
    notify(items.includes(place.id) ? 'Saved to this phone' : 'Removed from saved places')
  }
  const scheduled =
    backPage === 'events' || backPage === 'meals'
      ? events.events.find((e) => e.id === book.itemId && e.placeId === activeKey)
      : undefined
  const opened = activeKey && saved.includes(activeKey)
  const locate = () => {
    if (gps.fix) map.current?.locate()
    else setPanel('gps')
  }
  const closePanel = () => {
    if (panel === 'gps' && !gps.fix) stop()
    setPanel(null)
    setToast('')
  }
  const close = () => go('home')
  return (
    <div className={'scene ' + (night ? 'night' : 'day')}>
      <main className={'app' + (active ? ' selected' : '') + (directions ? ' routing' : '')}>
        {(mapStarted || isMap) && (
          <div className="map-layer" inert={!isMap} aria-hidden={!isMap}>
            <ResortMap
              ref={map}
              paused={!isMap || !!panel}
              fallback={fallback}
              onFallback={() => {
                setFallback(true)
                if (isMap) notify('3D unavailable. Showing the illustrated map.')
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
                <ExploreTabs page={page} go={go} />
                <MapTools go={go} notify={notify} />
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
                          : sharedRoom
                            ? roomLabel(sharedRoom)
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
                      <button
                        className="soft"
                        onClick={() => go(active.id === 'medical' ? 'medical' : 'buggy')}
                      >
                        {active.id === 'medical' ? (
                          <>
                            <Phone size={18} />
                            Get help
                          </>
                        ) : (
                          <>
                            <Car size={19} />
                            Buggy
                          </>
                        )}
                      </button>
                    </div>
                    <small className="disclaimer">
                      {scheduled
                        ? 'Map shows the venue area. Confirm the exact entrance with your hosts.'
                        : sharedRoom
                          ? 'Guest area only. Confirm your floor and door with reception.'
                          : 'Approximate map location'}
                    </small>
                  </>
                )}
              </section>
            )}
          </div>
        )}
        {planner && (
          <Planner
            from={book}
            changes={guest?.announcements}
            data={events}
            close={close}
            toast={toast}
            order={() => go('mart')}
            visit={(place, at) => {
              setBook(at)
              visit(place)
            }}
          />
        )}
        {service ? (
          <Service
            key={page}
            session={session}
            staff={page === 'admin'}
            mart={page === 'mart'}
            label={
              page === 'mart'
                ? 'MJ Mart'
                : page === 'directory'
                  ? 'Guest directory'
                  : page === 'invite'
                    ? 'Invitation'
                    : 'My stay'
            }
            close={close}
            directory={() => go('directory')}
            wrongRoom={() => go('room')}
          />
        ) : (
          <>
            {(page === 'home' || page === 'invite') && (
              <Home
                guest={guest}
                staff={session.data?.role === 'admin'}
                go={go}
                night={night}
                now={events.now}
              />
            )}
            {guest && page === 'directory' && (
              <div className="guide-page directory-page">
                <ExploreTabs page={page} go={go} />
                <People data={guest} send={session.sync} busy={session.busy} room={openRoom} />
              </div>
            )}
            {guest &&
              (page === 'stay' ||
                page === 'help' ||
                page === 'buggy' ||
                page === 'medical' ||
                page === 'room') && (
                <Stay
                  key={page + guest.guest.id}
                  data={guest}
                  send={session.sync}
                  busy={session.busy}
                  room={openRoom}
                  initial={page === 'stay' ? undefined : page}
                />
              )}
            {guest && (session.error || session.offline) && (
              <button
                role="alert"
                onClick={session.error ? session.dismiss : () => session.sync()}
                className="guest-error"
              >
                {session.error || 'Updates paused. Tap to retry.'}
                <X size={15} />
              </button>
            )}
          </>
        )}
        {page !== 'admin' && <Dock page={page} go={go} />}
        {panel && (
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
        {toast && !panel && !planner && (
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
if (import.meta.env.DEV && isLocalWalk()) {
  import('./simulator/Walk').then((preview) => root.render(<App preview={preview} />))
} else root.render(<App />)
