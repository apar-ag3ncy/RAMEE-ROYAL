// Run against the local Vite dev server. Look through the actual map renderer at
// fixed survey angles without exposing a camera or test entry point in the app.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { gardenLevel, terraceHeight, world } from '../src/flight/registration.ts'
const url = new URL(process.env.PREVIEW_URL ?? 'http://127.0.0.1:5174')
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
const dir = process.env.VIEWS ?? '/private/tmp/royal-architecture'
mkdirSync(dir, { recursive: true })
// X and Y on the ground plan, target elevation, camera bearing, pitch, distance.
const views = {
  southSurvey: [594, 1173, 0, 126, 89.9, 173],
  southBirdseye: [577, 1175, 4, 126, 55, 171],
  guestCourt: [562, 1165, 4, -152, 37, 104],
  northSurvey: [790, 542, 0, 0, 89.9, 193],
  spaTop: [630, 1007, 0, 0, 89.9, 48],
  spaEntry: [624, 1013, 0, 19, 12, 9.6],
  spaFront: [620, 1000, 2.5, 45, 20, 32],
  gateInside: [556, 235, 2.6, 61, 15, 28],
  rearDrive: [708, 1337, 0, 0, 89.9, 83],
  rearEnd: [699, 1422, 4.6, 35, 26, 55],
  wingA: [673, 1094, 2, -64, 27, 29],
  wingB: [637, 1308, 1, -126, 19, 24],
  serviceLane: [728, 1358, 0, 172, 17, 22],
  hallSide: [857, 682, 5, 92, 17, 67],
  hallGate: [924, 665, 0, 0, 89.9, 62],
  hallRear: [840, 676, 5, -166, 31, 72],
  lobbyRear: [773, 526, 4, 60, 27, 62],
  cottageWell: [391, 1099, 12, 39, 57, 22],
  cottageRear: [494, 1051, gardenLevel + 1, -149, 28, 35],
  cottageGates: [511, 1104, terraceHeight + 1.4, 21, 17, 31],
  westSteps: [389, 1166, 2.5, 32, 29, 18],
  spaSteps: [601, 1055, 2.5, 42, 26, 17],
  northSteps: [613, 926, 2.5, 164, 28, 19],
  westPassage: [452, 1103, terraceHeight + 3, 26, 46, 25],
  eastPassage: [554, 1028, terraceHeight + 3, 53, 53, 28],
  cottageOverhead: [480, 1060, 6, 0, 89.9, 80],
  cottagePool: [490, 1110, 7, 32, 11, 96],
  lawnSteps: [470, 1152, terraceHeight, 15, 42, 24],
  westApproach: [457, 1117, terraceHeight + 2, 3, 21, 34],
  eastApproach: [566, 1037, terraceHeight + 2, 67, 23, 29],
  westLanding: [447, 1084, gardenLevel, -162, 56, 23],
  eastLanding: [527, 1017, gardenLevel, -116, 55, 24],
  westBend: [339, 1094, 7, -74, 35, 40],
  rearBend: [563, 949, 8, 164, 38, 39],
  amangiri: [469, 975, gardenLevel, -26, 60, 61],
  upperGarden: [460, 1024, gardenLevel, -154, 56, 85],
  hallFront: [763, 714, 4.6, -69.7, 16, 60],
  poolDeck: [599, 1169, 2, -109, 22, 52],
  poolLanding: [590, 1242, 0, -121, 65, 17],
  poolSurrounds: [566, 1162, 0, 133.3, 89.9, 61],
  poolSteps: [554, 1226, 0, 106, 54, 31],
  phone: [534, 997, 7, -99, 45, 28],
  right: [528, 990, 5.4, 91, 61, 28],
  side: [487, 1064, 6, -166, 55, 30],
  kiosk: [579, 1095, 3.4, 34, 34, 39],
  lawn: [439, 1178, 4.5, 0, 38, 50],
  bistro: [610, 1012, 4, 117, 39, 47],
  portico: [711, 491, 4, -144, 31, 43],
  north: [535, 997, 7, -91, 45, 29],
  inners: [537, 996, 5, -98, 73, 31],
  bend: [565, 986, 5, -85, 83, 62],
  west: [497, 1045, 6, -140, 56, 42],
  end: [406, 1069, 6, 166, 50, 43],
  doors: [502, 1099, 7, 28, 35, 38],
  terrace: [475, 1101, 6, 26, 33, 80],
  tops: [448, 1095, 7, 0, 80, 86],
  pool: [549, 1140, 5, 43, 28, 88],
  hotel: [687, 1110, 6, -104, 27, 64],
  hall: [823, 682, 6, -62, 33, 70],
  reception: [721, 506, 6, -140, 32, 66],
  garden: [511, 1321, 2, 32, 40, 50],
  gate: [556, 235, 2, -118, 32, 46],
  aerial: [627, 817, 4, -112, 41, 261],
}
const browser = process.env.RENDERER === 'webgl'
  ? await chromium.launch({
      executablePath: process.env.CHROMIUM,
      args: ['--enable-unsafe-swiftshader', '--disable-features=WebGPUService'],
    })
  : await webkit.launch({ executablePath: process.env.WEBKIT })
