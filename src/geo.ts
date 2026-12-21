// North-up working grid at zoom 19. NW pixel (369408*256, 225331*256).
// Artwork registration uses the same landmarks in both layers.
export type Point = [number, number]
export const meterPerPixel = 0.271711
export const width = 992,
  height = 1586
export function grid(lat: number, lon: number): Point {
  const r = (lat * Math.PI) / 180
  return [
    (((lon + 180) / 360) * 524288 - 369408) * 256,
    (((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * 524288 - 225331) * 256,
  ]
}
export const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])
export const landmarks = {
  gate: [556, 235, 367, 274],
  parking: [623, 361, 461, 194],
  lobby: [741, 529, 587, 328],
  checkin: [675, 487, 497, 312],
  dining: [782, 483, 636, 284],
  cafe: [696, 554, 532, 365],
  roof: [756, 554, 607, 359],
  hall: [854, 672, 702, 464],
  lawn: [695, 767, 517, 550],
  lawnNorth: [675, 604, 502, 417],
  lawnSouth: [675, 930, 505, 716],
  lawnWest: [598, 762, 437, 527],
  lawnEast: [805, 780, 640, 560],
  gardenEast: [806, 935, 687, 703],
  cottages: [481, 1067, 275, 834],
  villasWest: [392, 1094, 172, 846],
  gardenWest: [469, 975, 293, 724],
  spa: [607, 1047, 469, 775],
  pool: [550, 1175, 396, 954],
  poolDeck: [567, 1120, 402, 877],
  fountain: [521, 1324, 338, 1117],
  necklace: [460, 1166, 254, 963],
  wing: [666, 1230, 559, 1019],
  northWing: [708, 1048, 587, 806],
  endWing: [665, 1418, 531, 1231],
  entryWing: [638, 1094, 497, 861],
  bend: [405, 1291, 198, 1100],
  service: [867, 1009, 770, 785],
} satisfies Record<string, [number, number, number, number]>
export type Landmark = keyof typeof landmarks
export const position = (id: Landmark): Point => [landmarks[id][0], landmarks[id][1]]
// Corresponding bends on illustrated paths. Keep path lines on the illustrated
// walks even where the artist enlarged buildings and flower beds.
const walkTies = [
  [615, 275, 432, 242],
  [705, 316, 529, 181],
  [716, 386, 561, 229],
  [684, 460, 514, 272],
  [631, 500, 469, 328],
  [625, 565, 458, 391],
  [700, 604, 550, 427],
  [750, 665, 576, 474],
  [776, 730, 579, 526],
  [816, 780, 646, 570],
  [807, 850, 658, 638],
  [766, 891, 615, 692],
  [696, 938, 539, 724],
  [619, 905, 458, 686],
  [609, 825, 454, 602],
  [575, 726, 415, 490],
  [593, 648, 425, 431],
  [602, 944, 446, 704],
  [577, 1044, 423, 797],
  [549, 1086, 393, 852],
  [481, 1131, 302, 905],
  [413, 1142, 213, 907],
  [382, 1154, 197, 918],
  [398, 1186, 214, 964],
  [395, 1267, 181, 1042],
  [427, 1341, 231, 1146],
  [528, 1393, 393, 1212],
  [565, 1332, 434, 1113],
  [594, 1251, 452, 1036],
  [622, 1168, 479, 930],
  [640, 1094, 502, 859],
  [666, 1029, 532, 805],
  [670, 966, 534, 743],
]
const ties = [...Object.values(landmarks), ...walkTies]
const sx = width / 1280,
  sy = height / 2048
// Interpolate the local image displacement between ground control points.
export function project([x, y]: Point): Point {
  let sum = 0,
    dx = 0,
    dy = 0
  for (const [u, v, a, b] of ties) {
    const weight = 1 / Math.max(0.00001, ((x - u) ** 2 + (y - v) ** 2) ** 1.5)
    sum += weight
    dx += (a - u * sx) * weight
    dy += (b - v * sy) * weight
  }
  return [x * sx + dx / sum, y * sy + dy / sum]
}

const perimeter: Point[] = [
  [490, 220],
  [583, 172],
  [745, 265],
  [957, 632],
  [876, 1056],
  [822, 1442],
  [619, 1479],
  [376, 1381],
  [353, 1214],
  [242, 1110],
  [339, 957],
  [517, 875],
  [570, 539],
  [408, 492],
]
export function inside([x, y]: Point) {
  let inBoundary = false
  for (let i = 0, j = perimeter.length - 1; i < perimeter.length; j = i++) {
    const [x1, y1] = perimeter[i],
      [x2, y2] = perimeter[j]
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inBoundary = !inBoundary
  }
  return inBoundary
}

