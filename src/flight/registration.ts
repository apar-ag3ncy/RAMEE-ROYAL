import { meterPerPixel, nodes, type Landmark, type Point } from '../geo.ts'
import { passageEast, passageRise, passages, passageWest } from './passagePlan.ts'

// Keep fractional pixels from GPS and path snapping in the north-up grid.
export function world([u, v]: Point): [number, number] {
  return [(u - 640) * meterPerPixel, (v - 830) * meterPerPixel]
}

// Room blocks A and B, in survey pixels measured to the water's edge.
export const roomPonds = [
  [646, 1098, 12],
  [604, 1308, 10],
] as const

// The pool sits below the cottage walk. Share the retaining-wall outline with
// the model so location and route overlays follow the terrace in a tilted view.
// The poolside photographs put the wall about one and a half times as
// high as the refreshment counter. Elevations are estimates in metres.
export const terraceHeight = 5.05
export const gardenLevel = terraceHeight + passageRise
export const roundGarden: Point = [471, 1169]
export const lawnRadius = 5.46
export const lawnDrop = 0.48
export const terraceFront: Point[] = [
  [312, 1101],
  [326, 1125],
  [385, 1156],
  [436, 1151],
  [448, 1157],
  [448, 1174],
  [459, 1189],
  [478, 1191],
  [492, 1180],
  [493, 1166],
  [484, 1142],
  [522, 1123],
  [556, 1107],
  [577, 1080],
  [595, 1035],
  [604, 978],
  [613, 942],
  [590, 926],
]
export const terrace: Point[] = [
  ...terraceFront,
  // The paved apron meets the lane all the way round the rear gates.
  [545, 922],
  [521, 937],
  [512, 964],
  [503, 994],
  [493, 1013],
  [478, 1027],
  [456, 1037],
  [425, 1043],
  [381, 1050],
  [340, 1071],
]
// Pool approaches. Keep the head and the intermediate landing level, then
// use the same rise and horizontal run for both the treads and the GPS line.
export const railOffset = 1.17
export const stairs = [
  [nodes.path, nodes.lowerLanding],
  [nodes.terraceSteps, nodes.terraceFoot],
  [nodes.cottageEntry, nodes.stairFoot],
].map(([head, foot]) => {
  const [x, z] = world(head)
  const dx = (foot[0] - head[0]) * meterPerPixel
  const dz = (foot[1] - head[1]) * meterPerPixel
  const length = Math.hypot(dx, dz)
  const yaw = Math.atan2(dx, dz)
  const start = 0.38, landing = 1.14
  const upperCount = 14, lowerCount = 15
  const rise = terraceHeight / (upperCount + lowerCount)
  const going = (length - start - landing) / (upperCount + lowerCount - 2)
  const mid = start + (upperCount - 1) * going
  const lower = mid + landing
  const level = lowerCount * rise
  // The apron overlaps the terrace to cover the curved edge of the wall.
  const edges = [-0.34]
  for (let i = 0; i < upperCount; i++) edges.push(start + i * going)
  for (let i = 0; i < lowerCount; i++) edges.push(lower + i * going)
  const treads = edges.slice(1).map((front, i) => ({
    back: edges[i], front, top: terraceHeight - i * rise,
  }))
  function height(run: number) {
    if (run <= start) return terraceHeight
    if (run < mid) return terraceHeight - (terraceHeight - level) * ((run - start) / (mid - start))
    if (run <= lower) return level
    if (run >= length - 1e-6) return 0
    return level * ((length - run) / (length - lower))
  }
  return { head, foot, x, z, c: dz / length, s: dx / length, yaw, start, mid, lower, length, treads, height }
})
const [lawnX, lawnZ] = world(roundGarden)
const boundary = terrace.map(world)
function signedDistance(x: number, z: number, outline: Point[]) {
  let inside = false,
    distanceSq = Infinity
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [a, b] = outline[j],
      [c, d] = outline[i]
    if (b > z !== d > z && x < a + ((z - b) * (c - a)) / (d - b)) inside = !inside
    const u = c - a,
      v = d - b
    const t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v)))
    distanceSq = Math.min(distanceSq, (x - a - t * u) ** 2 + (z - b - t * v) ** 2)
  }
  return (inside ? 1 : -1) * Math.sqrt(distanceSq)
}

