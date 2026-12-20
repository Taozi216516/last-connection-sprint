'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { readTable, minute, clock, plan, audit } = require('./engine.js')

test('all 2,880 service minutes round-trip without wrapping at midnight', () => {
  for (let value = 0; value < 48 * 60; value++) {
    const two = n => String(n).padStart(2, '0')
    const stamp = two(Math.floor(value / 60)) + ':' + two(value % 60)
    assert.equal(clock(value), stamp)
    assert.equal(minute(stamp), value)
  }
  for (const bad of ['', '7:00', '07:0', '-1:30', '00:60', '48:00', '25:13:00', '07.05', 'x09:05']) {
    assert.throws(() => minute(bad), bad)
  }
})

test('blank lines keep their line numbers and stop names can contain spaces', () => {
  const rows = readTable('\r\n West End  >  Port  23:55 24:01 \r\n   \r\nPort > Old Town 24:05 25:05')
  assert.deepEqual(rows, [
    { id: 2, from: 'West End', to: 'Port', dep: 1435, arr: 1441 },
    { id: 4, from: 'Port', to: 'Old Town', dep: 1445, arr: 1505 }
  ])
})

test('repeated whitespace in a station name is handled consistently at both ends', () => {
  const table = 'Port > West  End 01:25 01:35\nWest  End > South 01:40 02:00'
  assert.deepEqual(plan(readTable(table), 'Port', 'South', 120, 5).map(r => r.id), [1, 2])
})

test('reject malformed or repeated services even when another line is valid', () => {
  const good = 'A > B 07:00 07:30'
  assert.throws(() => readTable(' \n\t'))
  for (const bad of [
    'A B 08:00 08:30', '> B 08:00 08:30', 'A > 08:00 08:30', 'A > B 08:00',
    'A > A 08:00 08:30', 'A > B 08:30 08:30', 'A > B 23:59 00:04',
    'A > B 08:60 10:00', 'A > B 10:00 48:01', ' A > B 07:00 07:30 '
  ]) assert.throws(() => readTable(good + '\n' + bad), bad)
})

test('500 services fit and a 501st is rejected', () => {
  const lines = Array.from({ length: 500 }, (_, i) => 'A > B ' + clock(i) + ' ' + clock(i + 1))
  const data = lines.join('\n')
  assert.equal(readTable(data).length, 500)
  assert.throws(() => readTable(data + '\nB > C 12:00 12:10'))
})

test('reject invalid transfer minutes and deadlines', () => {
  const rows = readTable('A > B 00:00 00:01')
  for (const bad of [-1, 1.5, NaN, Infinity, '15', 2880]) {
    assert.throws(() => plan(rows, 'A', 'B', bad, 0))
    assert.throws(() => plan(rows, 'A', 'B', 15, bad))
  }
})

test('the last feasible departure wins, even when an earlier train arrives sooner', () => {
  const rows = readTable([
    'A > C 23:30 23:56',
    'A > B 23:50 24:00',
    'B > C 24:05 24:20',
    'A > B 23:51 24:01',
    'A > C 23:59 24:21'
  ].join('\n'))
  const ids = (end, gap, skip) => plan(rows, 'A', 'C', minute(end), gap, skip).map(r => r.id)
  assert.deepEqual(ids('24:20', 5), [2, 3])
  assert.deepEqual(ids('24:20', 4), [4, 3])
  assert.deepEqual(ids('24:20', 6), [1])
  assert.deepEqual(ids('24:20', 5, 3), [1])
  assert.deepEqual(ids('24:20', 5, 1), [2, 3])
  assert.deepEqual(ids('24:21', 30), [5])
  assert.deepEqual(ids('23:55', 0), [])
})

test('a zero-minute connection works in unsorted input with a cycle and a missing leg', () => {
  const rows = readTable('C > D 00:10 00:15\nB > A 00:05 00:06\nA > B 00:00 00:05\nB > C 00:05 00:10')
  assert.deepEqual(plan(rows, 'A', 'D', 15, 0).map(r => r.id), [3, 4, 1])
  assert.deepEqual(plan(rows, 'A', 'D', 15, 1), [])
  assert.deepEqual(plan(rows, 'A', 'D', 15, 0, 4), [])
  assert.deepEqual(plan(rows, 'D', 'A', 15, 0), [])
})

