import { W, H, atlasScale, paintSoil, radial, type Soil } from './soil'
import { canopyGeometry } from './valley'
import * as THREE from 'three'

// Survey grid shared with the guide. Distances on the canvas use pixels from
// the north-up reference. Heights and the physical sizes of props use metres.
type XY = [number, number]
const m = 0.271711
const X = (x: number) => (x - 640) * m
const Z = (y: number) => (y - 830) * m
const pi = Math.PI
function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d', { willReadFrequently: true })!
}
function texture(c: CanvasRenderingContext2D) {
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
    const grain = 230 + (seed >> 26)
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
function line(c: CanvasRenderingContext2D, p: Path2D, w: number, color: string | CanvasPattern) {
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke(p)
}
function paint(c: CanvasRenderingContext2D, p: Path2D, color: string | CanvasPattern) {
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
  const petal = new Path2D('M0 0C35 -8 41 -21 68 -17Q98 0 68 17C41 21 35 8 0 0Z')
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
  // A raised central flower, a shallow basin and a narrow stone lip.
  const profile = [0.28, 0.28, 0.28, 0.28, 0.28, 0.25, 0.13, 0.08, 0.01]
  const segments = 60
  const base = new THREE.RingGeometry(0, 16.5 * m, segments, profile.length - 1)
  const pos = base.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setZ(i, profile[Math.floor(i / (segments + 1))])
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
  gpuWater: undefined | { material: THREE.Material; clock: { value: number } },
  canopy: THREE.Texture,
  soil?: Soil,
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
  const shadow = (x: number, y: number, r: number) => radial(c, x, y, r, '#172017be')
  function contact(x: number, y: number, width: number, length: number, yaw: number) {
    c.save()
    c.translate(x, y)
    c.rotate(-yaw)
    c.scale(width / m, length / m)
    radial(c, 0, 0, 1.14, '#201611bb')
    radial(c, 0, 0, 0.7, '#140e0785')
    c.restore()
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
  paint(c, campus, '#526d40')
  const road = (p: Path2D, w: number, base: string) => {
    line(c, p, w + 6, '#383927ac')
    line(c, p, w + 2.5, '#e9d7ae')
    line(c, p, w, base)
  }
  // Outer road and the two carriageways of NH 8.
  const highway = new Path2D('M588 -30L-50 1388')
  const service = new Path2D(
    'M712 0Q699 175 732 318C743 457 818 428 897 501Q960 576 970 730Q1018 1054 1160 1172L1300 1220M334 1372Q505 1439 685 1448Q767 1466 941 1628L1285 1598M1017 920L919 1001Q826 935 737 1006L708 1307L712 1427',
  )
  line(c, service, 16, '#6e654e')
  line(c, service, 13, '#b29b76')
  line(c, highway, 128, '#937e59')
  line(c, highway, 104, '#474a47')
  line(c, highway, 93, '#ebe4c6')
  line(c, highway, 90, '#444845')
  line(c, highway, 54, '#5d605d')
  line(c, highway, 34, '#484a45')
  c.lineCap = 'butt'
  c.setLineDash([14, 12])
  line(c, highway, 52, '#e1d9bd')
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
  line(c, highway, 12, '#fff3bd')
  line(c, highway, 9, '#4e6026')
  // Sandstone pavers and parking bays
  const pavers = canvas(72, 48)
  pavers.fillStyle = '#a59a8a'
  pavers.fillRect(0, 0, 72, 48)
  for (let i = 0; i < 8; i++)
    for (let j = -1; j < 8; j++) {
      const u = j * 9 + (i % 2 ? 4.5 : 0),
        v = i * 6
      pavers.fillStyle = pick(['#bca68f', '#bcab99', '#cab79f', '#b9ab9b', '#d1bea7'])
      pavers.fillRect(u, v, 8.54, 5.59)
      pavers.fillStyle = '#79665552'
      pavers.fillRect(u, v + 5.1, 8.48, 0.56)
      pavers.fillRect(u, v, 0.53, 5.26)
      pavers.fillStyle = '#fff5de5b'
      pavers.fillRect(u + 0.53, v, 7.95, 0.52)
    }
  const tile = c.createPattern(pavers.canvas, 'repeat')!
  tile.setTransform(new DOMMatrix().rotate(-23.6).scale(0.49))
  const forecourt = new Path2D(
    'M606 567L622 442L495 390L551 232L609 263Q709 245 731 333L754 418L857 489L873 558L709 624Z',
  )
  paint(c, forecourt, tile)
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
  road(entry, 24, '#8c887a')
  c.setLineDash([2.45, 0.65])
  line(c, entry, 22.5, '#57504058')
  c.setLineDash([])
  line(c, entry, 20.1, '#968c7a')
  line(c, entry, 18, '#dfd6c231')
  line(c, entry, 16, '#988e7b')
  const merge = new Path2D('M539 190Q533 217 566 228L549 249Q524 234 518 240L515 247Z')
  paint(c, merge, '#747167')
  c.lineCap = 'round'
  line(c, new Path2D('M536 196Q535 215 566 228M517 243Q521 233 550 249'), 1.5, '#faf2d8')
  for (let t = 0; t < 5; t++)
    line(c, edge([570 + t * 3, 237 + t * 2], [560 + t * 3, 252 + t * 2]), 1.6, '#f3e4d3')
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
  paint(c, new Path2D('M713 625L873 528L953 681L890 836L787 811L722 719Z'), tile)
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
    'M622 914C581 944 591 1014 551 1064Q532 1098 467 1129C401 1167 369 1120 297 1106Q310 1071 361 1062L424 1033',
  )
  const south = new Path2D(
    'M369 1144C431 1182 347 1320 452 1376Q549 1424 629 1424L694 971Q830 997 901 974L891 847L811 844M587 898L601 970L660 996Q694 979 709 942',
  )
  const poolWalk = new Path2D(
    'M682 977Q616 998 623 1118C644 1244 500 1270 598 1401Q629 1425 602 1423L649 1434',
  )
  // Curb lines are painted beneath all joined central paths.
  const drives = [loop, villas, south, poolWalk]
  for (const drive of drives) line(c, drive, 23, '#34271c8d')
  for (const drive of drives) line(c, drive, 20, '#e3ceb0')
  c.lineCap = 'butt'
  c.setLineDash([0.5, 3.35])
  for (const drive of drives) line(c, drive, 20, '#523a2799')
  c.setLineDash([])
  c.lineCap = 'round'
  line(c, loop, 17, '#a69d83')
  line(c, villas, 17, '#b6a88e')
  line(c, south, 17, '#b4a38b')
  line(c, poolWalk, 17, '#c4ae87')
  for (const drive of drives) {
    line(c, drive, 15, '#eee3d253')
    line(c, drive, 13, tile)
  }
  line(c, new Path2D('M543 1265L413 1327M655 898L608 1066L617 1121'), 12, tile)
  const lawn = new Path2D(
    'M651 600C596 620 589 689 609 743C665 826 593 891 678 915C729 926 829 835 777 794C743 767 730 748 717 699Q706 613 651 600Z',
  )
  paint(c, lawn, '#628346')
  c.save()
  c.clip(lawn)
  radial(c, 697, 746, 207, '#80a258')
  // Alternating lawn stripes and subtle variation in the grass sward.
  for (let j = 0; j < 117; j++)
    radial(
      c,
      between(592, 802),
      between(590, 931),
      between(6, 30),
      pick(['#b7ae6728', '#365b392f', '#79934f20']),
    )
  for (let x = 500; x < 960; x += 27) line(c, edge([x, 560], [x - 120, 945]), 13.5, '#e3edc716')
  for (let j = 0; j < 9200; j++) {
    c.fillStyle = pick(['#38562f58', '#f6ed7555', '#3648224a'])
    c.fillRect(between(592, 802), between(590, 931), 0.6, between(0.4, 1.4))
  }
  line(c, lawn, 28, '#1226041c')
  line(c, lawn, 12, '#182c0421')
  c.restore()
  const southLawn = new Path2D('M441 1312L532 1238L597 1226Q536 1309 585 1400Q451 1372 441 1312Z')
  paint(c, southLawn, '#6e8c50')
  radial(c, 524, 1322, 71, '#90a86bbc')
  const eastLawn = new Path2D('M733 964L853 879Q889 945 772 968Z')
  paint(c, eastLawn, '#7c9558')
  line(c, eastLawn, 2, '#c2b288')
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
      }
    }
  }
  glow(512, 1331, 31, '#e9d7be')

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
    [717, 969],
    [857, 895],
    [861, 932],
    [825, 960],
    [741, 984],
  ]
  const approach: XY[] = [
    [568, 211],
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
    [548, 253],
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
  for (const path of [
    inner,
    west,
    east,
    approach,
    perimeter,
    [
      [685, 1017],
      [635, 1125],
      [622, 1216],
      [590, 1289],
      [603, 1380],
    ] as XY[],
  ]) {
    along(path, 33, (x, y) => lamp(x, y))
    along(path, 18, (x, y, angle) => {
      boxes.build(x, y, 0.25, 1.1, 0.5, 5, '#475724', angle)
      shadow(x, y, 7)
    })
  }
  for (const path of [perimeter, approach]) {
    along(path, 13, (x, y, angle) => {
      boxes.build(x, y, 0.65, 0.54, 1.3, 3.65, '#b4a080', angle)
      boxes.build(x, y, 1.36, 0.72, 0.15, 3.8, '#ece0be', angle)
    })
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
    'M479 1142Q537 1113 575 1084Q624 1102 632 1153Q632 1200 608 1237Q563 1260 538 1233Q531 1224 536 1194Q534 1168 514 1177L492 1192Z',
  )
  const poolTile = c.createPattern(pavers.canvas, 'repeat')!
  poolTile.setTransform(new DOMMatrix().rotate(10).scale(0.58, 0.73))
  line(c, deck, 3, '#eee5ce')
  paint(c, deck, poolTile)
  const terrace = new Path2D(
    'M628 1069L665 1014L618 1299Q602 1281 582 1260C655 1198 603 1155 628 1069Z',
  )
  paint(c, terrace, poolTile)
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
  line(c, edgePath, 10, '#e9d8b8')
  line(c, edgePath, 6, '#666759')
  line(c, edgePath, 2, '#d7ede5')
  paint(c, edgePath, '#0f797b')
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
    boxes.build(
      x,
      y,
      0.091,
      0.51,
      0.183,
      len * m - 0.019,
      pick(['#e4d2b5', '#e7dabc', '#f8e7cc', '#dfd3bd']),
      a,
    )
    if (i % 9 === 0) {
      const u = x - (0.98 * dy) / len,
        v = y + (0.98 * dx) / len
      lights.build(u, v, 0.138, 0.028, 0.049, 0.36, night ? '#c6f2f7' : '#93b6bc', a)
      if (night) halos.build(u, v, 0.17, 2.7, 2.7, 1, '#63b9d2', 0, -pi * 0.5)
    }
  })
  const waterGeometry = new THREE.ShapeGeometry(
    new THREE.Shape(ring.map((p) => new THREE.Vector2(X(p.x), -Z(p.y)))),
  )
  const clock = gpuWater?.clock ?? { value: 0 }
  const water = new THREE.Mesh(
    waterGeometry,
    gpuWater?.material ??
      new THREE.ShaderMaterial({
        uniforms: { clk: clock, night: { value: night ? 1 : 0 } },
        vertexShader: `
      varying vec3 pos;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        pos=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
        fragmentShader: `
      varying vec3 pos;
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
        float spec=pow(max(dot(ray,normalize(vec3(-.6,.8,.4))),0.),96.);
        float fres=pow(1.-max(dot(eye,n),0.),2.);
        float shelf=sin(uv.x*.27+.04*y)+cos(uv.y*.38+.06*x);
        float caustic=pow(max(1.-abs(sin(uv.x*3.8+x*.78)+sin(uv.y*4.7+y*.94)),0.),10.);
        vec3 shallows=mix(vec3(.014,.58,.66),vec3(.01,.29,.50),night);
        vec3 deep=mix(vec3(.003,.142,.266),vec3(.001,.036,.118),night);
        vec3 color=mix(deep,shallows,.46+.21*shelf+.17*smoothstep(.6,.88,shelf));
        color+=vec3(.018,.049,.067)*(.22*x+caustic);
        // Glancing rays pick up the sky and fragmented reflections of the
        // lit guest balconies lining the east side of the swimming pool.
        vec3 reflectColor=mix(vec3(.52,.75,.95),vec3(.048,.087,.21),night);
        float wall=(10.-uv.x)/max(ray.x,.001);
        vec2 h=vec2(uv.y+ray.z*wall,ray.y*wall);
        if(h.y>0. && h.y<15. && h.x>40. && h.x<162.){
          vec2 cell=fract(h/vec2(4.75,3.75));
          float lamp=smoothstep(.24,.33,cell.x)*(1.-smoothstep(.61,.68,cell.x))
            *smoothstep(.11,.21,cell.y)*(1.-smoothstep(.69,.77,cell.y));
          reflectColor=mix(vec3(.19,.24,.29),vec3(1.6,.79,.24),lamp*(.12+.88*night));
        }
        color=mix(color,reflectColor,.045+.72*fres);
        gl_FragColor=vec4(color+spec*vec3(1.,.94,.8)*(1.-.87*night),1.);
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
    fabric.fillStyle = i % 2 ? '#fffaea' : '#82b2b8'
    fabric.fillRect(i * 24, 0, 24, 96)
    fabric.fillStyle = '#6b514045'
    fabric.fillRect(i * 24, 0, 2, 96)
    fabric.fillStyle = '#fff9d2'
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
  lounges.forEach(([x, y], i) => {
    const a = Math.atan2(549 - x, 1179 - y)
    if (i % 2 === 0) {
      columns.build(x, y, 1.53, 0.1, 3.06, 0.1, '#e2c3a5')
      umbrellas.build(x, y, 2.6, 3.4, 0.89, 3.4, '#fff5da', a)
      shadow(x, y, 9)
    } else {
      columns.build(x, y, 0.2, 0.12, 0.4, 0.12, '#653822')
      boxes.build(x, y, 0.414, 0.54, 0.085, 0.54, '#be8a52', a)
      contact(x, y, 0.55, 0.55, a)
    }
    for (const k of [-1, 1]) {
      const u = x + Math.cos(a) * 3.5 * k,
        v = y - Math.sin(a) * 3.5 * k
      contact(u, v, 0.9, 2.23, a)
      boxes.build(u, v, 0.27, 0.84, 0.32, 2.16, '#5b3a23', a)
      boxes.build(u, v, 0.5, 0.71, 0.12, 1.94, '#ffefd6', a)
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
        '#fbf7ec',
        a,
        0.5,
      )
    }
    glow(x, y, 16, '#93c9d9', a, 0.78)
  })
  umbrellas.flush()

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
  const green = ['#bfccb2', '#d9d4a3', '#d5e3bb', '#adc4b7', '#cacfa6', '#e6dbb9']
  const bracts = ['#f7d6c9', '#eddde5', '#eee7da', '#e5c9bc']
  function bush(x: number, y: number, d: number, h: number, shade: string) {
    const a = rand() * pi
    const batch = bracts.includes(shade) ? flowering : crowns
    for (let i = 0; i < 3; i++) batch.build(x, y, h, d, d, 1, shade, a + (i * 2 * pi) / 3, -0.61)
    batch.build(x, y, h + 0.19 * d, d, d, 1, shade, a, -pi * 0.5)
    shadow(x, y, Math.max(3, d * 2.77))
  }
  function tree(x: number, y: number, h: number) {
    const d = h * between(0.71, 1.12)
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
  for (const path of [perimeter, approach, west, inner, east]) {
    along(path, 24, (x, y, a, i) => {
      if (i % 3 === 0) palm(x, y, between(4.5, 7.4))
      else tree(x, y, between(2.6, 4.8))
    })
    along(path, 8, (x, y) => {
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
    [625, 1203],
    [619, 1112],
    [580, 1256],
    [564, 1291],
    [621, 1289],
    [390, 1188],
    [430, 1175],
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
    [678, 1065],
  ])
    palm(x, y, between(4.8, 7.2))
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
      [834, 510],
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
      [747, 657],
      [746, 680],
      [759, 710],
    ],
    [
      [809, 769],
      [841, 781],
      [868, 772],
      [883, 756],
    ],
    [
      [944, 640],
      [939, 608],
      [899, 588],
    ],
    [
      [647, 937],
      [653, 977],
      [667, 1037],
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
      [390, 1034],
      [428, 1030],
      [478, 1012],
      [503, 970],
    ],
    [
      [442, 1248],
      [454, 1280],
      [478, 1291],
      [510, 1289],
    ],
    [
      [655, 1020],
      [640, 1074],
      [626, 1133],
      [620, 1199],
      [610, 1228],
      [600, 1276],
      [608, 1365],
    ],
    [
      [565, 292],
      [580, 302],
      [602, 304],
    ],
  ]
  for (const [index, bed] of beds.entries()) {
    along(bed, 6, (x, y, a, i) => {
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
    [571, 1245],
    [534, 1364],
    [634, 1110],
    [621, 1169],
    [604, 1242],
  ]) {
    lamp(x, y, 1.55)
    bush(x, y, 2.7, 0.73, '#a4b889')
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
  const vehicle = batches(group, new THREE.BoxGeometry(), solid, false)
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
  const cabins = batches(group, glassShape, solid, false)
  const shade = canvas(64, 64)
  radial(shade, 32, 32, 32, '#17131ee0')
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
    cabins.build(x, y, 1.14, 1.74, 0.59, 3.1, '#1c2f3b', a)
    vehicle.build(x - dx * 0.16, y - dy * 0.16, 1.445, 1.57, 0.09, 2.15, paint, a)
    for (const d of [1, -1]) {
      for (const k of [1, -1]) {
        tyres.build(
          x + d * dx * 1.43 + k * dy * 0.835,
          y + d * dy * 1.43 - k * dx * 0.835,
          0.335,
          0.207,
          0.67,
          0.67,
          '#171820',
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
