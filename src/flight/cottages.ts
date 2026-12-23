import { distance, meterPerPixel, type Point } from '../geo.ts'
import { outline } from './contours.ts'

// A partition runs from a fractional station on the curved facade to a corner
// on the terrace plan. Consecutive courts share the same physical partition.
type Boundary = [station: number, x: number, z: number]
type Block = {
  plan: Point[]
  balconies: Point[]
  windows: number[]
  front: Boundary[]
  rear: Boundary[]
  vents: Point[]
  well?: boolean
}
export const cottageOrigin: Point = [480, 1050]
// Roof contours are registered to the terrace and fountains. Keep the casements
// on the flatter parts of each bend so both jambs meet the plaster.
export const cottageBlocks: Block[] = [
  {
    plan: [
      [358, 1098],
      [362, 1110],
      [375, 1118],
      [394, 1114],
      [405, 1127],
      [422, 1122],
      [442, 1121],
      [453, 1112],
      [451, 1102],
      [438, 1086],
      [410, 1088],
      [396, 1075],
      [374, 1068],
      [363, 1079],
    ],
    balconies: [
      [2.2, 3.45],
      [5.05, 6.35],
    ],
    windows: [0, 1.7, 2.6, 4.4, 5.8, 7.5, 9.5, 11.5, 12.8],
    vents: [
      [420, 1107],
      [427, 1104],
      [385, 1090],
    ],
    well: true,
    front: [
      [0.6, 348, 1115],
      [2.8, 382, 1130],
      [4.66, 417, 1136],
      [6.4, 453, 1132],
    ],
    rear: [
      [9.68, 432, 1071],
      [10.7, 405, 1060],
      [11.75, 382, 1056],
    ],
  },
  {
    plan: [
      [455, 1084],
      [459, 1100],
      [469, 1108],
      [487, 1097],
      [502, 1094],
      [513, 1082],
      [531, 1076],
      [541, 1064],
      [554, 1050],
      [551, 1036],
      [539, 1025],
      [523, 1033],
      [508, 1046],
      [496, 1057],
      [478, 1064],
      [461, 1071],
    ],
    balconies: [
      [2.48, 4.21],
      [4.91, 6.69],
    ],
    windows: [1.3, 3.3, 5.8, 7.9, 10.4, 11.6, 13.3, 14.5],
    vents: [
      [478, 1085],
      [486, 1083],
      [521, 1052],
      [528, 1050],
      [535, 1048],
    ],
    front: [
      [1.62, 462, 1119],
      [2.92, 490, 1111],
      [4.51, 518, 1101],
      [6.03, 542, 1087],
      [7.54, 561, 1066],
    ],
    rear: [
      [11.1, 515, 1024],
      [12.75, 492, 1041],
      [14.4, 469, 1054],
    ],
  },
  {
    plan: [
      [544, 1007],
      [550, 1020],
      [564, 1028],
      [573, 1018],
      [575, 1004],
      [582, 987],
      [576, 976],
      [560, 976],
      [549, 989],
    ],
    balconies: [
      [2.5, 3.9],
      [4.2, 5.5],
    ],
    windows: [1.6, 3.3, 4.7, 6.4, 8.3],
    vents: [
      [561, 992],
      [569, 990],
      [564, 1001],
    ],
    front: [
      [2.65, 583, 1028],
      [4.08, 586, 1007],
      [5.5, 593, 981],
    ],
    rear: [
      [7.3, 537, 976],
      [8.5, 527, 989],
      [10, 525, 1011],
    ],
  },
  {
    plan: [
      [555, 968],
      [571, 968],
      [584, 958],
      [584, 946],
      [578, 933],
      [565, 944],
    ],
    balconies: [[1.3, 2.6]],
    windows: [0.8, 2, 3.5, 5],
    vents: [[573, 947]],
    front: [
      [1.86, 593, 967],
      [3.32, 596, 945],
    ],
    rear: [
      [4.8, 558, 934],
      [5.89, 540, 956],
    ],
  },
]

export function between(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}
export function direction(a: Point, b: Point) {
  return Math.atan2(a[1] - b[1], b[0] - a[0])
}
export function advance(p: Point, yaw: number, right: number, out: number): Point {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  return [p[0] + right * c + out * s, p[1] - right * s + out * c]
}
export const curves = (b: Block) => outline(b.plan, cottageOrigin, 10)

export function row(curve: ReturnType<typeof outline>, divisions: Boundary[]) {
  const stops = divisions.map(([station, x, z]) => ({
    index: Math.round(station * curve.steps),
    toe: [(x - cottageOrigin[0]) * meterPerPixel, (z - cottageOrigin[1]) * meterPerPixel] as Point,
  }))
  return stops.slice(1).map((end, i) => {
    const start = stops[i]
    const rear: Point[] = []
    const lengths = [0]
    // Trace the recessed ground floor itself, including the wrap at station 0.
    for (let j = start.index; j <= end.index; j++) {
      const { x, z, yaw } = curve.station(j / curve.steps)
      const p = advance([x, z], yaw, 0, -0.39)
      if (rear.length) lengths.push(lengths.at(-1)! + distance(rear.at(-1)!, p))
      rear.push(p)
    }
    const span = lengths.at(-1)!
    function facade(fraction: number): Point {
      const arc = fraction * span
      let k = 1
      while (k < lengths.length - 1 && lengths[k] < arc) k++
      return between(rear[k - 1], rear[k], (arc - lengths[k - 1]) / (lengths[k] - lengths[k - 1]))
    }
    const yaw = direction(start.toe, end.toe),
      width = distance(start.toe, end.toe)
    const gate = between(start.toe, end.toe, 0.5)
    const front = (u: number) => between(start.toe, end.toe, u)
    // Normalized positions in the actual courtyard keep paths and pools inside
    // both partition lines, even on the tight radius of the two northern rooms.
    const at = (u: number, v: number) => between(facade(u), front(u), v)
    return { rear, span, facade, width, gate, yaw, front, at }
  })
}

export type Court = ReturnType<typeof row>[number]
export type CourtSide = 'front' | 'rear'

// Rounded pool with a broader end at the room and a taper at the gate.
export function poolRim(court: Court, side: CourtSide) {
  // Leave a clear line from the door to the gate even at the narrow north end.
  const halfWidth = side === 'front' ? 0.14 : 0.164
  return Array.from({ length: 32 }, (_, i) => {
    const t = (i * Math.PI) / 16
    const round = (n: number) => Math.sign(n) * Math.abs(n) ** 0.58
    const depth = round(Math.sin(t))
    return court.at(0.249 + (halfWidth - 0.024 * depth) * round(Math.cos(t)), 0.515 + depth * 0.345)
  })
}
