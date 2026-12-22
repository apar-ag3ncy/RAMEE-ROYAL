import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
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
import { warmMap } from './flight/thread'
import { gpsText, useGPS } from './gps'
import { isLocalPreview, isLocalWalk } from './simulator/local'
import { route } from './geo'
import { findPlace, desk, places, buggyPlaces, type Place } from './places'
import { roomLocation, type RoomLocation } from './roomLocations'
import { useEvents } from './events'
import { Directory, Sheet, Tour } from './Sheets'
import type { Bookmark } from './Wedding'
import { roomLabel } from './service/model'
import Service, { unavailable, useService } from './service/Service'
import { Home } from './Home'
import { locationStatus, useGuestSetup } from './GuestSetup'
import { pageFromHash, type Page } from './guide'
import { Dock, ExploreTabs, MapTools } from './Navigation'
import './guide.css'

const Planner = lazy(() =>
  import('./Wedding').then((m) => ({ default: m.Planner })).catch(unavailable),
)
const Stay = lazy(() => import('./Stay').then((m) => ({ default: m.Stay })).catch(unavailable))
const WeddingAlerts = lazy(() => import('./WeddingAlerts').catch(unavailable))
const People = lazy(() =>
  import('./service/GuestExtras').then((m) => ({ default: m.Directory })).catch(unavailable),
)
const serviceTitles: Partial<Record<Page, string>> = {
  mart: 'MJ Mart',
  directory: 'Guest directory',
  buggy: 'Request a buggy',
  room: 'Room correction',
  medical: 'Medical help',
  help: 'Get help',
}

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
  alerts: 'Wedding alerts',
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
  const [mapFailed, setMapFailed] = useState(false)
  const [night, setNight] = useState(() => afterDark(Date.now()))
  const [panel, setPanel] = useState<Panel | null>(null)
  const [requestedPage, setPage] = useState<Page>(() =>
    preview ? 'map' : pageFromHash(location.hash),
  )
  const session = useService()
  const guest = session.data?.role === 'guest' ? session.data : undefined
  const staff = session.data?.role === 'admin'
  // Only the authenticated session determines access. Keep a guest's intended
  // task (such as checkout) and replace mismatched links in browser history.
  const isServicePage = !['home', 'invite', 'map', 'events', 'meals'].includes(requestedPage)
  const page =
    staff && isServicePage ? 'admin' : guest && requestedPage === 'admin' ? 'stay' : requestedPage
  useLayoutEffect(() => {
    if (page === requestedPage) return
    history.replaceState(null, '', '#' + page)
    setPage(page)
  }, [page, requestedPage])
  const isMap = page === 'map'
  const planner = page === 'events' || page === 'meals'
  const service = page === 'mart' || (isServicePage && !guest)
  const [mapStarted, setMapStarted] = useState(isMap)
  useEffect(() => {
    if (isMap) setMapStarted(true)
  }, [isMap])
  // Prioritize the actual Home content. Let idle network time cover the
  // next tap without starting the 3D scene behind the guest guide.
  useEffect(() => {
    if (mapStarted || page !== 'home') return
    let idle: number | undefined
    const timer = setTimeout(() => {
      if (window.requestIdleCallback) idle = window.requestIdleCallback(warmMap)
      else warmMap()
    }, 3000)
    return () => {
      clearTimeout(timer)
      if (idle !== undefined) window.cancelIdleCallback(idle)
    }
  }, [mapStarted, page])
  const [roomFocus, setRoomFocus] = useState<RoomLocation & { number: string; searched?: boolean }>()
  const [buggyStop, setBuggyStop] = useState<string>()
  const [selection, setSelection] = useState<Place>()
  const activeKey = selection?.id
  // A typed room number is public layout information. A number supplied by
  // My Stay is only shown while the guest still has access to that record.
  const focusedRoom =
    roomFocus &&
    roomFocus.id === activeKey &&
    (roomFocus.searched ||
      guest?.guest.room === roomFocus.number ||
      guest?.directory.some((p) => p.room === roomFocus.number))
      ? roomFocus
      : undefined
  const active =
    selection && focusedRoom?.cottage ? { ...selection, ...focusedRoom.cottage } : selection
  const [origin, setOrigin] = useState('')
  const [fitVersion, setFitVersion] = useState(0)
  const [saved, setSaved] = useState(readSaved)
  const [toast, setToast] = useState<ReactNode>('')
  const [book, setBook] = useState<Bookmark>({
    section: location.hash === '#meals' ? 'meal' : 'event',
    showUpdates: location.hash === '#updates',
    reminders: false,
    offset: 0,
  })
  const [backPage, setBackPage] = useState<Page>()
  function go(next: Page, push = true, showUpdates = false) {
    const hash = showUpdates ? '#updates' : '#' + next
    if (push && location.hash !== hash) history.pushState(null, '', hash)
    setBuggyStop(
      next === 'buggy' && active
        ? (buggyPlaces.find((p) => p.id === active.id)?.name ??
            buggyPlaces.find((p) => p.stop === active.stop)?.name)
        : undefined,
    )
    setPage(next)
    setPanel(null)
    setToast('')
    session.dismiss()
    setOrigin('')
    setRoomFocus(undefined)
    setSelection(undefined)
    setBackPage(undefined)
    if (next === 'events' || next === 'meals')
      setBook(
        (!push && history.state?.itinerary) || {
          section: next === 'meals' ? 'meal' : 'event',
          showUpdates,
          reminders: false,
          offset: 0,
        },
      )
  }
  const timer = useRef(0)
  const notify = useCallback((value: string, heading?: string) => {
    clearTimeout(timer.current)
    setToast(heading ? (
      <span className="event-alert">
        <strong>{heading}</strong>
        <span>{value}</span>
      </span>
    ) : value)
    timer.current = window.setTimeout(() => setToast(''), 4000)
  }, [])
  const events = useEvents(notify, session.data?.updates, !!session.data || !!session.error)
  const latestId = guest?.announcements?.[0]?.id
  const seenKey = 'royal.updates.' + (guest?.deviceId ?? '')
  const [lastRead, markRead] = useState<{ key: string; id: string }>()
  const unread =
    !!latestId &&
    !(lastRead?.key === seenKey && latestId === lastRead.id) &&
    latestId !== read(seenKey)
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
      notify(latest.message, 'MJ WEDDING')
    lastAnnouncement.current = guest ? (latest?.id ?? '') : undefined
  }, [guest, notify, page])
  const { gps, start, stop } = useGPS(import.meta.env.DEV ? preview?.source : undefined)
  const setup = useGuestSetup(guest?.guest.id, staff, () => go('stay'), notify)
  const autoTracking = useRef(false)
  const mapUnavailable = useCallback(() => {
    setMapFailed(true)
    stop()
    setOrigin('')
    setPanel((current) => (current === 'gps' ? null : current))
  }, [stop])
  const retryMap = () => setMapFailed(false)
  useEffect(() => {
    if (!isMap || mapFailed || !setup.autoLocate || preview) return
    let cancelled = false
    // Never open a new permission prompt on a later visit if access expired.
    void locationStatus().then((status) => {
      if (cancelled || status !== 'granted') return
      autoTracking.current = true
      start()
    })
    return () => {
      cancelled = true
      if (autoTracking.current) stop()
      autoTracking.current = false
    }
  }, [isMap, mapFailed, setup.autoLocate, preview, start, stop])
  const defaultStart = active?.stop === 'reception' ? 'gate' : 'reception'
  const needsOrigin = origin === 'live' && !gps.fix
  const originKey = needsOrigin ? '' : origin
  const from = originKey === 'live' && gps.fix ? gps.fix.point : originKey
  const directions = active && from ? route(from, active.stop) : null
  const reset = useCallback(() => {
    setRoomFocus(undefined)
    setSelection(undefined)
    setOrigin('')
    setPanel(null)
    if (backPage) {
      setPage(backPage)
      setBackPage(undefined)
      history.replaceState(null, '', '#' + backPage)
    }
    if (!active) map.current?.home()
  }, [active, backPage])
  const openEvents = useEffectEvent((event: Event) => {
    const detail = (event as CustomEvent).detail
    go(detail === 'meal' ? 'meals' : 'events', true, detail === true)
    void session.sync()
  })
  useEffect(() => {
    const fromHash = () => {
      cleanAdminLink()
      go(pageFromHash(location.hash), false, location.hash === '#updates')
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
      if (autoTracking.current && panel !== 'gps') notify(gpsText[gps.status])
      else if (isMap && (!import.meta.env.DEV || !preview)) setPanel('gps')
    }
  }, [gps.status])
  function select(p: Place, roomNumber?: string) {
    setToast('')
    setPanel(null)
    setOrigin('')
    setRoomFocus(
      roomNumber ? { ...roomLocation(roomNumber), number: roomNumber, searched: true } : undefined,
    )
    setSelection(p)
    setFitVersion((v) => v + 1)
  }
  function visit(place: Place) {
    setBackPage(page)
    setPage('map')
    history.pushState(null, '', '#map')
    select(place)
  }
  function openRoom(id: string, number: string) {
    const location = roomLocation(number, id)
    visit(findPlace(location.id)!)
    setRoomFocus({ ...location, number })
  }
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
  const routeHint =
    active?.id === 'amritam'
      ? 'From reception, go to Amritam on the first floor.'
      : focusedRoom
        ? focusedRoom.cottage
          ? focusedRoom.cottage.area + '. Follow the cottage signs from there.'
          : focusedRoom.floor
            ? focusedRoom.floor + '. Follow the room signs inside the building.'
            : 'Room area only. Confirm your floor and door at reception.'
        : (scheduled?.venue ??
          (active?.stop === 'reception' && active.id !== 'reception' ? active.about : ''))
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
          <div
            className={mapFailed ? 'map-layer map-unavailable' : 'map-layer'}
            inert={!isMap}
            aria-hidden={!isMap}
          >
            {!mapFailed && (
              <>
                <ResortMap
                  ref={map}
                  paused={!isMap || !!panel}
                  onUnavailable={mapUnavailable}
                  night={night}
                  active={active}
                  select={(p) => {
                    if (p.id === activeKey) setFitVersion((v) => v + 1)
                    else select(p)
                  }}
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
              </>
            )}
            {!active && (
              <>
                <ExploreTabs page={page} go={go} />
                {mapFailed ? (
                  <div className="map-retry">
                    <h2 role="status">The 3D map couldn’t load</h2>
                    <p>You can still search for places and read venue details.</p>
                    <button className="primary" onClick={retryMap}>
                      Retry 3D map
                    </button>
                  </div>
                ) : (
                  <MapTools go={go} notify={notify} />
                )}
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
                  {!mapFailed && (
                    <button
                      className={'locate round' + (gps.fix ? ' tracking' : '')}
                      aria-label={gps.fix ? 'Recenter on my location' : 'Locate me'}
                      onClick={locate}
                    >
                      {gps.status === 'waiting' ? <i className="spinner" /> : <Locator />}
                    </button>
                  )}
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
                          : focusedRoom
                            ? roomLabel(focusedRoom.number)
                            : active.category}
                    </small>
                    <h2>{active.name}</h2>
                    {!directions && !scheduled && <small>{focusedRoom?.floor ?? active.area}</small>}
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
                    aria-label={directions || needsOrigin ? 'End route' : 'Close place'}
                    onClick={() => (directions || needsOrigin ? setOrigin('') : reset())}
                  >
                    <X />
                  </button>
                </div>
                {directions || needsOrigin ? (
                  <>
                    {needsOrigin && (
                      <p role="status">Location unavailable. Choose a new starting point.</p>
                    )}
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
                        {needsOrigin && (
                          <option disabled value="">
                            Choose a start
                          </option>
                        )}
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
                    {directions && (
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
                    )}
                    {directions && routeHint && <p className="route-hint">{routeHint}</p>}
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
                      <p>
                        {focusedRoom?.cottage
                          ? 'Follow the curved terrace above the pool. Look for your cottage number at the entrance.'
                          : active.about}
                      </p>
                    )}
                    <div className="row">
                      {mapFailed ? (
                        <button className="primary" onClick={retryMap}>
                          Retry 3D map
                        </button>
                      ) : (
                        <button
                          className="primary"
                          onClick={() => {
                            setToast('')
                            setOrigin(gps.fix ? 'live' : defaultStart)
                          }}
                        >
                          <PersonSimpleWalk /> View route
                        </button>
                      )}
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
                      {mapFailed
                        ? 'The 3D map couldn’t load.'
                        : scheduled
                          ? 'Map shows the venue area. Confirm the exact entrance with your hosts.'
                        : focusedRoom
                          ? 'The route ends outside. Follow the room signs from there.'
                          : 'Approximate map location'}
                    </small>
                  </>
                )}
              </section>
            )}
          </div>
        )}
        <Suspense
          fallback={
            <div className="guide-wait" role="status">
              Opening…
            </div>
          }
        >
          {planner && (
            <Planner
              from={book}
              changes={guest?.announcements}
              onRead={(id) => {
                markRead({ key: seenKey, id })
                save(seenKey, id)
              }}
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
              key={staff ? 'desk' : page}
              session={session}
              mart={page === 'mart'}
              label={serviceTitles[page] ?? 'Sign in'}
              close={close}
              directory={() => go('directory')}
              wrongRoom={() => go('room')}
            />
          ) : (
            <>
              {(page === 'home' || page === 'invite') && (
                <Home
                  setup={setup.card}
                  connecting={setup.connecting}
                  guest={guest}
                  unread={unread}
                  alerts={() => setPanel('alerts')}
                  staff={staff}
                  go={(next) => go(next, true, next === 'events')}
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
                    setup={setup.card}
                    connecting={setup.connecting}
                    key={page + guest.deviceId}
                    data={guest}
                    alerts={() => setPanel('alerts')}
                    send={session.sync}
                    busy={session.busy}
                    room={openRoom}
                    buggyStop={buggyStop}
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
        </Suspense>
        {!(staff && page === 'admin') && (
          <Dock page={page === 'admin' ? 'stay' : page} go={go} unread={unread} />
        )}
        {panel && (
          <Sheet key={panel} title={panels[panel]} close={closePanel} toast={toast}>
            {panel === 'alerts' && (
              <Suspense fallback={<p role="status">Checking notifications…</p>}>
                {guest ? (
                  <WeddingAlerts
                    key={guest.deviceId}
                    actor={guest.guest.id}
                    onConfigured={setup.alertsConfigured}
                  />
                ) : (
                  <p role="status">Sign in again to manage wedding alerts.</p>
                )}
              </Suspense>
            )}
            {panel === 'directory' && (
              <Directory events={events.events} select={select} saved={saved} toggle={toggle} />
            )}
            {panel === 'tour' && <Tour />}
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
                        if (setup.autoLocate) setup.stopLocating()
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