// Exhaustively walk every possible last leg. Each recursion strictly reduces
// the deadline, so even journeys that revisit a stop eventually terminate.
function exhaustive(rows, from, to, cutoff, gap, skip) {
  let best = -1
  for (const r of rows) {
    if (r.id === skip || r.to !== to || r.arr > cutoff) continue
    const start = r.from === from ? r.dep : exhaustive(rows, from, r.from, r.dep - gap, gap, skip)
    best = Math.max(best, start)
  }
  return best
}

test('seeded small networks agree with exhaustive search, allowing ties', () => {
  let seed = 127
  function pick(n) {
    seed = (seed * 16807) % 2147483647
    return seed % n
  }
  const stops = ['A', 'B', 'C', 'D']
  for (let sample = 0; sample < 150; sample++) {
    const lines = new Set()
    while (lines.size < 12) {
      const i = pick(4)
      const j = (i + 1 + pick(3)) % 4
      const time = 1420 + pick(35)
      lines.add([stops[i], '>', stops[j], clock(time), clock(time + 1 + pick(9))].join(' '))
    }
    const rows = readTable([...lines].join('\n'))
    const end = 1440 + pick(25)
    const gap = pick(7)
    for (const skip of [0, 1 + pick(rows.length)]) {
      const expected = exhaustive(rows, 'A', 'D', end, gap, skip)
      const path = plan(rows, 'A', 'D', end, gap, skip)
      const label = 'sample ' + sample + ', skip ' + skip
      assert.equal(path[0]?.dep ?? -1, expected, label)
      if (expected < 0) continue
      let stop = 'A'
      let ready = 0
      for (const leg of path) {
        assert.ok(rows.includes(leg), label)
        assert.notEqual(leg.id, skip, label)
        assert.equal(leg.from, stop, label)
        assert.ok(leg.dep >= ready && leg.arr <= end, label)
        stop = leg.to
        ready = leg.arr + gap
      }
      assert.equal(stop, 'D', label)
    }
  }
})

test('different cancellations may require different choices at the origin', () => {
  const trips = readTable([
    'A > B 23:40 23:50', 'B > D 24:00 24:10',
    'A > B 23:33 23:45', 'A > D 23:25 24:15',
    'A > D 23:59 24:16'
  ].join('\n'))
  const { usual, backups, safe } = audit(trips, 'A', 'D', minute('24:15'), 5)
  const ids = route => route.map(r => r.id)
  assert.deepEqual(ids(usual), [1, 2])
  assert.deepEqual(backups.map(ids), [[3, 2], [4]])
  assert.equal(safe, minute('23:25'))
})

test('audit distinguishes a midnight fallback from no fallback', () => {
  const trips = readTable('A > D 00:00 00:03\n\nA > D 00:02 00:04')
  assert.equal(audit(trips, 'A', 'D', 4, 0).safe, 0)
  assert.equal(audit(trips, 'A', 'D', 3, 0).safe, -1)
  assert.deepEqual(audit(trips, 'A', 'D', 2, 0), { usual: [], backups: [], safe: -1 })
})

test('checking just the chosen legs covers all 1,024 single cancellations across 255 timetables', () => {
  const pool = readTable([
    'A > D 00:00 00:20', 'A > B 00:05 00:10', 'A > C 00:05 00:12', 'B > D 00:11 00:19',
    'B > C 00:12 00:14', 'C > D 00:15 00:20', 'A > B 00:08 00:11', 'A > D 00:14 00:21'
  ].join('\n'))
  for (let mask = 1; mask < 256; mask++) {
    const rows = pool.filter((_, i) => mask & (1 << i))
    const args = [rows, 'A', 'D', 20, 1]
    const { usual, backups, safe } = audit(...args)
    const label = 'timetable ' + mask
    assert.deepEqual(usual, plan(...args), label)
    assert.deepEqual(backups, usual.map(leg => plan(...args, leg.id)), label)
    const all = rows.map(leg => exhaustive(...args, leg.id))
    assert.equal(safe, Math.min(...all), label)
  }
})
