import * as T from 'three'
import { meterPerPixel, type Point } from '../geo.ts'
import { world } from './registration.ts'

// Clockwise from the cottage wall. The two round fountains at the room blocks
// register the rotated aerial view to the north-up grid. Leave clearance
// around the raised lawn where the narrow end turns back on itself.
const shoreline: Point[] = [
  [492, 1154], [506, 1149], [525, 1140], [543, 1135], [565, 1136],
  [585, 1149], [593, 1161], [598, 1184], [596, 1206], [590, 1221],
  [579, 1231], [567, 1235], [554, 1231], [547, 1216], [548, 1193],
  [540, 1178], [528, 1171], [518, 1172], [501, 1185], [499, 1170],
]

export function poolLayout() {
  const curve = new T.CatmullRomCurve3(shoreline.map(([x, y]) => new T.Vector3(x, y)), true)
  const ring = curve.getSpacedPoints(140).slice(0, -1)
  // Anchor fittings by position so they stay attached when the curve changes.
  const nearest = (x: number, y: number) => {
    const target = new T.Vector3(x, y)
    return ring.reduce(
      (best, p, i) => p.distanceToSquared(target) < ring[best].distanceToSquared(target) ? i : best,
      0,
    )
  }
  const start = nearest(590, 1221)
  const end = nearest(548, 1193)
  const sills = [
    new T.CubicBezierCurve3(
      ring[nearest(518, 1172)], new T.Vector3(531, 1165),
      new T.Vector3(536, 1150), ring[nearest(525, 1140)],
    ),
    new T.CubicBezierCurve3(
      ring[end], new T.Vector3(563, 1169),
      new T.Vector3(591, 1161), ring[nearest(598, 1184)],
    ),
  ]
  return {
    ring, sills,
    rails: [nearest(536, 1136), nearest(580, 1145), nearest(596, 1206)],
    overflow: (i: number) => i >= start && i < end,
    arc: ring.slice(start, end + 1),
  }
}

// Sweep three shallow stone courses along the infinity lip. Adjacent treads
// share their corner positions, including at the tight turn by the lawn.
export function poolSteps(arc: T.Vector3[]) {
  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const sections = arc.map((p, i) => {
    const a = arc[Math.max(0, i - 1)], b = arc[Math.min(arc.length - 1, i + 1)]
    const [x, z] = world([p.x, p.y])
    const normal = new T.Vector3(b.y - a.y, 0, a.x - b.x).normalize()
    return (offset: number, height: number) =>
      new T.Vector3(x, height, z).addScaledVector(normal, offset * meterPerPixel)
  })
  const quad = (a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3, tint: T.Color) => {
    const n = positions.length / 3
    for (const p of [a, b, c, d]) {
      positions.push(p.x, p.y, p.z)
      colors.push(tint.r, tint.g, tint.b)
    }
    // Keep the radial stone joints aligned from the lip to the top step.
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1)
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const face = new T.Color('#405852')
  const trim = new T.Color('#bdc3b1')
  const stone = new T.Color('#637d75')
  for (let tier = 0; tier < 3; tier++) {
    const inner = 1.55 + tier * 3.5, outer = inner + 3.5
    const h = 0.19 + 0.14 * tier
    const row = sections.map(at => [
      at(inner, 0), at(inner, h), at(inner + 0.68, h), at(outer, h), at(outer, 0),
    ])
    for (let i = 1; i < row.length; i++) {
      const a = row[i - 1], b = row[i]
      quad(a[0], b[0], b[1], a[1], face)
      quad(a[1], b[1], b[2], a[2], trim)
      quad(a[2], b[2], b[3], a[3], stone)
      if (tier === 2) quad(a[3], b[3], b[4], a[4], face)
    }
    const a = row[0], b = row[row.length - 1]
    quad(a[0], a[1], a[3], a[4], face)
    quad(b[4], b[3], b[1], b[0], face)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
