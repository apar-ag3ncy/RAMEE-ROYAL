import { parkingPoints } from './parking.ts'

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
  parking: [536, 351],
  ...parkingPoints,
  lobby: [741, 529],
  checkin: [701, 450],
  kids: [652, 544],
  dining: [782, 483],
  cafe: [696, 554],
  roof: [756, 554],
  hall: [854, 672],
  lawn: [695, 767],
  lawnNorth: [675, 604],
  lawnSouth: [675, 930],
  lawnWest: [598, 762],
  lawnEast: [805, 780],
  gardenEast: [811, 921],
  cottages: [481, 1067],
  villasEast: [566, 995],
  villasWest: [392, 1094],
  gardenWest: [469, 975],
  spa: [620, 990],
  pool: [550, 1175],
  poolDeck: [567, 1120],
  fountain: [512, 1331],
  amphitheatre: [472, 1341],
  sandPit: [436, 1325],
  necklace: [451, 1253],
  wing: [666, 1230],
  northWing: [695, 1097],
  endWing: [655, 1311],
  recreation: [673, 1251],
  emeraldHall: [652, 1384],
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
  // Include the lobby and banquet gate returns, with a small GPS margin.
  [887, 453],
  [968, 616],
  [978, 733],
  [930, 854],
  [922, 969],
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
  drive: [585, 246],
  approach: [611, 237],
  driveBend: [643, 251],
  turn: [672, 278],
  parkingBend: [696, 313],
  parkingTurn: [712, 341],
  parking: [716, 386],
  parkingOne: landmarks.parkingOne,
  parkingTwo: landmarks.parkingTwo,
  parkingThree: landmarks.parkingThree,
  // The bus and car bays are outside the wall. Walk around the gate,
  // along the back of the stalls, away from highway traffic.
  gateReturn: [529, 246],
  shoulder: [528, 287],
  gateCars: [515, 316],
  frontage: [511, 324],
  coachTurn: [525, 344],
  busParking: [512, 373],
  golfCarts: [610, 515],
  arrival: [717, 421],
  reception: landmarks.checkin,
  forecourt: [669, 470],
  west: [644, 509],
  kids: [633, 536],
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
  // The upper ends lie on the curved face of the retaining wall. The
  // model derives each flight's bearing and run from these same endpoints.
  stairFoot: [625, 907],
  cottageEntry: [605.83, 933.73],
  cottageBend: [600, 978],
  cottageTurn: [594, 1016],
  cottage: [580, 1044],
  terraceSteps: [589.97, 1051.03],
  terraceFoot: [621, 1062],
  spaCanopy: [630, 1043],
  spa: [624.5, 1016],
  cottageSouth: [558, 1086],
  deck: [481, 1131],
  car: [426, 1145],
  cottageFork: [377, 1141],
  path: [389.79, 1156.35],
  lowerLanding: [387, 1189],
  // Keep the upper walk inside the railing around the western cottage.
  // From the pool there is also a lane up from the lower landing.
  cottageWest: [349, 1128],
  cottageTip: [324, 1108],
  cottageRear: [320, 1091],
  laneFoot: [376, 1190],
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
  sandPit: [416, 1312],
  southBend: [413, 1341],
  southTurn: [429, 1360],
  southWalk: [452, 1376],
  seating: [490, 1393],
  amphitheatre: [478, 1374],
  outerWalk: [545, 1412],
  end: [600, 1422],
  gardenEntry: [598, 1401],
  gardenWalk: [584, 1365],
  fountain: [577, 1332],
  blockB: [576, 1306],
  blockBWalk: [589, 1325],
  blockBSteps: [611, 1327],
  blockBEntry: [634, 1308],
  fountainTurn: [600, 1252],
  deckBend: [629, 1202],
  pool: [632, 1168],
  // Stay on the pool side of the circular water features at both wings.
  rooms: [624, 1094],
  roomTurn: [627, 1077],
  blockAWalk: [649, 1078],
  blockAEntry: [668, 1093],
  roomApproach: [649, 1061],
  arch: [666, 1029],
  steps: [670, 966],
}
const walks = [
  'gate drive approach driveBend turn parkingBend parkingTurn parking arrival reception forecourt west kids terrace lawnEntry',
  'drive parkingThree',
  'turn parkingTwo',
  'parkingBend parkingOne',
  'gate gateReturn shoulder gateCars frontage coachTurn busParking',
  'west golfCarts',
  'lawnEntry fork hallTurn hallBend hall east eastTurn bend corner gardenTurn gardenEast southEast south southWest lawn',
  'lawn palmTurn palm palmWalk westTurn westBend westWalk northWest terraceTurn lawnEntry',
  'lawn stairFoot cottageEntry cottageBend cottageTurn cottage cottageSouth deck car cottageFork path lowerLanding',
  'cottageFork cottageWest cottageTip cottageRear laneRear',
  'lowerLanding laneFoot laneStart laneBend laneWest laneTurn laneRear laneEast gardenWest',
  'lowerLanding necklace westPool playArea southBend southTurn southWalk seating outerWalk end',
  'playArea sandPit',
  'seating amphitheatre',
  'end gardenEntry gardenWalk fountain blockB fountainTurn deckBend pool',
  'blockB blockBWalk blockBSteps blockBEntry',
  'roomTurn blockAWalk blockAEntry',
  'pool rooms roomTurn roomApproach arch steps south',
  'cottage terraceSteps terraceFoot roomTurn',
  'terraceFoot spaCanopy spa',
]
export const walkingEdges = walks.flatMap((walk) => {
  const keys = walk.split(' ')
  return keys.slice(1).map((key, i) => [keys[i], key])
})
export function route(start: string | Point, stop: string) {
  const coords = { ...nodes }
  const links = [...walkingEdges]
  if (typeof start !== 'string') {
    let nearest = Infinity
    let pair = walkingEdges[0]
    for (const edge of walkingEdges) {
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
