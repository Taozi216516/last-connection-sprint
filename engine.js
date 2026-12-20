'use strict'
function minute(stamp) {
  if (typeof stamp !== 'string' || !/^(?:[0-3]\d|4[0-7]):[0-5]\d$/.test(stamp))
    throw Error('Use 00:00–47:59. For 1 AM the next day, write 25:00.')
  return Number(stamp.slice(0, 2)) * 60 + Number(stamp.slice(3))
}
function clock(m) {
  return [Math.floor(m / 60), m % 60].map(n => String(n).padStart(2, '0')).join(':')
}
function readTable(text) {
  if (text.length > 64000) throw Error('The timetable exceeds 64,000 characters.')
  const rows = [], seen = new Set()
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue
    const id = index + 1
    const fail = why => { throw Error('Line ' + id + ' · ' + why) }
    if (rows.length === 500) fail('Maximum 500 services.')
    const sides = line.split('>')
    const from = sides[0].trim().replace(/\s+/g, ' ')
    const parts = sides[1]?.trim().split(/\s+/)
    if (sides.length !== 2 || !from || parts.length < 3) fail('Try West End > Port 22:45 23:12')
    const [leave, reach] = parts.splice(-2)
    const to = parts.join(' ')
    if (from.length > 48 || to.length > 48) fail('Limit stop names to 48 characters.')
    if (from === to) fail('Choose two different stops.')
    let dep, arr
    try { dep = minute(leave); arr = minute(reach) } catch (error) { fail(error.message) }
    if (arr <= dep) fail('Arrival must follow departure. Use 24:10 for ten past midnight.')
    const key = JSON.stringify([from, to, dep, arr])
    if (seen.has(key)) fail('Duplicate service.')
    seen.add(key)
    rows.push({ id, from, to, dep, arr })
  }
  if (!rows.length) throw Error('Enter at least one service.')
  return rows
}
function plan(trips, from, to, deadline, gap, skip = 0) {
  if (![deadline, gap].every(x => Number.isInteger(x) && x >= 0 && x < 2880))
    throw Error('Check your deadline and transfer minutes.')
  const best = new Map()
  // Any usable next service leaves strictly later. A later viable departure
  // can accept every arrival an earlier one can, so one suffix per stop suffices.
  const order = trips.slice().sort((a, b) => b.dep - a.dep || a.arr - b.arr || a.id - b.id)
  for (const leg of order) {
    if (leg.id === skip || leg.from === to || best.has(leg.from)) continue
    const next = best.get(leg.to)
    if (leg.arr <= (leg.to === to ? deadline : next ? next.leg.dep - gap : -1))
      best.set(leg.from, { leg, next })
  }
  const path = []
  for (let step = best.get(from); step; step = step.next) path.push(step.leg)
  return path
}
function audit(trips, from, to, deadline, gap) {
  const find = skip => plan(trips, from, to, deadline, gap, skip)
  const usual = find(0)
  // Removing an off-route service leaves the original optimum intact.
  const backups = usual.map(leg => find(leg.id))
  const safe = Math.min(usual[0]?.dep ?? -1, ...backups.map(path => path[0]?.dep ?? -1))
  return { usual, backups, safe }
}
if (typeof module !== 'undefined') module.exports = { minute, clock, readTable, plan, audit }
