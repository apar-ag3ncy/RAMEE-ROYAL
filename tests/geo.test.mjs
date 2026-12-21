import test from 'node:test'
import assert from 'node:assert/strict'
import { grid, inside, landmarks, project, nodes, route, distance } from '../src/geo.ts'

test('supplied pin and key anchors project correctly', () => {
  const p = grid(24.4941136, 73.654232)
  assert.ok(distance(p, [704, 474.515]) < 0.1 && inside(p))
  for (const [x, y, a, b] of Object.values(landmarks)) {
    assert.ok(distance(project([x, y]), [a, b]) < 0.01)
  }
})
test('coverage excludes other locations', () => {
  assert.equal(inside(grid(19.08, 72.88)), false)
  assert.equal(inside(grid(24.4941136, 73.6528)), false)
  for (const k of ['gate', 'lobby', 'hall', 'pool', 'lawn', 'fountain', 'wing']) {
    assert.ok(inside(landmarks[k]))
  }
})
test('all outdoor paths are connected, symmetrical and end at the selected stop', () => {
  for (const a of Object.keys(nodes))
    for (const b of Object.keys(nodes)) {
      const result = route(a, b)
      assert.ok(Number.isFinite(result.meters))
      assert.deepEqual(result.path[0], nodes[a])
      assert.deepEqual(result.path.at(-1), nodes[b])
      assert.equal(result.meters, route(b, a).meters)
    }
})
test('live tracks start on a nearby path without drawing through buildings', () => {
  const { gap, meters, path } = route([641, 1093], 'reception')
  assert.ok(gap < 1 && meters > 120 && meters < 260)
  assert.deepEqual(path.at(-1), nodes.reception)
})
test('the walk from reception follows the west perimeter of Aravali Lawn', () => {
  const { path } = route('reception', 'lawn')
  for (const [x, y] of [
    [612, 612],
    [578, 683],
    [588, 753],
    [614, 814],
    [611, 858],
  ]) {
    assert.ok(path.some((p) => distance(p, [x, y]) < 5))
  }
})