// Approximate outdoor paths traced between visible entrances. No indoor routing.
export const nodes: Record<string, Point> = {
  gate: [556, 235],
  drive: [615, 275],
  turn: [705, 316],
  parking: [716, 386],
  reception: [684, 460],
  west: [631, 500],
  terrace: [625, 561],
  // Follow the curved perimeter walk painted in flight/grounds.ts. Long
  // chords between entrances can cut across the lawn or flower beds.
  lawnEntry: [650, 575],
  fork: [692, 599],
  hallTurn: [721, 630],
  hall: [737, 666],
  east: [753, 723],
  eastTurn: [776, 756],
  bend: [805, 792],
  corner: [812, 832],
  gardenTurn: [796, 871],
  gardenEast: [764, 904],
  southEast: [724, 927],
  south: [682, 936],
  southWest: [645, 925],
  lawn: [626, 906],
  palmTurn: [611, 858],
  palm: [614, 814],
  palmWalk: [606, 788],
  westTurn: [588, 753],
  westBend: [578, 718],
  westWalk: [578, 683],
  northWest: [588, 647],
  terraceTurn: [612, 612],
  gardenWest: [602, 944],
  cottageBend: [599, 982],
  cottageTurn: [590, 1017],
  cottage: [577, 1044],
  terraceSteps: [589, 1052],
  terraceFoot: [615, 1060],
  spa: [549, 1086],
  deck: [481, 1131],
  car: [413, 1142],
  path: [382, 1154],
  necklace: [398, 1186],
  westPool: [395, 1267],
  southBend: [427, 1341],
  end: [528, 1393],
  fountain: [565, 1332],
  fountainTurn: [594, 1251],
  pool: [622, 1168],
  rooms: [640, 1094],
  arch: [666, 1029],
  steps: [670, 966],
}
const walks = [
  'gate drive turn parking reception west terrace lawnEntry',
  'lawnEntry fork hallTurn hall east eastTurn bend corner gardenTurn gardenEast southEast south southWest lawn',
  'lawn palmTurn palm palmWalk westTurn westBend westWalk northWest terraceTurn lawnEntry',
  'lawn gardenWest cottageBend cottageTurn cottage spa deck car path necklace westPool southBend end fountain fountainTurn pool rooms arch steps south',
  'cottage terraceSteps terraceFoot rooms',
]
const edges = walks.flatMap((walk) => {
  const keys = walk.split(' ')
  return keys.slice(1).map((key, i) => [keys[i], key])
})
export function route(start: string | Point, stop: string) {
  const coords = { ...nodes }
  const links = [...edges]
  if (typeof start !== 'string') {
    let nearest = Infinity
    let pair = edges[0]
    for (const edge of edges) {
      const p = coords[edge[0]],
        q = coords[edge[1]]
      const dx = q[0] - p[0],
        dy = q[1] - p[1]
      const t = Math.max(
        0,
        Math.min(1, ((start[0] - p[0]) * dx + (start[1] - p[1]) * dy) / (dx * dx + dy * dy)),
      )
      const snap: Point = [p[0] + dx * t, p[1] + dy * t]
      if (distance(snap, start) < nearest) {
        nearest = distance(snap, start)
        pair = edge
        coords.snap = snap
      }
    }
    links.push([pair[0], 'snap'], ['snap', pair[1]])
  }
  const origin = typeof start === 'string' ? start : 'snap'
  const cost: Record<string, number> = { [origin]: 0 }
  const from: Record<string, string> = {}
  const queue = new Set(Object.keys(coords))
  while (queue.size) {
    const key = [...queue].reduce((a, b) => ((cost[a] ?? Infinity) < (cost[b] ?? Infinity) ? a : b))
    queue.delete(key)
    if (key === stop) break
    for (const [a, b] of links) {
      if (a !== key && b !== key) continue
      const next = key === a ? b : a
      const d = cost[key] + distance(coords[key], coords[next])
      if (d < (cost[next] ?? Infinity)) {
        cost[next] = d
        from[next] = key
      }
    }
  }
  const path: Point[] = []
  for (let k = stop; k; k = from[k]) path.unshift(coords[k])
  const gap = typeof start === 'string' ? 0 : distance(start, coords.snap) * meterPerPixel
  return { path, meters: Math.round(cost[stop] * meterPerPixel), gap }
}
