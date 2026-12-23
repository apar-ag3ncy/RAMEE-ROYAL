import { PlaneGeometry } from 'three'
import { meterPerPixel } from '../geo.ts'
import { gardenBounds, gardenHeight } from './registration.ts'
import { H, W } from './soil.ts'

// The ground atlas stays in survey coordinates. Add vertices only around
// the upper garden, with a flat border to keep normals level elsewhere.
export function resortTerrain() {
  const axis = (extent: number, start: number, end: number, bend: [number, number]) => {
    const pixels = [0]
    const step = 5
    const last = Math.ceil(end / step) * step + step
    for (let p = start - step; p <= last; p += step) {
      pixels.push(p)
      // Half-spacing across the compound slope at the spa junction keeps
      // the road surface close to the grade used by the route overlay.
      if (p >= bend[0] && p < bend[1]) pixels.push(p + step / 2)
    }
    return [...pixels, extent]
  }
  const columns = axis(W, gardenBounds.west, gardenBounds.east, [600, 645])
  const rows = axis(H, gardenBounds.north, gardenBounds.south, [895, 955])
  const mesh = new PlaneGeometry(1, 1, columns.length - 1, rows.length - 1)
  const { position, uv } = mesh.attributes
  let i = 0
  for (const v of rows) {
    for (const u of columns) {
      // Keep the soil just under the cottage paving where the two meet.
      const height = Math.max(0, gardenHeight(u, v) - 0.018)
      position.setXYZ(i, (u - W / 2) * meterPerPixel, (H / 2 - v) * meterPerPixel, height)
      uv.setXY(i++, u / W, 1 - v / H)
    }
  }
  mesh.computeVertexNormals()
  return mesh
}
