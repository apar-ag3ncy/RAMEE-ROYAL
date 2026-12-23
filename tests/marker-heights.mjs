// Run against a local Vite dev server. Probe the actual batched geometry,
// including rooftop equipment and domes, rather than the nominal wall height.
import assert from 'node:assert/strict'
import { webkit } from 'playwright'

const url = new URL(process.env.PREVIEW_URL ?? 'http://127.0.0.1:5173')
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
const browser = await webkit.launch({ executablePath: process.env.WEBKIT })
try {
  const page = await browser.newPage()
  await page.route('**/__heights', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<body></body>' }),
  )
  await page.goto(new URL('/__heights', url).href)
  const result = await page.evaluate(async (night) => {
    const { Raycaster, Vector3 } = await import('/@id/three')
    const { makeBuildings } = await import('/src/flight/buildings.ts')
    const { groundHeight, markerHeight, roomHeight, world } =
      await import('/src/flight/registration.ts')
    const { landmarks } = await import('/src/geo.ts')
    const { roomLocation } = await import('/src/roomLocations.ts')
    const { findPlace } = await import('/src/places.ts')
    const buildings = makeBuildings(night)
    buildings.updateMatrixWorld()
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    const rows = []
    function probe(label, point, pin, room) {
      const [x, z] = world(point)
      ray.ray.origin.set(x, 100, z)
      const hits = ray.intersectObject(buildings)
      const hit = hits.find(({ object }) => !object.material.transparent)
      const top = Math.max(groundHeight(x, z), hit?.point.y ?? 0)
      // Solar panels may be the first hit. There must also be a roof below
      // each room pin, even for a rear bay or a cottage beside the lightwell.
      const roof = hits.some(({ object }) => object.name === 'Buildings • roof')
      rows.push({ label, room, pin, top, roof, material: hit?.object.name })
    }
    for (const [id, point] of Object.entries(landmarks)) probe(id, point, markerHeight(id), false)
    for (let number = 100; number < 10000; number++) {
      const unit = roomLocation(String(number))
      if (unit.id === 'rooms') continue
      const location = unit.cottage?.location ?? findPlace(unit.id).location
      probe(unit.title, unit.point, roomHeight(location), true)
    }
    return rows
  }, !!process.env.NIGHT)
  const rooms = result.filter((r) => r.room)
  assert.equal(rooms.length, 118)
  if (process.env.VERBOSE) console.table(result)
  const failures = result.filter((r) => !(r.pin > r.top) || (r.room && !r.roof))
  assert.deepEqual(failures, [])
  console.log(rooms.length, 'room pins and', result.length - rooms.length, 'landmarks clear the model')
} finally {
  await browser.close()
}
