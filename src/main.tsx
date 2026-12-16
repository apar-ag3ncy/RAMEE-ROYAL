import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookmarkSimple,
  CalendarBlank,
  Crosshair,
  MagnifyingGlass,
  PersonSimpleWalk,
  Phone,
  Stack,
  X,
} from '@phosphor-icons/react'
import { WindRose, Locator } from './Wayfinding'
import { makeSoundscape } from './flight/sound'
import './style.css'
import { ResortMap, type MapControls } from './Map'
import { gpsText, useGPS } from './gps'
import { route } from './geo'
import { desk, places, type Place } from './places'
import { useEvents } from './events'
import { Directory, Events, Layers, Sheet, Tour, type Theme } from './Sheets'

const panels = {
  directory: 'Explore',
  events: 'Events',
  layers: 'Map view',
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
// Estimate sunrise and sunset at the resort for automatic artwork selection.
function afterDark(now: number) {
  const local = new Date(now + 19800000)
  const day = Math.ceil((local.getTime() - Date.UTC(local.getUTCFullYear(), 0, 1)) / 86400000)
  const rad = Math.PI / 180
  const lat = 24.4941 * rad
  const decl = -23.44 * rad * Math.cos((2 * Math.PI * (day + 10)) / 365)
  const half =
    (4 / rad) *
    Math.acos(
      (Math.sin(-0.833 * rad) - Math.sin(lat) * Math.sin(decl)) / (Math.cos(lat) * Math.cos(decl)),
    )
  const b = (2 * Math.PI * (day - 81)) / 364
  const noon =
    720 + 4 * (82.5 - 73.6542) - (9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b))
  return Math.abs(local.getUTCHours() * 60 + local.getUTCMinutes() - noon) > half
}

