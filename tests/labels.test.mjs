import test from 'node:test'
import assert from 'node:assert/strict'
import { labelCenter } from '../src/labels.ts'

test('a callout stays inside a compact screen with its leader under the label', () => {
  for (const x of [20, 120, 300]) {
    const center = labelCenter(x, 180, 65, 320, [])
    assert.ok(center >= 73 && center <= 247)
    assert.ok(Math.abs(center - x) < 65)
  }
})

test('shift the next label away from an existing one and hide it if no space remains', () => {
  const visible = [{ x: 110, y: 140, center: 110, r: 50 }]
  assert.ok(labelCenter(200, 150, 50, 390, visible) >= 217)
  assert.equal(labelCenter(160, 140, 50, 390, visible), null)
  assert.equal(labelCenter(110, 210, 50, 390, visible), 110)
})

test('leave the live dot clear of both the venue and the elevated place name', () => {
  const gps = { x: 120, y: 160 }
  assert.equal(labelCenter(125, 158, 50, 390, [], gps), null)
  assert.equal(labelCenter(125, 218, 50, 390, [], gps), null)
  assert.equal(labelCenter(120, 235, 50, 390, [], gps), 120)
})
