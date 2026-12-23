import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Raycaster, Vector3 } from 'three'
import { landmarks, meterPerPixel, nodes } from '../src/geo.ts'
import { outline } from '../src/flight/contours.ts'
import { groundHeight, terrace, terraceFront, terraceHeight, world } from '../src/flight/registration.ts'
import { W, H } from '../src/flight/soil.ts'
import { resortTerrain } from '../src/flight/terrain.ts'

// Probe the actual triangulated surface. A smooth grade function alone
// cannot catch a gap at the curved edge or a shifted survey texture.
const ground = new Mesh(resortTerrain())
ground.rotation.x = -Math.PI / 2
ground.position.z = world([640, H / 2])[1]
ground.updateMatrixWorld()
function sample(x, z) {
  const ray = new Raycaster(new Vector3(x, 10, z), new Vector3(0, -1, 0))
  const [hit] = ray.intersectObject(ground)
  assert.ok(hit, `Missing ground at ${x}, ${z}`)
  assert.ok(Math.abs(hit.uv.x * W - (640 + x / meterPerPixel)) < 0.001)
  assert.ok(Math.abs((1 - hit.uv.y) * H - (830 + z / meterPerPixel)) < 0.001)
  return hit.point.y
}

test('the entire curved rear of the cottage walk meets the upper garden', () => {
  const walk = outline(terrace, [640, 830])
  for (let i = (terraceFront.length - 1) * walk.steps; i <= walk.count; i++) {
    const { x, z } = walk.station(i / walk.steps)
    assert.equal(groundHeight(x, z), terraceHeight)
    const clearance = terraceHeight - sample(x, z)
    assert.ok(clearance >= 0 && clearance < 0.025, `Seam at station ${i}`)
  }
})

test('the lawn, turning circle and rear lane stay level while the pool stays below', () => {
  for (const point of [
    landmarks.gardenWest, nodes.gardenWest, nodes.laneRear, nodes.laneTurn,
    [519, 907], [504, 968], [475, 1021], [408, 1010],
  ]) {
    const [x, z] = world(point)
    assert.equal(groundHeight(x, z), terraceHeight)
    assert.ok(Math.abs(sample(x, z) - terraceHeight) < 0.025)
  }
  for (const point of [nodes.lowerLanding, nodes.terraceFoot, nodes.stairFoot, landmarks.pool]) {
    const [x, z] = world(point)
    assert.ok(Math.abs(sample(x, z)) < 0.001)
  }
})
