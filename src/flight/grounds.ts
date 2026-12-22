import { surface as makeSurface, type Painter } from './paint'
import { W, H, atlasScale, paintSoil, radial, type Soil } from './soil'
import { canopyGeometry } from './valley'
import { poolFloor, type WaterFactory } from './pool'
import { roomPonds, terrace as cottageTerrace } from './registration'
import { meterPerPixel as m, nodes } from '../geo'
import * as THREE from 'three'

// Survey grid shared with the guide. Distances on the canvas use pixels from
// the north-up reference. Heights and the physical sizes of props use metres.
type XY = [number, number]
const X = (x: number) => (x - 640) * m
const Z = (y: number) => (y - 830) * m
const pi = Math.PI
function canvas(w: number, h: number) {
  const c = makeSurface(w, h)
  return c.getContext('2d', { willReadFrequently: true })!
}
function texture(c: Painter) {
  const t = new THREE.CanvasTexture(c.canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}
// Repeated sub-decimetre detail. This samples a second time at the same world
// scale regardless of the resolution chosen for the much larger ground atlas.
function surfaceGrain() {
  const tile = canvas(256, 256)
  const img = tile.createImageData(256, 256)
  let seed = 15
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    const grain = 224 + (seed >> 25) * 0.75
    img.data[i] = img.data[i + 1] = img.data[i + 2] = grain
    img.data[i + 3] = 255
  }
  tile.putImageData(img, 0, 0)
  const ao = texture(tile)
  ao.colorSpace = THREE.NoColorSpace
  ao.channel = 0
  ao.wrapS = ao.wrapT = THREE.RepeatWrapping
  ao.repeat.set(32, 51)
  return ao
}

// Blend several sizes of wear into the ground atlas while painting it. A
// wrapped grid gives continuous colour through the joints between repeats.
// Use a separate seed so changing the finish never moves palms or parking.
function mottling(c: Painter) {
  const tile = canvas(256, 256)
  const img = tile.createImageData(256, 256)
  const noise = new Int8Array(256 * 256)
  let seed = 721
  for (let i = 0; i < noise.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    noise[i] = seed >> 24
  }
  function sample(x: number, y: number, step: number) {
    const u = x % step,
      v = y % step
    const a = x - u,
      b = (y - v) * 256
    const right = (a + step) & 255,
      below = (b + step * 256) & 65535
    const top = noise[b + a] * (step - u) + noise[b + right] * u
    const bottom = noise[below + a] * (step - u) + noise[below + right] * u
    return (top * (step - v) + bottom * v) / (step * step)
  }
  for (let i = 0; i < noise.length; i++) {
    const x = i & 255,
      y = i >> 8
    const n =
      0.41 * sample(x, y, 32) + 0.29 * sample(x, y, 8) + 0.26 * sample(x, y, 2) + 0.22 * noise[i]
    img.data[i * 4] = n > 0 ? 185 : 16
    img.data[i * 4 + 1] = n > 0 ? 174 : 34
    img.data[i * 4 + 2] = n > 0 ? 123 : 34
    img.data[i * 4 + 3] = Math.abs(n)
  }
  tile.putImageData(img, 0, 0)
  const pattern = c.createPattern(tile.canvas, 'repeat')!
  return (area: Path2D, strength: number, size: number, ctx = c) => {
    pattern.setTransform(new DOMMatrix().rotate(23 * size).scale(size))
    ctx.save()
    ctx.globalAlpha = strength
    paint(ctx, area, pattern)
    ctx.restore()
  }
}

function line(c: Painter, p: Path2D, w: number, color: string | CanvasPattern) {
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke(p)
}
function paint(c: Painter, p: Path2D, color: string | CanvasPattern) {
  c.fillStyle = color
  c.fill(p)
}
function circle(x: number, y: number, r: number) {
  const p = new Path2D()
  p.arc(x, y, r, 0, 2 * pi)
  return p
}
function edge(a: XY, b: XY) {
  const p = new Path2D()
  p.moveTo(...a)
  p.lineTo(...b)
  return p
}

// A small local texture keeps the cobalt inlay sharp at close range without
// increasing the resolution of the entire grounds or loading another image.
function gardenFountain() {
  const face = canvas(256, 256)
  face.translate(128, 128)
  paint(face, circle(0, 0, 128), '#ece8d9')
  paint(face, circle(0, 0, 120), '#2871ac')
  radial(face, 0, 0, 119, '#123d7c')
  const petal = new Path2D('M0 0C34 -1 40 -17 62 -12Q80 0 62 12C40 17 34 1 0 0Z')
  const fan = new Path2D('M0 0Q-7 -22 0 -24Q7 -22 0 0Z')
  for (const radius of [94, 69]) {
    face.rotate(pi / 12)
    for (let i = 0; i < 12; i++) {
      face.rotate(pi / 6)
      paint(face, circle(radius + 2, 0, 21), '#13447b')
      paint(face, circle(radius, 0, 20), '#edece4')
      paint(face, circle(radius, 0, 18), '#1f5080')
      face.save()
      face.translate(radius - 9, 0)
      face.rotate(pi / 2)
      for (let j = -2; j <= 2; j++) {
        face.save()
        face.rotate(j * 0.42)
        paint(face, fan, '#faf7ed')
        face.restore()
      }
      face.restore()
    }
  }
  paint(face, circle(0, 0, 66), '#1e4a77')
  for (let i = 0; i < 12; i++) {
    paint(face, petal, '#e9ecea')
    face.rotate(pi / 6)
  }
  paint(face, circle(0, 0, 3), '#173b5a')
  // The two ranks of overlapping inlays stand proud of the blue basin.
  // Conform each concentric ring to the same 12 lobes as the mosaic.
  const profile = [
    [0, 0.34],
    [65, 0.34],
    [79, 0.34],
    [79, 0.19],
    [88, 0.19],
    [106, 0.19],
    [106, 0.047],
    [120, 0.047],
    [120, 0.12],
    [128, 0.12],
    [128, 0],
  ]
  const segments = 144
  const base = new THREE.RingGeometry(0, 16.5 * m, segments, profile.length - 1)
  const pos = base.attributes.position
  const uv = base.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const [r, z] = profile[Math.floor(i / (segments + 1))]
    const angle = ((i % (segments + 1)) / segments) * 2 * pi
    const lobe = Math.cos(12 * angle)
    const radius = (r + (r === 79 ? 9 * lobe : r === 106 ? -9 * lobe : 0)) / 128
    const x = Math.cos(angle) * radius,
      y = Math.sin(angle) * radius
    uv.setXY(i, 0.5 + x / 2, 0.5 + y / 2)
    pos.setXYZ(i, x * 16.5 * m, y * 16.5 * m, z)
  }
  base.computeVertexNormals()
  const fountain = new THREE.Mesh(base, new THREE.MeshLambertMaterial({ map: texture(face) }))
  fountain.rotation.x = -pi / 2
  fountain.position.set(X(512), 0, Z(1331))
  fountain.receiveShadow = true
  return fountain
}

function along(
  points: XY[],
  gap: number,
  fn: (x: number, y: number, yaw: number, i: number) => void,
) {
  let n = 0,
    rem = 0
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1]
    const dx = points[i][0] - x,
      dy = points[i][1] - y
    const d = Math.hypot(dx, dy)
    for (; rem < d; rem += gap) fn(x + (dx * rem) / d, y + (dy * rem) / d, Math.atan2(dx, dy), n++)
    rem -= d
  }
}
function batches(
  g: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  cast = true,
) {
  const transforms: number[] = [],
    colors: number[] = []
  const matrix = new THREE.Matrix4(),
    rotation = new THREE.Euler(),
    scale = new THREE.Vector3(),
    tint = new THREE.Color()
  const build = (
    x: number,
    y: number,
    h: number,
    a: number,
    b: number,
    c: number,
    color: THREE.ColorRepresentation,
    yaw = 0,
    tilt = 0,
  ) => {
    matrix.makeRotationFromEuler(rotation.set(tilt, yaw, 0, 'YXZ'))
    matrix.scale(scale.set(a, b, c))
    matrix.setPosition(X(x), h, Z(y))
    matrix.toArray(transforms, transforms.length)
    tint.set(color).toArray(colors, colors.length)
  }
  function flush() {
    if (!transforms.length) return
    const part = new THREE.InstancedMesh(geometry, material, transforms.length / 16)
    part.instanceMatrix.array.set(transforms)
    part.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(colors), 3)
    transforms.length = colors.length = 0
    part.castShadow = cast
    part.receiveShadow = true
    g.add(part)
    return part
  }
  return { build, flush }
}