function App() {
  const map = useRef<MapControls>(null)
  const [fallback, setFallback] = useState(false)
  const sound = useRef<(() => void) | null>(null)
  const [audible, setAudible] = useState(false)
  useEffect(() => () => sound.current?.(), [])
  const [now, setNow] = useState(Date.now)
  const [theme, setTheme] = useState<Theme>(() =>
    read('royal.theme') === 'Day' ? 'Day' : read('royal.theme') === 'Night' ? 'Night' : 'Auto',
  )
  const [aerial, setAerial] = useState(false)
  const [animate, setAnimate] = useState(() => read('guide.motion') !== 'off')
  const [labels, setLabels] = useState(true)
  const [satelliteReady, setSatelliteReady] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(location.hash === '#events' ? 'events' : null)
  const [active, setActive] = useState<Place>()
  const [origin, setOrigin] = useState('')
  const [fitVersion, setFitVersion] = useState(0)
  const [saved, setSaved] = useState(readSaved)
  const [toast, setToast] = useState('')
  const [seen, setSeen] = useState(read('royal.seen') || '')
  const timer = useRef(0)
  const notify = useCallback((value: string) => {
    clearTimeout(timer.current)
    setToast(value)
    timer.current = window.setTimeout(() => setToast(''), 4000)
  }, [])
  const events = useEvents(notify)
  const { gps, start, stop } = useGPS()
  const night = theme === 'Auto' ? afterDark(now) : theme === 'Night'
  const key = events.events[0]?.id
  const activeKey = active?.id
  const defaultStart = active?.stop === 'reception' ? 'gate' : 'reception'
  const originKey = origin === 'live' && !gps.fix ? defaultStart : origin
  const from = originKey === 'live' && gps.fix ? gps.fix.point : originKey
  const directions = active && from ? route(from, active.stop) : null
  const reset = useCallback(() => {
    setActive(undefined)
    setOrigin('')
    setPanel(null)
    // Closing a place already reframes the map. Only the compass resets north.
    if (!active) map.current?.home()
  }, [active])
  useEffect(() => {
    save('royal.theme', theme)
  }, [theme])
  useEffect(() => {
    if (key && panel === 'events') {
      setSeen(key)
      save('royal.seen', key)
    }
  }, [key, panel])
  useEffect(() => {
    const openEvents = () => setPanel('events')
    window.addEventListener('open-events', openEvents)
    const id = setInterval(() => setNow(Date.now()), 15000)
    return () => {
      clearInterval(id)
      clearTimeout(timer.current)
      window.removeEventListener('open-events', openEvents)
    }
  }, [])
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (panel || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLSelectElement)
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
      setPanel('gps')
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
  const opened = activeKey && saved.includes(activeKey)
  const locate = () => {
    if (gps.fix) map.current?.locate()
    else setPanel('gps')
  }
  const layers = () => setPanel('layers')
  const closePanel = () => {
    if (panel === 'gps' && !gps.fix) stop()
    setPanel(null)
    setToast('')
  }
  return (
    <div className={'scene ' + (night ? 'night' : 'day') + (animate ? '' : ' still')}>
      <main className={'app' + (active ? ' selected' : '') + (directions ? ' routing' : '')}>
        <ResortMap
          ref={map}
          paused={!!panel || !animate}
          fallback={fallback}
          onFallback={() => {
            setFallback(true)
            notify('3D unavailable. Showing the illustrated map.')
          }}
          motion={animate}
          night={night}
          aerial={aerial && satelliteReady}
          labels={labels}
          active={active}
          select={select}
          requestSatellite={aerial}
          onReady={() => setSatelliteReady(true)}
          onError={() => {
            setSatelliteReady(false)
            setAerial(false)
            notify('Satellite unavailable. Showing the resort map.')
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
        {!active && (
          <>
            <button className="agenda glass" aria-label="Events" onClick={() => setPanel('events')}>
              <CalendarBlank size={18} /> Events
              {key && key !== seen && <i />}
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
                <button aria-label="Map layers" className="layers" onClick={layers}>
                  <Stack size={22} />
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
        {aerial && !satelliteReady && <span className="attribution">Loading satellite…</span>}
        {aerial && satelliteReady && (
          <a
            className="attribution"
            href="https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9"
            target="_blank"
            rel="noreferrer"
          >
            Esri, Vantor, Earthstar Geographics, GIS Community
          </a>
        )}
        {active && (
          <section className="detail" aria-label="Place details">
            <div className="detail-top">
              <div>
                <small className="eyebrow">{directions ? 'Route preview' : active.category}</small>
                <h2>{active.name}</h2>
                {!directions && <small>{active.area}</small>}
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
                <p>{active.about}</p>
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
                </div>
                <small className="disclaimer">Approximate map location</small>
              </>
            )}
          </section>
        )}
        {panel && (
          <Sheet key={panel} title={panels[panel]} close={closePanel} toast={toast}>
            {panel === 'directory' && <Directory select={select} saved={saved} toggle={toggle} />}
            {panel === 'events' && <Events data={events} select={select} />}
            {panel === 'layers' && (
              <Layers
                {...{
                  theme,
                  setTheme,
                  labels,
                  setLabels,
                  aerial,
                  setAerial,
                  animate,
                  audible,
                  fallback,
                }}
                toggleSound={() => {
                  try {
                    if (sound.current) {
                      sound.current()
                      sound.current = null
                    } else sound.current = makeSoundscape()
                    setAudible(!!sound.current)
                  } catch {
                    notify('Sound unavailable on this phone.')
                  }
                }}
                openFilms={() => setPanel('tour')}
                retry={() => {
                  setAerial(false)
                  setFallback(false)
                  setPanel(null)
                }}
                setAnimate={(v) => {
                  setAnimate(v)
                  save('guide.motion', v ? 'on' : 'off')
                }}
              />
            )}
            {panel === 'tour' && <Tour />}
            {panel === 'gps' && (
              <>
                <div className="message">
                  <Crosshair size={34} />
                  <p role="status">{gpsText[gps.status]}</p>
                </div>
                {gps.fix && (
                  <p>GPS accuracy ±{gps.fix.accuracy} m. Indoor positioning may drift.</p>
                )}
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
                <p className="note">
                  GPS is private to this phone. Map positions are approximate. Indoor readings may
                  drift.
                </p>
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
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
