import type { MapProps } from '../FlatMap'
import { position } from '../geo'
import { places } from '../places'
import { markerHeight, world } from './registration'
import type { MapPose } from './navigation'
import { line, perspective, type ScreenPoint, type Viewport } from './projection'

const pins = places.map((place) => {
  const [x, z] = world(position(place.location))
  return { place, x, z, y: markerHeight(place.location), r: Math.max(23, place.name.length * 3.35) }
})
const ring = Array.from({ length: 48 }, (_, i) => [
  Math.cos((i * Math.PI) / 24),
  Math.sin((i * Math.PI) / 24),
])
const show = (el: HTMLElement, visible: boolean) => {
  const value = visible ? 'visible' : 'hidden'
  if (el.style.visibility !== value) el.style.visibility = value
}
function placeButton(el: HTMLElement, x: number, y: number) {
  el.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)'
  show(el, true)
}
export function overlay(frame: HTMLElement) {
  const buttons = Array.from(frame.querySelectorAll<HTMLButtonElement>('.pin'))
  const area = frame.querySelector<SVGPathElement>('.uncertainty')!
  const route = frame.querySelector<SVGPathElement>('#ground-route')!
  const ends = frame.querySelectorAll<SVGCircleElement>('.path circle')
  const compass = frame.parentElement!.querySelector<HTMLElement>('.north')
  const shown: { x: number; y: number; r: number }[] = []
  function routeEnd(el: SVGCircleElement, p: ScreenPoint | undefined) {
    el.style.display = p && p.depth > 1 ? '' : 'none'
    if (p) {
      el.setAttribute('cx', String(p.x))
      el.setAttribute('cy', String(p.y))
    }
  }
  return (p: MapPose, v: Viewport, state: MapProps, here?: number[]) => {
    const screen = perspective(v, p)
    const { w, h } = v
    const { active, track, labels, fix } = state
    if (compass) compass.style.transform = 'rotate(' + p.yaw + 'deg)'
    const point = here && fix && screen(here[0], here[1])
    const user = fix && frame.querySelector<HTMLButtonElement>('.you')
    if (user && point && point.depth > 1 && here && fix) {
      placeButton(user, point.x, point.y)
      area.setAttribute(
        'd',
        line(
          ring.map(([x, z]) => screen(here[0] + fix.accuracy * x, here[1] + fix.accuracy * z)),
          true,
        ),
      )
    } else {
      if (user) show(user, false)
      area.removeAttribute('d')
    }
    if (track) {
      const pts = track.map((pt) => screen(...world(pt), 0.25))
      route.setAttribute('d', line(pts))
      routeEnd(ends[0], pts[0])
      routeEnd(ends[1], pts.at(-1))
    }
    shown.length = 0
    for (let i = 0; i < pins.length; i++) {
      const { place, x, z, y, r } = pins[i]
      const el = buttons[i]
      if (
        active
          ? place.id !== active.id
          : !labels ||
            (place.rank === 3 && p.distance > 111) ||
            (place.rank === 2 && p.distance > 202)
      ) {
        show(el, false)
        continue
      }
      const pt = screen(x, z, y)
      const px = pt.x,
        py = pt.y - (track ? 10 : 0)
      const edge = active ? 3 : 22
      const underControls =
        py < v.top + 20 ||
        py > h - v.bottom - 24 ||
        (!active &&
          (py > h - v.bottom - 88 ||
            ((px < 135 || px > w - 90) && py < v.top + 68) ||
            (px > w - 82 && py > h - v.bottom - 176) ||
            (px < 221 && py > h - v.bottom - (fix ? 134 : 82))))
      const collides = shown.some((t) => {
        const dx = Math.abs(t.x - px),
          dy = Math.abs(t.y - py)
        if (dy > 56 || (dy > 39 && dx > 50)) return false
        if (dy < 20) return dx < t.r + r + 6
        return dx < (t.y < py ? t.r : r) + 23
      })
      if (
        pt.depth <= 1 ||
        px < edge ||
        px > w - edge ||
        py < 0 ||
        py > h ||
        (!active &&
          (underControls ||
            collides ||
            (point &&
              point.depth >= 1 &&
              Math.abs(px - point.x) < 46 &&
              Math.abs(py - point.y) < 46)))
      ) {
        show(el, false)
        continue
      }
      shown.push({ x: px, y: py, r })
      // Leave the exact ground position unobstructed if the guest arrives at this venue.
      const lift = point && point.depth > 1 && Math.hypot(px - point.x, py - point.y) < 48 ? 59 : 0
      placeButton(el, px, py - lift)
      const label = el.lastElementChild as HTMLElement
      label.style.transform =
        'translateX(' + (Math.min(w - r - 6, Math.max(r + 6, px)) - px).toFixed(1) + 'px)'
    }
  }
}
