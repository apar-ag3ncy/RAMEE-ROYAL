import { useEffect, useRef } from 'react'

type Context = CanvasRenderingContext2D

// Coordinates are in the illustrated map's 992 × 1586 space. Only its upper
// 1040 rows contain motion. The parent applies all pan and zoom transforms.
const lanes = [
  { x: -41, velocity: -41, cars: [274, 873] },
  { x: -25, velocity: -53, cars: [31, 422, 785] },
  { x: 25, velocity: 51, cars: [101, 467, 889] },
  { x: 39, velocity: 43, cars: [320, 682, 1050] },
]
const paint = ['#fff4e6', '#98b6c6', '#f7bb6a', '#ffede5', '#b3b5b2', '#ce6650']

// Composite the lamps just once. Each car points north until it is rotated
// to follow the tangent of its lane.
function carSprite(color: string, night: boolean) {
  const sprite = document.createElement('canvas')
  sprite.width = 64
  sprite.height = 128
  const ctx = sprite.getContext('2d')!
  ctx.scale(2, 2)
  ctx.translate(16, 42)
  if (night) {
    const beam = ctx.createLinearGradient(0, -7, 0, -40)
    beam.addColorStop(0, '#fff1bdbb')
    beam.addColorStop(0.48, '#ffcc753f')
    beam.addColorStop(1, '#ffcf8000')
    ctx.fillStyle = beam
    ctx.fill(new Path2D('M-3 -7L-14 -40L14 -40L3 -7Z'))
    for (const [y, tint] of [
      [-8, '#fff9d9'],
      [8, '#ff3c19'],
    ] as const) {
      const glow = ctx.createRadialGradient(0, y, 0, 0, y, 10)
      glow.addColorStop(0, tint + 'e0')
      glow.addColorStop(1, tint + '00')
      ctx.fillStyle = glow
      ctx.fillRect(-10, y - 10, 20, 20)
    }
  }
  ctx.shadowColor = '#0a111cec'
  ctx.shadowBlur = 3
  ctx.shadowOffsetY = 2
  ctx.fillStyle = color
  ctx.fill(new Path2D('M-3.6 -5Q-3.6 -7.6 0 -7.6T3.6 -5V6Q3.6 7.5 2 7.5H-2Q-3.6 7.5 -3.6 6Z'))
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#172c42'
  ctx.fill(new Path2D('M-3 -4.5H3L2.3 -.8H-2.3Z M-2.4 3H2.4L3 5.8H-3Z'))
  ctx.fillStyle = '#ffffffac'
  ctx.fillRect(-2.7, -4.4, 5.4, 0.8)
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#ff3223'
    ctx.fillRect(side * 2.3 - 0.9, 6.1, 1.8, 1.5)
    ctx.fillStyle = '#ffffdd'
    ctx.fillRect(side * 2.3 - 0.9, -7.6, 1.8, 1.5)
  }
  return sprite
}

// Exclude palms and the deck from the moving highlights.
const waterOutline =
  'M337 921 Q379 890 409 899 C464 910 476 970 438 1005 Q417 1024 389 1006 L396 981 L382 961 L352 969 L328 961Z'

