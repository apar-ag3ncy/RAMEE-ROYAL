import test from 'node:test'
import assert from 'node:assert/strict'
import { ShapeUtils, Triangle, Vector3 } from 'three'
import { route } from '../src/geo.ts'
import { poolLayout, poolSteps } from '../src/flight/poolLayout.ts'
import { world } from '../src/flight/registration.ts'

const pool = poolLayout()
const steps = poolSteps(pool.arc)

test('both pool dividers stay in the basin and meet the coping at both ends', () => {
  const { ring, sills } = pool
  const basin = ShapeUtils.triangulateShape(ring, []).map(
    ([a, b, c]) => new Triangle(ring[a], ring[b], ring[c]),
  )
  assert.equal(sills.length, 2)
  for (const sill of sills) {
    const points = sill.getPoints(24)
    assert.ok(ring.some(p => p.equals(points[0])))
    assert.ok(ring.some(p => p.equals(points.at(-1))))
    for (const p of points.slice(1, -1)) assert.ok(basin.some(t => t.containsPoint(p)))
  }
})

test('three stone tiers follow the overflow without folded steps or handrails', () => {
  assert.deepEqual(pool.ring.filter((_, i) => pool.overflow(i)), pool.arc.slice(0, -1))
  assert.ok(pool.rails.every(i => !pool.overflow(i)))
  const { position } = steps.attributes
  const levels = new Set()
  for (let i = 0; i < steps.index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k =>
      new Vector3().fromBufferAttribute(position, steps.index.getX(i + k)),
    )
    const triangle = new Triangle(a, b, c)
    assert.ok(triangle.getArea() > 0)
    if (a.y === b.y && b.y === c.y) {
      assert.ok(triangle.getNormal(new Vector3()).y > 0)
      levels.add(a.y)
    }
  }
  assert.equal(levels.size, 3)
})

test('the route between the room blocks clears the water and curved steps', () => {
  const { position } = steps.attributes
  const edges = pool.ring.map(p => world([p.x, p.y]))
  for (let i = 0; i < position.count; i++) edges.push([position.getX(i), position.getZ(i)])
  const { path } = route('blockAEntry', 'blockBEntry')
  for (let i = 1; i < path.length; i++) {
    const [x, z] = world(path[i - 1])
    const [u, v] = world(path[i])
    const dx = u - x, dz = v - z
    for (const [a, b] of edges) {
      const t = ((a - x) * dx + (b - z) * dz) / (dx * dx + dz * dz)
      const s = Math.max(0, Math.min(1, t))
      assert.ok(Math.hypot(x + s * dx - a, z + s * dz - b) > 2)
    }
  }
})
