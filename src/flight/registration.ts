import { meterPerPixel, type Landmark, type Point } from '../geo.ts'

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
export const terraceHeight = 4.3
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
export const stairs = [
  [379, 1155, 0.32],
  [588, 1051, 1.28],
  [606, 938, 2.62],
] as const
export const tread = 0.31,
  stepCount = 24
const flights = stairs.map(([u, v, yaw]) => {
  const [x, z] = world([u, v])
  return { x, z, s: Math.sin(yaw), c: Math.cos(yaw) }
})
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

// The resort plan calls Amangiri the cottage upper garden. Carry its level
// past the rear courts and the turning circle, under the paved walk. Only
// the outside hillside and the approach from the lower landing slope away.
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
export const gardenBounds = { west: 210, east: 606, north: 835, south: 1175 }
export function gardenHeight(u: number, v: number) {
  const { west, east, north, south } = gardenBounds
  if (u <= west || u >= east || v <= north || v >= south) return 0
  // Shorten the shoulder at the north staircase and the Aravali approach.
  const slope = 1 + signedDistance(u, v, upperGarden) / 56
  const t = Math.max(0, Math.min(1, slope, (east - u) / 11, (v - north) / 25))
  return terraceHeight * (t * t * (3 - 2 * t))
}

export function groundHeight(x: number, z: number): number {
  const garden = gardenHeight(640 + x / meterPerPixel, 830 + z / meterPerPixel)
  if (garden === terraceHeight || x < -95 || x > -2 || z < 19 || z > 103) return garden
  // Blend over the wall edge so a noisy fix cannot jump a whole storey.
  const signed = signedDistance(x, z, boundary)
  let grade = Math.max(0, Math.min(1, 0.5 + signed / 2.4))
  for (const stair of flights) {
    const dx = x - stair.x,
      dz = z - stair.z
    const across = Math.abs(dx * stair.c - dz * stair.s)
    const run = dx * stair.s + dz * stair.c
    if (across > 3 || run < -3.2) continue
    // Keep the top landing level through the softened wall boundary so a
    // route from the cottages doesn't dip below the paving before the steps.
    const ramp = 1 - Math.max(0, run) / (tread * stepCount)
    grade = Math.max(grade, Math.max(0, ramp) * Math.min(1, 3 - across, 3.2 + run))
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
  cottages: 16,
  gardenWest: terraceHeight + 0.5,
  villasEast: 16,
  villasWest: 16,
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
