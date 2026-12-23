import { meterPerPixel, type Point } from './geo.ts'

// The resort plan numbers Block A from the ground floor and Block B from
// the first floor. All three groups skip 13. Only match whole room labels.
export type RoomLocation = {
  id: 'rooms' | 'blockA' | 'blockB' | 'cottages'
  point?: Point
  title?: string
  section?: string
  floor?: string
  cottage?: {
    location: 'villasEast' | 'cottages' | 'villasWest'
    stop:
      | 'cottageBend' | 'cottageTurn' | 'cottageSouth' | 'deck' | 'car' | 'path'
      | 'eastCourts' | 'middleEast' | 'middleWest' | 'westCourts' | 'laneEast'
    area: string
  }
}
const floors = ['Ground floor', 'First floor', 'Second floor', 'Third floor']

// Match the centre lines, stair gap and end turrets in buildings.ts wing().
// Project the bay on the roof. The walking route still ends at the entrance.
function bayPoint(block: 'blockA' | 'blockB', bay: number, rear = false): Point {
  const a = block === 'blockA'
  const [x, y] = a ? [722, 993] : [686, 1205]
  const [endX, endY] = a ? [686, 1205] : [653, 1421]
  const length = Math.hypot(endX - x, endY - y)
  const dx = (endX - x) / length
  const dy = (endY - y) / length
  const side = bay < 6 ? -1 : 1
  const stair = 3.76
  const turret = side === (a ? 1 : -1) ? 1.53 : 2.83
  const width = ((length * meterPerPixel) / 2 - stair - turret) / 6
  const along = (side * (stair + width * Math.abs(bay - 5.5))) / meterPerPixel
  // Behind the stair, B widens by a second bank of rooms. Its rear doors
  // and solar array sit farther back than the single-depth part of the wing.
  const across = (rear ? -11.5 : 4) / meterPerPixel
  return [(x + endX) / 2 + dx * along - dy * across, (y + endY) / 2 + dy * along + dx * across]
}

// Survey-grid anchors inside the curved footprints in flight/cottages.ts.
// The first run follows the pool, the next returns beside Amangiri Bagh,
// and the upper row runs from the spa back to the middle of the terrace.
const cottagePoints: Record<number, Point> = {
  1101: [580, 953],
  1102: [575, 993],
  1103: [570, 1015],
  1104: [535, 1061],
  1105: [515, 1074],
  1106: [496, 1089],
  1107: [475, 1099],
  1108: [432, 1116],
  1109: [402, 1118],
  1110: [371, 1111],
  1111: [372, 1087],
  1112: [389, 1078],
  1114: [407, 1091],
  1115: [488, 1068],
  1116: [503, 1061],
  1117: [517, 1051],
  1118: [537, 1034],
  1119: [551, 1008],
  1120: [555, 990],
  1121: [569, 955],
  1122: [565, 989],
  1123: [560, 1011],
  1124: [535, 1048],
  1125: [520, 1063],
  1126: [502, 1076],
  1127: [476, 1083],
}

// The numbers loop back along the garden side, then repeat along the upper
// row. Guide guests to the nearest stretch of the public terrace walk.
function cottageApproach(unit: number): RoomLocation['cottage'] {
  // The return row opens onto the upper walk, reached by the two
  // internal stairs or the road around the far end of the cottages.
  if (unit === 11)
    return { location: 'villasWest', stop: 'laneEast', area: 'Upper walk by Amangiri Bagh' }
  if ([12, 14].includes(unit))
    return { location: 'villasWest', stop: 'westCourts', area: 'Upper walk by Amangiri Bagh' }
  if (unit >= 15 && unit <= 18)
    return {
      location: 'cottages',
      stop: unit <= 16 ? 'middleWest' : 'middleEast',
      area: 'Upper walk by Amangiri Bagh',
    }
  if ([19, 20].includes(unit))
    return { location: 'villasEast', stop: 'eastCourts', area: 'Upper walk by Amangiri Bagh' }
  if ([1, 2, 3, 21, 22, 23].includes(unit))
    return {
      location: 'villasEast',
      stop: [1, 21].includes(unit) ? 'cottageBend' : 'cottageTurn',
      area: 'Spa end of the cottage terrace',
    }
  if ([4, 5, 6, 7, 24, 25, 26, 27].includes(unit))
    return {
      location: 'cottages',
      stop: [4, 5, 24, 25].includes(unit) ? 'cottageSouth' : 'deck',
      area: 'Middle of the cottage terrace',
    }
  return {
    location: 'villasWest',
    stop: unit === 10 ? 'path' : 'car',
    area: 'Far bend of the cottage terrace',
  }
}

function onPlan(label: string): RoomLocation {
  const match =
    /^(?:(room|suite(?:\s+room)?|cottage|villa)\s*-?\s*)?#?\s*(?:([ab])\s*-?\s*)?([1-9]\d{2,3})$/i.exec(
      label.trim(),
    )
  if (!match) return { id: 'rooms' }
  const [, type, prefix, digits] = match
  const number = Number(digits)
  const wing = prefix?.toUpperCase()
  if (cottagePoints[number] && !wing)
    return {
      id: 'cottages',
      title: (number === 1111 ? 'Suite ' : 'Cottage ') + digits,
      section: number <= 1110 ? 'Pool side' : number <= 1120 ? 'Garden side' : 'Upper row',
      point: cottagePoints[number],
      cottage: cottageApproach(number - 1100),
    }
  if (/^(cottage|villa)$/i.test(type)) return { id: 'rooms' }
  // Both suite labels are on the ground-floor line, below bays 22–25.
  if ((number === 2222 || number === 3333) && wing !== 'A')
    return {
      id: 'blockB',
      title: 'Suite ' + digits,
      section: 'Santorini Garden end',
      floor: floors[0],
      point: bayPoint('blockB', number === 2222 ? 8.5 : 10.5),
    }
  const series = Math.floor(number / 100)
  const unit = number % 100
  const title = (/^suite/i.test(type) ? 'Suite ' : 'Room ') + digits
  if (series <= 3) {
    if (unit >= 1 && unit <= 12 && wing !== 'B')
      return {
        id: 'blockA',
        title,
        floor: floors[series - 1],
        section: unit <= 6 ? 'Pool side · Spa end' : 'Pool side · Towards Block B',
        point: bayPoint('blockA', unit - 1),
      }
    if (unit >= 14 && unit <= 31 && wing !== 'A') {
      // The six rear rooms sit directly behind 20–25 on every guest floor.
      const rear = unit >= 26
      return {
        id: 'blockB',
        title,
        floor: floors[series],
        section: rear
          ? 'Rear side · Santorini Garden end'
          : unit <= 19
            ? 'Pool side · Towards Block A'
            : 'Pool side · Santorini Garden end',
        point: bayPoint('blockB', rear ? unit - 20 : unit - 14, rear),
      }
    }
  }
  return { id: 'rooms' }
}

export function roomLocation(label: string, assigned?: string): RoomLocation {
  const area = onPlan(label)
  // A specific assignment takes precedence over the printed room number.
  // Legacy 'rooms' entries are generic, so we can still infer their block.
  if (assigned === 'blockA' || assigned === 'blockB' || assigned === 'cottages')
    return assigned === area.id ? area : { id: assigned }
  return area
}

// A block alone isn't a room match. Only show a pin for a labelled plan unit.
export function roomPin(label: string) {
  const room = roomLocation(label)
  return room.point && room.title
    ? { ...room, point: room.point, title: room.title }
    : undefined
}