function water(ctx: Context, pool: Path2D, t: number, night: boolean) {
  ctx.save()
  ctx.clip(pool)
  ctx.fillStyle = night ? '#abffff' : '#fff9cd'
  // Intersecting wave fronts cause small groups of reflections to catch
  // the sun in succession, with a slower roll over the top.
  for (let i = 0; i < 148; i++) {
    const x = 325 + ((i * 103) % 137) + 2 * Math.cos(t * 1.8 + i)
    const y = 894 + ((i * 61) % 125) + Math.sin(t + i)
    const light = (Math.sin(x * 0.19 + t * 3.1) + Math.cos(y * 0.34 - t * 4.7)) / 2
    if (light < 0.2) continue
    ctx.globalAlpha = light * light * (night ? 0.58 : 0.72)
    ctx.beginPath()
    ctx.ellipse(x, y, 1.1 + 4 * light, 0.8, -0.2 + 0.08 * Math.cos(t + i), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function flyPast(ctx: Context, t: number, dirty: number[]) {
  // Two kites glide on a broad arc, occasionally beating their wings.
  const phase = (t + 3) % 33
  if (phase > 19) return
  for (const bird of [0, 1]) {
    const progress = phase - bird * 0.86
    const x = 1050 - progress * 65
    const y = 620 - progress * 8 + Math.sin(progress * 0.49) * 47 + bird * 30
    dirty.push(Math.floor(x), Math.floor(y))
    const heading = Math.atan2(-8 + Math.cos(progress * 0.49) * 23, -65)
    const flap = Math.max(0, Math.sin(t * 1.2 + bird)) ** 5 * Math.sin(t * 18 + bird)
    for (const shadow of [true, false]) {
      ctx.save()
      ctx.translate(x + (shadow ? 43 : 0), y + (shadow ? 31 : 0))
      ctx.rotate(heading + Math.PI / 2)
      const size = (bird ? 0.77 : 1) * (shadow ? 0.75 : 1)
      ctx.scale(size * (1 - Math.abs(flap) * 0.38), size)
      ctx.fillStyle = shadow ? '#0c0d1966' : '#111825e6'
      ctx.beginPath()
      ctx.moveTo(0, -4)
      for (const side of [1, -1]) {
        ctx.quadraticCurveTo(6 * side, -5, 12 * side, flap * 3)
        ctx.quadraticCurveTo(7 * side, -1, 1.6 * side, 1.5)
        ctx.lineTo(2 * side, 5)
        ctx.lineTo(0, 4)
        ctx.lineTo(0, -4)
      }
      ctx.fill()
      ctx.restore()
    }
  }
}

export function MapLife({ night, paused }: { night: boolean; paused: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const elapsed = useRef(0)
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx || paused) return
    ctx.clearRect(0, 0, 992, 1040)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const sprites = paint.map((color) => carSprite(color, night))
    const pool = new Path2D(waterOutline)
    const dirty: number[] = []
    let frame = 0
    let previous = 0
    let next = 0
    const render = (now: number) => {
      frame = requestAnimationFrame(render)
      if (now < next - 1) return
      next = Math.max(next, now - 12) + 1000 / 30
      if (previous) elapsed.current += Math.min(now - previous, 90) / 1000
      previous = now
      const t = elapsed.current
      // Reuse the last sprite positions to clear only the animated pixels.
      for (let i = 0; i < dirty.length; i += 2) {
        ctx.clearRect(dirty[i] - 40, dirty[i + 1] - 48, 102, 98)
      }
      dirty.length = 0
      ctx.clearRect(320, 888, 151, 142)
      let n = 0
      for (const lane of lanes) {
        for (const start of lane.cars) {
          const y = ((((start + lane.velocity * t) % 1170) + 1170) % 1170) - 56
          const x = 392.4 - 0.546 * y + 0.000108 * y * y + lane.x
          const sprite = sprites[n++ % sprites.length]
          if (x < -30 || y < -44 || y > 1030) continue
          dirty.push(Math.floor(x), Math.floor(y))
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(Math.atan(0.546 - 0.000216 * y) + (lane.velocity > 0 ? Math.PI : 0))
          ctx.drawImage(sprite, -16, -42, 32, 64)
          ctx.restore()
        }
      }
      water(ctx, pool, t, night)
      if (!night) flyPast(ctx, t, dirty)
    }
    function sync() {
      cancelAnimationFrame(frame)
      previous = next = 0
      if (reduced.matches) ctx?.clearRect(0, 0, 992, 1040)
      else if (!document.hidden) frame = requestAnimationFrame(render)
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    reduced.addEventListener('change', sync)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', sync)
      reduced.removeEventListener('change', sync)
    }
  }, [night, paused])

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      width={992}
      height={1040}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: 992,
        height: 1040,
        pointerEvents: 'none',
      }}
    />
  )
}
