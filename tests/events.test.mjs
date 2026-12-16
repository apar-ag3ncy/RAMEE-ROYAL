import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { occurrences, calendarText } from '../src/events.ts'

const sample = JSON.parse(readFileSync(new URL('../public/events.json', import.meta.url), 'utf8'))
const base = {
  id: 'music',
  title: 'Music',
  description: 'Live set',
  placeId: 'lawn',
  venue: 'Aravali Lawn',
  time: '23:30',
  minutes: 60,
}
const now = Date.parse('2026-12-31T18:45:00Z') // Jan 1 at 00:15 IST

test('editable schedule validates under the same rules as the app', () => {
  assert.ok(Array.isArray(occurrences(sample, now)))
})

test('daily events follow Udaipur dates and include the previous night until the end', () => {
  const feed = { sample: true, events: [base] }
  const events = occurrences(feed, now)
  assert.deepEqual(
    events.map((e) => e.id),
    ['sample-music-2026-12-31', 'sample-music-2027-01-01', 'sample-music-2027-01-02'],
  )
  assert.equal(events[0].start, Date.parse('2026-12-31T18:00:00Z'))
  assert.equal(occurrences(feed, events[0].end).length, 2)
})

test('dated entries appear only once, in chronological order, separate from the sample', () => {
  const feed = {
    sample: false,
    events: [
      { ...base, date: '2027-03-01' },
      { ...base, date: '2026-12-31' },
    ],
  }
  assert.deepEqual(
    occurrences(feed, now).map((e) => e.id),
    ['live-music-2026-12-31', 'live-music-2027-03-01'],
  )
})

test('malformed schedules are rejected before replacing the last good feed', () => {
  for (const bad of [
    { time: '24:00' },
    { date: '2027-02-29' },
    { minutes: 0 },
    { id: 'bad\nname' },
  ]) {
    assert.throws(() => occurrences({ sample: true, events: [{ ...base, ...bad }] }, now))
  }
  assert.throws(() => occurrences({ sample: false, events: [base, base] }, now))
  assert.throws(() => occurrences({ events: [base] }, now))
})

test('calendar entry uses UTC, a 10-minute alarm, escaped fields and folded UTF-8', () => {
  const event = occurrences({ sample: true, events: [base] }, now)[0]
  event.description = 'Folk, dance; live\n' + 'संगीत'.repeat(10)
  const ics = calendarText(event)
  for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75)
  assert.ok(
    ics.replace(/\r\n /g, '').includes('DESCRIPTION:Folk\\, dance\\; live\\n' + 'संगीत'.repeat(10)),
  )
  assert.ok(ics.includes('SUMMARY:[Sample] Music\r\n'))
  assert.ok(ics.includes('DTSTART:20261231T180000Z\r\nDTEND:20261231T190000Z'))
  assert.ok(ics.includes('BEGIN:VALARM\r\nTRIGGER:-PT10M'))
})
