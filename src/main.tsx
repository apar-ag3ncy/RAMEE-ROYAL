import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BellSimple,
  CalendarDots,
  Compass,
  ArrowClockwise,
  ArrowCounterClockwise,
  Cube,
  Crosshair,
  Heart,
  MagnifyingGlass,
  MapTrifold,
  Minus,
  MoonStars,
  NavigationArrow,
  PersonSimpleWalk,
  Phone,
  Plus,
  Stack,
  Sun,
  X,
} from '@phosphor-icons/react'
import { makeSoundscape } from './flight/sound'
import './style.css'
import { ResortMap, type MapControls } from './Map'
import { gpsText, useGPS } from './gps'
import { route } from './geo'
import { desk, places, type Place } from './places'
import { useEvents } from './events'
import { Directory, Events, Layers, localTime, Sheet, Tour, type Theme } from './Sheets'

const panels = {
  directory: 'Explore',
  events: 'Events',
  alerts: 'Event alerts',
  saved: 'Saved places',
  layers: 'Map view',
  tour: 'Resort tour',
  gps: 'My location',
}
type Panel = keyof typeof panels
const nav = [
  ['map', 'Map', MapTrifold],
  ['directory', 'Explore', Compass],
  ['events', 'Events', CalendarDots],
  ['saved', 'Saved', Heart],
] as const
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
  const [dockIndex, setDockIndex] = useState<number | null>(null)
  const dockDrag = useRef<{ left: number; width: number; pointer: number; target: number } | null>(
    null,
  )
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
  const focusSearch = useRef(false)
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
    map.current?.home()
  }, [])
  useEffect(() => {
    save('royal.theme', theme)
  }, [theme])
  useEffect(() => {
    if (key && (panel === 'alerts' || panel === 'events')) {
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
      if (panel) return
      if (e.key === 'Escape') {
        if (origin) setOrigin('')
        else reset()
      }
      if (e.key === '+' || e.key === '=') map.current?.zoom(1.3)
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
    focusSearch.current = false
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
    focusSearch.current = false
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
        <header className="hud">
          <div className="topline">
            {!active && (
              <div className="glass searchbar">
                <button
                  className="search"
                  onClick={() => {
                    focusSearch.current = true
                    setPanel('directory')
                  }}
                >
                  <MagnifyingGlass weight="bold" size={20} />
                  Search the resort
                </button>
                <button aria-label="Map layers" className="layers" onClick={layers}>
                  <Stack size={22} />
                </button>
              </div>
            )}
            <button
              className="glass round alarm"
              aria-label="Event notifications"
              onClick={() => setPanel('alerts')}
            >
              <BellSimple size={22} />
              {key && key !== seen && <i />}
            </button>
          </div>
          <button className="glass clock" aria-label="Map view and time of day" onClick={layers}>
            {night ? <MoonStars weight="fill" /> : <Sun weight="fill" />}
            {localTime(now)}
          </button>
        </header>
        <button className="north glass" aria-label="Reset map, north up" onClick={reset}>
          <span>N</span>
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <circle
              cx="20"
              cy="20"
              r="18"
              stroke="white"
              strokeOpacity=".6"
              strokeDasharray="1 4.65"
              fill="none"
            />
            <path d="M20 3L26 20H14Z" fill="#ff7364" />
            <path d="M20 3L20 20H14Z" fill="#ff443b" />
            <path d="M14 20H26L20 37Z" fill="#fff3dd" />
            <path d="M20 37V20H14Z" fill="#c8cbc6" />
          </svg>
        </button>
        {!active && (
          <>
            <div className="instruments">
              <div className="zoom glass">
                <button aria-label="Zoom in" onClick={() => map.current?.zoom(1.38)}>
                  <Plus weight="bold" />
                </button>
                <button aria-label="Zoom out" onClick={() => map.current?.zoom(1 / 1.38)}>
                  <Minus weight="bold" />
                </button>
              </div>
              <button
                className={'locate glass round' + (gps.fix ? ' tracking' : '')}
                aria-label={gps.fix ? 'Recenter on my location' : 'Locate me'}
                onClick={locate}
              >
                {gps.status === 'waiting' ? (
                  <i className="spinner" />
                ) : (
                  <NavigationArrow size={22} weight="fill" />
                )}
                <span>{gps.fix ? 'Recenter' : 'Locate me'}</span>
              </button>
            </div>
            {!aerial && !fallback && (
              <div className="orbit glass" role="group" aria-label="3D camera">
                <button aria-label="Rotate left" onClick={() => map.current?.rotate?.(-40)}>
                  <ArrowCounterClockwise weight="bold" />
                </button>
                <button aria-label="Change map tilt" onClick={() => map.current?.tilt?.()}>
                  <Cube weight="duotone" /> Tilt
                </button>
                <button aria-label="Rotate right" onClick={() => map.current?.rotate?.(40)}>
                  <ArrowClockwise weight="bold" />
                </button>
              </div>
            )}
            {gps.fix && (
              <button className="glass accuracy" onClick={() => setPanel('gps')}>
                <i />
                GPS ±{gps.fix.accuracy} m
              </button>
            )}
            <nav
              className="glass"
              aria-label="Resort guide"
              onPointerMove={(e) => {
                const slide = dockDrag.current
                if (!slide || e.pointerId !== slide.pointer) return
                const to = Math.max(
                  0,
                  Math.min(
                    nav.length - 1,
                    Math.floor(((e.clientX - slide.left) / slide.width) * nav.length),
                  ),
                )
                if (slide.target !== to) {
                  slide.target = to
                  setDockIndex(to)
                }
              }}
              onPointerCancel={() => {
                dockDrag.current = null
                setDockIndex(null)
              }}
              onPointerUp={() => setDockIndex(null)}
            >
              <i
                aria-hidden
                className="dock-selection"
                style={{
                  transform:
                    'translateX(' +
                    100 *
                      (dockIndex ??
                        Math.max(
                          0,
                          nav.findIndex(([id]) => id === panel),
                        )) +
                    '%)',
                }}
              />
              {nav.map(([id, label, Icon]) => (
                <button
                  key={id}
                  aria-current={
                    id ===
                    (panel === 'directory' || panel === 'events' || panel === 'saved'
                      ? panel
                      : 'map')
                      ? 'page'
                      : undefined
                  }
                  onPointerDown={(e) => {
                    if (!e.isPrimary || e.button !== 0) return
                    const { left, width } = e.currentTarget.parentElement!.getBoundingClientRect()
                    const target = nav.findIndex(([key]) => key === id)
                    dockDrag.current = { left, width, pointer: e.pointerId, target }
                    e.currentTarget.setPointerCapture(e.pointerId)
                    setDockIndex(target)
                  }}
                  onClick={(e) => {
                    const next = e.detail && dockDrag.current ? nav[dockDrag.current.target][0] : id
                    dockDrag.current = null
                    if (next === 'map') reset()
                    else setPanel(next)
                  }}
                >
                  <Icon
                    size={24}
                    weight={id === (panel === null ? 'map' : panel) ? 'fill' : 'regular'}
                  />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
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
              {!directions && (
                <img src={'/places/' + active.photo + '.webp'} alt="Illustrative photo" />
              )}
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
                  <Heart weight={opened ? 'fill' : 'regular'} />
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
                  <PersonSimpleWalk weight="bold" />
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
                    <PersonSimpleWalk weight="bold" /> View route
                  </button>
                  <button
                    className="soft round"
                    aria-label="Center on place"
                    onClick={() => setFitVersion((v) => v + 1)}
                  >
                    <Crosshair />
                  </button>
                  <a aria-label="Call desk" className="soft round" href={desk}>
                    <Phone />
                  </a>
                </div>
                <small className="disclaimer">Approximate location · Illustrative photo</small>
              </>
            )}
          </section>
        )}
        {panel && (
          <Sheet key={panel} title={panels[panel]} close={closePanel} toast={toast}>
            {(panel === 'directory' || panel === 'saved') && (
              <Directory
                focusSearch={focusSearch.current}
                select={select}
                saved={saved}
                toggle={toggle}
                onlySaved={panel === 'saved'}
                showAll={() => setPanel('directory')}
              />
            )}
            {(panel === 'events' || panel === 'alerts') && (
              <Events data={events} select={select} alerts={panel === 'alerts'} />
            )}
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
                      <NavigationArrow weight="fill" />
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
