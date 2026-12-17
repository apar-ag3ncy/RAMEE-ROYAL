import * as T from 'three'
import type { Point } from '../geo'
import { outline } from './contours'
import { stairs, terrace, terraceHeight, tread, stepCount } from './registration'

// The building footprints use the same aerial reference as the guest map.
// Construction dimensions and building heights are estimates from photographs.
const metre = 0.271711,
  tau = Math.PI * 2
const { sin, cos, PI } = Math

function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

function buildMaterials(night: boolean, random: () => number) {
  // Fine grain is baked once. Texture mipmaps keep it calm at flyover distance.
  function grain(c: CanvasRenderingContext2D, amount: number) {
    const { width, height } = c.canvas
    const pixels = c.getImageData(0, 0, width, height)
    const data = pixels.data
    for (let i = 0; i < data.length; i += 4) {
      const delta = (random() - 0.5) * amount
      data[i] += delta
      data[i + 1] += delta
      data[i + 2] += delta
    }
    c.putImageData(pixels, 0, 0)
  }

  const stucco = paint(256, 256, (c) => {
    c.fillStyle = '#fbfaf8'
    c.fillRect(0, 0, 256, 256)
    // Soft mineral blooms in the plaster, tiled across each edge.
    for (let i = 0; i < 100; i++) {
      const x = random() * 256,
        y = random() * 256,
        r = 4 + random() * 26
      for (const a of [-256, 0, 256])
        for (const b of [-256, 0, 256]) {
          const u = x + a,
            v = y + b
          if (u + r < 0 || v + r < 0 || u - r > 256 || v - r > 256) continue
          const g = c.createRadialGradient(u, v, 0, u, v, r)
          g.addColorStop(0, '#786e600b')
          g.addColorStop(1, '#786e6000')
          c.fillStyle = g
          c.fillRect(u - r, v - r, 2 * r, 2 * r)
        }
    }
    grain(c, 9)
  })

  const limestone = paint(384, 384, (c) => {
    c.fillStyle = '#a8a097'
    c.fillRect(0, 0, 384, 384)
    for (let y = 0; y < 384; y += 48)
      for (let x = -(y % 96 ? 0 : 32); x < 384; x += 64) {
        const l = 86 + random() * 8
        c.fillStyle = 'hsl(38 15% ' + l + '%)'
        c.fillRect(x + 0.55, y + 0.55, 63, 47)
        c.fillStyle = '#f9f5e9'
        c.fillRect(x + 1, y + 1, 62, 0.9)
        c.fillStyle = '#73584212'
        c.fillRect(x + 1, y + 44, 62, 3)
      }
    grain(c, 16)
  })

  const masonry = paint(512, 256, (c) => {
    c.fillStyle = '#72675b'
    c.fillRect(0, 0, 512, 256)
    const palette = ['#a38f7d', '#afa08e', '#9b897f', '#bba48c', '#9c907e', '#beb29f', '#938677']
    for (let y = 0; y < 256; y += 16) {
      let x = 0
      while (x < 512) {
        const w = 15 + random() * 40
        c.fillStyle = palette[Math.floor(random() * palette.length)]
        c.fillRect(x, y, w - 1, 15)
        c.fillStyle = '#ffefd82b'
        c.fillRect(x + 1, y, w - 3, 1.5)
        c.fillStyle = '#29201c20'
        c.fillRect(x, y + 12, w - 1, 3)
        x += w
      }
    }
  })
  // Four variations in one atlas. Silhouettes and changes to the position
  // of curtains keep adjacent rooms visually distinct, even from a distance.
  const glass = paint(1024, 256, (c) => {
    for (let bay = 0; bay < 4; bay++) {
      c.save()
      c.translate(256 * bay, 0)
      c.beginPath()
      c.rect(0, 0, 256, 256)
      c.clip()
      const g = c.createLinearGradient(0, 0, 35, 256)
      // A dark room reflects the sky and the ridge instead of the interior.
      const lit = night && bay !== 3
      const shades = lit
        ? ['#503b30', '#d7af80', '#edd6b1', '#99744f', '#43342e']
        : night
          ? ['#151d24', '#38414b', '#505253', '#343536', '#17212a']
          : ['#263137', '#94a6ad', '#c7b9a6', '#647173', '#30393b']
      shades.forEach((v, i) => g.addColorStop([0, 0.32, 0.46, 0.61, 1][i], v))
      c.fillStyle = g
      c.fillRect(0, 0, 256, 256)

      if (lit) {
        // Downlights, a shaded bedside lamp, and the headboard edge.
        c.fillStyle = '#3f241e55'
        c.fillRect(20, 0, 215, 32)
        for (const x of [60, 180]) {
          const glow = c.createRadialGradient(x, 44, 0, x, 50, 81)
          glow.addColorStop(0, '#fff7e6')
          glow.addColorStop(1, '#efd8b500')
          c.fillStyle = glow
          c.fillRect(x - 85, 0, 170, 135)
        }
        c.fillStyle = '#68392e88'
        c.fillRect(27, 159, 156, 38)
        c.fillStyle = '#754938'
        c.fillRect(25, 196, 202, 60)
        c.fillStyle = '#e8d3ac'
        c.fillRect(24, 187, 154, 15)
        c.fillStyle = '#4f2d1d'
        c.fillRect(191, 139, 5, 50)
        c.fillStyle = '#fff1d5'
        c.fillRect(173, 123, 39, 30)
      } else {
        // Reflections of a distant ochre ridge and the tree line.
        for (let j = 0; j < 3; j++) {
          c.fillStyle = ['#5663679e', '#364540b4', '#1b2929bc'][j]
          c.beginPath()
          c.moveTo(0, 256)
          for (let x = 0; x <= 260; x += 4) {
            const u = x + bay * 256
            c.lineTo(
              x,
              122 + 21 * j + 10 * sin(u * 0.023 + j) + 4 * cos(u * 0.078) + j * random() * 6,
            )
          }
          c.lineTo(256, 256)
          c.fill()
        }
        c.fillStyle = night ? '#1d242899' : '#b2bdc31c'
        c.fillRect(0, 178, 256, 77)
      }
      c.fillStyle = lit ? '#f5e1c595' : night ? '#99988e34' : '#d1d4cf57'
      for (const side of [0, 1]) {
        const w = 22 + (side ? 3 - bay : bay) * 14
        for (let x = 0; x < w; x += 4) {
          c.globalAlpha = 0.54 + 0.36 * sin(x * 0.58)
          c.fillRect(side ? 256 - x - 4 : x, 0, 3.6, 256)
        }
      }
      c.globalAlpha = 1
      const edge = c.createLinearGradient(0, 0, 256, 0)
      edge.addColorStop(0, '#0a1218af')
      edge.addColorStop(0.13, '#12161700')
      edge.addColorStop(0.87, '#12161700')
      edge.addColorStop(1, '#0c14197a')
      c.fillStyle = edge
      c.fillRect(0, 0, 256, 256)
      const sky = c.createLinearGradient(0, 0, 36, 140)
      sky.addColorStop(0, lit ? '#33282555' : '#b4c4ca21')
      sky.addColorStop(1, '#bcc3c800')
      c.fillStyle = sky
      c.fillRect(0, 0, 256, 256)
      for (const x of [0, 64, 126, 191, 251]) {
        c.fillStyle = '#1a282e'
        c.fillRect(x, 0, 5, 256)
        c.fillStyle = '#a9a298'
        c.fillRect(x + 4, 0, 1, 256)
      }
      for (const y of [0, 45, 250]) {
        c.fillStyle = '#253739'
        c.fillRect(0, y, 256, 6)
        c.fillStyle = '#b6aa9a'
        c.fillRect(0, y, 256, 1)
      }
      c.restore()
    }
    grain(c, 5)
  })

  // Geometric brass lattice above the porticoes.
  const lattice = paint(256, 64, (c) => {
    c.fillStyle = night ? '#433529' : '#423833'
    c.fillRect(0, 0, 256, 64)
    c.lineWidth = 3
    c.strokeStyle = night ? '#c6a57d' : '#b99974'
    for (let i = 0; i < 4; i++) {
      c.save()
      c.translate(i * 64 + 32, 32)
      c.strokeRect(-21, -21, 42, 42)
      c.rotate(PI / 4)
      c.strokeRect(-21, -21, 42, 42)
      c.beginPath()
      c.arc(0, 0, 10, 0, tau)
      c.stroke()
      c.restore()
    }
    c.fillStyle = '#d1b491'
    c.fillRect(0, 0, 256, 3)
    c.fillRect(0, 61, 256, 3)
  })
  const panel = paint(256, 128, (c) => {
    const gradient = c.createLinearGradient(0, 0, 64, 128)
    gradient.addColorStop(0, '#343d43')
    gradient.addColorStop(0.5, '#556167')
    gradient.addColorStop(1, '#41494f')
    c.fillStyle = gradient
    c.fillRect(0, 0, 256, 128)
    c.fillStyle = '#c3c9c941'
    for (let x = 0; x < 256; x += 8) c.fillRect(x, 0, 1, 128)
    for (let y = 0; y < 128; y += 8) c.fillRect(0, y, 256, 1)
    c.fillStyle = '#8f989a'
    for (let x = 0; x < 256; x += 64) c.fillRect(x, 0, 2, 128)
    c.fillRect(0, 0, 256, 2)
  })
  const lamp = paint(96, 96, (c) => {
    const g = c.createRadialGradient(48, 48, 0, 48, 48, 48)
    g.addColorStop(0, '#fff4dd')
    g.addColorStop(0.15, '#f8d9a9ad')
    g.addColorStop(0.44, '#dbac743b')
    g.addColorStop(1, '#bc875e00')
    c.fillStyle = g
    c.fillRect(0, 0, 96, 96)
  })
  const ao = paint(128, 128, (c) => {
    const rg = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    rg.addColorStop(0, '#100a08bc')
    rg.addColorStop(0.56, '#150f0a86')
    rg.addColorStop(1, '#1c100c00')
    c.fillStyle = rg
    c.fillRect(0, 0, 128, 128)
  })
  return {
    plaster: new T.MeshLambertMaterial({ vertexColors: true, map: stucco }),
    paving: new T.MeshPhongMaterial({
      vertexColors: true,
      map: limestone,
      specular: 0x171612,
      shininess: 14,
    }),
    lattice: new T.MeshBasicMaterial({ map: lattice }),
    stone: new T.MeshLambertMaterial({ vertexColors: true, map: masonry }),
    metal: new T.MeshPhongMaterial({ vertexColors: true, shininess: 32, specular: 0x2f302e }),
    solar: new T.MeshPhongMaterial({
      vertexColors: true,
      map: panel,
      shininess: 18,
      specular: 0x394044,
    }),
    pane: night
      ? new T.MeshBasicMaterial({ vertexColors: true, map: glass })
      : new T.MeshPhongMaterial({
          vertexColors: true,
          map: glass,
          specular: 0x616b6e,
          shininess: 48,
          emissive: 0x697074,
          emissiveMap: glass,
        }),
    light: new T.MeshBasicMaterial({ vertexColors: true }),
    glow: new T.MeshBasicMaterial({
      map: lamp,
      transparent: true,
      opacity: night ? 0.32 : 0.05,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
    shade: new T.MeshBasicMaterial({ map: ao, transparent: true, depthWrite: false }),
  }
}

type Surface = keyof ReturnType<typeof buildMaterials>
type Batch = { pos: number[]; norm: number[]; color: number[]; uv: number[]; index: number[] }

// Write static parts into one indexed buffer per finish. No per-frame building work.
export function makeBuildings(night: boolean): T.Group {
  let seed = 2084
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const mats = buildMaterials(night, random)
  const group = new T.Group()
  group.name = 'Resort architecture'
  const batches = new Map<Surface, Batch>()
  // The plaster alone spans the whole property and exceeds 65k vertices.
  // Keep its three wings independently culled and within 16-bit index range.
  const middle = new Map<Surface, Batch>()
  const south = new Map<Surface, Batch>()
  const boxShape = new T.BoxGeometry()
  const planeShape = new T.PlaneGeometry()
  const groundShape = new T.PlaneGeometry().rotateX(-PI / 2)
  const topiary = new T.SphereGeometry(1, 7, 3, 0, tau, 0, PI / 2)
  const cupola = new T.SphereGeometry(1, 20, 8, 0, tau, 0, PI / 2)
  const tubes = new Map<string, T.CylinderGeometry>()
  function tube(n: number, start = 0, arc = tau) {
    const key = n + '_' + start + '_' + arc
    if (!tubes.has(key)) tubes.set(key, new T.CylinderGeometry(1, 1, 1, n, 1, false, start, arc))
    return tubes.get(key)!
  }
  const colors = new Map<string, T.Color>()
  let ox = 0,
    oz = 0,
    angle = 0
  // Nested frames let each facade face its actual compass direction.
  function frame(x: number, z: number, yaw: number, fn: () => void) {
    const tx = ox,
      tz = oz,
      ta = angle
    ox += x * cos(ta) + z * sin(ta)
    oz += z * cos(ta) - x * sin(ta)
    angle += yaw
    fn()
    ox = tx
    oz = tz
    angle = ta
  }
  function site(px: number, py: number, yaw: number, fn: () => void) {
    frame((px - 640) * metre, (py - 830) * metre, yaw, fn)
  }
  function piece(
    geo: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    hex: string,
    mat: Surface = 'plaster',
    u = 1,
    v = 1,
    uOffset = 0,
  ) {
    const region = mat !== 'plaster' || oz < 0 ? batches : oz < 80 ? middle : south
    let b = region.get(mat)
    if (!b) {
      b = { pos: [], norm: [], color: [], uv: [], index: [] }
      region.set(mat, b)
    }
    if (!colors.has(hex)) colors.set(hex, new T.Color(hex))
    const tint = colors.get(hex)!
    const { position, normal, uv } = geo.attributes
    const base = b.pos.length / 3
    const c = cos(angle),
      s = sin(angle)
    // Bake small differences between limewash batches and stone courses.
    const weathering =
      mat === 'plaster' || mat === 'paving' || mat === 'solar'
        ? 0.976 + 0.024 * sin((ox + x) * 3.1 + y * 1.7 + (oz + z) * 2.3)
        : 1
    for (let i = 0; i < position.count; i++) {
      const ax = x + w * position.getX(i),
        az = z + d * position.getZ(i)
      const nx = normal.getX(i) / w,
        nz = normal.getZ(i) / d,
        ny = normal.getY(i) / h
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz)
      b.pos.push(ox + ax * c + az * s, y + h * position.getY(i), oz + az * c - ax * s)
      b.norm.push((nx * c + nz * s) * inv, ny * inv, (nz * c - nx * s) * inv)
      const lid = (mat === 'plaster' || mat === 'paving') && ny > 0
      // Roof courses use world-scale dimensions, including on circular caps.
      const span = geo instanceof T.CylinderGeometry ? 2 : 1
      b.uv.push(
        uOffset + uv.getX(i) * (lid ? Math.max((span * w) / 4, 1) : u),
        uv.getY(i) * (lid ? Math.max((span * d) / 4, 1) : v),
      )
      let ao = weathering * (geo.attributes.occlusion?.getX(i) ?? 1)
      if (mat === 'plaster' || mat === 'stone') {
        if (ny < 0) ao *= 0.57
        else if (ny === 0 && position.getY(i) < 0) ao *= 0.7
      }
      if (geo === cupola) ao *= 0.68 + 0.32 * position.getY(i)
      // RGBA8 is a native vertex format on both WebGL and WebGPU.
      b.color.push(
        Math.round(tint.r * ao * 255),
        Math.round(tint.g * ao * 255),
        Math.round(tint.b * ao * 255),
        255,
      )
    }
    const idx = geo.index!
    for (let i = 0; i < idx.count; i++) b.index.push(base + idx.getX(i))
  }
  const lime = '#f8f6f1',
    cream = '#e8e1d5',
    roof = '#d2c9bc',
    blue = '#476370',
    wood = '#885c40',
    bronze = '#514033',
    ink = '#303f43'
  const rail = '#3b474c',
    fixture = night ? '#f6e3c5' : '#b9ab93',
    cove = '#af997b'
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    a = lime,
    m: Surface = 'plaster',
  ) =>
    piece(
      boxShape,
      x,
      y,
      z,
      w,
      h,
      d,
      a,
      m,
      m === 'stone' ? Math.max(w, d) / 6 : Math.max(1, w / 5),
      m === 'stone' ? h / 3 : Math.max(1, h / 5),
    )
  const cyl = (
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    a = lime,
    n = 24,
    m: Surface = 'plaster',
  ) => piece(tube(n), x, y, z, r, h, r, a, m, m === 'stone' ? r : 2, h / 4)
  function wall(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    tint: string,
    m: Surface,
    repeat = 1,
  ) {
    piece(planeShape, x, y, z, w, h, 1, tint, m, repeat)
  }
  function glass(x: number, y: number, z: number, w: number, h: number, guestRoom = false) {
    // Keep common areas illuminated while some rooms reflect the night sky.
    const variation = Math.floor(random() * (night && !guestRoom ? 3 : 4))
    const exposure = random()
    const tint = night
      ? guestRoom && exposure < 0.35
        ? '#ae9e8f'
        : exposure < 0.72
          ? '#dbcbb7'
          : '#f6ecdf'
      : exposure < 0.5
        ? '#d8e0e4'
        : '#b4c0c7'
    piece(planeShape, x, y, z, w, h, 1, tint, 'pane', 0.246, 1, 0.002 + variation * 0.25)
  }
  function shadow(x: number, z: number, w: number, d: number, y = 0.18) {
    piece(groundShape, x, y, z, w, 1, d, '#ffffff', 'shade')
  }
  function planter(x: number, y: number, z: number, r: number) {
    cyl(x, y + 0.45 * r, z, r * 0.68, 0.9 * r, '#9f7056', 8)
    cyl(x, y + 0.93 * r, z, r * 0.77, 0.14 * r, '#cfb89d', 8)
    piece(topiary, x, y + 0.97 * r, z, r, r * 0.98, r, '#526649')
  }
  function roofUnit(x: number, y: number, z: number) {
    shadow(x, z, 2.7, 2.35, y + 0.024)
    box(x, y + 0.36, z, 1.65, 0.72, 1.15, '#c9c1b6')
    box(x, y + 0.745, z, 1.7, 0.07, 1.18, '#f2f3eb')
    cyl(x, y + 0.79, z, 0.45, 0.03, '#3e484c', 14)
    for (let j = -3; j <= 3; j++) {
      box(x, y + 0.82, z + j * 0.092, Math.sqrt(0.91 - j * j * 0.036), 0.024, 0.032, '#a8a699')
      box(x, y + 0.36 + j * 0.073, z + 0.587, 1.37, 0.032, 0.03, '#576064')
    }
  }
  function balconyFurniture(floor: number, side: number) {
    const y = floor + 0.23
    // Woven seats and light contrasting cushions behind the iron railing.
    for (const j of [-1, 1]) {
      frame(j * 0.79, 6.05, -j * 0.64, () => {
        box(0, y + 0.18, 0, 0.54, 0.36, 0.48, bronze)
        box(0, y + 0.405, 0, 0.58, 0.09, 0.51, '#efcda4')
        box(0, y + 0.62, -0.24, 0.57, 0.58, 0.075, wood)
      })
    }
    cyl(0, y + 0.21, 6.23, 0.065, 0.43, bronze, 6)
    cyl(0, y + 0.44, 6.23, 0.31, 0.07, cream, 8)
    planter(side * 1.47, y, 6.43, 0.31)
    shadow(0, 6.21, 3.5, 1.76, y + 0.02)
  }
  function lamp(x: number, y: number, z: number, size = 1) {
    if (night) wall(x, y, z + 0.041, size, size, '#ffffff', 'glow')
    box(x, y, z, 0.16, 0.24, 0.08, fixture, 'light')
  }
  function post(x: number, z: number, top: number, r = 0.29, base = 0) {
    cyl(x, (top + base) / 2, z, r, top - base, lime, 10)
    cyl(x, top - 0.18, z, r * 1.35, 0.29, cream, 10)
    cyl(x, top - 0.395, z, r * 1.16, 0.069, '#a58152', 10, 'metal')
    cyl(x, base + 0.49, z, r * 1.15, 0.1, cream, 10)
    cyl(x, base + 0.2, z, r * 1.35, 0.36, cream, 10)
  }
  function dome(x: number, y: number, z: number, r: number) {
    cyl(x, y - 0.11, z, r * 1.16, 0.28, blue, 24)
    cyl(x, y + 0.095, z, r * 1.06, 0.19, cream, 24)
    cyl(x, y + 0.195, z, r * 1.04, 0.059, '#af9168', 24, 'metal')
    piece(cupola, x, y + 0.19, z, r, r * 0.84, r, '#587989', 'metal')
    cyl(x, y + r * 0.88 + 0.14, z, 0.095, 0.69, '#ba9c72', 8, 'metal')
    cyl(x, y + r * 0.88 + 0.5, z, 0.19, 0.14, '#d7bc90', 8, 'metal')
  }
  function rim(x: number, y: number, z: number, w: number, d: number, h = 0.62) {
    for (const side of [-1, 1]) {
      box(x, y + h / 2, z + (side * d) / 2, w + 0.18, h, 0.18)
      box(x + (side * w) / 2, y + h / 2, z, 0.19, h, d)
    }
  }
  function panels(x: number, y: number, z: number, w: number, d: number, n: number) {
    const gap = d / n
    for (let i = 0; i < n; i++) {
      const lz = z - d / 2 + gap * (i + 0.5)
      box(x, y + 0.17, lz, w, 0.34, gap * 0.75, '#535d60')
      piece(
        groundShape,
        x,
        y + 0.35,
        lz,
        w,
        1,
        gap * 0.75,
        '#ffffff',
        'solar',
        Math.max(1, Math.round(w / 3)),
        1,
      )
    }
  }
  function arcBand(
    r: number,
    y: number,
    h: number,
    start: number,
    end: number,
    tint = lime,
    n = 24,
  ) {
    piece(tube(n, start, end - start), 0, y, 0, r, h, r, tint, tint === roof ? 'paving' : 'plaster')
    // Seal the two radial faces of partial cylinder sectors.
    for (const [a, sign] of [
      [start, -1],
      [end, 1],
    ]) {
      frame(0, 0, a + (sign * PI) / 2, () => wall((-sign * r) / 2, y, 0, r, h, tint, 'plaster'))
    }
  }
  function railLine(width: number, y: number, z: number, steps: number) {
    box(0, y + 0.05, z, width, 0.1, 0.11, rail)
    box(0, y + 1, z, width, 0.085, 0.11, rail)
    box(0, y + 0.8, z, width, 0.042, 0.063, rail)
    box(0, y + 1.063, z, width, 0.041, 0.115, '#a08866', 'metal')
    for (let i = 0; i <= steps; i++)
      box(width * (i / steps - 0.5), y + 0.51, z, 0.047, 0.98, 0.052, rail)
  }
  function canopy(w: number, z: number, h: number, d: number, base: number) {
    box(0, h, z, w, 0.38, d, cream)
    for (const side of [-1, 1]) {
      post(w * 0.39 * side, z + d * 0.38, h, 0.36, base)
      box(w * 0.5 * side, h + 0.33, z, 0.24, 0.36, d, lime)
    }
    for (let i = 0; i <= 10; i++) box(w * (i / 10 - 0.5), h + 0.28, z, 0.26, 0.29, d - 0.36, wood)
    for (let i = 0; i <= 8; i++) box(0, h + 0.34, z + d * (i / 8 - 0.5), w, 0.26, 0.24, wood)
    box(0, h + 0.15, z + d / 2 + 0.08, w + 0.26, 0.87, 0.21, lime)
    if (night) {
      wall(0, h - 0.13, z + d / 2 + 0.21, w, 0.088, cove, 'light')
      for (const side of [-1, 1]) {
        wall(w * 0.39 * side, h * 0.65, z + d * 0.38 + 0.4, 1.61, h * 0.8, '#fff', 'glow')
        piece(groundShape, w * 0.39 * side, base + 0.08, z + d * 0.38, 6, 1, 5, '#fff', 'glow')
      }
    }
    for (const s of [-1, 1]) {
      planter(s * (w * 0.5 - 0.65), base, z + d * 0.24, 0.56)
      shadow(s * w * 0.39, z + d * 0.38, 2.4, 2.4, base + 0.025)
    }
    for (let i = 0; i < 6; i++)
      box(
        0,
        (base * (1 - i / 6)) / 2,
        z + d / 2 + i * 0.36,
        w - 1.2,
        base * (1 - i / 6),
        0.37,
        i % 2 ? cream : roof,
      )
  }

  // Triple-height circular reception with two stepped wings and the coffered porte cochère.
  const fanlight = new T.CircleGeometry(1, 16, 0, PI)
  const archTrim = new T.RingGeometry(0.94, 1.04, 16, 1, 0, PI)
  const skyTrim = '#9fbecb'
  function archedGlass(base: number, z: number, width: number, height: number) {
    const r = width / 2,
      spring = base + height - r
    glass(0, (base + spring) / 2, z, width, spring - base)
    piece(fanlight, 0, spring, z, r, r, 1, night ? cream : skyTrim, 'pane', 0.246, 1, 0.002)
    piece(archTrim, 0, spring, z + 0.025, r, r, 1, skyTrim, 'metal')
    piece(archTrim, 0, spring, z + 0.025, r * 0.54, r * 0.54, 1, skyTrim, 'metal')
    wall(0, spring, z + 0.04, width, 0.075, skyTrim, 'metal')
    for (const side of [-1, 1])
      wall(side * r, (base + spring) / 2, z + 0.03, 0.085, spring - base, skyTrim, 'metal')
  }
  site(745, 529, 0, () => {
    shadow(0, 0, 54, 54)
    cyl(0, 4.4, 0, 14.45, 9.4, lime, 64)
    cyl(0, 0.55, 0, 15, 1.12, cream, 64)
    cyl(0, 9.16, 0, 14.8, 0.31, cream, 64)
    cyl(0, 5.44, 0, 14.72, 0.25, lime, 64)
    cyl(0, 9.8, 0, 13.6, 1.12, roof, 64)
    cyl(0, 10.5, 0, 13.91, 0.43, lime, 64)
    cyl(0, 10.75, 0, 12.75, 0.13, '#c5b7a5', 64, 'paving')
    // The enclosed western half has a continuous glazed front under a white overhang.
    const start = 0.24 - PI
    arcBand(10.46, 12.02, 2.56, start, 0.24, '#a05841', 36)
    arcBand(10.97, 13.35, 0.34, start, 0.24, lime, 36)
    for (let i = 0; i < 18; i++)
      frame(0, 0, start + ((i + 0.5) * PI) / 18, () => {
        piece(
          planeShape,
          0,
          12.01,
          10.5,
          1.72,
          2.32,
          1,
          night ? cream : '#987364',
          'pane',
          0.246,
          1,
          0.002,
        )
        box(-0.9, 12.01, 10.48, 0.15, 2.41, 0.21, '#b66846')
        if (night) wall(0, 13.15, 10.55, 1.84, 0.065, cove, 'light')
      })
    // The two blue shades sit on the open eastern terrace.
    for (const [x, z] of [
      [6.8, 0.04],
      [5.3, 4.83],
    ]) {
      for (const s of [-1, 1]) box(x + s * 1.7, 12.01, z, 0.095, 2.4, 0.095, bronze)
      box(x, 13.21, z, 4.28, 0.14, 4.08, '#749ab2')
    }
    for (let j = 0; j < 5; j++)
      frame(0, 0, 0.52 + j * 0.54, () => {
        shadow(0, 6.28, 4, 3.71, 10.84)
        cyl(0, 11.23, 6.28, 0.085, 0.78, bronze, 8)
        cyl(0, 11.68, 6.28, 0.89, 0.13, '#906f52', 12)
        for (const sign of [-1, 1]) {
          box(sign * 1.17, 11.1, 6.28, 0.55, 0.48, 0.56, wood)
          box(sign * 1.17, 11.37, 6.28, 0.57, 0.12, 0.59, cream)
          box(sign * 1.44, 11.54, 6.28, 0.08, 0.68, 0.6, bronze)
        }
        planter(1.72, 10.83, 9.14, 0.64)
        if (night) {
          cyl(0, 11.88, 6.28, 0.099, 0.29, fixture, 8, 'light')
          piece(groundShape, 0, 11.91, 6.28, 2, 1, 2, '#fff', 'glow')
        }
      })
    // Window rhythm wraps around the full-height lobby.
    for (let i = 0; i < 24; i++) {
      frame(0, 0, (tau * i) / 24, () => {
        if (i === 14) archedGlass(0.96, 14.66, 3.24, 4.51)
        else if (i === 13 || i === 15) glass(0, 5.12, 14.76, 2.83, 7.78)
        else {
          glass(0, 3.13, 14.48, 2.92, 3.94)
          glass(0, 7.28, 14.48, 2.9, 3.23)
        }
        box(-1.75, 5.04, 14.39, 0.31, 8.94, 0.45)
        if (night) {
          wall(0, 9.18, 14.84, 3.93, 0.12, cove, 'light')
          wall(-1.68, 7.2, 14.77, 0.91, 4.23, '#fff', 'glow')
        }
        lamp(-1.75, 4.25, 14.65, 1.65)
      })
    }
    for (const [theta, half, r, n] of [
      [-1.02, 0.79, 20.9, 11],
      [2.36, 0.6, 18.3, 8],
    ])
      frame(0, 0, theta, () => {
        arcBand(r + 0.5, 2.63, 5.72, -half, half, cream)
        arcBand(r + 0.95, 5.54, 0.36, -half - 0.018, half + 0.018, lime)
        arcBand(r + 0.67, 5.79, 0.18, -half, half, lime)
        arcBand(r + 0.69, 0.44, 0.76, -half - 0.015, half + 0.015, cream)
        for (let i = 0; i < n; i++) {
          frame(0, 0, -half + ((i + 0.5) * half * 2) / n, () => {
            archedGlass(1, r + 0.56, 2.42, 4.13)
            box(-1.37, 3.03, r + 0.61, 0.34, 4.81, 0.3)
            box(0, 0.96, r + 0.59, 2.64, 0.14, 0.38, lime)
            if (i % 2 === 0) planter(0, 5.91, r - 1.14, 0.63)
            railLine(2 * (r + 0.64) * Math.tan(half / n), 5.89, r + 0.64, 6)
            if (night) {
              wall(0, 5.4, r + 1, 3.1, 0.1, cove, 'light')
              wall(-1.42, 3.86, r + 0.97, 1.12, 3.28, '#fff', 'glow')
            }
            if (i % 2 === 1) {
              cyl(0, 6.31, r - 2.53, 0.64, 0.14, bronze, 10)
              cyl(0, 6.11, r - 2.53, 0.09, 0.48, rail, 8)
              for (const sign of [-1, 1]) {
                box(sign, 6.08, r - 2.53, 0.42, 0.46, 0.52, wood)
                box(sign * 1.19, 6.55, r - 2.53, 0.08, 0.69, 0.52, bronze)
              }
            }
          })
        }
      })
    // Terracotta pergola ribs follow the curved edge above the entrances.
    for (let i = 0; i < 64; i++) {
      frame(0, 0, (tau * i) / 64, () => {
        box(0, 11.05, 13.74, 1.38, 0.81, 0.22, lime)
        box(0, 9.34, 14.56, 0.24, 0.29, 2.1, '#b46140')
        box(0, 9.44, 15.61, 1.55, 0.32, 0.24, lime)
      })
    }
    frame(0, 0, -2.62, () => {
      canopy(10.7, 18.54, 5.94, 9.9, 0.88)
      box(0, 0.43, 18.31, 10, 0.86, 10.42, cream, 'paving')
      box(0, 6.73, 23.32, 10.98, 1.36, 0.3)
      wall(0, 6.77, 23.5, 9.6, 1.21, lime, 'lattice', 2)
      for (let i = -3; i <= 3; i++) {
        box(i * 1.12, 5.65, 18.77, 0.18, 0.28, 9.14, '#af5a36')
        box(0, 5.66, 18.77 + i * 1.28, 6.87, 0.27, 0.18, '#af5a36')
      }
      for (const s of [-1, 1]) {
        lamp(s * 3.94, 5.27, 22.72, 1.8)
        box(s * 6.25, 0.58, 17.6, 1.86, 1.07, 7.58, '#454d50')
        box(s * 6.25, 1.13, 17.6, 1.68, 0.04, 7.31, '#567e80', 'metal')
      }
    })
    frame(0, 0, 1.72, () => canopy(5, 17.35, 4.9, 6.1, 0.47))
  })

  // Banquet hall. A straight high roof meets a curved colonnade on the lawn side.
  site(839, 678, 0.46, () => {
    shadow(0, 0, 60, 54)
    cyl(0, 2.68, 0, 21.13, 5.87, lime, 48)
    cyl(0, 5.69, 0, 21.56, 0.38, cream, 48)
    cyl(0, 5.9, 0, 20.99, 0.12, roof, 48, 'paving')
    for (let i = 0; i < 30; i++)
      frame(0, 0, (tau * i) / 30, () => {
        glass(0, 2.72, 21.16, 3.66, 4.44)
        box(-2.04, 2.92, 21.12, 0.41, 5.76, 0.62)
        box(0, 5.99, 21.22, 4.52, 0.34, 0.24, cream)
        lamp(-2.05, 4.4, 21.48, 1.46)
        if (night) wall(0, 5.78, 21.59, 4.57, 0.09, cove, 'light')
      })
    // The hall is offset east of the centre of the curved lawn-facing terrace.
    const hallX = 5.95,
      hallZ = -0.72
    box(hallX, 5.91, hallZ, 27.2, 12.24, 29.15, lime)
    box(hallX, 12.13, hallZ, 27.66, 0.27, 29.62, cream)
    box(hallX, 12.33, hallZ, 26.9, 0.29, 28.94, lime)
    box(hallX, 12.59, hallZ - 10.81, 26.9, 0.29, 7.26, lime)
    box(hallX, 12.5, hallZ - 7.1, 26.9, 0.13, 0.25, '#a8a59c')
    rim(hallX, 12.22, hallZ, 27.4, 29.36)
    for (const side of [-1, 1]) {
      frame(hallX, hallZ, side === 1 ? 0 : PI, () => {
        for (let j = -4; j <= 4; j++) {
          const dx = j * 2.92
          box(dx, 8.91, 14.61, 2.64, 4.33, 0.15, cream)
          box(dx, 8.91, 14.71, 2.28, 3.91, 0.12, roof)
          box(dx, 8.91, 14.8, 1.77, 3.48, 0.09, lime)
          lamp(dx, 7, 14.93, 1.38)
          for (const sign of [-1, 1])
            box(dx + sign * 0.94, 8.91, 14.86, 0.041, 3.52, 0.055, '#ae8d62', 'metal')
          if (Math.abs(j) < 3) planter(dx, 5.99, 15.81, 0.43)
          if (night) wall(dx, 8.2, 14.96, 2.57, 5.4, '#fff', 'glow')
        }
        box(0, 11.51, 14.67, 27.41, 0.29, 0.54, lime)
        if (night) wall(0, 11.37, 14.96, 27.4, 0.1, cove, 'light')
      })
      frame(hallX, hallZ, (side * PI) / 2, () => {
        for (let j = -4; j <= 4; j++) {
          glass(j * 3.15, 8.67, 13.63, 2.49, 4.39)
          box(j * 3.15 + 1.44, 8.87, 13.64, 0.49, 5.94, 0.48)
          if (night) wall(j * 3.15, 11.24, 13.97, 3.17, 0.11, cove, 'light')
        }
      })
    }
    frame(0, 0, -1.54, () => {
      canopy(10.28, 22.26, 5.37, 6.12, 0.6)
      box(0, 0.3, 22, 9.9, 0.58, 6.56, cream)
    })
  })
  // The southern service wing narrows between the garden walk and the access road.
  site(865, 774, 0, () => {
    const wedge = new T.BoxGeometry()
    const corners = wedge.attributes.position
    for (let i = 0; i < corners.count; i++) {
      const east = corners.getX(i) > 0
      const southEnd = corners.getZ(i) > 0
      const x = southEnd ? (east ? 874 : 857) : east ? 932 : 848
      const z = southEnd ? 828 : east ? 721 : 735
      corners.setX(i, (x - 865) * metre)
      corners.setZ(i, (z - 774) * metre)
    }
    wedge.computeVertexNormals()
    piece(wedge, 0, 2.55, 0, 1, 5.41, 1, cream)
    piece(wedge, 0, 5.33, 0, 1.025, 0.32, 1.02, lime)
    roofUnit(0.75, 5.49, -1.6)
    roofUnit(6.56, 5.49, -6.85)
  })
  // Five bays flank each pool-facing stair. The stone fins kink at the middle balcony.
  const fin = new T.BoxGeometry(1, 1, 1, 1, 2, 1)
  const profile = fin.attributes.position
  for (let i = 0; i < profile.count; i++) {
    if (profile.getY(i) === 0) profile.setX(i, profile.getX(i) - 0.7)
  }
  fin.computeVertexNormals()
  function wing(x1: number, z1: number, x2: number, z2: number, north: boolean) {
    const length = Math.hypot(x2 - x1, z2 - z1) * metre
    const heading = Math.atan2(z1 - z2, x2 - x1)
    site((x1 + x2) / 2, (z1 + z2) / 2, heading, () => {
      const step = (length / 2 - 6.1) / 5
      box(0, 5.74, -0.77, length, 11.76, 11.74)
      box(0, 5.22, 5.09, length, 10.66, 0.34, '#b8a891')
      box(0, 11.69, 0, length + 0.28, 0.31, 14.14)
      box(0, 11.94, 0, length + 0.42, 0.21, 14.27)
      rim(0, 12.02, 0, length, 13.9, 0.4)
      box(0, 12.49, 6.95, length, 0.15, 0.26, '#305580')
      box(0, 12.04, 0, length - 0.17, 0.08, 13.44, cream)
      // Separate transverse solar banks leave the dome and skylight clear.
      frame(0, 0, PI / 2, () => {
        for (const side of [-1, 1]) {
          panels(-1.18, 12.1, side * 16.56, 10.2, 12.56, 2)
          panels(-2.71, 12.1, side * 7.19, 7.21, 5.94, 1)
          panels(-2.11, 12.1, side * 25.76, 8.4, 5.53, 1)
        }
        box(3.13, 12.48, 0, 5.16, 0.82, 5.4, lime)
        box(3.13, 12.94, 0, 4.79, 0.12, 4.98, '#89aabc', 'metal')
        for (let i = -2; i <= 2; i++) box(3.13, 13.04, i, 4.83, 0.089, 0.067, skyTrim)
      })
      for (const side of [-1, 1]) {
        shadow((side * length) / 4, 0, length * 0.77, 25)
        for (const bay of [1, 3])
          piece(
            fin,
            side * (3.71 + step * bay),
            5.89,
            7.21,
            0.87,
            11.23,
            0.91,
            '#ae9b85',
            'stone',
            0.3,
            3,
          )
        // One shared turret at the joint. The adjoining end walls are internal.
        const joint = north ? side === 1 : side === -1
        if (joint && !north) continue
        const end = side * (length * 0.5 - (joint ? 0 : 1.3))
        cyl(end, 6.25, 6.3, 1.66, 12.66, lime, 20)
        dome(end, 12.58, 6.3, 1.43)
        if (joint) continue
        frame(side * length * 0.5, 0, (side * PI) / 2, () => {
          for (const i of [-3, 0, 3]) {
            box(i, 5.99, 0.03, 0.24, 11.4, 0.28, cream)
            for (let k = 0; k < 3; k++) {
              box(i + 1.26, 2.19 + 3.64 * k, 0.12, 1.22, 2.04, 0.19, cream)
              glass(i + 1.26, 2.21 + 3.64 * k, 0.25, 1.05, 1.86)
            }
          }
        })
      }
      for (let k = 0; k < 3; k++) {
        const floor = 0.42 + 3.64 * k
        for (const side of [-1, 1]) {
          const span = length / 2 - 3.56
          const centre = side * (3.56 + span / 2)
          box(centre, floor - 0.12, 6.06, span, 0.33, 2.24, cream)
          box(centre, floor - 0.12, 6.95, span, 0.76, 0.52, lime)
          box(centre, floor + 0.19, 6.18, span, 0.08, 1.33, '#a29078')
          for (let j = 0; j < 5; j++)
            frame(side * (3.71 + step * (j + 0.5)), 0, 0, () => {
              box(-side * step * 0.5, floor + 1.85, 6.04, 0.34, 3.42, 2.16, lime)
              glass(0, floor + 1.57, 5.29, step - 1.19, 2.62, true)
              box(0, floor + 1.58, 5.35, 0.083, 2.68, 0.12, skyTrim)
              box(0, floor + 3.19, 6.11, step - 0.32, 0.12, 1.61, '#c4a683')
              for (const y of [0.36, 1.04, 1.22])
                box(0, floor + y, 7.03, step, 0.065, 0.08, skyTrim)
              for (let bar = -4; bar <= 4; bar++)
                box(bar * 0.1 * step, floor + 0.77, 7.03, 0.049, 0.94, 0.06, skyTrim)
              if ((j + k) % 3 !== 0) balconyFurniture(floor, side)
              else planter(-side * 1.28, floor + 0.24, 6.32, 0.47)
              if (night && (j + k) % 2 === 1)
                wall(0, floor + 0.48, 5.68, 2.65, 0.96, '#ffffff', 'glow')
              lamp(0, floor + 3.01, 5.68, 1.97)
              if (night) wall(0, floor + 3.09, 5.7, step - 0.34, 0.068, cove, 'light')
              frame(0, 0, PI, () => {
                glass(0, floor + 1.82, 6.68, step * 0.65, 1.98, true)
                box(0, floor + 0.84, 6.79, step * 0.79, 0.23, 0.35)
              })
            })
        }
      }
      if (night) wall(0, 11.78, 7.12, length, 0.085, cove, 'light')
      // Faceted white stair bay with a double-height entrance and paired upper lights.
      const stairZ = 4.69
      frame(0, stairZ, PI / 8, () => cyl(0, 6.72, 0, 4.08, 13.61, lime, 8))
      frame(0, stairZ, 0, () => {
        archedGlass(0.49, 3.81, 2.52, 5.88)
        for (const s of [-1, 1]) glass(s * 0.71, 9.87, 3.81, 1.16, 4.12)
      })
      for (const side of [-1, 1]) {
        frame(0, stairZ, (side * PI) / 4, () => {
          archedGlass(4.58, 3.81, 1.02, 2.19)
          glass(0, 9.87, 3.81, 1.42, 4.12)
          lamp(0, 3.08, 3.86, 1.56)
        })
      }
      const domeZ = north ? 2.23 : 4.04
      cyl(0, 12.86, domeZ, 3.77, 1.59, lime, 32)
      dome(0, 13.72, domeZ, 3.24)
      for (let i = 0; i < 4; i++) box(0, 0.36 - i * 0.1, 8.6 + i * 0.31, 4.88, 0.29, 0.43, cream)
    })
  }
  wing(722, 993, 686, 1205, true)
  wing(686, 1205, 653, 1421, false)
  // Staggered service roofs follow the three different bearings behind the guest wing.
  for (const [x, z, yaw, w, d, rows] of [
    [779, 1203, -0.25, 14.6, 25.4, 4],
    [744, 1409, -0.055, 11.6, 20.3, 3],
    [701, 1366, -0.146, 8.1, 29.8, 5],
  ]) {
    site(x, z, yaw, () => {
      box(0, 2.58, 0, w, 5.25, d, cream)
      box(0, 5.24, 0, w + 0.38, 0.29, d + 0.41, lime)
      rim(0, 5.29, 0, w, d, 0.52)
      panels(0, 5.39, 0, w - 1, d - 1.32, rows)
      for (const side of [-1, 1])
        frame(0, 0, (side * PI) / 2, () => {
          for (let i = 0; i < d - 4; i += 3.1)
            glass(i - d / 2 + 2, 3.1, w / 2 + 0.04, 1.66, 2.25, true)
        })
    })
  }

  // Trace the four roof outlines separately. The first has an open light well,
  // the two middle blocks step around the pool and the north end tapers away.
  const cobalt = '#1c438b',
    indigo = '#172e5a'
  const base = terraceHeight
  const origin: Point = [480, 1050]
  const surface = (g: T.BufferGeometry, y: number, tint = lime, finish: Surface = 'plaster') =>
    piece(g, 0, y, 0, 1, 1, 1, tint, finish)

  site(...origin, 0, () => {
    const walk = outline(terrace, origin)
    surface(walk.strip(-0.12, base), 0, '#ebdfca', 'stone')
    surface(walk.slab(), base, '#dfd4c7', 'paving')
    surface(walk.strip(base - 0.08, base + 0.09, 0.05), 0, cream)
    // Curving railing along the pool overlook, ending at the stair.
    for (let i = 3 * walk.steps; i < 14 * walk.steps; i++) {
      const a = walk.station(i / walk.steps),
        b = walk.station((i + 1) / walk.steps)
      if (Math.hypot(a.x - (588 - origin[0]) * metre, a.z - (1051 - origin[1]) * metre) < 2.4)
        continue
      const dx = b.x - a.x,
        dz = b.z - a.z,
        span = Math.hypot(dx, dz)
      frame((a.x + b.x) / 2, (a.z + b.z) / 2, Math.atan2(-dz, dx), () => {
        for (const h of [0.18, 0.92])
          box(0, base + h, 0, span + 0.05, 0.049, 0.062, cobalt, 'metal')
        const bars = Math.ceil(span / 0.29)
        for (let k = 0; k < bars; k++)
          box(span * (k / bars - 0.5), base + 0.47, 0, 0.034, 0.94, 0.035, indigo, 'metal')
      })
    }
  })
  site(471, 1169, 0, () => {
    cyl(0, base + 0.08, 0, 5.58, 0.19, cream, 40)
    cyl(0, base + 0.18, 0, 5.37, 0.04, '#779048', 40)
  })
  // Blue tile risers on the walk up from the gardens.
  for (const [u, v, yaw] of stairs) {
    site(u, v, yaw, () => {
      for (let i = 0; i < stepCount; i++) {
        const h = (base * (stepCount - i)) / stepCount
        box(0, h / 2 - 0.035, i * tread, 3.24, h, 0.34, cobalt)
        box(0, h - 0.025, i * tread, 3.33, 0.065, 0.35, cream)
      }
    })
  }

  const arch = new T.Shape()
  arch.moveTo(-0.61, 0)
  arch.lineTo(0.61, 0)
  arch.absarc(0, 1.22, 0.61, 0, PI, false)
  arch.closePath()
  const door = new T.ShapeGeometry(arch, 8)
  function courtyard(w: number, pool: boolean) {
    // Local +z faces out from a cottage door. The double curve in the stone
    // enclosure leaves a planted pocket on each side of the blue gate.
    const y = base + 0.46,
      depth = pool ? 4.7 : 3.2
    box(0, y - 0.24, depth / 2 - 0.36, w, 0.48, depth + 0.32, '#dfc9a9', 'paving')
    box(0, y + 0.012, depth / 2, 1.26, 0.04, depth, '#ebd3b0', 'paving')
    if (pool) {
      box(1.67, y + 0.01, depth / 2, 1.74, 0.04, depth - 0.5, '#849353')
      piece(tube(24), -1.67, y + 0.07, 2.1, 1.05, 0.12, 2.15, '#b67653')
      piece(tube(24), -1.67, y + 0.13, 2.1, 0.91, 0.05, 2.01, '#208abc', 'metal')
    }
    for (const side of [-1, 1]) {
      const shift = w / 2
      box(shift * side, y + 0.91, depth / 2 - 0.04, 0.22, 1.92, depth + 0.24, cream, 'stone')
      const l = shift - 0.61
      for (let j = 0; j < 5; j++) {
        const t = (j + 0.5) / 5
        const h = 1.79 + 0.22 * Math.sin(t * PI) + 0.12 * t
        frame(
          side * (0.61 + l * t),
          depth + 0.32 * sin(t * PI),
          -side * Math.atan(((0.32 * PI) / l) * cos(t * PI)),
          () => {
            const width = l / 5 + 0.12
            box(0, y + h / 2, 0, width, h, 0.28, lime, 'stone')
            box(0, y + h, 0, width, 0.066, 0.33, cream)
          },
        )
      }
      planter(side * 1.49, base, depth + 0.89, 0.54)
      lamp(side * 0.83, y + 1.43, depth + 0.32, 1.15)
    }
    piece(door, 0, y, depth + 0.04, 1, 1, 1, cobalt)
    for (let j = -3; j <= 3; j++) {
      const h = 1.22 + Math.sqrt(0.37 - (j * 0.164) ** 2)
      box(j * 0.164, y + h / 2, depth + 0.055, 0.014, h, 0.019, indigo, 'metal')
    }
    for (const h of [0.36, 1.18]) box(0, y + h, depth + 0.076, 1.21, 0.053, 0.056, indigo, 'metal')
    for (let i = 0; i < 3; i++) {
      const h = (3 - i) * 0.15
      box(0, base + h / 2, depth + 0.25 + i * 0.31, 1.59, h, 0.32, cobalt)
      box(0, base + h, depth + 0.25 + i * 0.31, 1.63, 0.041, 0.34, cream)
    }
    shadow(0, depth, w + 1.1, 4.1, base + 0.022)
  }

  type Block = {
    plan: Point[]
    balconies: Point[]
    windows: number[]
    gates: number[]
    pools: number[]
    vents: Point[]
    well?: boolean
  }
  const blocks: Block[] = [
    {
      plan: [
        [357, 1095],
        [359, 1107],
        [373, 1118],
        [393, 1116],
        [405, 1127],
        [422, 1122],
        [442, 1122],
        [454, 1114],
        [452, 1102],
        [441, 1086],
        [412, 1086],
        [393, 1073],
        [372, 1066],
        [362, 1077],
      ],
      balconies: [
        [2.2, 3.45],
        [5.05, 6.35],
      ],
      windows: [0, 1.7, 3, 4.4, 5.8, 7.2, 9.5, 11.5, 12.8],
      gates: [1.15, 3.5, 5.6],
      pools: [10.4, 11.8],
      vents: [
        [423, 1097],
        [431, 1097],
        [383, 1085],
      ],
      well: true,
    },
    {
      plan: [
        [455, 1085],
        [459, 1100],
        [471, 1108],
        [489, 1097],
        [504, 1094],
        [516, 1082],
        [532, 1078],
        [542, 1065],
        [556, 1052],
        [553, 1037],
        [541, 1026],
        [525, 1030],
        [510, 1046],
        [496, 1058],
        [478, 1063],
        [461, 1070],
      ],
      balconies: [
        [2.48, 4.21],
        [4.91, 6.69],
      ],
      windows: [1.3, 3.3, 5.8, 7.9, 10, 11.6, 13.3, 14.5],
      gates: [2.16, 3.66, 5.33, 6.83],
      pools: [11.8, 13.6],
      vents: [
        [473, 1082],
        [481, 1082],
        [520, 1058],
        [528, 1058],
        [536, 1058],
      ],
    },
    {
      plan: [
        [544, 1004],
        [549, 1021],
        [565, 1031],
        [574, 1022],
        [576, 1007],
        [583, 986],
        [576, 975],
        [560, 975],
        [550, 987],
      ],
      balconies: [
        [2.5, 3.9],
        [4.2, 5.5],
      ],
      windows: [1.6, 3.3, 4.9, 6.4, 8.3],
      gates: [3, 4.7],
      pools: [0, 8.3],
      vents: [
        [560, 997],
        [568, 997],
        [560, 1005],
      ],
    },
    {
      plan: [
        [553, 970],
        [570, 970],
        [584, 962],
        [586, 948],
        [579, 934],
        [566, 943],
      ],
      balconies: [[1.3, 2.6]],
      windows: [0.8, 2, 3.8, 5],
      gates: [2.35],
      pools: [5],
      vents: [[572, 954]],
    },
  ]
  blocks.forEach(({ plan, balconies, windows, gates, pools, vents, well }, block) =>
    site(...origin, 0, () => {
      const curve = outline(plan, origin)
      const along = (t: number, draw: () => void) => {
        const { x, z, yaw } = curve.station(t)
        frame(x, z, yaw, draw)
      }
      const roofLevel = block === 3 ? 7.3 : block === 2 ? 9.68 : 10.02
      const wave = (t: number) => 0.18 * sin(t * tau) + 0.09 * sin((t * tau * 3) / plan.length)
      const sill = (t: number) => 4.46 + wave(t) * 0.85
      const lintel = (t: number) => 6.29 + wave(t)
      const soffit = (t: number) => 3.29 + wave(t)
      const recess = (t: number) => {
        const bay = balconies.find(([a, b]) => a <= t && t <= b)
        return bay ? -1.53 * Math.min(1, (t - bay[0]) * 4, (bay[1] - t) * 4) : 0
      }
      const opening = well
        ? { x: (389 - origin[0]) * metre, z: (1103 - origin[1]) * metre, r: 1.72 }
        : undefined
      surface(curve.strip(0, soffit, -0.39), base, '#e3ddce')
      surface(curve.strip(soffit, soffit, -0.39, 0.29), base, cream)
      surface(curve.strip(soffit, sill, 0.29, 0.11), base)
      surface(curve.strip(sill, sill, 0.11, recess), base, cream)
      // Recessed loggias are open to the sky only on one side. Bake their
      // depth shading into the same facade buffer, including on overcast faces.
      const loggia = curve.strip(sill, lintel, recess)
      const occlusion = Array.from({ length: (curve.count + 1) * 2 }, (_, i) => {
        const depth = -recess((Math.floor(i / 2) % curve.count) / curve.steps)
        return 1 - depth * (i % 2 ? 0.45 : 0.31)
      })
      loggia.setAttribute('occlusion', new T.Float32BufferAttribute(occlusion, 1))
      surface(loggia, base)
      surface(curve.strip(lintel, lintel, recess, 0.11), base, cream)
      surface(curve.strip(lintel, roofLevel + 0.41, 0.11, 0), base)
      surface(curve.strip(roofLevel + 0.41, roofLevel + 0.41, 0, -0.19), base)
      surface(curve.strip(roofLevel + 0.41, roofLevel, -0.19), base, cream)
      surface(curve.slab(opening), base + roofLevel, '#eee7dd', 'paving')
      if (opening) {
        const well = outline(
          Array.from({ length: 12 }, (_, j) => [
            389 - 6.34 * sin((j * PI) / 6),
            1103 + 6.34 * cos((j * PI) / 6),
          ]),
          origin,
          2,
        )
        surface(well.strip(0, roofLevel + 0.21), base, cream)
        surface(well.strip(roofLevel + 0.21, roofLevel + 0.21, 0, -0.16), base)
        surface(well.strip(roofLevel + 0.21, roofLevel, -0.16), base, cream)
        shadow(opening.x, opening.z, 5.5, 5.5, base + 0.06)
      }
      for (const [u, v] of vents)
        roofUnit((u - origin[0]) * metre, base + roofLevel, (v - origin[1]) * metre)
      for (const [a, b] of balconies) {
        along((a + b) / 2, () => {
          glass(0, base + 5.36, -1.35, 2.46, 2.09, true)
          box(0, base + 5.31, -1.29, 0.064, 2.04, 0.081, bronze)
          lamp(1.13, base + 5.97, -1.09, 1.74)
          planter(-1, base + 4.53, -0.48, 0.39)
        })
      }
      function windowBay(h: number, z: number, w: number) {
        box(0, base + h, z - 0.08, w + 0.15, 1.51, 0.33, indigo)
        glass(0, base + h, z + 0.096, w, 1.35, true)
        for (const fraction of [-0.25, 0, 0.25])
          box(w * fraction, base + h, z + 0.118, 0.042, 1.36, 0.055, cobalt)
        box(0, base + h - 0.77, z, w + 0.28, 0.074, 0.4, cream)
      }
      windows.forEach((t, i) =>
        along(t, () => {
          if (block !== 3) windowBay(roofLevel - 1.72, 0.12, i % 3 === 0 ? 1.15 : 1.65)
          if (!balconies.some(([a, b]) => t > a - 0.28 && t < b + 0.28) && i % 2 === 0)
            windowBay(5.31, 0.14, 1.21)
        }),
      )
      // Fill the pockets between adjacent courtyards with masonry and greenery.
      for (let i = 1; i < gates.length; i++) {
        const corners = [i - 1, i].map((j) => {
          const { x, z, yaw } = curve.station(gates[j])
          const side = j === i ? -1 : 1
          return [
            x + side * 3.26 * cos(yaw) + 3.2 * sin(yaw),
            z - side * 3.26 * sin(yaw) + 3.2 * cos(yaw),
          ]
        })
        const [[x, z], [u, v]] = corners
        const span = Math.hypot(u - x, v - z)
        if (span < 0.28 || span > 9.2) continue
        frame((x + u) / 2, (z + v) / 2, Math.atan2(z - v, u - x), () => {
          box(0, base + 1.12, 0, span + 0.18, 2.26, 0.27, cream, 'stone')
          box(0, base + 2.27, 0, span + 0.22, 0.083, 0.32, lime)
          if (span > 1.7) planter(0, base, 0.7, 0.68)
        })
      }
      // Scattered cobalt teardrops are set into the plaster in chevron groups.
      const drop = tube(8)
        .clone()
        .rotateX(PI / 2)
      for (const [a, b] of balconies)
        for (const side of [-1, 1]) {
          const t = side > 0 ? b + 0.29 : a - 0.29
          along(t, () => {
            for (const sign of [-1, 1])
              for (let j = 0; j < 3; j++) {
                piece(
                  drop,
                  side * j * 0.33,
                  base + 5.45 + sign * (0.65 + j * 0.37),
                  0.16,
                  0.078 - j * 0.014,
                  0.14 - j * 0.018,
                  0.18,
                  cobalt,
                  'metal',
                )
              }
          })
        }
      for (const t of [...gates, ...pools])
        along(t, () => {
          box(0, base + 1.64, -0.33, 1.45, 2.49, 0.22, indigo)
          box(0, base + 1.6, -0.19, 1.21, 2.33, 0.12, wood)
          box(0.38, base + 1.45, -0.09, 0.14, 0.079, 0.09, '#d8bc8e', 'metal')
          frame(-1.54, 0, 0, () => windowBay(1.92, -0.22, 1.18))
          lamp(0.93, base + 2.53, -0.14, 1.25)
          courtyard(pools.includes(t) ? 5.92 : 6.55, pools.includes(t))
        })
    }),
  )

  // Leaf-shaped pavilion and the curved terracotta canopy beside the cottages.
  site(620, 1002, 0, () => {
    const pavilion = outline(
      [
        [596, 1018],
        [614, 1020],
        [633, 1008],
        [645, 990],
        [636, 967],
        [625, 954],
        [612, 961],
        [604, 981],
      ],
      [620, 1002],
    )
    const canopy = outline(
      [
        [614, 1021],
        [628, 1030],
        [635, 1050],
        [645, 1043],
        [641, 1021],
        [653, 1003],
        [656, 978],
        [640, 958],
        [629, 956],
        [634, 980],
        [632, 997],
      ],
      [620, 1002],
    )
    shadow(0, 0, 24, 35)
    surface(pavilion.strip(-0.1, 5.16), 0, cream)
    surface(pavilion.slab(), 4.96, '#ede6d6', 'paving')
    surface(pavilion.strip(5.16, 5.16, 0, -0.28), 0)
    surface(pavilion.strip(5.16, 4.96, -0.28), 0)
    for (let i = 0; i < 8; i++) {
      const { x, z, yaw } = pavilion.station(i + 0.5)
      frame(x, z, yaw, () => {
        glass(0, 2.04, 0.11, 2.91, 3.34)
        lamp(1.5, 3.69, 0.13, 1.32)
      })
    }
    surface(canopy.strip(4.15, 4.47), 0, '#a65e43')
    surface(canopy.slab(), 4.47, '#d78c6c', 'paving')
    for (let i = 0; i < 9; i++) {
      const { x, z } = canopy.station(i)
      post(x, z, 4.19, 0.16)
    }
  })

  // Narrow off-highway canopy, guard booth and decorative latticework.
  site(556, 235, -2.06, () => {
    shadow(0, 0, 22, 12)
    for (const side of [-1, 1]) {
      box(6.87 * side, 2.3, 0, 0.96, 4.8, 3.66, lime, 'stone')
      box(6.87 * side, 4.78, 0, 1.29, 0.33, 3.91, lime)
      lamp(6.87 * side, 3.52, 1.89, 1.7)
    }
    box(0, 4.66, 0, 14.9, 0.5, 4.26, lime)
    box(0, 5.01, 0, 15.11, 0.23, 4.45, wood)
    box(0, 5.28, 2.13, 10.14, 1.41, 0.32, lime)
    wall(0, 5.29, 2.34, 9.91, 1.32, lime, 'lattice', 2)
    box(-8.99, 1.47, -0.13, 3.55, 3.14, 3.43, lime)
    box(-8.99, 2.12, -0.13, 3.69, 1.11, 3.51, ink)
    box(-8.99, 3.19, -0.13, 3.98, 0.31, 3.89, wood)
  })

  for (const [name, b] of [...batches, ...middle, ...south]) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(b.norm, 3))
    geo.setAttribute('color', new T.Uint8BufferAttribute(b.color, 4, true))
    geo.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2))
    geo.setIndex(b.index)
    const mesh = new T.Mesh(geo, mats[name])
    mesh.name = 'Buildings • ' + name
    mesh.castShadow = mesh.receiveShadow = [
      'plaster',
      'stone',
      'metal',
      'solar',
      'paving',
    ].includes(name)
    if (name === 'pane' && !night) mesh.receiveShadow = true
    if (name === 'glow') mesh.renderOrder = 2
    if (name === 'shade') mesh.renderOrder = -1
    group.add(mesh)
  }
  for (const k of Object.keys(mats) as Surface[]) {
    if (!batches.has(k)) {
      mats[k].map?.dispose()
      mats[k].dispose()
    }
  }
  return group
}
