import test from 'node:test'
import assert from 'node:assert/strict'
import { distance } from '../src/geo.ts'
import { outline } from '../src/flight/contours.ts'
import { terrace } from '../src/flight/registration.ts'
import {
  advance,
  between,
  cottageBlocks,
  cottageOrigin,
  curves,
  poolRim,
  row,
} from '../src/flight/cottages.ts'

const outlinePoints = (curve) =>
  Array.from({ length: curve.count }, (_, i) => {
    const { x, z } = curve.station(i / curve.steps)
    return [x, z]
  })
const walk = outlinePoints(outline(terrace, cottageOrigin))
const groups = cottageBlocks.flatMap((block, i) =>
  ['front', 'rear'].map((side) => ({
    label: 'Block ' + (i + 1) + ' ' + side,
    pool: side === 'rear',
    courts: row(curves(block), block[side]),
  })),
)

function inside([x, z], points) {
  let hit = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [a, b] = points[i],
      [c, d] = points[j]
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) hit = !hit
  }
  return hit
}
function gap(p, a, b) {
  const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / distance(a, b) ** 2
  return distance(p, between(a, b, Math.min(1, Math.max(0, t))))
}
function clearance(p, points) {
  return (
    Math.min(...points.map((q, i) => gap(p, q, points[(i + 1) % points.length]))) *
    (inside(p, points) ? 1 : -1)
  )
}
test('every pair of adjacent cottages shares a divider with independent doors', () => {
  let count = 0
  for (const { label, courts } of groups) {
    count += courts.length
    courts.forEach((c, j) => {
      if (j > 0) {
        const prev = courts[j - 1]
        assert.ok(distance(c.front(0), prev.front(1)) < 1e-6, label)
        assert.ok(distance(c.facade(0), prev.facade(1)) < 1e-6, label)
      }
      for (const u of [0.51, 0.51 - 1.48 / c.span]) {
        for (const side of [0, 1]) {
          const margin = gap(c.facade(u), c.front(side), c.facade(side))
          assert.ok(margin > 0.83, label + ' room ' + j + ' window or door clearance ' + margin)
        }
      }
    })
  }
  assert.equal(count, 17)
})
test('all plunge pool rims stay clear of masonry and leave a path to the gate', () => {
  let count = 0
  for (const { courts, label, pool } of groups)
    if (pool)
      for (const c of courts) {
        count++
        const walls = [...c.rear, c.front(1), c.front(0)]
        for (const p of poolRim(c)) {
          const margin = clearance(p, walls)
          assert.ok(margin > 0.23, label + ' wall clearance ' + margin)
          assert.ok(gap(p, c.facade(0.51), c.gate) > 0.44, label + ' blocked path')
        }
      }
  assert.equal(count, 7)
})
test('courtyard walls, stair treads and planters stay on the terrace', () => {
  for (const { courts, label } of groups)
    for (const c of courts) {
      for (const point of [
        c.front(0),
        c.front(1),
        advance(c.gate, c.yaw, 1.7, 0.85),
        ...[-0.76, 0.76].map((x) => advance(c.gate, c.yaw, x, 0.9)),
      ]) {
        const margin = clearance(point, walk)
        assert.ok(margin > 0.48, label + ' terrace clearance ' + margin)
      }
    }
})