try {
  const page = await browser.newPage({
    viewport: process.env.PHONE ? { width: 360, height: 680 } : { width: 920, height: 620 },
    deviceScaleFactor: Number(process.env.SCALE || 1),
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/__survey', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<body style="margin:0"><canvas style="display:block;width:100vw;height:100vh"></canvas></body>',
    }),
  )
  await page.goto(new URL('/__survey', url).href)
  const stats = await page.evaluate(async (night) => {
    const { makeBuildings } = await import('/src/flight/buildings.ts')
    const { stairs, terraceHeight } = await import('/src/flight/registration.ts')
    const { Raycaster, Vector3 } = await import('/@id/three')
    const group = makeBuildings(night)
    group.updateMatrixWorld()
    // Probe the assembled model so a wall across the top steps, a rail in
    // the opening or a missing tread fails even if the plan is correct.
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    for (const { head, x, z, c, s, treads } of stairs) {
      for (const { back, front, top } of treads) {
        const run = (back + front) / 2
        for (const side of [-0.9, 0, 0.9]) {
          ray.ray.origin.set(x + s * run + c * side, terraceHeight + 1.25, z + c * run - s * side)
          const hit = ray.intersectObject(group).find(({ object }) => !object.material.transparent)
          if (!hit || Math.abs(hit.point.y - top) > 0.01)
            throw Error(`Stair ${head} obstructed at ${run}, ${side}: ${hit?.point.y} vs ${top}`)
        }
      }
    }
    return group.children.map(({ name, geometry }) => {
      const { position } = geometry.attributes
      for (const attr of Object.values(geometry.attributes))
        if (!attr.array.every(Number.isFinite)) throw Error(name + ' has invalid vertices')
      if (!geometry.index.array.every((i) => i < position.count)) throw Error(name + ' index')
      return [name, position.count]
    })
  }, !!process.env.NIGHT)
  for (const [name, count] of stats) assert.ok(count < 65536, name + ' needs 32-bit indices')
  console.log(stats.length, 'architecture batches with finite 16-bit indexed geometry')
  const backend = await page.evaluate(async (night) => {
    const { startWorld } = await import('/src/flight/start.ts')
    const ctrl = new AbortController()
    const view = {
      w: innerWidth,
      h: innerHeight,
      fov: 52,
      offsetX: 0,
      offsetY: 0,
      top: 0,
      bottom: 0,
    }
    const params = { pose: { x: 0, z: 55, yaw: 0, pitch: 55, distance: 100 }, view, elapsed: 0.5 }
    const scene = await startWorld(
      document.querySelector('canvas'),
      night,
      ctrl.signal,
      () => {
        throw Error('Renderer failed')
      },
      () => params,
    )
    window.shot = async (pose) => {
      params.pose = pose
      for (let i = 0; i < 6; i++) {
        await new Promise(requestAnimationFrame)
        params.elapsed += 0.016
        scene.draw()
      }
    }
    return scene.backend
  }, !!process.env.NIGHT)
  console.log(backend)
  let previous
  for (const name of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(views)) {
    const [u, v, h, yaw, pitch, distance] = views[name]
    const [x, z] = world([u, v])
    const dz = h / Math.tan((pitch * Math.PI) / 180)
    await page.evaluate((p) => window.shot(p), {
      x: x - dz * Math.sin((yaw * Math.PI) / 180),
      z: z - dz * Math.cos((yaw * Math.PI) / 180),
      yaw,
      pitch,
      distance,
    })
    const frame = await page.screenshot({ path: dir + '/' + name + '.png' })
    assert.ok(!previous || !previous.equals(frame), 'Camera did not update')
    previous = frame
    console.log(name)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
