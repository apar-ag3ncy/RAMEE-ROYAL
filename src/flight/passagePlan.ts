import type { Point } from '../geo.ts'

// Survey pixels, from the pool-side promenade up to the rear garden.
export const passageRise = 5.07
export const passageWest: Point[] = [
  [456.8, 1122],
  [457.7, 1112],
  [456.6, 1105],
  [453.95, 1099],
  [450.25, 1091.5],
  [447, 1084],
]
export const passageEast: Point[] = [
  [577, 1040.5],
  [565, 1038],
  [556, 1032],
  [550, 1026.6],
  [545, 1022.4],
  [538, 1019.6],
  [531, 1018],
  [527, 1017],
]

// Flight breaks follow the numbered steps on the resort drawing. Each
// intermediate landing uses the space of four treads at one elevation.
function profile(flights: number[]) {
  const count = flights.reduce((a, b) => a + b)
  const levels = [0]
  let rise = 0
  for (const n of flights) {
    for (let i = 0; i < n; i++) levels.push((++rise * passageRise) / count)
    if (rise < count) levels.push(...Array(3).fill(levels.at(-1)!))
  }
  return levels
}

// Returns are fractions of the adjoining paving segment. The east stair
// touches the private courtyard wall on one side, so it stops at that bend.
export const passages = [
  {
    path: passageWest,
    levels: profile([16, 13]),
    // The 1107–08 entrance fans out toward the road. The second run
    // opens more gently after the narrow landing between the cottages.
    width: (t: number) => t < 0.56
      ? 1.12 + 1.45 * (1 - t / 0.56) ** 3
      : 1.12 + 0.48 * ((t - 0.56) / 0.44) ** 2,
    returns: [0.24, 0.24],
  },
  {
    path: passageEast,
    levels: profile([10, 11, 10, 8]),
    width: () => 5 * 0.3048,
    returns: [1, 0],
  },
]
