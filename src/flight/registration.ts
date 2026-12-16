import { meterPerPixel, type Landmark, type Point } from '../geo.ts'

// The model uses the original north-up grid, before the illustrated map's
// artwork adjustments. Keep fractional pixels from GPS and path snapping.
export function world([u, v]: Point): [number, number] {
  return [(u - 640) * meterPerPixel, (v - 830) * meterPerPixel]
}

// All guest paths sit on one plane. Scenic hills start outside the GPS
// boundary. A fix under a canopy or inside a building stays at ground level.
export function groundHeight(_x: number, _z: number): number {
  return 0
}

// Tip heights in metres above the model origin. Allow a little clearance over
// roofs, terraces, parked cars and tall planting around the garden walks.
const raised: Partial<Record<Landmark, number>> = {
  gate: 5.5,
  parking: 1.8,
  lobby: 11.3,
  dining: 6.4,
  cafe: 9.8,
  roof: 11.4,
  hall: 13,
  lawnNorth: 1.8,
  cottages: 9.3,
  villasWest: 9,
  gardenWest: 5.6,
  wing: 13,
  northWing: 13,
  endWing: 13,
  entryWing: 1.8,
  bend: 4.8,
}

export function markerHeight(id: Landmark): number {
  return raised[id] ?? 0.5
}
