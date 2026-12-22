// North-up working grid at zoom 19. NW pixel (369408*256, 225331*256).
// GPS fixes, model geometry and outdoor paths use this grid directly.
export type Point = [number, number]
export const meterPerPixel = 0.271711
export function grid(lat: number, lon: number): Point {
  const r = (lat * Math.PI) / 180
  return [
    (((lon + 180) / 360) * 524288 - 369408) * 256,
    (((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * 524288 - 225331) * 256,
  ]
}
export const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])
export const landmarks = {
  gate: [556, 235],
  parking: [623, 361],
  lobby: [741, 529],
  checkin: [675, 487],
  dining: [782, 483],
  cafe: [696, 554],
  roof: [756, 554],
  hall: [854, 672],
  lawn: [695, 767],
  lawnNorth: [675, 604],
  lawnSouth: [675, 930],
  lawnWest: [598, 762],
  lawnEast: [805, 780],
  gardenEast: [806, 935],
  cottages: [481, 1067],
  villasWest: [392, 1094],
  gardenWest: [469, 975],
  spa: [620, 990],
  pool: [550, 1175],
  poolDeck: [567, 1120],
  fountain: [521, 1324],
  necklace: [458, 1231],
  wing: [666, 1230],
  northWing: [708, 1048],
  endWing: [668, 1313],
  entryWing: [624, 1094],
  bend: [405, 1291],
  service: [867, 1009],
} satisfies Record<string, Point>
export type Landmark = keyof typeof landmarks
export const position = (id: Landmark): Point => landmarks[id]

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
  hallBend: [737, 666],
  hall: [747, 710],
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
  cottageEntry: [602, 944],
  cottageBend: [599, 982],
  cottageTurn: [590, 1017],
  cottage: [577, 1044],
  terraceSteps: [589, 1052],
  terraceFoot: [615, 1060],
  spa: [620, 1044],
  cottageSouth: [549, 1086],
  deck: [481, 1131],
  car: [413, 1142],
  path: [379, 1155],
  lowerLanding: [388, 1181],
  // Amangiri Bagh is behind the cottages. The rear lane wraps around
  // their western end, beyond the steps down from the cottage terrace.
  laneFoot: [376, 1186],
  laneStart: [365, 1158],
  laneBend: [325, 1138],
  laneWest: [296, 1106],
  laneTurn: [306, 1083],
  laneRear: [340, 1062],
  laneEast: [373, 1046],
  gardenWest: [425, 1036],
  necklace: [397, 1221],
  westPool: [395, 1267],
  // Take the outer path around the sand pit, amphitheatre and gazebo.
  playArea: [402, 1318],
  southBend: [413, 1341],
  southTurn: [429, 1360],
  southWalk: [452, 1376],
  seating: [490, 1393],
  outerWalk: [545, 1412],
  end: [600, 1422],
  gardenEntry: [598, 1401],
  gardenWalk: [584, 1365],
  fountain: [577, 1332],
  blockB: [576, 1306],
  fountainTurn: [594, 1251],
  pool: [622, 1168],
  // Stay on the pool side of the circular water features at both wings.
  rooms: [624, 1094],
  roomTurn: [627, 1077],
  roomApproach: [649, 1061],
  arch: [666, 1029],
  steps: [670, 966],
}
const walks = [
  'gate drive turn parking reception west terrace lawnEntry',
  'lawnEntry fork hallTurn hallBend hall east eastTurn bend corner gardenTurn gardenEast southEast south southWest lawn',
  'lawn palmTurn palm palmWalk westTurn westBend westWalk northWest terraceTurn lawnEntry',
  'lawn cottageEntry cottageBend cottageTurn cottage cottageSouth deck car path lowerLanding',
  'lowerLanding laneFoot laneStart laneBend laneWest laneTurn laneRear laneEast gardenWest',
  'lowerLanding necklace westPool playArea southBend southTurn southWalk seating outerWalk end',
  'end gardenEntry gardenWalk fountain blockB fountainTurn pool',
  'pool rooms roomTurn roomApproach arch steps south',
  'cottage terraceSteps terraceFoot roomTurn',
  'terraceFoot spa',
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
