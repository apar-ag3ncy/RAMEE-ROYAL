import { MapLabel } from './Wayfinding'
import { labelCenter, mapToolsBounds, type VisibleLabel } from './labels'
import { MapSurface } from './MapSurface'
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  forwardRef,
  type PointerEvent,
} from 'react'
import { distance, height, meterPerPixel, position, project, width, type Point } from './geo'
import { mapButtonName, mapLabel, places, type Place } from './places'
import { glide, type Fix } from './walk'
import { LocationMarker } from './LocationMarker'
import { MapLife } from './MapLife'

export type MapControls = {
  home: () => void
  zoom: (scale: number) => void
  locate: () => void
  rotate?: (angle: number) => void
  tilt?: () => void
}
export type MapProps = {
  paused: boolean
  night: boolean
  origin: string
  fitVersion: number
  active?: Place
  track?: Point[]
  fix?: Fix
  select: (place: Place) => void
  onGPS: () => void
}
type View = { x: number; y: number; s: number }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b))
function bound({ x, y, s }: View, w: number, h: number) {
  s = clamp(s, Math.max(w / width, h / height), 2.5)
  return { s, x: clamp(x, w - width * s, 0), y: clamp(y, h - height * s, 0) }
}
function center(w: number, h: number, p: Point, scale: number, y = h / 2) {
  const s = clamp(scale, Math.max(w / width, h / height), 2.5)
  return bound({ x: w / 2 - p[0] * s, y: y - p[1] * s, s }, w, h)
}
function fit(w: number, h: number) {
  return center(w, h, [484, 686], Math.min(w / 632, h / 1460), h * 0.5)
}