// Carry the lower shoulder around the two tips of the paved walk.
const upperGarden: Point[] = [
  [268, 1100],
  [302, 1116],
  [336, 1092],
  [383, 1067],
  [445, 1065],
  [515, 1036],
  [542, 963],
  [595, 932],
  [590, 916],
  [548, 878],
  [500, 860],
  [465, 879],
  [382, 975],
]
// The upper walk runs INTO the rear of the cottages. Its exposed edge meets
// each stair square-on. The other side runs out flush onto Amangiri Bagh.
const innerEdge: Point[] = [
  [359, 1061], [361, 1066], [366, 1071], [375, 1077], [400, 1094], [429, 1092],
  [441, 1086.6], passageWest.at(-1)!, [453, 1081.4],
  [478, 1071], [506, 1051], [523, 1034.4],
  [525.5, 1023], passageEast.at(-1)!, [528.5, 1011],
  [555, 1009], [562, 989], [563, 961], [571, 950], [570, 937],
]
export const gardenEdge: Point[] = [
  [568, 930], [565, 926], [561, 924], [555, 923], [548, 923],
  [540, 925], [534, 928], [529, 932], [524, 938], [520, 945],
  [517, 953], [512, 972], [507, 989], [501, 1003], [494, 1013],
  [484, 1022], [472, 1030], [456, 1036], [441, 1039], [425, 1041],
  [388, 1046], [373, 1049], [366, 1051], [362, 1054], [360, 1057],
  innerEdge[0],
]
export const upperWalk = [...innerEdge, ...gardenEdge.slice(0, -1)]
const upperBoundary = upperWalk.map(world)
// Project an outdoor location onto the local stair profile. Use the plan
// here so looking up a height never requires loading Three.js.
const passageGrades = passages.map(({ path, levels, width }) => {
  const points = path.map(world)
  let length = 0
  const parts = points.slice(1).map(([x, z], i) => {
    const [a, b] = points[i]
    const span = Math.hypot(x - a, z - b)
    const start = length
    length += span
    return { a, b, start, span, dx: (x - a) / span, dz: (z - b) / span }
  })
  return (x: number, z: number) => {
    let nearest = 1.2, fraction = 0
    for (const { a, b, dx, dz, start, span } of parts) {
      const along = Math.min(span, Math.max(0, (x - a) * dx + (z - b) * dz))
      const d = Math.hypot(x - a - along * dx, z - b - along * dz)
      if (d < nearest) {
        nearest = d
        fraction = (start + along) / length
      }
    }
    if (nearest > width(fraction) / 2 + 0.1) return
    const t = fraction * (levels.length - 1)
    const i = Math.floor(t)
    return terraceHeight + levels[i] + (t - i) * (levels[Math.ceil(t)] - levels[i])
  }
})
// Keep the bank underneath the two flights. The steep part of the rise
// stays within the buildings. At the far bend it eases out into the lane.
const plateau: Point[] = [
  [287, 1051], [319, 1063], [349, 1068], [389, 1061], [428, 1052],
  [451, 1048], [483, 1036], [502, 1018], [516, 993], [531, 955],
  [552, 938], [572, 936], [567, 894], [520, 869], [483, 882], [385, 978],
]
const smooth = (t: number) => t * t * (3 - 2 * t)
export const gardenBounds = { west: 210, east: 606, north: 835, south: 1175 }
export function gardenHeight(u: number, v: number) {
  const { west, east, north, south } = gardenBounds
  if (u <= west || u >= east || v <= north || v >= south) return 0
  // Shorten the shoulder at the north staircase and the Aravali approach.
  const slope = 1 + signedDistance(u, v, upperGarden) / 56
  const t = Math.max(0, Math.min(1, slope, (east - u) / 11, (v - north) / 25))
  const shoulder = Math.min(1, Math.max(0, (405 - u) / 70))
  const bank = 1 + signedDistance(u, v, plateau) / (14 + 39 * shoulder)
  const upper = Math.max(0, Math.min(1, bank, (585 - u) / 14, t))
  return terraceHeight * smooth(t) + passageRise * smooth(upper)
}

export function groundHeight(x: number, z: number): number {
  const garden = gardenHeight(640 + x / meterPerPixel, 830 + z / meterPerPixel)
  if (x < -95 || x > -2 || z < 19 || z > 103) return garden
  if (signedDistance(x, z, upperBoundary) >= 0) return gardenLevel
  for (const project of passageGrades) {
    const level = project(x, z)
    if (level !== undefined) return level
  }
  const intoLawn = lawnRadius - Math.hypot(x - lawnX, z - lawnZ)
  if (intoLawn > 0) return terraceHeight - lawnDrop * Math.min(1, intoLawn / 0.9)
  // Blend over the wall edge so a noisy fix cannot jump a whole storey.
  const signed = signedDistance(x, z, boundary)
  const grade = Math.max(0, Math.min(1, 0.5 + signed / 1.5))
  for (const stair of stairs) {
    const dx = x - stair.x,
      dz = z - stair.z
    const across = Math.abs(dx * stair.c - dz * stair.s)
    const run = dx * stair.s + dz * stair.c
    if (across <= railOffset + 0.15 && run >= -2 && run <= stair.length + 0.1)
      return stair.height(run)
  }
  return Math.max(garden, terraceHeight * grade)
}

// Tip heights in metres above the model origin. Allow a little clearance over
// roofs, terraces, parked cars and tall planting around the garden walks.
const raised: Partial<Record<Landmark, number>> = {
  gate: 6.5,
  parking: 1.8,
  kids: 2.9,
  lobby: 14.8,
  dining: 7.4,
  cafe: 9.8,
  roof: 13.7,
  hall: 13,
  lawnNorth: 1.8,
  cottages: terraceHeight + 11.7,
  gardenWest: gardenLevel + 0.5,
  villasEast: terraceHeight + 10.8,
  villasWest: terraceHeight + 11.7,
  spa: 5.8,
  wing: 17,
  northWing: 17.6,
  endWing: 21.25,
  recreation: 17,
  emeraldHall: 17,
  amphitheatre: 1.6,
  entryWing: 1.8,
  bend: 4.8,
}

export function markerHeight(id: Landmark): number {
  return raised[id] ?? 0.5
}

// Position a room marker above the roof of its bay, away from the taller domes.
export function roomHeight(id: Landmark): number {
  if (id === 'northWing') return 13
  if (id === 'endWing') return 17
  // The far bend is full height. Allow for the middle rooftop equipment.
  return terraceHeight + (id === 'villasEast' ? 10.5 : 11.4)
}
