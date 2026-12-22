import assert from 'node:assert/strict'
import test from 'node:test'
import { roomLocation } from '../src/roomLocations.ts'
import { nodes, route } from '../src/geo.ts'
import { groundHeight, terraceHeight, world } from '../src/flight/registration.ts'

test('the same room series starts one floor higher in Block B', () => {
  const floors = ['Ground floor', 'First floor', 'Second floor', 'Third floor']
  for (let series = 1; series <= 3; series++) {
    for (let unit = 1; unit <= 31; unit++) {
      const room = String(series * 100 + unit)
      const expected =
        unit <= 12
          ? { id: 'blockA', floor: floors[series - 1] }
          : unit === 13
            ? { id: 'rooms' }
            : { id: 'blockB', floor: floors[series] }
      assert.deepEqual(roomLocation(room, 'rooms'), expected, room)
      assert.deepEqual(roomLocation('Room ' + room), expected, room)
    }
  }
})

test('cottages and named suites go to their own area', () => {
  for (let id = 1101; id <= 1127; id++) {
    assert.equal(roomLocation('Cottage ' + id).id, id === 1113 ? 'rooms' : 'cottages')
  }
  assert.equal(roomLocation('Suite 1111').id, 'cottages')
  assert.equal(roomLocation('Suite Room 2222').id, 'blockB')
  assert.equal(roomLocation('Suite Room - 3333').id, 'blockB')
  assert.equal(roomLocation(' #3333 ').id, 'blockB')
})

test('cottage numbers follow the return row along the terrace above the pool', () => {
  for (const [stop, rooms] of Object.entries({
    cottageBend: [1101, 1121],
    cottageTurn: [1102, 1103, 1119, 1120, 1122, 1123],
    cottageSouth: [1104, 1105, 1117, 1118, 1124, 1125],
    deck: [1106, 1107, 1115, 1116, 1126, 1127],
    car: [1108, 1109, 1112, 1114],
    path: [1110, 1111],
  })) {
    for (const room of rooms) assert.equal(roomLocation(String(room)).cottage.stop, stop)
    const point = route('reception', stop).path.at(-1)
    assert.deepEqual(point, nodes[stop])
    assert.equal(groundHeight(...world(point)), terraceHeight)
  }
})

test('explicit assignments win without displaying a conflicting floor', () => {
  assert.deepEqual(roomLocation('114', 'blockA'), { id: 'blockA' })
  assert.deepEqual(roomLocation('212', 'cottages'), { id: 'cottages' })
  assert.deepEqual(roomLocation('115', 'blockB'), { id: 'blockB', floor: 'First floor' })
  for (const id of ['', '0111', '100', '132', '332', '413', '1128', 'Suite 42', '203A', '111 / 222'])
    assert.deepEqual(roomLocation(id, 'reception'), { id: 'rooms' }, id)
})
