import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Raycaster, Vector3 } from 'three'
import { landmarks, meterPerPixel, nodes } from '../src/geo.ts'
import { gardenEdge, gardenLevel, groundHeight, world } from '../src/flight/registration.ts'
import { between } from '../src/flight/cottages.ts'
import { W, H } from '../src/flight/soil.ts'
import { resortTerrain } from '../src/flight/terrain.ts'

// Probe the actual triangulated surface. A smooth grade function alone
// cannot catch a gap at the curved edge or a shifted survey texture.
const ground = new Mesh(resortTerrain())
ground.rotation.x = -Math.PI / 2
ground.position.z = world([640, H / 2])[1]
ground.updateMatrixWorld()
function sample(x, z) {
  const ray = new Raycaster(new Vector3(x, gardenLevel + 1, z), new Vector3(0, -1, 0))
  const [hit] = ray.intersectObject(ground)
  assert.ok(hit, `Missing ground at ${x}, ${z}`)
  assert.ok(Math.abs(hit.uv.x * W - (640 + x / meterPerPixel)) < 0.001)
  assert.ok(Math.abs((1 - hit.uv.y) * H - (830 + z / meterPerPixel)) < 0.001)
  return hit.point.y
}

test('the entire curved rear of the cottage walk meets the upper garden', () => {
  // Follow the exposed garden edge. The return through the two stair
  // openings lies inside the buildings and is supported by masonry.
  for (let i = 1; i < gardenEdge.length; i++) {
    for (let j = 0; j <= 10; j++) {
      const [x, z] = world(between(gardenEdge[i - 1], gardenEdge[i], j / 10))
      assert.equal(groundHeight(x, z), gardenLevel)
      const clearance = gardenLevel - sample(x, z)
      assert.ok(clearance >= 0 && clearance < 0.025, `Seam at ${i} / ${j}: ${clearance}`)
    }
  }
})

test('the lawn, turning circle and rear lane stay level while the pool stays below', () => {
  for (const point of [
    landmarks.gardenWest, nodes.gardenWest, nodes.laneRear, nodes.laneEast,
    [519, 907], [504, 968], [475, 1021], [408, 1010],
  ]) {
    const [x, z] = world(point)
    assert.equal(groundHeight(x, z), gardenLevel)
    assert.ok(Math.abs(sample(x, z) - gardenLevel) < 0.025)
  }
  for (const point of [nodes.lowerLanding, nodes.terraceFoot, nodes.stairFoot, landmarks.pool]) {
    const [x, z] = world(point)
    assert.ok(Math.abs(sample(x, z)) < 0.001)
  }
})
