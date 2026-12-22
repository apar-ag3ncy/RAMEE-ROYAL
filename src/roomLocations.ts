// The resort plan numbers Block A from the ground floor and Block B from
// the first floor. All three groups skip 13. Only match whole room labels.
export type RoomLocation = {
  id: 'rooms' | 'blockA' | 'blockB' | 'cottages'
  floor?: string
  cottage?: {
    location: 'villasEast' | 'cottages' | 'villasWest'
    stop: 'cottageBend' | 'cottageTurn' | 'cottageSouth' | 'deck' | 'car' | 'path'
    area: string
  }
}
const floors = ['Ground floor', 'First floor', 'Second floor', 'Third floor']

// The numbers loop back along the garden side, then repeat along the upper
// row. Guide guests to the nearest stretch of the public terrace walk.
function cottageApproach(unit: number): RoomLocation['cottage'] {
  if ([1, 2, 3, 19, 20, 21, 22, 23].includes(unit))
    return {
      location: 'villasEast',
      stop: [1, 21].includes(unit) ? 'cottageBend' : 'cottageTurn',
      area: 'Spa end of the cottage terrace',
    }
  if ([4, 5, 6, 7, 15, 16, 17, 18, 24, 25, 26, 27].includes(unit))
    return {
      location: 'cottages',
      stop: [4, 5, 17, 18, 24, 25].includes(unit) ? 'cottageSouth' : 'deck',
      area: 'Middle of the cottage terrace',
    }
  return {
    location: 'villasWest',
    stop: [10, 11].includes(unit) ? 'path' : 'car',
    area: 'Far bend of the cottage terrace',
  }
}

function onPlan(label: string): RoomLocation {
  const match = /^(?:(?:room|suite(?:\s+room)?|cottage)\s*-?\s*)?#?\s*([1-9]\d{2,3})$/i.exec(
    label.trim(),
  )
  if (!match) return { id: 'rooms' }
  const number = Number(match[1])
  if (number === 2222 || number === 3333) return { id: 'blockB' }
  if (number >= 1101 && number <= 1127 && number !== 1113)
    return { id: 'cottages', cottage: cottageApproach(number - 1100) }
  const series = Math.floor(number / 100)
  const unit = number % 100
  if (series <= 3) {
    if (unit >= 1 && unit <= 12) return { id: 'blockA', floor: floors[series - 1] }
    if (unit >= 14 && unit <= 31) return { id: 'blockB', floor: floors[series] }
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