export const FlatMap = forwardRef<MapControls, MapProps>(function FlatMap(
  { paused, night, active, track, fix, select, onGPS, origin, fitVersion },
  ref,
) {
  const frame = useRef<HTMLDivElement>(null)
  const [[w, h], setSize] = useState([0, 0])
  const [detailTop, setDetailTop] = useState(0)
  const usableHeight = active && detailTop ? detailTop : h
  const [insets, setInsets] = useState([0, 0])
  const [tools, setTools] = useState<ReturnType<typeof mapToolsBounds>>()
  const [radii, setRadii] = useState<Record<string, number>>({})
  const [view, setView] = useState<View>({ x: 0, y: 0, s: 1 })
  const camera = useRef(view)
  const follow = useRef(false)
  const lastFix = useRef(false)
  const opening = useRef(true)
  const pointer = useRef(new Map<number, Point>())
  const animation = useRef(0)
  const moved = useRef(false)
  const lastTap = useRef({ time: 0, point: [0, 0] as Point })
  const inertia = useRef({ x: 0, y: 0, at: 0 })

  function update(v: View) {
    camera.current = v
    setView(v)
  }
  function fly(target: View, duration = 440) {
    cancelAnimationFrame(animation.current)
    const start = camera.current
    if (!duration || matchMedia('(prefers-reduced-motion: reduce)').matches) return update(target)
    const time = performance.now()
    const tick = (t: number) => {
      const k = clamp((t - time) / duration, 0, 1)
      const mix = (a: number, b: number) => a + (b - a) * (1 - (1 - k) ** 3)
      update({ x: mix(start.x, target.x), y: mix(start.y, target.y), s: mix(start.s, target.s) })
      if (k < 1) animation.current = requestAnimationFrame(tick)
    }
    animation.current = requestAnimationFrame(tick)
  }
  function zoom(by: number, at: Point = [w / 2, h * 0.48], smooth = true) {
    const { x, y, s } = camera.current
    const ns = clamp(s * by, Math.max(w / width, usableHeight / height), 2.5)
    const newView = bound(
      { s: ns, x: at[0] - ((at[0] - x) * ns) / s, y: at[1] - ((at[1] - y) * ns) / s },
      w,
      usableHeight,
    )
    follow.current = false
    if (smooth) fly(newView)
    else {
      cancelAnimationFrame(animation.current)
      update(newView)
    }
  }
  function home() {
    follow.current = false
    fly(fit(w, h))
  }
  function locate(duration = 440) {
    if (!fix) return
    follow.current = true
    fly(
      center(
        w,
        usableHeight,
        project(fix.point),
        Math.max(0.94, camera.current.s),
        usableHeight * 0.47,
      ),
      duration,
    )
  }
  useImperativeHandle(ref, () => ({ home, zoom, locate }))
  useLayoutEffect(() => {
    // The flat fallback only mounts visible pins. Measure every name together
    // after the webfont arrives so a gesture never forces a layout read.
    const measureLabels = () => {
      const ctx = document.createElement('canvas').getContext('2d')
      if (!ctx) return
      ctx.font = '500 11px "Wedding Titles", sans-serif'
      const sizes: Record<string, number> = {}
      for (const p of places) {
        // 16px icon + 5px gap + 16px padding + 2px border.
        sizes[p.id] = Math.ceil((ctx.measureText(mapLabel(p).toUpperCase()).width + 39) / 2)
      }
      setRadii(sizes)
    }
    measureLabels()
    document.fonts.addEventListener('loadingdone', measureLabels)
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.target.getBoundingClientRect()
      const style = getComputedStyle(entry.target)
      setInsets([parseFloat(style.paddingTop), parseFloat(style.paddingBottom)])
      setSize([width, height])
    })
    ro.observe(frame.current!)
    return () => {
      document.fonts.removeEventListener('loadingdone', measureLabels)
      ro.disconnect()
      cancelAnimationFrame(animation.current)
    }
  }, [])
  useLayoutEffect(() => {
    setTools(mapToolsBounds(frame.current!))
  }, [active, w, h])
  // The place card and bottom tabs share the viewport, including on phones without 3D.
  useLayoutEffect(() => {
    if (!active) return
    const card = frame.current!.parentElement!.querySelector<HTMLElement>('.detail')
    if (!card) return
    const measure = () => setDetailTop(card.offsetTop)
    const observer = new ResizeObserver(measure)
    measure()
    observer.observe(card)
    return () => observer.disconnect()
  }, [active, h, w])
  useLayoutEffect(() => {
    if (!w) return
    cancelAnimationFrame(animation.current)
    if (opening.current && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      update(center(w, h, [498, 585], (1.03 * h) / 844))
    else update(fit(w, h))
  }, [w, h])
  // Reframe on request, keeping a live route steady as the guest moves.
  const routeKey = track ? origin : ''
  useEffect(() => {
    if (!w) return
    if (!active) {
      if (follow.current && fix) locate()
      else if (opening.current) {
        opening.current = false
        fly(fit(w, h), 1240)
      } else home()
      return
    }
    follow.current = false
    const destination = project(position(active.location))
    if (!track) {
      fly(center(w, usableHeight, destination, Math.max(0.95, h / 905), usableHeight / 2 + 26))
      return
    }
    const points = track.map((p) => project(p)).concat([destination])
    if (fix && origin === 'live') points.push(project(fix.point))
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1])
    const left = Math.min(...xs),
      right = Math.max(...xs),
      top = Math.min(...ys),
      bottom = Math.max(...ys)
    const size = Math.min(
      1.45,
      (w - 112) / Math.max(1, right - left),
      (usableHeight - Math.min(120, usableHeight * 0.24)) / Math.max(1, bottom - top),
    )
    fly(
      center(
        w,
        usableHeight,
        [(left + right) / 2, (top + bottom) / 2],
        size,
        usableHeight / 2 + 12,
      ),
    )
  }, [w, h, usableHeight, active?.id, routeKey, fitVersion])
  useLayoutEffect(() => {
    if (fix && !active && (!lastFix.current || follow.current))
      locate(lastFix.current ? fix.duration : 440)
    if (!fix) follow.current = false
    lastFix.current = !!fix
  }, [fix?.point])

  const [here, setHere] = useState(fix?.point)
  useLayoutEffect(() => {
    const from = here
    if (!from || !fix?.duration || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setHere(fix?.point)
      return
    }
    const start = performance.now()
    const tick = (t: number) => {
      const k = (t - start) / fix.duration
      setHere(glide(from, fix.point, k))
      if (k < 1) id = requestAnimationFrame(tick)
    }
    let id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [fix?.point])

  useEffect(() => {
    const el = frame.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      const b = el.getBoundingClientRect()
      zoom(Math.exp(-e.deltaY * 0.0025), [e.clientX - b.left, e.clientY - b.top], false)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [w, h, usableHeight])

  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    cancelAnimationFrame(animation.current)
    inertia.current = { x: 0, y: 0, at: e.timeStamp }
    const pts = pointer.current
    if (!pts.size) moved.current = false
    else moved.current = true
    pts.set(e.pointerId, [e.clientX, e.clientY])
    const target = e.target as Element
    target.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const pts = pointer.current
    const prev = pts.get(e.pointerId)
    if (!prev) return
    const next: Point = [e.clientX, e.clientY]
    if (!moved.current && distance(next, prev) < 4) return
    moved.current = true
    follow.current = false
    pts.set(e.pointerId, next)
    e.currentTarget.setPointerCapture(e.pointerId)
    const { x, y, s } = camera.current
    const second = [...pts].find(([id]) => id !== e.pointerId)?.[1]
    if (second) {
      inertia.current = { x: 0, y: 0, at: 0 }
      const rect = e.currentTarget.getBoundingClientRect()
      const ns = clamp(
        (s * distance(second, next)) / Math.max(1, distance(second, prev)),
        Math.max(w / width, usableHeight / height),
        2.5,
      )
      const ox = (second[0] + prev[0]) / 2 - rect.left,
        oy = (second[1] + prev[1]) / 2 - rect.top
      update(
        bound(
          {
            s: ns,
            x: ox - ((ox - x) * ns) / s + (next[0] - prev[0]) / 2,
            y: oy - ((oy - y) * ns) / s + (next[1] - prev[1]) / 2,
          },
          w,
          usableHeight,
        ),
      )
    } else {
      const dx = next[0] - prev[0],
        dy = next[1] - prev[1]
      const v = inertia.current
      const dt = clamp(e.timeStamp - v.at, 6, 80)
      const damp = Math.exp(-dt / 30)
      v.x = clamp(v.x * damp + (dx / dt) * (1 - damp), -2.8, 2.8)
      v.y = clamp(v.y * damp + (dy / dt) * (1 - damp), -2.8, 2.8)
      v.at = e.timeStamp
      update(bound({ s, x: x + dx, y: y + dy }, w, usableHeight))
    }
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    pointer.current.delete(e.pointerId)
    if (moved.current) {
      const v = inertia.current
      if (pointer.current.size || e.timeStamp - v.at > 66 || Math.hypot(v.x, v.y) < 0.09) return
      const c = camera.current
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        fly(bound({ s: c.s, x: c.x + v.x * 133, y: c.y + v.y * 133 }, w, usableHeight), 400)
      return
    }
    if ((e.target as HTMLElement).closest('button')) return
    const r = e.currentTarget.getBoundingClientRect()
    const point: Point = [e.clientX - r.left, e.clientY - r.top]
    if (e.timeStamp - lastTap.current.time < 320 && distance(point, lastTap.current.point) < 35) {
      zoom(1.6, point)
      lastTap.current.time = 0
    } else lastTap.current = { point, time: e.timeStamp }
  }
  const { x, y, s } = view
  const screen = (point: Point): Point => {
    const [u, v] = project(point)
    return [x + u * s, y + v * s]
  }
  const user = fix && here && screen(here)
  const taken: VisibleLabel[] = []
  const markers = track ? [] : active ? [active] : places
  const layer = night ? 'night' : 'day'
  // Round only the immediate corner of each bend, preserving the path endpoints.
  const routeLine = track
    ?.map((point, i, list) => {
      const p = screen(point)
      if (!i) return 'M' + p
      if (i === list.length - 1) return 'L' + p
      const approach = (other: Point) => {
        const q = screen(other)
        const fraction = Math.min(0.4, 16 / Math.max(1, distance(p, q)))
        return [p[0] + (q[0] - p[0]) * fraction, p[1] + (q[1] - p[1]) * fraction]
      }
      return 'L' + approach(list[i - 1]) + ' Q' + p + ' ' + approach(list[i + 1])
    })
    .join(' ')
  return (
    <div
      className="terrain"
      ref={frame}
      role="region"
      aria-label="Resort map. Drag to move, pinch or double tap to zoom."
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={(e) => pointer.current.delete(e.pointerId)}
      onClickCapture={(e) => {
        if (moved.current && e.detail > 0) e.stopPropagation()
      }}
    >
      <div
        className="map-art"
        style={{ transform: 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + s + ')' }}
      >
        <img
          className="base"
          key={layer}
          src={'/flight/royal-' + layer + '.webp'}
          alt=""
          fetchPriority="high"
          draggable={false}
        />
        {s > 0.85 && <MapSurface />}
        <MapLife night={night} paused={paused} />
      </div>
      {track && (
        <svg className="path" width="100%" height="100%" aria-hidden>
          <path d={routeLine} stroke="#153258e0" strokeWidth="8" />
          <path d={routeLine} stroke="#fff" strokeWidth="4" />
          <circle
            cx={screen(track[0])[0]}
            cy={screen(track[0])[1]}
            r="6"
            fill="#153258"
            stroke="#fff"
            strokeWidth="3"
          />
          <circle
            cx={screen(track.at(-1)!)[0]}
            cy={screen(track.at(-1)!)[1]}
            r="6"
            fill="#fff"
            stroke="#153258"
            strokeWidth="2"
          />
        </svg>
      )}
      {w > 0 &&
        markers.map((p) => {
          const [px, py] = screen(position(p.location))
          const r = radii[p.id] ?? 23 + mapLabel(p).length * 5
          const occluded = py < 100 + insets[0] || py > h - 120 - insets[1]
          if (
            !active &&
            ((p.rank === 3 && s < 1.46) ||
              (p.rank === 2 && s < 0.81) ||
              (p.rank === 1 && s < 0.62) ||
              px < 19 ||
              px > w - 19 ||
              occluded)
          )
            return null
          const center = active
            ? clamp(px, r + 8, w - r - 8)
            : labelCenter(px, py, r, w, taken, user ? { x: user[0], y: user[1] } : undefined, tools)
          if (center === null) return null
          taken.push({ x: px, y: py, r, center })
          return (
            <button
              className={'pin' + (active ? ' focus-pin' : '')}
              key={p.id}
              style={{ left: px, top: py }}
              onClick={() => select(p)}
              aria-label={mapButtonName(p)}
            >
              <MapLabel place={p} shift={center - px} />
            </button>
          )
        })}
      {here && fix && (
        <LocationMarker
          fix={fix}
          onGPS={onGPS}
          flat={{ here, screen, diameter: (2 * fix.accuracy * s * 0.775) / meterPerPixel }}
        />
      )}
    </div>
  )
})
