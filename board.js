'use strict'
const get = id => document.getElementById(id)
const base = get('table').value
let missing = 0
function el(tag, text) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}
function populate(id, names, fallback) {
  const menu = get(id)
  const previous = menu.value
  menu.replaceChildren(...names.map(name => new Option(name, name)))
  menu.value = names.includes(previous) ? previous : fallback
}
function paint(updateStops) {
  const route = get('route'), options = get('options'), status = get('status')
  const timeline = get('timeline')
  timeline.replaceChildren()
  function segment(length, label, type) {
    if (!length) return
    const bar = el('i', '')
    bar.style.flex = String(length)
    bar.title = label + ' · ' + length + ' min'
    bar.className = type
    timeline.append(bar)
  }
  route.replaceChildren()
  options.replaceChildren()
  get('test').hidden = true
  get('count').textContent = ''
  get('restore').hidden = !missing
  get('restore').textContent = 'Restore row ' + missing
  get('print').disabled = true
  try {
    const trips = readTable(get('table').value)
    if (updateStops) {
      const names = [...new Set(trips.flatMap(t => [t.from, t.to]))]
      populate('origin', names, trips[0].from)
      populate('dest', names, trips.at(-1).to === trips[0].from ? trips[0].to : trips.at(-1).to)
    }
    const start = get('origin').value, end = get('dest').value
    if (start === end) throw Error('Choose different stops.')
    const cutoff = minute(get('deadline').value)
    if (get('gap').value === '') throw Error('Enter the minimum transfer time in minutes.')
    const gap = Number(get('gap').value)
    const { usual, backups, safe } = audit(trips, start, end, cutoff, gap)
    const selection = usual.findIndex(leg => leg.id === missing)
    const path = backups[selection] ?? usual
    get('badge').textContent = missing ? 'Skipping row ' + missing : 'Latest departure'
    get('count').textContent = trips.length + (trips.length === 1 ? ' service' : ' services')
    const arrival = path.at(-1)?.arr
    get('leave').textContent = path.length ? clock(path[0].dep) : 'No route'
    status.textContent = path.length ? 'Arrive at ' + clock(arrival) + ' · ' + (cutoff - arrival) + ' min to spare'
      : 'No connection meets these times. Try a later deadline or a shorter transfer.'
    get('print').disabled = !path.length
    for (const [i, leg] of path.entries()) {
      const row = el('li', '')
      const name = leg.from + ' → ' + leg.to
      row.append(el('b', name), el('span', clock(leg.dep) + ' → ' + clock(leg.arr)))
      segment(leg.arr - leg.dep, name, 'ride')
      const wait = path[i + 1]?.dep - leg.arr
      if (i + 1 < path.length) row.append(el('small', wait + ' min transfer · ' + (wait - gap) + ' min buffer'))
      segment(wait, 'Transfer', 'wait')
      route.append(row)
    }
    if (!usual.length) return
    segment(cutoff - arrival, 'Time to spare', 'spare')
    get('test').hidden = false
    for (const [index, leg] of usual.entries()) {
      const button = el('button', '')
      const backup = backups[index]
      const delta = backup.length ? usual[0].dep - backup[0].dep : null
      const impact = delta === null ? 'No route' : delta ? delta + ' min earlier' : 'Same start'
      const label = '#' + leg.id + ' · ' + clock(leg.dep) + ' ' + leg.from + ' → ' + leg.to
      button.append(el('span', label), el('b', missing === leg.id ? 'Restore' : impact))
      button.setAttribute('aria-pressed', String(missing === leg.id))
      button.onclick = () => {
        missing = missing === leg.id ? 0 : leg.id
        paint(false)
        options.children[index].focus({ preventScroll: true })
      }
      options.append(button)
    }
    const reason = safe < 0 ? 'At least one cancellation makes this deadline impossible.'
      : 'Be at ' + start + ' and check cancellations by ' + clock(safe) + ' to cover any one known cancellation.'
    get('guarantee').textContent = reason + ' Each row tests one cancellation from the full timetable.'
  } catch (error) {
    get('badge').textContent = 'Input check'
    get('leave').textContent = 'Check details'
    status.textContent = error.message
  }
}
document.querySelector('main').oninput = e => {
  if (e.target.id === 'table') missing = 0
  paint(e.target.id === 'table')
}
get('restore').onclick = () => { missing = 0; paint(false); get('deadline').focus() }
get('print').onclick = () => window.print()
get('reset').onclick = () => {
  for (const id of ['origin', 'dest']) get(id).value = ''
  get('table').value = base
  get('deadline').value = '24:20'
  get('gap').value = '5'
  missing = 0
  paint(true)
}
paint(true)
