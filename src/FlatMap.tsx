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
import {
  distance,
  height,
  imagery,
  meterPerPixel,
  position,
  project,
  width,
  type Point,
} from './geo'
import { places, type Place } from './places'
import type { Fix } from './gps'
import { MapLife } from './MapLife'

export type MapControls = {
  home: () => void
  zoom: (scale: number) => void
  locate: () => void
  rotate?: (angle: number) => void
  tilt?: () => void
}
export type MapProps = {
  motion: boolean
  paused: boolean
  night: boolean
  aerial: boolean
  labels: boolean
  requestSatellite: boolean
  onReady: () => void
  origin: string
  fitVersion: number
  active?: Place
  track?: Point[]
  fix?: Fix
  select: (place: Place) => void
  onError: () => void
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
function fit(w: number, h: number, aerial: boolean) {
  return center(w, h, aerial ? [490, 678] : [484, 686], Math.min(w / 632, h / 1460), h * 0.5)
}

export const FlatMap = forwardRef<MapControls, MapProps>(function FlatMap(
  {
    motion,
    paused,
    night,
    aerial,
    requestSatellite,
    onReady,
    labels,
    active,
    track,
    fix,
    select,
    onGPS,
    onError,
    origin,
    fitVersion,
  },
  ref,
) {
  const frame = useRef<HTMLDivElement>(null)
  const [[w, h], setSize] = useState([0, 0])
  const usableHeight = track ? Math.max(h * 0.54, h - 201) : h
  const [insets, setInsets] = useState([0, 0])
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
    if (!motion || matchMedia('(prefers-reduced-motion: reduce)').matches) return update(target)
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
    fly(fit(w, h, aerial))
  }
  function locate() {
    if (!fix) return
    follow.current = true
    fly(
      center(
        w,
        h,
        project(fix.point, aerial),
        Math.max(0.94, camera.current.s),
        track ? h * 0.38 : h * 0.47,
      ),
    )
  }
  useImperativeHandle(ref, () => ({ home, zoom, locate }))
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.target.getBoundingClientRect()
      const style = getComputedStyle(entry.target)
      setInsets([parseFloat(style.paddingTop), parseFloat(style.paddingBottom)])
      setSize([width, height])
    })
    ro.observe(frame.current!)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(animation.current)
    }
  }, [])
  useLayoutEffect(() => {
    if (!w) return
    cancelAnimationFrame(animation.current)
    if (motion && opening.current && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      update(center(w, h, [498, 585], (1.03 * h) / 844))
    else update(fit(w, h, aerial))
  }, [w, h, aerial])
  // Reframe on request, keeping a live route steady as the guest moves.
  const routeKey = track ? origin : ''
  useEffect(() => {
    if (!w) return
    if (!active) {
      if (follow.current && fix) locate()
      else if (opening.current) {
        opening.current = false
        fly(fit(w, h, aerial), 1240)
      } else home()
      return
    }
    follow.current = false
    const destination = project(position(active.location), aerial)
    if (!track) {
      fly(center(w, h, destination, Math.max(0.95, h / 905), Math.max(136, (h - 275) / 2 + 30)))
      return
    }
    const points = track.map((p) => project(p, aerial)).concat([destination])
    if (fix && origin === 'live') points.push(project(fix.point, aerial))
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1])
    const left = Math.min(...xs),
      right = Math.max(...xs),
      top = Math.min(...ys),
      bottom = Math.max(...ys)
    const size = Math.min(
      1.45,
      (w - 112) / Math.max(1, right - left),
      (usableHeight - 175) / Math.max(1, bottom - top),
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
  }, [w, h, aerial, active?.id, routeKey, fitVersion])
  useEffect(() => {
    if (fix && !active && (!lastFix.current || follow.current)) locate()
    if (!fix) follow.current = false
    lastFix.current = !!fix
  }, [fix])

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
      if (motion && !matchMedia('(prefers-reduced-motion: reduce)').matches)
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
    const [u, v] = project(point, aerial)
    return [x + u * s, y + v * s]
  }
  const user = fix && screen(fix.point)
  const taken: { px: number; py: number; r: number }[] = []
  const markers = active ? [active] : labels ? places : []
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
        {!aerial && s > 0.85 && <MapSurface />}
        {!aerial && <MapLife night={night} paused={paused} />}
        {requestSatellite && (
          <img
            src={imagery}
            referrerPolicy="no-referrer"
            className={aerial ? 'sat loaded' : 'sat'}
            onLoad={onReady}
            onError={onError}
            alt=""
            draggable={false}
          />
        )}
      </div>
      {track && (
        <svg className="path" width="100%" height="100%" aria-hidden>
          <path d={routeLine} stroke="#201f22" strokeWidth="9" />
          <path d={routeLine} stroke="#fff" strokeWidth="6" />
          <path d={routeLine} stroke="#1489ff" strokeWidth="4" />
          <path
            d={routeLine}
            className="dashes"
            stroke="white"
            strokeWidth="2.4"
            strokeDasharray="1 13"
          />
          <circle
            cx={screen(track[0])[0]}
            cy={screen(track[0])[1]}
            r="6"
            fill="#113333"
            stroke="#fff"
            strokeWidth="3"
          />
          <circle
            cx={screen(track.at(-1)!)[0]}
            cy={screen(track.at(-1)!)[1]}
            r="6"
            fill="#007aff"
            stroke="#fff"
            strokeWidth="3"
          />
        </svg>
      )}
      {w > 0 &&
        markers.map((p) => {
          const [px, py] = screen(position(p.location))
          const r = Math.max(23, p.name.length * 3.21)
          const headerFloor = 73 + insets[0]
          const lowerLimit = h - (h > 735 ? 173 : 157) - insets[1]
          const occluded =
            py < headerFloor ||
            py > h - 110 ||
            (px < 211 && py > lowerLimit) ||
            (px > w - 83 && py > h - 295 && h > 610) ||
            ((px < 130 || px > w - 95) && py < headerFloor + 55)
          const overlaps = taken.some((t) => {
            const dx = Math.abs(t.px - px),
              dy = Math.abs(t.py - py)
            if (dy > 54 || (dy > 39 && dx > 49)) return false
            if (dy < 18) return dx < t.r + r + 5
            return dx < (t.py < py ? t.r : r) + 22
          })
          if (
            !active &&
            ((p.rank === 3 && s < 1.46) ||
              (p.rank === 2 && s < 0.81) ||
              px < 26 ||
              px > w - 26 ||
              occluded ||
              overlaps)
          )
            return null
          taken.push({ px, py, r })
          return (
            <button
              className={'pin' + (active ? ' focus-pin' : '')}
              key={p.id}
              style={{ left: px, top: py }}
              onClick={() => select(p)}
              aria-label={p.name}
            >
              <span className="medal" style={{ '--tint': p.color } as React.CSSProperties}>
                <p.symbol size={20} weight="fill" />
              </span>
              <span
                className="pin-label"
                style={{ marginLeft: 2 * (clamp(px, r + 4, w - r - 4) - px) }}
              >
                {p.name}
              </span>
            </button>
          )
        })}
      {user && fix && (
        <button
          className="you"
          style={{ left: user[0], top: user[1] }}
          onClick={onGPS}
          aria-label="Your live location"
        >
          <span style={{ width: Math.max(42, (2 * fix.accuracy * s * 0.775) / meterPerPixel) }} />
          <i />
        </button>
      )}
    </div>
  )
})