export function makeGrounds(
  night: boolean,
  gpuWater: WaterFactory | undefined,
  canopy: THREE.Texture,
  soil?: Soil,
  undergrowth?: (c: Painter) => void,
) {
  const group = new THREE.Group()
  group.name = 'Resort landscape'
  const scale = atlasScale()
  const c = canvas(W * scale, H * scale)
  if (soil) {
    c.drawImage(soil.image, 0, 0)
  }
  c.scale(scale, scale)
  let s = soil?.seed ?? paintSoil(c)
  undergrowth?.(c)
  const rand = () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296
  const between = (a: number, b: number) => a + rand() * (b - a)
  const pick = <T>(items: T[]) => items[Math.floor(rand() * items.length)]

  c.lineJoin = c.lineCap = 'round'
  const emission = night ? canvas(W / 2, H / 2) : canvas(1, 1)
  emission.scale(0.5, 0.5)
  emission.lineJoin = emission.lineCap = 'round'
  emission.fillStyle = '#000'
  emission.fillRect(0, 0, W, H)
  const solid = new THREE.MeshLambertMaterial()
  const lit = new THREE.MeshBasicMaterial({ toneMapped: false })
  const boxes = batches(group, new THREE.BoxGeometry(), solid)
  // Most columns terminate in a light fixture or a leafy crown. Omit their
  // hidden caps to leave room for the raised stonework and the wheel geometry.
  const columns = batches(group, new THREE.CylinderGeometry(0.38, 0.5, 1, 7, 1, true), solid)
  const lights = batches(group, new THREE.BoxGeometry(), lit, false)
  const dot = canvas(64, 64)
  radial(dot, 32, 32, 32, '#ffffff56')
  radial(dot, 32, 32, 13, '#ffffffe0')
  const halos = batches(
    group,
    new THREE.PlaneGeometry(),
    new THREE.MeshBasicMaterial({
      map: texture(dot),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
    false,
  )
  const shadow = (x: number, y: number, r: number) => radial(c, x, y, r, '#111d1bcd')
  const mottle = mottling(c)
  function contact(x: number, y: number, width: number, length: number, yaw: number, ctx = c) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-yaw)
    ctx.scale(width / m, length / m)
    radial(ctx, 0, 0, 1.14, '#201611bb')
    radial(ctx, 0, 0, 0.7, '#140e0785')
    ctx.restore()
  }
  // Bake the falloff of shielded fixtures into the terrain light map. Taller
  // lights spread across more of the road, with a less concentrated centre.
  function glow(x: number, y: number, r: number, color = '#ffc388', yaw = 0, spread = 1) {
    if (!night) return
    emission.save()
    emission.translate(x, y)
    emission.rotate(-yaw)
    emission.scale(spread, 1)
    const spill = emission.createRadialGradient(0, 0, 0, 0, 0, r)
    spill.addColorStop(0, color + 'b8')
    spill.addColorStop(0.18, color + '9d')
    spill.addColorStop(0.5, color + '52')
    spill.addColorStop(1, color + '00')
    emission.fillStyle = spill
    emission.fillRect(-r, -r, r * 2, r * 2)
    emission.restore()
  }

  const campus = new Path2D(
    'M506 332L538 226L728 321L743 390L937 551L968 683L930 993L773 1064L733 1445L620 1442L422 1377L349 1180L260 1110L411 961L565 752L608 449Z',
  )
  paint(c, campus, '#435e3c')
  c.save()
  c.clip(campus)
  // The irrigated garden grades gently into the planted borders, including
  // underneath the curved walk and the rows of amphitheatre seating.
  radial(c, 513, 1320, 163, '#749552')
  radial(c, 594, 1246, 89, '#6b8d4b73')
  radial(c, 510, 1204, 78, '#203f2e96')
  radial(c, 768, 937, 120, '#698344ab')
  radial(c, 516, 1290, 52, '#7a994c5c')
  c.restore()
  mottle(campus, 0.75, 0.76)
  const road = (p: Path2D, w: number, base: string) => {
    line(c, p, w + 6, '#22292591')
    line(c, p, w + 2.5, '#b5b3a8')
    line(c, p, w, base)
  }
  // Outer road and the two carriageways of NH 8.
  const highway = new Path2D('M588 -30L-50 1388')
  const service = new Path2D(
    'M712 0Q699 175 732 318C743 457 818 428 897 501Q960 576 970 730Q1018 1054 1160 1172L1300 1220M334 1372Q505 1439 685 1448Q767 1466 941 1628L1285 1598M1017 920L919 1001Q826 935 737 1006L708 1307L712 1427',
  )
  // Dust collects in the verge and softens the edges of the service lanes.
  line(c, service, 25, '#302e245b')
  line(c, service, 18, '#95846680')
  line(c, service, 13, '#948877dc')
  line(c, highway, 140, '#ab906637')
  line(c, highway, 129, '#84745785')
  line(c, highway, 118, '#796e59cf')
  const hillside = new Path2D()
  hillside.rect(0, 0, W, H)
  mottle(hillside, 0.9, 1.7)
  line(c, highway, 104, '#474a47')
  line(c, highway, 93, '#bebba7')
  line(c, highway, 90, '#444845')
  line(c, highway, 54, '#5d605d')
  line(c, highway, 34, '#484a45')
  c.lineCap = 'butt'
  c.setLineDash([14, 12])
  line(c, highway, 52, '#c4c2b4')
  c.setLineDash([])
  c.lineCap = 'round'
  line(c, highway, 49, '#4c514d')
  // Worn tyre grooves, reflectors and breaks in the shoulder.
  for (const offset of [-42, -36, -18, -12, 12, 18, 36, 42]) {
    c.save()
    c.translate(offset, 0)
    line(c, highway, 3, '#25272a46')
    line(c, highway, 1.2, '#1d212323')
    c.restore()
  }
  for (let k = 0; k < 47; k++) {
    const y = k * 26 + 6
    for (const d of [-1, 1]) {
      const x = 574.5 - 0.45 * y + 50 * d
      if (d === 1 && y > 190 && y < 267) continue
      paint(c, circle(x, y, 0.87), '#faedbf')
    }
  }
  line(c, highway, 12, '#b4a988')
  line(c, highway, 9, '#465638')
  // Sandstone pavers and parking bays
  const pavers = canvas(72, 48)
  pavers.fillStyle = '#8a8880'
  pavers.fillRect(0, 0, 72, 48)
  for (let i = 0; i < 8; i++)
    for (let j = -1; j < 8; j++) {
      const u = j * 9 + (i % 2 ? 4.5 : 0),
        v = i * 6
      pavers.fillStyle = pick(['#b4a99d', '#aea699', '#bbb4a8', '#b0a89b', '#c3bcaf'])
      pavers.fillRect(u, v, 8.54, 5.59)
      pavers.fillStyle = '#554c4452'
      pavers.fillRect(u, v + 5.1, 8.48, 0.56)
      pavers.fillRect(u, v, 0.53, 5.26)
      pavers.fillStyle = '#fff8eb5b'
      pavers.fillRect(u + 0.53, v, 7.95, 0.52)
    }
  const tile = c.createPattern(pavers.canvas, 'repeat')!
  tile.setTransform(new DOMMatrix().rotate(-23.6).scale(0.49))
  const forecourt = new Path2D(
    'M606 567L622 442L495 390L551 232L609 263Q709 245 731 333L754 418L857 489L873 558L709 624Z',
  )
  paint(c, forecourt, tile)
  mottle(forecourt, 0.42, 1.3)
  // Larger patches of weathering break up the repeating joints in the stone.
  c.save()
  c.clip(forecourt)
  for (const [x, y, r] of [
    [557, 375, 87],
    [635, 437, 76],
    [718, 345, 41],
    [677, 548, 63],
  ]) {
    radial(c, x, y, r, '#6356443a')
    radial(c, x + r * 0.64, y - r * 0.25, r * 0.61, '#ede0ca3b')
  }
  c.restore()
  const entry = new Path2D(
    'M528 221L553 234Q611 289 659 291Q713 297 714 348L717 421Q651 468 624 560L686 591Q785 628 857 534',
  )
  c.lineCap = 'butt'
  road(entry, 24, '#817e78')
  c.setLineDash([2.45, 0.65])
  line(c, entry, 22.5, '#57504058')
  c.setLineDash([])
  line(c, entry, 20.1, '#8b877f')
  line(c, entry, 18, '#dfd6c231')
  line(c, entry, 16, '#8b8780')
  const merge = new Path2D('M539 190Q533 217 566 228L549 249Q524 234 518 240L515 247Z')
  paint(c, merge, '#747167')
  c.lineCap = 'round'
  line(c, new Path2D('M536 196Q535 215 566 228M517 243Q521 233 550 249'), 1.5, '#faf2d8')
  for (let t = 0; t < 5; t++)
    line(c, edge([570 + t * 3, 237 + t * 2], [560 + t * 3, 252 + t * 2]), 1.6, '#f3e4d3')
  // Guard booth and the two piers of the porte cochère over the drive.
  contact(573, 204, 4.3, 4.2, -2.06)
  contact(544, 257, 1.5, 4.3, -2.06)
  contact(568, 213, 1.5, 4.3, -2.06)
  for (const [x, y] of [
    [636, 480],
    [651, 541],
    [716, 408],
    [700, 330],
    [760, 574],
    [803, 568],
    [857, 560],
  ])
    glow(x, y, 28)
  const bays: XY[] = []
  for (let i = 0; i < 3; i++) {
    const ax = 518 + i * 14,
      ay = 354 + i * 31,
      bx = 646 + i * 14,
      by = ay - 56
    const hedge = edge([ax, ay], [bx, by])
    line(c, hedge, 10, '#56573c')
    line(c, hedge, 7, '#91a052')
    for (let j = 0; j <= 12; j++) {
      const x = ax + j * 10.5,
        y = ay - j * 4.6
      line(c, edge([x + 2, y + 5], [x + 9, y + 21]), 0.78, '#efead4')
      if (rand() < 0.66 && j !== 4 && j !== 12 && j >= (i === 2 ? 3 : i))
        bays.push([x + 10.4, y + 10.2])
    }
  }
  paint(c, new Path2D('M713 625L873 528L953 681L900 846L812 845L787 811L722 719Z'), tile)
  for (const [x, y, r] of [
    [742, 525, 84],
    [850, 676, 87],
  ]) {
    line(c, circle(x, y, r), 3, '#7e705b')
    line(c, circle(x, y, r + 2), 1.25, '#e9d7b8')
    line(c, circle(x, y, r + 11), 1, '#efdcba')
    for (let i = 0; i < 65; i++) {
      const a = (2 * pi * i) / 65
      line(
        c,
        edge(
          [x + r * Math.sin(a), y + r * Math.cos(a)],
          [x + (r + 11) * Math.sin(a), y + (r + 11) * Math.cos(a)],
        ),
        0.78,
        '#d7b894',
      )
    }
  }
  // Main artery, terraces and garden paths
  const loop = new Path2D(
    'M650 575C558 649 564 717 606 788C635 845 578 871 645 925C710 968 845 871 805 792C774 746 749 743 737 666Q722 607 650 575Z',
  )
  const villas = new Path2D(
    'M622 914C581 944 591 1014 551 1064Q532 1098 467 1129Q410 1159 379 1155L388 1181',
  )
  // The lower lane rounds the end cottage. Its far end is a turning circle,
  // separate from the raised cottage terrace and the approach to the spa.
  const lane = new Path2D()
  lane.moveTo(...nodes.lowerLanding)
  lane.lineTo(...nodes.laneFoot)
  lane.quadraticCurveTo(...nodes.laneStart, ...nodes.laneBend)
  lane.quadraticCurveTo(279, 1112, ...nodes.laneTurn)
  lane.bezierCurveTo(357, 1049, 370, 1042, ...nodes.gardenWest)
  lane.bezierCurveTo(484, 1028, 492, 1011, 504, 968)
  lane.quadraticCurveTo(510, 943, 532, 913)
  const turning = circle(532, 913, 20)
  const south = new Path2D(
    'M388 1181C416 1224 360 1326 452 1376Q549 1424 629 1424L694 971Q830 997 901 974L891 847L811 844M620 908L601 970L660 996Q694 979 709 942',
  )
  const poolWalk = new Path2D(
    'M682 977Q680 1043 627 1077C611 1122 650 1175 594 1251Q555 1313 598 1401Q629 1425 602 1423L649 1434',
  )
  // Curb lines are painted beneath all joined central paths.
  const drives = [loop, villas, south, poolWalk, lane]
  // Keep ground-level plants outside the raised walk and away from the
  // footpaths. Do these tests once during construction, in reference pixels.
  const clearance = canvas(1, 1)
  clearance.lineJoin = clearance.lineCap = 'round'
  // Screen against roof edges rather than building centres. In particular,
  // the gatehouse spans both lanes and the service wing tapers to the south.
  const occupied = new Path2D(
    'M529 256L569 194L583 202L543 264Z' + // entry canopy and guard booth
      'M848 735L932 721L874 828L857 828Z' + // banquet service wing
      'M596 1018L614 1021L635 1051L646 1043L643 1022L657 987L640 954L616 955Z' + // pavilion
      'M694 986L748 997L679 1429L625 1418Z' + // pool-facing guest rooms
      'M747 1147L817 1165L800 1266L729 1244Z' + // rear service roofs
      'M684 1305L735 1309L729 1366L773 1370L768 1452L691 1444Z',
  )
  const terraceEdge = new Path2D()
  terraceEdge.moveTo(...cottageTerrace[0])
  for (const [x, y] of cottageTerrace) terraceEdge.lineTo(x, y)
  terraceEdge.closePath()
  occupied.addPath(terraceEdge)
  occupied.addPath(turning)
  for (const [x, y, r] of roomPonds) occupied.addPath(circle(x, y, r + 3))
  const gazebos: XY[] = [
    [475, 1243],
    [557, 1376],
  ]
  for (const [x, y] of gazebos) occupied.addPath(circle(x, y, 11))
  const pathPlan = new Path2D()
  for (const p of [...drives, entry]) pathPlan.addPath(p)
  // Keep the route clear across paving, including the spa landing and the
  // little bends around the water features at both room blocks.
  for (const [start, ...stops] of [
    [
      'end',
      'gardenEntry',
      'gardenWalk',
      'fountain',
      'blockB',
      'fountainTurn',
      'pool',
      'rooms',
      'roomTurn',
      'roomApproach',
      'arch',
      'steps',
      'south',
    ],
    ['terraceSteps', 'terraceFoot', 'roomTurn'],
    ['terraceFoot', 'spa'],
    ['hallTurn', 'hallBend', 'hall', 'east', 'eastTurn'],
  ]) {
    pathPlan.moveTo(...nodes[start])
    for (const key of stops) pathPlan.lineTo(...nodes[key])
  }
  function clearOfWalk(x: number, y: number, radius: number) {
    clearance.lineWidth = 2 * radius
    return (
      !clearance.isPointInPath(occupied, x, y) &&
      !clearance.isPointInStroke(occupied, x, y) &&
      !clearance.isPointInStroke(pathPlan, x, y)
    )
  }
  paint(c, circle(532, 913, 22), '#aea99b')
  paint(c, turning, tile)
  for (const drive of drives) line(c, drive, 28, '#1a231b36')
  for (const drive of drives) line(c, drive, 22, '#1b1c1e8d')
  for (const drive of drives) line(c, drive, 20, '#c4beb2')
  c.lineCap = 'butt'
  c.setLineDash([0.5, 3.35])
  for (const drive of drives) line(c, drive, 20, '#523a2799')
  c.setLineDash([])
  c.lineCap = 'round'
  for (const drive of drives) {
    line(c, drive, 17, '#8a8479')
    line(c, drive, 15, '#eee3d253')
    line(c, drive, 13, tile)
  }
  line(c, edge(nodes.terraceFoot, nodes.spa), 12, tile)
  paint(c, circle(532, 913, 18.5), tile)
  mottle(turning, 0.45, 0.7)
  // Amangiri Bagh occupies the pocket between the boundary and the cottage
  // drive. Keep the centre uninterrupted, including in the night light map.
  const amangiri = new Path2D(
    'M416 1019C416 982 456 922 481 905Q497 894 508 907C514 932 487 990 459 1010Q418 1037 416 1019Z',
  )
  paint(c, amangiri, '#46763f')
  c.save()
  c.clip(amangiri)
  radial(c, 466, 962, 76, '#73a94d')
  for (let x = 398; x < 550; x += 17) line(c, edge([x, 927], [x + 76, 994]), 8.5, '#ecffca0d')
  mottle(amangiri, 0.61, 0.6)
  line(c, amangiri, 15, '#15332326')
  c.restore()
  const lawn = new Path2D(
    'M651 600C596 620 589 689 609 743C665 826 593 891 678 915C729 926 829 835 777 794C743 767 730 748 717 699Q706 613 651 600Z',
  )
  paint(c, lawn, '#507543')
  c.save()
  c.clip(lawn)
  radial(c, 697, 746, 207, '#709447')
  mottle(lawn, 0.85, 1.2)
  // Alternating lawn stripes and subtle variation in the grass sward.
  for (let j = 0; j < 117; j++)
    radial(
      c,
      between(592, 802),
      between(590, 931),
      between(6, 30),
      pick(['#afa65a33', '#2a4a353c', '#79934f20']),
    )
  for (let x = 500; x < 960; x += 27) line(c, edge([x, 560], [x - 120, 945]), 13.5, '#e3edc70e')
  for (let j = 0; j < 9200; j++) {
    c.fillStyle = pick(['#38562f58', '#f6ed7555', '#3648224a'])
    c.fillRect(between(592, 802), between(590, 931), 0.6, between(0.4, 1.4))
  }
  line(c, lawn, 28, '#1226041c')
  line(c, lawn, 12, '#182c0421')
  c.restore()
  const eastLawn = new Path2D(
    'M727 963C730 945 758 941 778 924C802 908 821 873 849 881Q877 892 853 928C836 952 810 958 782 963Q729 979 727 963Z',
  )
  paint(c, eastLawn, '#61894a')
  mottle(eastLawn, 0.86, 0.8)
  line(c, eastLawn, 2, '#aca795')
  const shadows: [number, number, number][] = [
    [744, 528, 119],
    [841, 681, 125],
    [619, 1002, 75],
    [394, 1095, 59],
    [478, 1064, 63],
    [536, 1021, 55],
    [557, 972, 49],
  ]
  for (const [x, y, r] of shadows) {
    shadow(x, y, r)
    shadow(x, y, r * 0.91)
  }
  for (let i = 0; i < 10; i++) shadow(717 - i * 8, 1021 + 41 * i, 59)
  // Guest-wing forecourt and blue mosaic medallion at Santorini Garden.
  line(c, edge([718, 1014], [649, 1403]), 79, tile)
  line(c, edge([729, 1007], [660, 1416]), 65, '#443a2b9e')
  shadow(512, 1331, 22)
  const seating = new Path2D()
  seating.arc(512, 1331, 52, pi / 2 - 0.4, pi / 2 + 1.16)
  line(c, seating, 24, '#18202738')
  line(c, seating, 17, '#19212255')
  group.add(gardenFountain())
  // The grass rises into five curved white tiers with two blue stair aisles.
  const arc = 0.12
  for (let row = 0; row < 5; row++) {
    const r = 46 + row * 2.65
    const h = (row + 1) * 0.25
    for (let section = -6; section <= 6; section++) {
      const a = -0.38 + section * arc
      const dx = Math.sin(a),
        dy = Math.cos(a)
      const x = 512 + dx * r,
        y = 1331 + dy * r
      const width = 2 * (r + 1.36) * m * Math.tan(arc / 2)
      boxes.build(x, y, h / 2, width, h, 2.7 * m, '#eeeade', a)
      if (Math.abs(section) === 3) {
        boxes.build(x - dx * 1.36, y - dy * 1.36, h - 0.11, 1.18, 0.19, 0.04, '#19539a', a)
      } else if (section % 2 === 0) {
        lights.build(
          x - dx * 1.38,
          y - dy * 1.38,
          h - 0.12,
          0.105,
          0.083,
          0.049,
          night ? '#ffda9e' : '#314962',
          a,
        )
      }
    }
  }
  glow(512, 1331, 31, '#e9d7be')

  // Octagonal shelters on the Necklace and Santorini garden slopes.
  const roofs = batches(group, new THREE.ConeGeometry(0.5, 1, 8), solid)
  for (const [x, y] of gazebos) {
    paint(c, circle(x, y, 10.4), tile)
    shadow(x, y, 13)
    roofs.build(x, y, 3.08, 5.7, 1.17, 5.7, '#344e68')
    columns.build(x, y, 3.66, 0.16, 0.44, 0.16, '#b9904c')
    for (let j = 0; j < 8; j++) {
      const a = (j * pi) / 4
      const u = x + 8.5 * Math.sin(a),
        v = y + 8.5 * Math.cos(a)
      columns.build(u, v, 1.31, 0.21, 2.62, 0.21, '#ece3cb')
      boxes.build(u, v, 0.17, 0.32, 0.34, 0.32, '#cbb9a2', a)
      const mid = a + pi / 8
      boxes.build(
        x + 8 * Math.sin(mid),
        y + 8 * Math.cos(mid),
        2.45,
        1.97,
        0.18,
        0.18,
        '#eee7d5',
        mid,
      )
    }
    lights.build(x, y, 2.36, 0.36, 0.18, 0.36, '#ffe3a3')
    glow(x, y, 21, '#ffd081')
  }
  roofs.flush()
  // The play area runs along the inside edge of the lower garden road.
  const sand = new Path2D('M420 1316Q429 1310 438 1311L453 1342Q445 1350 433 1347Z')
  line(c, sand, 2, '#ac966f')
  paint(c, sand, '#cfb389')
  mottle(sand, 0.82, 0.37)
  for (const x of [426, 432]) {
    const yaw = 0.42
    const slide = (d: number, offset: number) =>
      [
        x + (d * Math.sin(yaw) + offset * Math.cos(yaw)) / m,
        1311 + (d * Math.cos(yaw) - offset * Math.sin(yaw)) / m,
      ] as XY
    boxes.build(x, 1311, 1.15, 1, 0.12, 0.85, '#f5e5bd', yaw)
    boxes.build(...slide(1.46, 0), 0.69, 0.85, 0.08, 2.47, '#4886bb', yaw, 0.45)
    for (const side of [-0.43, 0.43]) {
      columns.build(...slide(0, side), 0.85, 0.09, 1.7, 0.09, '#e7dfcc')
      boxes.build(...slide(1.46, side), 0.78, 0.08, 0.19, 2.49, '#376293', yaw, 0.45)
    }
    for (let i = 0; i < 5; i++)
      boxes.build(...slide(-0.5 - 0.21 * i, 0), 0.98 - 0.19 * i, 0.84, 0.14, 0.24, '#bba184', yaw)
  }

  const lamp = (x: number, y: number, h = 1.08) => {
    shadow(x, y, 2.3)
    columns.build(x, y, h / 2, 0.17, h, 0.17, '#392f24')
    lights.build(x, y, h, 0.24, 0.22, 0.24, night ? '#ffe6bb' : '#ead9ba')
    boxes.build(x, y, h + 0.132, 0.32, 0.055, 0.32, '#544533')
    if (night) {
      glow(x, y, 15 * Math.sqrt(h))
      halos.build(x, y, h, 2.35, 2.35, 1, '#ca945d', 0, -pi * 0.5)
      halos.build(x, y, h, 2.2, 1.72, 1, '#ac7948', 0, 0)
    }
  }
  const inner: XY[] = [
    [650, 595],
    [620, 614],
    [593, 657],
    [596, 725],
    [625, 800],
    [625, 868],
    [646, 903],
    [693, 920],
    [736, 907],
    [786, 863],
    [801, 815],
    [779, 783],
    [742, 749],
    [724, 705],
    [709, 646],
    [681, 608],
    [648, 595],
  ]
  const west: XY[] = [
    [377, 1187],
    [398, 1309],
    [422, 1362],
    [556, 1419],
  ]
  const east: XY[] = [
    [734, 952],
    [776, 927],
    [816, 891],
    [846, 881],
    [861, 902],
    [840, 941],
    [810, 958],
    [764, 966],
  ]
  const approach: XY[] = [
    [579, 204],
    [605, 250],
    [674, 262],
    [735, 298],
    [740, 386],
    [792, 429],
    [873, 466],
    [925, 561],
    [951, 651],
    [929, 747],
    [909, 967],
  ]
  const perimeter: XY[] = [
    [544, 258],
    [492, 387],
    [612, 442],
    [566, 622],
    [532, 874],
    [433, 920],
    [267, 1080],
    [277, 1131],
    [365, 1179],
    [383, 1323],
    [418, 1380],
    [570, 1435],
    [690, 1445],
  ]
  // Offset the planting strip inwards along each wall. Trunks and lamps
  // planted on the wall's centre line would be encased in the masonry.
  function plantedEdge(path: XY[], offset: number): XY[] {
    return path.map(([x, y], i) => {
      const [x0, y0] = path[Math.max(i - 1, 0)]
      const [x1, y1] = path[Math.min(i + 1, path.length - 1)]
      const f = offset / Math.hypot(x1 - x0, y1 - y0)
      return [x + (y1 - y0) * f, y - (x1 - x0) * f]
    })
  }
  const borders = [inner, west, east, plantedEdge(approach, -4.8), plantedEdge(perimeter, 4.8)]
  for (const path of borders) {
    along(path, 33, (x, y) => {
      if (clearOfWalk(x, y, 6)) lamp(x, y)
    })
    along(path, 18, (x, y, angle) => {
      if (!clearOfWalk(x, y, 8)) return
      boxes.build(x, y, 0.25, 1.1, 0.5, 5, '#475724', angle)
      contact(x, y, 1.2, 4.5, angle)
      shadow(x, y, 7)
    })
  }
  for (const path of [perimeter, approach]) {
    // Each span ends exactly on a bend. A fixed stride overshot the lodge
    // drive at one end and left gaps where the boundary changed direction.
    for (let i = 1; i < path.length; i++) {
      const [x, y] = path[i - 1],
        [u, v] = path[i]
      const length = Math.hypot(u - x, v - y) * m
      const wall = edge([x, y], [u, v])
      line(c, wall, 7, '#19211d35')
      line(c, wall, 4, '#18201d68')
      const n = Math.ceil(length / 3.65),
        angle = Math.atan2(u - x, v - y)
      for (let j = 0; j < n; j++) {
        const a = x + (u - x) * ((j + 0.5) / n),
          b = y + (v - y) * ((j + 0.5) / n)
        boxes.build(a, b, 0.65, 0.54, 1.3, length / n + 0.1, '#a49781', angle)
        boxes.build(a, b, 1.36, 0.72, 0.15, length / n + 0.13, '#d4cdbb', angle)
      }
    }
  }
  for (let i = 0; i < 14; i++) {
    const y = i * 85 + 75,
      x = 574.5 - y * 0.45
    // Continue the footing below both surfaces at the feathered road edge.
    columns.build(x, y, 3.35, 0.18, 7.3, 0.18, '#67615a')
    boxes.build(x, y, 7, 7.2, 0.13, 0.13, '#675d50', -0.423)
    for (const d of [-1, 1]) {
      lights.build(
        x + d * 11.8,
        y + d * 5.32,
        6.9,
        0.9,
        0.15,
        0.44,
        night ? '#fff5ce' : '#dacbaa',
        -0.423,
      )
      glow(x + d * 18, y + d * 8, 38, '#c9b69d', -0.423, 0.68)
    }
  }

  // Tile poolside, its irregular reef pattern and lightly refracting surface.
  const deck = new Path2D(
    'M479 1142Q537 1113 575 1084L608 1078Q624 1102 632 1153Q632 1200 608 1237Q563 1260 538 1233Q531 1224 536 1194Q534 1168 514 1177L492 1192Z',
  )
  // The pool apron is laid in broad terracotta slabs with contrasting
  // limestone joints. The narrower guest-wing walk keeps the resort pavers.
  const apron = canvas(96, 96)
  apron.fillStyle = '#d4c9b9'
  apron.fillRect(0, 0, 96, 96)
  const earthen = ['#b39680', '#b89b83', '#ae907b', '#a88976', '#b79a7f']
  for (let row = 0; row < 6; row++)
    for (let col = 0; col < 4; col++) {
      const x = col * 24,
        y = row * 16
      apron.fillStyle = earthen[(col * 3 + row * row + Math.floor(row / 3)) % earthen.length]
      apron.fillRect(x, y, 22.8, 14.9)
      apron.fillStyle = '#4d342856'
      apron.fillRect(x, y, 22.8, 0.72)
      apron.fillRect(x, y, 0.53, 14.9)
    }
  // Resolve the slender joints on a local tile instead of oversampling the
  // entire site. The CPU generates this once for either rendering backend.
  const side = 184,
    density = scale === 1 ? 3 : 4
  const paving = canvas(side * density, side * density)
  paving.scale(density, density)
  paving.translate(-468, -1072)
  const poolTile = paving.createPattern(apron.canvas, 'repeat')!
  poolTile.setTransform(new DOMMatrix().rotate(10).scale(0.235))
  // Connect the stair landing at the retaining wall to the foot of the
  // guest tower. This extends beneath the apron and meets the lobby steps.
  const guestWalk = new Path2D(
    'M566 1088L596 1009L674 978L707 989L653 1315L618 1324Q590 1308 582 1260Q631 1180 601 1108Z',
  )
  paint(c, guestWalk, tile)
  mottle(guestWalk, 0.43, 0.8)
  // Leave breaks for the short paved paths from the garden walk to the rooms.
  const wingLawns = new Path2D(
    'M662 1061Q677 1043 683 1022L676 1069Z M649 1073L659 1065L673 1076L670 1091Z ' +
      'M641 1110L666 1116L659 1151Q638 1145 641 1110Z M637 1143L658 1157L653 1188Z ' +
      'M633 1180L652 1196L640 1268L598 1263Q631 1215 633 1180Z',
  )
  line(c, wingLawns, 1.4, '#c9c6b1')
  paint(c, wingLawns, '#587941')
  mottle(wingLawns, 0.68, 0.42)
  // Two small circular water bodies flank the guest walk, each with
  // curved steps and a low limestone lip around the blue tiles.
  const blue = canvas(192, 192)
  blue.fillStyle = '#124365'
  blue.fillRect(0, 0, 192, 192)
  radial(blue, 93, 92, 93, '#4bb8c8')
  radial(blue, 129, 68, 51, '#9edcd981')
  mottle(circle(96, 96, 96), 0.7, 0.35, blue)
  for (let i = 0; i < 24; i++) {
    const ripple = new Path2D()
    ripple.arc(96, 96, 13 + i * 3.2, i * 2, i * 2 + 1.4)
    line(blue, ripple, 1, '#a8f4fc47')
  }
  const ponds = batches(
    group,
    new THREE.CylinderGeometry(1, 1, 1, 40),
    new THREE.MeshLambertMaterial({
      map: texture(blue),
      emissive: night ? '#146093' : 0,
    }),
  )
  for (const [x, y, r] of roomPonds) {
    paint(c, circle(x, y, r + 9), tile)
    line(c, edge([x, y], [x + 34, y + 5]), 13, tile)
    mottle(circle(x, y, r + 9), 0.46, 0.65)
    shadow(x, y, r + 12)
    ponds.build(x, y, 0.22, r * m, 0.44, r * m, '#ffffff')
    const step = (2 * pi) / 40
    for (let j = 0; j < 40; j++) {
      const a = j * step
      const rail = r + 0.6
      const u = x + Math.sin(a) * rail,
        v = y + Math.cos(a) * rail
      columns.build(u, v, 0.88, 0.045, 0.66, 0.045, '#203f6f')
      for (const h of [0.68, 1.21])
        boxes.build(u, v, h, 2 * rail * m * Math.tan(step / 2), 0.046, 0.055, '#234774', a)
      for (let tier = 0; tier < 3; tier++) {
        const d = r * m + 0.16 + tier * 0.32
        const h = 0.56 - 0.18 * tier
        const color = tier === 0 ? '#ebe1cb' : tier === 1 ? '#b6a795' : '#d4c9b5'
        boxes.build(
          x + (Math.sin(a) * d) / m,
          y + (Math.cos(a) * d) / m,
          h / 2,
          (d + 0.16) * Math.tan(step / 2) * 2,
          h,
          0.33,
          color,
          a,
        )
      }
    }
    glow(x, y, r + 17, '#82d7ef')
  }
  ponds.flush()
  line(paving, deck, 1.4, '#cec5b3')
  paint(paving, deck, poolTile)
  mottle(deck, 0.49, 0.32, paving)
  mottle(deck, 0.36, 1.2, paving)
  // The west end wraps around the raised circular lawn. Keep the coping,
  // water and in-pool lights on the same clockwise curve.
  const outline: XY[] = [
    [490, 1146],
    [507, 1139],
    [537, 1129],
    [559, 1131],
    [581, 1143],
    [592, 1164],
    [595, 1192],
    [588, 1215],
    [572, 1230],
    [553, 1230],
    [543, 1221],
    [541, 1204],
    [543, 1190],
    [535, 1175],
    [519, 1167],
    [496, 1182],
    [500, 1161],
  ]
  const spline = new THREE.CatmullRomCurve3(
    outline.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    true,
  )
  const ring = spline.getSpacedPoints(140).slice(0, -1)
  const edgePath = new Path2D()
  ring.forEach((p) => edgePath.lineTo(p.x, p.y))
  edgePath.closePath()
  line(paving, edgePath, 9, '#ded4be')
  line(paving, edgePath, 7.6, '#685749')
  line(paving, edgePath, 4.5, '#eee4ce')
  paint(paving, edgePath, '#0f797b')
  paving.clip(deck)
  // Soft daylight occlusion follows each foundation, including the retaining
  // wall that spans grass, paving and the higher-resolution pool deck.
  function footing(path: Path2D, width = 0, ctx = c) {
    line(ctx, path, width + 21, '#111c2620')
    line(ctx, path, width + 13, '#111c2622')
    line(ctx, path, width + 7, '#10182038')
    line(ctx, path, width + 3, '#0c121950')
  }
  footing(terraceEdge)
  footing(terraceEdge, 0, paving)
  footing(circle(745, 529, 15 / m))
  footing(circle(839, 678, 21.13 / m))
  c.lineCap = 'butt'
  footing(new Path2D('M724 993L688 1205L655 1421'), 12.1 / m)
  c.lineCap = 'round'
  // Tangential stone coping with a small mortared joint between the slabs.
  // Shift the stones outward so only the bevel is above the water.
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      dx = q.x - p.x,
      dy = q.y - p.y
    const len = Math.hypot(dx, dy),
      a = Math.atan2(dx, dy)
    const x = (p.x + q.x) / 2 + (0.72 * dy) / len,
      y = (p.y + q.y) / 2 - (0.72 * dx) / len
    const overflow = i >= 72 && i < 97
    boxes.build(
      x,
      y,
      overflow ? 0.049 : 0.081,
      0.47,
      overflow ? 0.099 : 0.162,
      len * m - 0.019,
      pick(['#7f6e66', '#726055', '#756759', '#766359']),
      a,
    )
    if (!overflow && i % 9 === 0) {
      const u = x - (0.98 * dy) / len,
        v = y + (0.98 * dx) / len
      lights.build(u, v, 0.126, 0.068, 0.041, 0.36, night ? '#c6f2f7' : '#93b6bc', a)
      if (night) halos.build(u, v, 0.17, 2.7, 2.7, 1, '#63b9d2', 0, -pi * 0.5)
    }
  })
  // Two crescent-shaped tiled sills separate the shallows from the main
  // basin. Terminate both on the sampled coping so no joint hangs over land.
  for (const [start, end, x1, y1, x2, y2] of [
    [118, 15, 533, 1157, 528, 1142],
    [101, 46, 551, 1167, 578, 1151],
  ]) {
    const sill = new THREE.CubicBezierCurve3(
      ring[start],
      new THREE.Vector3(x1, y1, 0),
      new THREE.Vector3(x2, y2, 0),
      ring[end],
    ).getPoints(24)
    for (let i = 1; i < sill.length; i++) {
      const p = sill[i - 1],
        q = sill[i],
        width = p.distanceTo(q) * m
      const x = (p.x + q.x) / 2,
        y = (p.y + q.y) / 2
      const a = Math.atan2(q.x - p.x, q.y - p.y)
      boxes.build(x, y, 0.064, 0.36, 0.12, width + 0.022, '#0a6980', a)
      boxes.build(x, y, 0.131, 0.19, 0.021, width - 0.004, '#40b0c2', a)
    }
  }
  // Paired stainless handrails emerge from the water, curve back to the
  // paving and meet the same local tangent as the coping.
  const handrail = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.32),
    new THREE.Vector3(0, 0.69, -0.32),
    new THREE.Vector3(0, 0.95, -0.18),
    new THREE.Vector3(0, 1.01, 0.06),
    new THREE.Vector3(0, 0.84, 0.29),
    new THREE.Vector3(0, 0, 0.37),
  ])
  const rails = batches(group, new THREE.TubeGeometry(handrail, 15, 0.027, 6), solid)
  for (const i of [10, 40, 63]) {
    const p = ring[i],
      q = ring[i + 1],
      a = Math.atan2(q.y - p.y, p.x - q.x)
    for (const sign of [-1, 1]) {
      const dx = (Math.cos(a) * sign * 0.29) / m,
        dy = (Math.sin(a) * sign * 0.29) / m
      rails.build(p.x + dx, p.y - dy, 0, 1, 1, 1, '#d3d9dc', a)
    }
  }
  rails.flush()
  const waterGeometry = new THREE.ShapeGeometry(
    new THREE.Shape(ring.map((p) => new THREE.Vector2(X(p.x), -Z(p.y)))),
  )
  const bed = poolFloor(waterGeometry, ring, edgePath, night)
  const waves = gpuWater?.(bed)
  const clock = waves?.clock ?? { value: 0 }
  const water = new THREE.Mesh(
    waterGeometry,
    waves?.material ??
      new THREE.ShaderMaterial({
        uniforms: { clk: clock, night: { value: night ? 1 : 0 }, basin: { value: bed } },
        vertexShader: `
      varying vec3 pos;
      varying vec2 bedUV;
      void main(){
        bedUV=uv;
        vec4 world=modelMatrix*vec4(position,1.);
        pos=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
        fragmentShader: `
      varying vec3 pos;
      varying vec2 bedUV;
      uniform sampler2D basin;
      uniform float clk,night;
      float wave(vec2 p){
        float a=sin(p.x*5.1 + p.y*3.7 + clk*1.9);
        float b=sin(p.x*3.4 - p.y*4.3 + clk*1.2 + a*.46);
        return sin(p.y*8.1 - clk*2.0 + b*.9)+a+b;
      }
      void main(){
        vec2 uv=pos.xz;
        float x=wave(uv*.86+.41*vec2(sin(uv.y*.6),cos(uv.x*.9)));
        float y=wave(uv.yx*1.33+vec2(cos(uv.x*.6),sin(uv.y*.7)));
        vec3 n=normalize(vec3(x*.031,1.,y*.026));
        vec3 eye=normalize(cameraPosition-pos);
        vec3 ray=reflect(-eye,n);
        float spec=pow(max(dot(ray,normalize(vec3(-300.,210.,82.))),0.),280.);
        float fres=pow(1.-clamp(dot(eye,n),0.,1.),3.4);
        float caustic=pow(max(1.-abs(sin(uv.x*6.8+x*.78)+sin(uv.y*8.7+y*.94)),0.),9.);
        vec3 color=texture2D(basin,bedUV+n.xz*.038).rgb*(1.+caustic*.31+x*.038);
        // Glancing rays pick up the sky and fragmented reflections of the
        // lit guest balconies lining the east side of the swimming pool.
        vec3 reflectColor=mix(vec3(.39,.61,.77),vec3(.032,.061,.12),night);
        float wall=(10.-uv.x)/max(ray.x,.001);
        vec2 h=vec2(uv.y+ray.z*wall,ray.y*wall);
        if(h.y>0. && h.y<15. && h.x>40. && h.x<162.){
          vec2 cell=fract(h/vec2(4.75,3.75));
          float lamp=smoothstep(.24,.33,cell.x)*(1.-smoothstep(.61,.68,cell.x))
            *smoothstep(.11,.21,cell.y)*(1.-smoothstep(.69,.77,cell.y));
          reflectColor=mix(vec3(.19,.24,.29),vec3(1.6,.79,.24),lamp*(.12+.88*night));
        }
        color=mix(color,reflectColor,.018+.69*fres);
        gl_FragColor=vec4(color+spec*vec3(1.8,1.67,1.51)*(1.-.94*night),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
      }),
  )
  water.rotation.x = -pi / 2
  water.position.y = 0.095
  group.add(water)
  const fabric = canvas(240, 96)
  for (let i = 0; i < 10; i++) {
    fabric.fillStyle = i % 2 ? '#eadfca' : '#fff8e5'
    fabric.fillRect(i * 24, 0, 24, 96)
    fabric.fillStyle = '#6b514045'
    fabric.fillRect(i * 24, 0, 2, 96)
    fabric.fillStyle = '#c7ab85'
    fabric.fillRect(i * 24, 89, 24, 3)
  }
  const umbrellas = batches(
    group,
    new THREE.ConeGeometry(0.5, 1, 10, 1, true),
    new THREE.MeshLambertMaterial({ map: texture(fabric), side: THREE.DoubleSide }),
  )
  const lounges: XY[] = [
    [560, 1118],
    [579, 1127],
    [594, 1140],
    [603, 1158],
    [607, 1178],
    [606, 1197],
    [599, 1218],
  ]
  for (const [x, y] of lounges) occupied.addPath(circle(x, y, 6))
  lounges.forEach(([x, y], i) => {
    const a = Math.atan2(549 - x, 1179 - y)
    // Cobalt cabanas alternate with paired powder-blue loungers and
    // canvas parasols, all facing the centre of the pool.
    if (i % 2) {
      contact(x, y, 2.7, 2.21, a, paving)
      boxes.build(x, y, 0.19, 2.6, 0.38, 2.06, '#826542', a)
      boxes.build(x, y, 0.47, 2.55, 0.18, 2.03, '#a4ceeb', a)
      boxes.build(x, y, 2.21, 2.74, 0.14, 2.2, '#3269a4', a)
      for (const side of [-1, 1]) {
        for (const end of [-1, 1]) {
          const u = x + (1.22 * side * Math.cos(a) + 0.94 * end * Math.sin(a)) / m
          const v = y + (0.94 * end * Math.cos(a) - 1.22 * side * Math.sin(a)) / m
          boxes.build(u, v, 1.18, 0.083, 2.1, 0.09, '#edead8', a)
          boxes.build(u, v, 1.68, 0.21, 1.03, 0.34, '#3975b4', a, 0.19 * end)
          boxes.build(u, v, 0.86, 0.2, 0.67, 0.29, '#2f6399', a, -0.25 * end)
        }
      }
      glow(x, y, 12, '#8ba5dc')
      return
    }
    columns.build(x, y, 1.3, 0.091, 2.6, 0.091, '#816649')
    umbrellas.build(x, y, 2.31, 3.27, 0.57, 3.27, '#fff5e7', a)
    radial(paving, x, y, 9, '#172017be')
    for (const k of [-1, 1]) {
      const u = x + Math.cos(a) * 3.5 * k,
        v = y - Math.sin(a) * 3.5 * k
      contact(u, v, 0.9, 2.23, a, paving)
      boxes.build(u, v, 0.27, 0.84, 0.32, 2.16, '#493928', a)
      boxes.build(u, v, 0.49, 0.71, 0.12, 1.94, '#9ac6e8', a)
      boxes.build(
        u + Math.sin(a) * 2.34,
        v + Math.cos(a) * 2.34,
        0.577,
        0.73,
        0.04,
        0.48,
        '#29819b',
        a,
      )
      boxes.build(
        u + Math.sin(a) * 2.92,
        v + Math.cos(a) * 2.92,
        0.601,
        0.728,
        0.014,
        0.04,
        '#f8eee1',
        a,
      )
      boxes.build(
        u - 2.43 * Math.sin(a),
        v - 2.43 * Math.cos(a),
        0.67,
        0.72,
        0.15,
        0.79,
        '#a5d0ef',
        a,
        0.5,
      )
    }
    if (night) radial(paving, x, y, 15, '#93c9d965')
  })
  umbrellas.flush()
  const finish = texture(paving)
  const apronMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(side * m, side * m),
    new THREE.MeshLambertMaterial({
      map: finish,
      alphaTest: 0.48,
      emissiveMap: night ? finish : null,
      emissive: night ? '#ffe0be' : 0,
      emissiveIntensity: 0.24,
    }),
  )
  apronMesh.rotation.x = -pi / 2
  apronMesh.position.set(X(468 + side / 2), 0.019, Z(1072 + side / 2))
  apronMesh.receiveShadow = true
  group.add(apronMesh)

  // Trees use interlocking leaf clusters at different inclinations, so the
  // silhouette holds up at low and high camera elevations without billboarding.
  const leaves = canvas(256, 256)
  for (let i = 0; i < 190; i++) {
    const a = rand() * pi * 2,
      r = Math.sqrt(rand()) * 101
    const x = 128 + Math.cos(a) * r,
      y = 128 + Math.sin(a) * r
    const v = between(75, 185) - 0.35 * (y - 128)
    const radius = between(9, 26)
    const color = (val: number) => 'rgb(' + val + ',' + val + ',' + val + ')'
    paint(leaves, circle(x, y, radius * 0.61), color(v))
    for (let j = 0; j < 55; j++) {
      const l = rand() * pi * 2
      const rr = radius * Math.sqrt(rand()),
        xx = x + Math.cos(l) * rr,
        yy = y + Math.sin(l) * rr
      leaves.fillStyle = color(v + between(-40, 55) - (yy - y) * 1.5)
      leaves.fillRect(xx, yy, between(1, 6), between(1, 5))
    }
  }
  const foliage = new THREE.MeshLambertMaterial({
    map: canopy,
    alphaTest: 0.38,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
  })
  const crowns = batches(group, canopyGeometry(), foliage)
  // Bougainvillea keeps its green foliage beneath the clusters of bracts.
  const flowers = canvas(256, 256)
  flowers.drawImage(leaves.canvas, 0, 0)
  flowers.globalCompositeOperation = 'source-atop'
  flowers.fillStyle = '#39563cbf'
  flowers.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 66; i++) {
    const x = rand() * 256,
      y = rand() * 256
    for (let j = 0; j < 23; j++) {
      const u = x + between(-17, 17),
        v = y + between(-13, 13)
      paint(
        flowers,
        circle(u, v, between(2.2, 6)),
        pick(['#bf6378', '#813944', '#d39391', '#aa536f']),
      )
      flowers.fillStyle = '#fdddb3'
      flowers.fillRect(u, v, 1.5, 1.7)
    }
  }
  const flowering = batches(
    group,
    new THREE.PlaneGeometry(),
    new THREE.MeshLambertMaterial({
      map: texture(flowers),
      alphaTest: 0.38,
      side: THREE.DoubleSide,
    }),
  )
  const green = ['#a3bec7', '#c7ccb8', '#aecdb8', '#87acbf', '#b7c9b6', '#d3d0c4']
  const bracts = ['#f7d6c9', '#eddde5', '#eee7da', '#e5c9bc']
  function bush(x: number, y: number, d: number, h: number, shade: string) {
    const a = rand() * pi
    if (bracts.includes(shade)) {
      for (let i = 0; i < 3; i++)
        flowering.build(x, y, h, d, d, 1, shade, a + (i * 2 * pi) / 3, -0.61)
      flowering.build(x, y, h + 0.19 * d, d, d, 1, shade, a, -pi * 0.5)
    } else {
      crowns.build(x, y, h, d, d * 0.97, d * 0.89, shade, a * 2, 0.19 * Math.cos(4 * a))
    }
    shadow(x, y, Math.max(3, d * 2.77))
  }
  function tree(x: number, y: number, h: number) {
    const d = h * between(0.71, 1.12)
    shadow(x, y, h * 0.77)
    columns.build(x, y, h * 0.33, h * 0.055, h * 0.66, h * 0.055, '#594129')
    const hue = pick(green)
    bush(x, y, d, h * 0.68, hue)
    bush(x + d * 0.68, y + d * 0.74, d * 0.62, h * 0.63, hue)
    bush(x - d * 0.78, y - d * 0.8, d * 0.54, h * 0.58, hue)
  }
  // Distinctive date palms: fine pinnate leaflets along a curved midrib.
  const bark = canvas(64, 256)
  const barkColor = bark.createLinearGradient(0, 0, 0, 256)
  barkColor.addColorStop(0, '#645230')
  barkColor.addColorStop(0.23, '#b3956d')
  barkColor.addColorStop(0.87, '#997753')
  barkColor.addColorStop(1, '#48301f')
  bark.fillStyle = barkColor
  bark.fillRect(0, 0, 64, 256)
  for (let j = 0; j < 256; j += 6) {
    const scar = new Path2D()
    scar.moveTo(0, j)
    for (let k = 0; k < 64; k += 4) scar.lineTo(k, j + between(-1, 1))
    scar.lineTo(64, j)
    line(bark, scar, 2, '#36200db0')
    bark.save()
    bark.translate(0, 1.5)
    line(bark, scar, 1.4, '#deb480a9')
    bark.restore()
  }
  // Reuse the bark texture for raking amber light. The highlights follow
  // each trunk's silhouette and retain the shadows between its growth rings.
  const barkMap = texture(bark)
  const trunks = batches(
    group,
    new THREE.CylinderGeometry(0.35, 0.5, 1, 9, 1, true),
    new THREE.MeshLambertMaterial({
      map: barkMap,
      emissiveMap: night ? barkMap : null,
      emissive: night ? 0xffc186 : 0,
      emissiveIntensity: 0.48,
    }),
  )
  const frond = canvas(96, 256)
  line(frond, edge([48, 0], [48, 256]), 3, '#c3c999')
  for (let j = 0; j < 110; j++) {
    const t = j / 110,
      w = Math.sin(pi * t) ** 0.72 * 43
    for (const sign of [1, -1]) {
      const v = between(142, 240)
      line(
        frond,
        edge([48, t * 251], [48 + sign * w * between(0.6, 1), t * 251 - w * between(0.27, 0.7)]),
        between(1.45, 3.15),
        'rgb(' + v + ',' + v + ',' + v + ')',
      )
    }
  }
  const leafShape = new THREE.PlaneGeometry(1, 1, 1, 5)
  const pos = leafShape.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) + 0.5
    pos.setXYZ(i, pos.getX(i), Math.sin(t * 2.64) * 0.94 - t * t * 0.83, t)
  }
  leafShape.computeVertexNormals()
  const palms = batches(
    group,
    leafShape,
    new THREE.MeshLambertMaterial({ map: texture(frond), alphaTest: 0.18, side: THREE.DoubleSide }),
  )
  function palm(x: number, y: number, h: number) {
    // Include the full frond sweep, not just the narrow trunk at ground level.
    clearance.lineWidth = 30
    if (clearance.isPointInPath(occupied, x, y) || clearance.isPointInStroke(occupied, x, y)) return
    trunks.build(x, y, h * 0.5, 0.45, h, 0.45, '#fff8e3')
    columns.build(x, y, h - 0.37, 0.69, 1.02, 0.69, '#656438')
    shadow(x, y, 2.65)
    shadow(x, y, 11)
    const a = rand() * pi
    for (let i = 0; i < 15; i++) {
      const size = i > 9 ? between(1.1, 2.2) : between(2.5, 3.6)
      palms.build(
        x,
        y,
        h - 0.21,
        between(0.88, 1.46),
        between(1.22, 1.8),
        size,
        i > 9
          ? pick(['#a7c36a', '#9ab868', '#b0c67c'])
          : pick(['#6c8953', '#547344', '#759451', '#5f8053']),
        a + i * 2.4,
        i > 9 ? between(-0.87, -0.54) : between(0.025, 0.35),
      )
    }
    if (night) {
      const offset = 1.65
      const u = x + Math.sin(a) * offset,
        v = y + Math.cos(a) * offset
      glow(u, v, 12, '#e8b578', a, 0.76)
      halos.build(u, v, 0.16, 1.5, 1.5, 1, '#b7814c', 0, -pi * 0.5)
    }
  }
  for (const path of borders) {
    along(path, 24, (x, y, a, i) => {
      if (!clearOfWalk(x, y, 8)) return
      if (path === inner && x > 718 && y > 657 && y < 750) return
      if (i % 3 === 0) palm(x, y, between(4.5, 7.4))
      else tree(x, y, between(2.6, 4.8))
    })
    along(path, 8, (x, y) => {
      if (!clearOfWalk(x, y, 7)) return
      bush(
        x,
        y,
        between(1.55, 2.45),
        0.78,
        rand() < 0.28 ? pick([bracts[0], bracts[1], '#c6b57d']) : pick(green),
      )
    })
  }
  for (const [x, y] of [
    [475, 1209],
    [500, 1207],
    [598, 1240],
    [630, 1204],
    [618, 1112],
    [580, 1256],
    [564, 1291],
    [621, 1289],
    [390, 1188],
    [439, 1207],
    [630, 587],
    [715, 612],
    [774, 761],
    [728, 944],
    [666, 1000],
    [563, 263],
    [680, 280],
    [723, 350],
    [638, 428],
    [718, 1411],
    [654, 1065],
  ])
    if (clearOfWalk(x, y, 6)) palm(x, y, between(4.8, 7.2))
  // Parking rows, bougainvillea beds and date palms around the banquet forecourt.
  for (let i = 0; i < 3; i++) {
    const ax = 518 + i * 14,
      ay = 354 + i * 31
    for (let j = 0; j < 31; j++) {
      const x = ax + j * 4.17,
        y = ay - j * 1.82
      bush(x, y, 1.85, 0.6, j % 6 === 0 ? bracts[0] : pick(green))
      if (j === 2 || j === 28) palm(x, y, 5.1)
    }
  }
  const beds: XY[][] = [
    [
      [655, 530],
      [654, 514],
      [663, 486],
    ],
    [
      [678, 582],
      [656, 566],
      [651, 549],
    ],
    [
      [754, 592],
      [773, 590],
      [800, 580],
    ],
    [
      [831, 559],
      [841, 537],
      [842, 530],
    ],
    [
      [782, 444],
      [749, 437],
      [731, 432],
    ],
    [
      [687, 422],
      [663, 433],
      [645, 448],
      [630, 471],
    ],
    [
      [763, 626],
      [751, 641],
    ],
    [
      [809, 769],
      [833, 778],
      [837, 803],
    ],
    [
      [944, 640],
      [939, 608],
      [899, 588],
    ],
    [
      [644, 934],
      [662, 953],
      [673, 980],
    ],
    [
      [438, 1180],
      [450, 1197],
      [479, 1202],
      [504, 1198],
      [517, 1217],
      [529, 1234],
    ],
    [
      [377, 1031],
      [393, 1026],
      [410, 1022],
    ],
    [
      [442, 1248],
      [454, 1280],
      [478, 1291],
      [510, 1289],
    ],
    [
      [619, 1128],
      [613, 1154],
      [614, 1194],
      [606, 1214],
      [605, 1264],
      [599, 1306],
      [617, 1378],
    ],
    [
      [565, 292],
      [580, 302],
      [602, 304],
    ],
  ]
  for (const [index, bed] of beds.entries()) {
    along(bed, 6, (x, y, a, i) => {
      if (!clearOfWalk(x, y, 7.8)) return
      contact(x, y, 2.2, 1.75, a)
      boxes.build(x, y, 0.19, 2.12, 0.38, 1.62, '#d9c4a0', a)
      boxes.build(x, y, 0.386, 1.89, 0.052, 1.59, '#503422', a)
      bush(x, y, 2.38, 0.96, i % 4 < 2 ? pick([bracts[2], bracts[3], '#c4ad77']) : pick(green))
      if (i % 7 === 0) lamp(x, y, 1.16)
      if (i % 6 === 1 && index !== 10 && index !== 12 && index !== 13)
        palm(x, y, between(3.8, 5.65))
      if (night && i % 3 === 0) glow(x, y, 16, '#cf9d68', a + pi / 2, 0.62)
    })
  }
  for (const [x, y] of [
    [646, 435],
    [623, 488],
    [613, 539],
    [772, 580],
    [924, 703],
    [828, 791],
    [805, 743],
    [887, 754],
    [837, 791],
    [773, 772],
    [439, 1170],
    [488, 1196],
    [528, 1241],
    [542, 1252],
    [634, 1110],
    [621, 1169],
    [604, 1242],
  ]) {
    if (!clearOfWalk(x, y, 7)) continue
    lamp(x, y, 1.55)
    bush(x, y, 2.7, 0.73, '#a4b889')
  }
  // A denser line on the hillside and spaced, smaller trees by the drive.
  // The path to the lawn stays open from the southern bend.
  const grove: XY[] = [
    [409, 1011],
    [413, 993],
    [424, 976],
    [435, 954],
    [449, 934],
    [462, 919],
    [476, 906],
    [491, 897],
    [505, 897],
  ]
  const verge: XY[] = [
    [504, 918],
    [498, 936],
    [492, 952],
    [485, 970],
    [478, 986],
    [465, 1000],
    [447, 1013],
  ]
  for (const [x, y] of grove) tree(x, y, between(4.1, 5.6))
  for (const [i, [x, y]] of verge.entries()) {
    tree(x, y, between(3.2, 4.3))
    if (i % 2 === 0) lamp(x - 3, y + 4, 0.76)
  }
  // Steeper tree-covered margins of the site.
  for (const [x, y, w, h, n] of [
    [473, 1248, 51, 47, 21],
    [471, 869, 85, 144, 96],
    [394, 984, 89, 47, 27],
    [453, 659, 68, 86, 31],
    [837, 239, 78, 148, 51],
    [1004, 680, 42, 236, 74],
    [841, 1283, 97, 204, 93],
    [315, 1360, 56, 116, 28],
    [613, 1534, 155, 60, 55],
    [252, 413, 49, 110, 18],
  ]) {
    for (let i = 0; i < n; i++) {
      const a = rand() * pi * 2,
        r = Math.sqrt(rand()),
        u = x + w * r * Math.cos(a),
        v = y + h * r * Math.sin(a)
      if (Math.abs(u - (574 - v * 0.45)) > 73) {
        // Keep the full tree crown clear of the cottage enclosure and its
        // rear gates. At the south end, hold trees off the service roofs.
        if (!clearOfWalk(u, v, u < 600 && v > 900 ? 22 : 14)) continue
        clearance.lineWidth = 36
        if (clearance.isPointInPath(amangiri, u, v) || clearance.isPointInStroke(amangiri, u, v))
          continue
        if (x === 473) bush(u, v, between(2.3, 4.7), 1.1, pick(green))
        else tree(u, v, between(3.6, 10.2))
      }
    }
  }
  for (let i = 0; i < 105; i++) {
    const y = between(255, 1200)
    bush(574 - 0.45 * y, y, between(1.8, 2.5), 0.9, pick(green))
  }
  crowns.flush()
  flowering.flush()
  palms.flush()
  trunks.flush()
  for (const [x, y, r] of [
    [733, 526, 116],
    [854, 684, 107],
    [581, 1045, 85],
    [532, 1098, 56],
    [417, 1132, 58],
  ]) {
    if (night) radial(emission, x, y, r, '#efbb8543')
  }
  // Pools of light project out from the guest balconies onto the footpath.
  for (let i = 0; i < 13; i++) glow(668 - i * 5.4, 1010 + i * 32, 32, '#ecc194', -0.17, 0.79)
  for (let i = 0; i < 18; i++)
    glow(741 + 85 * Math.cos((i * pi) / 9), 529 + 85 * Math.sin((i * pi) / 9), 22)

  for (const [x, y] of bays) contact(x, y, 1.88, 4.5, 0.412)
  // Vary individual texels as well as the large colour patches. Anisotropic
  // mip filtering keeps the stonework quiet during a fly-by.
  const pixels = c.getImageData(0, 0, c.canvas.width, c.canvas.height)
  const data = pixels.data
  let grain = 32910
  for (let i = 0; i < data.length; i += 4) {
    grain = (Math.imul(1664525, grain) + 1013904223) | 0
    const delta = grain >> 27
    data[i] += delta
    data[i + 1] += delta
    data[i + 2] += delta
  }
  c.putImageData(pixels, 0, 0)
  if (night) {
    // Modulate the light by surface colour and contact shadows, retaining
    // grout, planting and paving details even near overlapping fixtures.
    emission.save()
    emission.globalCompositeOperation = 'multiply'
    emission.globalAlpha = 0.4
    emission.drawImage(c.canvas, 0, 0, W, H)
    emission.restore()
  }
  for (const ctx of night ? [c, emission] : [c]) {
    ctx.globalCompositeOperation = 'destination-in'
    for (const vertical of [true, false]) {
      const gradient = ctx.createLinearGradient(0, 0, vertical ? 0 : W, vertical ? H : 0)
      const f = 130 / (vertical ? H : W)
      gradient.addColorStop(0, '#0000')
      gradient.addColorStop(f, '#000')
      gradient.addColorStop(1 - f, '#000')
      gradient.addColorStop(1, '#0000')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, W, H)
    }
  }
  c.globalCompositeOperation = 'source-over'
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(W * m, H * m),
    new THREE.MeshLambertMaterial({
      map: texture(c),
      aoMap: surfaceGrain(),
      aoMapIntensity: 0.74,
      emissive: night ? 0xfff3e1 : 0,
      emissiveMap: night ? texture(emission) : null,
      emissiveIntensity: 1.26,
      transparent: true,
      depthWrite: true,
      alphaTest: 0.002,
    }),
  )
  ground.receiveShadow = true
  ground.rotation.x = -pi / 2
  ground.position.set(0, 0, Z(H / 2))
  ground.renderOrder = -3
  group.add(ground)

  // The moving subset is always first in each instance buffer. Static
  // offsets for wheels and lamps are retained when translating the vehicles.
  const body = new THREE.BoxGeometry(1, 1, 1, 3, 2, 3)
  const panels = body.attributes.position
  const enamel = new THREE.Float32BufferAttribute(panels.count * 3, 3)
  for (let i = 0; i < panels.count; i++) {
    const x = panels.getX(i),
      y = panels.getY(i),
      z = panels.getZ(i)
    const corner = Math.abs(x) > 0.49 && Math.abs(z) > 0.49
    const sweep = 1 - Math.abs(y) * 0.075
    panels.setX(i, x * sweep * (corner ? 0.84 : 1))
    panels.setZ(i, z * (corner ? 0.966 : 1))
    const v = y < 0 ? 0.28 : y === 0 ? 0.91 : 1.13
    enamel.setXYZ(i, v, v, v)
  }
  body.setAttribute('color', enamel)
  body.computeVertexNormals()
  const vehicle = batches(group, body, new THREE.MeshLambertMaterial({ vertexColors: true }), false)
  const lenses = batches(group, new THREE.BoxGeometry(), lit, false)
  const tyreShape = new THREE.CylinderGeometry(0.5, 0.5, 1, 8).rotateZ(pi / 2)
  const tyres = batches(group, tyreShape, solid, false)
  const glassShape = new THREE.BoxGeometry()
  const vertices = glassShape.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    if (vertices.getY(i) > 0) {
      vertices.setX(i, vertices.getX(i) * 0.895)
      vertices.setZ(i, vertices.getZ(i) * 0.68 - 0.052)
    }
  }
  glassShape.computeVertexNormals()
  const windows = canvas(64, 32)
  const reflection = windows.createLinearGradient(0, 0, 2, 32)
  reflection.addColorStop(0, '#2b3847')
  reflection.addColorStop(0.27, '#8a9ba8')
  reflection.addColorStop(0.51, '#485968')
  reflection.addColorStop(0.56, '#1a3039')
  reflection.addColorStop(1, '#0e1523')
  windows.fillStyle = reflection
  windows.fillRect(0, 0, 64, 32)
  windows.fillStyle = '#192430'
  for (const x of [0, 30, 62]) windows.fillRect(x, 0, 3, 32)
  const cabins = batches(
    group,
    glassShape,
    new THREE.MeshLambertMaterial({ map: texture(windows) }),
    false,
  )
  const shade = canvas(64, 64)
  radial(shade, 32, 32, 32, '#10131aec')
  radial(shade, 32, 32, 28, '#061018d8')
  const contacts = batches(
    group,
    new THREE.PlaneGeometry(),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: texture(shade),
    }),
    false,
  )
  const moving: { lane: number; offset: number; speed: number }[] = []
  const carColors = ['#e9e3da', '#f1ede6', '#59443b', '#4e5c69', '#f7f0e7', '#284245', '#9b3f2f']
  const car = (x: number, y: number, a: number) => {
    const paint = pick(carColors)
    const dx = Math.sin(a) / m,
      dy = Math.cos(a) / m
    vehicle.build(x, y, 0.607, 1.82, 0.575, 4.46, paint, a)
    cabins.build(x, y, 1.14, 1.74, 0.59, 3.1, '#ffffff', a)
    vehicle.build(x - dx * 0.16, y - dy * 0.16, 1.445, 1.57, 0.09, 2.15, paint, a)
    for (const d of [1, -1]) {
      for (const k of [1, -1]) {
        tyres.build(
          x + d * dx * 1.43 + k * dy * 0.835,
          y + d * dy * 1.43 - k * dx * 0.835,
          0.335,
          0.215,
          0.67,
          0.67,
          '#171820',
          a,
        )
        tyres.build(
          x + d * dx * 1.43 + k * dy * 0.944,
          y + d * dy * 1.43 - k * dx * 0.944,
          0.335,
          0.018,
          0.39,
          0.39,
          '#abb1b5',
          a,
        )
        lenses.build(
          x + d * dx * 2.23 + k * dy * 0.637,
          y + d * dy * 2.23 - k * dx * 0.637,
          0.683,
          0.48,
          0.171,
          0.097,
          d === 1 ? '#fff1ad' : '#ff3923',
          a,
        )
      }
    }
  }
  for (let i = 0; i < 12; i++) {
    const lane = (i % 2 ? 1 : -1) * (i % 4 < 2 ? 16 : 38)
    moving.push({
      lane,
      offset: Math.floor(i / 4) * 440 + rand() * 260 + 30,
      speed: lane > 0 ? 44 : -52,
    })
    const angle = lane > 0 ? -0.423 : pi - 0.423
    car(640, 830, angle)
    contacts.build(640, 830, 0.034, 3.5, 7, 1, '#ffffff', angle, -pi / 2)
  }
  for (const [x, y] of bays) car(x, y, 0.412)
  const traffic = [vehicle, cabins, tyres, lenses, contacts].map((batch) => {
    const mesh = batch.flush()!
    mesh.frustumCulled = false
    const matrix = mesh.instanceMatrix
    matrix.setUsage(THREE.DynamicDrawUsage)
    const parts = mesh.count / (batch === contacts ? moving.length : moving.length + bays.length)
    const local = matrix.array.slice(0, 16 * parts * moving.length)
    return { matrix, parts, local }
  })
  boxes.flush()
  columns.flush()
  lights.flush()
  halos.flush()
  const update = (elapsedSeconds: number) => {
    clock.value = elapsedSeconds
    for (let i = 0; i < moving.length; i++) {
      const { lane, offset, speed } = moving[i]
      const y = (((offset + elapsedSeconds * speed) % 1310) + 1310) % 1310
      const x = X(574.5 - 0.45 * y + lane),
        z = Z(y)
      for (const { matrix, parts, local } of traffic) {
        for (let k = i * parts * 16; k < (i + 1) * parts * 16; k += 16) {
          matrix.array[k + 12] = local[k + 12] + x
          matrix.array[k + 14] = local[k + 14] + z
        }
      }
    }
    for (const { matrix, local } of traffic) {
      matrix.clearUpdateRanges()
      matrix.addUpdateRange(0, local.length)
      matrix.needsUpdate = true
    }
  }
  update(0)
  return { group, update }
}
