import type { Point } from '../geo.ts'

// North-up survey grid. The scallops face the garden. The straight back
// of the pavilion clears the terrace rail and the top of the pool stairs.
export const spaOrigin: Point = [620, 1002]
export const doorStation = 1.5
export const columnStations = [2, 4, 5.5, 6.33, 7, 8, 9.33, 10.67]
export const columnInset = 0.54
export const spaRoof: Point[] = [
  [602, 1017], [615, 1015], [631, 1009], [640, 1000],
  [643, 990], [640, 982], [634, 980], [636, 968],
  [636, 959], [629, 956], [622, 958], [620, 965],
  [616, 965], [614, 972], [610, 973], [607, 983],
]
// The canopy has a short curved return over the south approach and a
// much wider sweep along the guest walk. Its inner edge tucks into the roof.
export const spaCanopy: Point[] = [
  [601, 1017], [615, 1026], [621, 1038], [623, 1052],
  [635, 1052], [646, 1045], [647, 1033], [657, 1018],
  [662, 1002], [660, 988], [652, 974], [640, 960],
  [631, 958], [628, 978], [631, 995], [620, 1007],
]
export const spaWater: Point[] = [
  [603, 1023], [599, 1032], [596, 1043], [601, 1045],
  [611, 1042], [617, 1037], [614, 1029], [609, 1025],
]
