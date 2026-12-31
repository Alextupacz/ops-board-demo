'use strict'
const token = document.querySelector('meta[name=token]')?.content, $ = s => document.querySelector(s), page = $('#page')
let M, counts = {}, dirty = false, going = 0
const views = {}                                                      // how each table was left: report, search, filters, sorting
let me = localStorage.getItem('who') || ''                             // whose first page is shown: '' = the office, else the engineer

// ---- small helpers -------------------------------------------------------------------------------------------------
/** Makes an element. Text always goes in as text, never as HTML. */
function h(tag, more, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(more || {})) if (v === undefined || v === null || v === false) continue; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'css') for (const [a, b] of Object.entries(v)) b && e.style.setProperty(a, b); else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v; else e.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v)
  e.append(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== false)); return e
}
const ICONS = { home: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6', report: 'M7 3h7l4 4v14H7zM10 12h5M10 16h5', scanner: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M3 21h18', box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', check: 'M5 5h14v15H5zM9 3v4M15 3v4M9 13l2 2 4-4', wrench: 'M14.5 6.5a4 4 0 0 1 5-1l-2.6 2.6 1.4 1.4 2.4-2.5a4 4 0 0 1-5.4 5L8 19.300a2 2 0 0 1-2.800-2.800L12.500 9.200a4 4 0 0 1 2-2.700', kit: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16M12 11.500v3', gauge: 'M4 17a8 8 0 1 1 16 0zM12 16l4-5', log: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3', doc: 'M4 6h16M4 12h16M4 18h16M10 6v12', flag: 'M6 21V4M6 5h12l-3 4 3 4H6', cap: 'M2.500 9L12 5l9.500 4L12 13zM6.500 11v5c3 2.500 8 2.500 11 0v-5', steps: 'M4 19h5v-5h5V9h6V4', search: 'M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M15.500 15.500L20 20', plus: 'M12 5v14M5 12h14', menu: 'M4 7h16M4 12h16M4 17h16', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', back: 'M14 6l-6 6 6 6', up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6', view: 'M4 6h16M7 12h10M10 18h4', close: 'M6 6l12 12M18 6L6 18', calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5', hand: 'M4 8l6-3 6 3v6l-6 3-6-3zM4 8l6 3 6-3M10 11v6M16 17h5M19 14.500l2.500 2.500-2.500 2.500', bell: 'M6 16v-5a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4', minus: 'M5 12h14', archive: 'M4 5h16v4H4zM6 9v10h12V9M10 13h4', people: 'M9 5a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7M3 20c0-3.500 2.500-5.500 6-5.500s6 2 6 5.500M16 5.500a3.300 3.300 0 0 1 0 6.200M17.500 14.800c2.200.700 3.500 2.500 3.500 5.200', phone: 'M6 4h3l1.500 4.500-2 1.500a12 12 0 0 0 5.500 5.500l1.500-2L20 15v3a2 2 0 0 1-2.200 2A15 15 0 0 1 4 6.200 2 2 0 0 1 6 4z', mail: 'M4 6h16v12H4zM4 7l8 6 8-6', star: 'M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z', square: 'M6 6h12v12H6z', photo: 'M4 7h4l1.500-2.500h5L16 7h4v12H4zM12 9.500a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7' }
function svg(name) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[name]); s.append(p); return s }
async function api(path, body) {
  if (self.Engine) return Engine.ask(path, body)                      // the website: no program behind it
  let r; try { r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'X-Token': token }, body: body && JSON.stringify(body) }) } catch { throw Error('Ops Board is not running any more. Close this window and start it again.') }
  const d = await r.json(); if (!r.ok) throw Error(r.status === 403 ? 'Ops Board was started again. Close this window and open it again.' : d.error); return d
}
const bar = $('#toast')
/** undo = the number of a change, or a function. It goes into an open pop-up, else it would lie behind it. */
function toast(text, undo) {
  const t = bar, b = $('#box'); (b.open ? b : document.body).append(t); clearTimeout(toast.t); t.replaceChildren(h('span', {}, text), undo ? h('button', { onclick: async () => { t.classList.remove('on'); if (typeof undo === 'function') return run(undo)(); try { await api('undo', { batch: undo }); toast('Undone'); gone(); } catch (e) { toast(e.message) } } }, 'Undo') : h('span', { css: { width: '6px' } })); t.classList.add('on'); toast.t = setTimeout(() => t.classList.remove('on'), undo ? 8000 : Math.max(3500, text.length * 70))
  const gone = async () => { await count(); const here = where(); if (here.at === 'r') { try { await api(`record?t=${here.t}&id=${here.id}`) } catch { return go('t', here.t) } } draw() }
}
/** A button that deletes: the first tap only arms it, for 3 seconds. */
function twice(label, act) { let wait; const b = h('button', { cls: 'btn bad twice', onclick: () => { clearTimeout(wait); if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Tap again'; wait = setTimeout(rest, 3000) } else { rest(); run(act)() } } }, label), rest = () => { b.classList.remove('sure'); b.textContent = label }; return b }
const run = f => async (...a) => { try { await f(...a) } catch (e) { toast(e.message) } }
const local = d => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }, today = () => local(new Date())
const niceDate = s => new Date(s + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), money = v => v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: v % 1 ? 2 : 0, minimumFractionDigits: v % 1 ? 2 : 0 })
const T = t => M.tables[t], F = (t, k) => T(t).byKey[k], shows = x => x.shows || x.type, numeric = x => ['num', 'money', 'percent'].includes(shows(x)), tone = v => Object.keys(M.tones).find(k => M.tones[k].includes(v)), empty = v => v === null || v === undefined || v === ''
const plain = (t, r, k) => { const x = F(t, k), v = r.v[k]; return empty(v) ? '' : x.type === 'ref' ? r.l[k] || 'deleted' : shows(x) === 'date' ? niceDate(v) : shows(x) === 'money' ? money(v) : shows(x) === 'percent' ? v + '%' : x.names ? cycle(x, v) : x.pairs ? v.replaceAll('\n', ' · ') : String(v) }
const pairs = text => String(text || '').split('\n').filter(Boolean).map(l => { const at = l.indexOf(':'); return at < 0 ? [l, ''] : [l.slice(0, at), l.slice(at + 1).trim()] })         // boxes people added themselves
const cycle = (x, v) => x.names.find(a => a[0] === v)?.[1] || `Every ${v} months`
// people on an asset, a part or an assignment: star = head engineer, square = engineer. store.py has the same
const crew = text => { const out = new Map(); for (let a of String(text || '').split(/[,;\n]/)) { a = a.trim(); const name = a.replace(/^[★■*\s]+/, ''), key = name.toLowerCase(), old = out.get(key); if (name) out.set(key, [old?.[0] ?? name, !!old?.[1] || '★*'.includes(a[0])]) } return [...out.values()].sort((a, b) => b[1] - a[1]) }, marked = people => people.map(([name, head]) => `${head ? '★' : '■'} ${name}`).join(', ')
const on = (text, name) => crew(text).some(p => p[0] === name), first = text => crew(text)[0]?.[0] || '', people = text => h('span', { cls: 'people' }, crew(text).map(([name, head]) => h('span', { cls: head ? 'head1' : '', title: head ? 'Head engineer' : 'Engineer' }, svg(head ? 'star' : 'square'), name)))
const isOff = (t, r) => !!T(t).off && r.v[T(t).off.field] === T(t).off.value
const TONED = ['stage', 'status', 'priority', 'timing', 'result', 'state', 'worked']
/** A value as it is shown in lists and on a record. */
function cell(t, r, k) {
  const x = F(t, k), v = r.v[k], s = plain(t, r, k); if (empty(v)) return ''
  if (x.crew) return people(v)
  if (x.drop) return v ? dropper(r) : '0'
  if (k === 'kind') return h('span', { cls: 'chip', css: { '--c': M.kinds[v] } }, s)
  if (shows(x) === 'percent') return h('span', { cls: 'meter' }, h('i', { css: { '--p': v + '%' } }), s)
  return TONED.includes(k) && k !== 'state' || k === 'missing' && v ? h('span', { cls: 'chip ' + (k === 'missing' ? 'bad' : tone(v) || '') }, s) : s
}
/** The number of assets of a client; pressing it lists them right below. */
function dropper(r) {
  let el; const b = h('button', { type: 'button', cls: 'drop', 'aria-expanded': 'false', 'aria-label': `${r.v.assets} assets of ${r.v.place}`, onclick: run(async e => {
    e.preventDefault(); e.stopPropagation(); if (el) { el.remove(); el = null; b.setAttribute('aria-expanded', 'false'); return }
    const all = (await api('rows?t=assets')).filter(a => a.v.customer === r.v.place); if (el) return; const list = h('div', { cls: 'droplist' }, all.map(a => h('a', { cls: 'tap', href: '#r/assets/' + a.id, css: stripe('assets', a) }, h('b', {}, a.v.no), h('small', {}, [a.v.model, plain('assets', a, 'every'), a.v.status !== 'Active' && a.v.status].filter(Boolean).join(' · '))))), at = b.closest('tr, .card, dl > div')
    el = at.matches('tr') ? h('tr', { cls: 'sub' }, h('td', { colSpan: at.cells.length }, list)) : h('div', { cls: 'long' }, list); at.after(el); b.setAttribute('aria-expanded', 'true') }) }, String(r.v.assets), svg('down')); return b
}
const stripe = (t, r) => ({ '--k': T(t).stripe ? M.kinds[r.v[T(t).stripe]] : null }), line = (t, r) => T(t).line.map(k => plain(t, r, k)).filter(Boolean).join(' · ')
/** One condition of a report. store.py has the same function. */
function hit(v, op, want) {
  if (op === 'empty') return empty(v); if (op === 'filled') return !empty(v); if (op === 'is') return (empty(v) ? null : v) === want; if (op === 'not') return v !== want; if (op === 'in') return want.includes(v)
  if (empty(v)) return false; if (op === 'has') return String(v).toLowerCase().includes(String(want).toLowerCase()); if (op === 'more') return v > want; if (op === 'less') return v < want
  if (op === 'within') { const d = Math.round((new Date(v + 'T12:00') - new Date(today() + 'T12:00')) / 864e5); return d >= 0 && d <= want } return true
}
const compare = (a, b) => empty(a) ? (empty(b) ? 0 : 1) : empty(b) ? -1 : typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'en', { numeric: true })

// ---- where we are: #home, #t/assets, #r/assets/12, #edit/assets/12, #new/assets?customer=... ----------------------------
function where() { const [p, q] = decodeURI(location.hash.slice(1)).split('?'), [at, t, id] = p.split('/'); return { at: at || 'home', t, id: +id || null, given: Object.fromEntries(new URLSearchParams(q || '')) } }
function go(at, t, id, given) { location.hash = [at, t, id].filter(Boolean).join('/') + (given ? '?' + new URLSearchParams(given) : '') }
let shown = location.hash, came = ''                                   // came = the page before this one
addEventListener('hashchange', () => { if (dirty && location.hash !== shown) { const to = location.hash; history.replaceState(null, '', shown || '#home'); return ask('Leave without saving?', 'What you typed is lost.', 'Leave', () => { dirty = false; location.hash = to }) } came = shown; shown = location.hash; draw(true) })
addEventListener('beforeunload', e => { if (dirty) e.preventDefault() })
async function draw(fresh) {
  const w = where(), mine = ++going, spot = page.scrollTop; document.body.classList.remove('nav'); side(w.t || w.at)
  try {
    const el = w.at === 'schedule' ? await schedule() : w.at === 'outreach' ? await outreach() : w.at === 'inactive' ? await list('assets', true) : w.at === 'assign' ? await assign(w.given) : w.at === 'home' || !M.tables[w.t] ? await home() : w.at === 't' ? await list(w.t) : w.at === 'r' ? await record(w.t, w.id) : await form(w.t, w.at === 'edit' ? w.id : null, w.given)
    if (mine !== going) return; dirty = false; page.replaceChildren(...[el].flat(9).filter(Boolean)); page.scrollTop = fresh ? 0 : spot; const grid = page.querySelector('.week'), now = grid?.querySelector('.now'); if (now) grid.scrollLeft = now.offsetLeft - grid.querySelector('th').offsetWidth; if (fresh && w.at !== 'edit' && w.at !== 'new') page.focus({ preventScroll: true }); else if (w.at === 'new') page.querySelector('.grid input, .grid select')?.focus(); bell()
  } catch (e) { if (mine === going) page.replaceChildren(h('div', { cls: 'empty' }, h('p', {}, e.message), h('a', { cls: 'btn', href: '#' + (w.t && M.tables[w.t] ? 't/' + w.t : 'home') }, 'Back'))) }
}
const count = async () => { counts = await api('counts') }

// ---- side bar, search ----------------------------------------------------------------------------------------------
function side(on) {
  on = T(on)?.side === false ? { moves: 'inventory', kitparts: 'kits' }[on] : on
  const a = (href, icon, name, n, me) => h('a', { href, cls: me ? 'on' : '', 'aria-current': me ? 'page' : null }, svg(icon), h('span', {}, name), n === undefined ? '' : h('b', {}, String(n)))
  const tables = first => Object.entries(M.tables).filter(([, d]) => d.side !== false && !!d.first === first).map(([t, d]) => a('#t/' + t, d.icon, d.name, counts[t], on === t))
  $('#side').replaceChildren(h('div', { cls: 'brand' }, h('img', { src: 'icon.png', alt: '' }), 'Ops Board'), a('#home', 'home', 'Home', undefined, on === 'home'), a('#schedule', 'calendar', 'Schedule', undefined, on === 'schedule'), a('#assign', 'hand', 'Assign parts', undefined, on === 'assign'), a('#outreach', 'phone', 'Client Outreach', undefined, on === 'outreach'), ...tables(true), h('hr'), ...tables(false), h('hr'), a('#inactive', 'archive', M.tables.assets.off.name, counts.inactive, on === 'inactive'), h('div', { cls: 'foot' }, h('span', {}, `v${M.version}${M.demo ? ' · demo data' : ''}`), h('button', { cls: 'icon', 'aria-label': 'Settings', title: 'Settings', onclick: settings }, svg('gear'))))
}
function head() {
  const input = h('input', { type: 'search', placeholder: 'Search everything', 'aria-label': 'Search everything', autocomplete: 'off' }), out = h('div', { id: 'hits', hidden: true }); let n = 0, wait, at = -1
  const close = () => { out.hidden = true; at = -1 }, links = () => [...out.querySelectorAll('a')], mark = () => links().forEach((a, i) => { a.classList.toggle('on', i === at); if (i === at) a.scrollIntoView({ block: 'nearest' }) })
  const look = run(async () => { const q = input.value.trim(), me = ++n; if (!q) return close(); const r = await api('find?q=' + encodeURIComponent(q) + (where().at === 'inactive' ? '&off=1' : '')); if (me !== n) return; at = -1; out.hidden = false; out.replaceChildren(...r.length ? r.map(x => h('a', { href: `#r/${x.t}/${x.id}`, onclick: close }, svg(T(x.t).icon), h('div', {}, x.name, h('small', {}, `${T(x.t).one}${x.line ? ' · ' + x.line : ''}`)))) : [h('p', {}, 'Nothing found')]) })
  input.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(look, 120) }); input.addEventListener('focus', () => input.value && look())
  input.addEventListener('keydown', e => { const l = links(); if (e.key === 'Escape') { close(); input.value = ''; input.blur() } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (l.length) at = (at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + l.length) % l.length; mark() } else if (e.key === 'Enter' && l.length) { l[Math.max(at, 0)].click(); input.blur() } })
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.find')) close() })
  $('#top').replaceChildren(h('button', { id: 'menu', cls: 'icon', 'aria-label': 'Tables', onclick: () => document.body.classList.toggle('nav') }, svg('menu')), h('div', { cls: 'find' }, svg('search'), input, out), h('div', { cls: 'bell' }, h('button', { id: 'bell', cls: 'icon', 'aria-label': 'Notifications', title: 'Notifications', onclick: e => { const l = $('#news'); l.hidden = !l.hidden } }, svg('bell'), h('b', { hidden: true })), h('div', { id: 'news', hidden: true })), h('button', { cls: 'btn', onclick: () => pickNew() }, svg('plus'), 'New')); document.addEventListener('pointerdown', e => { if (!e.target.closest('.bell')) $('#news').hidden = true }); $('#shade').onclick = () => document.body.classList.remove('nav')
}
const make = t => t === 'inventory' ? quickPart() : t === 'assign' ? go('assign') : go('new', t)
function pickNew() { box('New', h('div', { cls: 'list' }, (me ? ['fsr', 'service', 'assign'] : ['assign', 'inventory', 'assets', 'clients', 'service', 'pm', 'fsr', 'capa']).map(t => h('button', { cls: 'btn', onclick: () => { shut(); make(t) } }, svg(t === 'assign' ? 'hand' : T(t).icon), t === 'assign' ? 'Assign parts' : T(t).one))), []) }
addEventListener('keydown', e => {
  if ($('#box').open) return; const typing = e.target.matches('input, select, textarea')
  if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); $('#save')?.click() } else if (typing || e.ctrlKey || e.altKey || e.metaKey) return
  else if (e.key === '/') { e.preventDefault(); $('.find input').focus() } else if (e.key === 'n' && M.tables[where().t]) { e.preventDefault(); make(where().t) } else if (e.key === 'Escape' && where().at === 'r') go('t', where().t)
})

// ---- pop-ups -------------------------------------------------------------------------------------------------------
const shut = () => $('#box').close()
function box(title, body, buttons, cls = '') { const b = $('#box'), said = bar.parentNode === b; b.className = cls; b.replaceChildren(h('h2', {}, title), ...[body].flat(), h('div', { cls: 'row' }, ...buttons, h('button', { cls: 'btn', onclick: shut }, buttons.length ? 'Cancel' : 'Close'))); if (said) b.append(bar); if (!b.open) b.showModal() }
function ask(title, text, yes, act) { box(title, h('p', {}, text), [h('button', { cls: 'btn main', onclick: run(async () => { shut(); await act() }) }, yes)]) }
$('#box').addEventListener('click', e => { if (e.target === $('#box')) shut() }); $('#box').addEventListener('close', () => document.body.append(bar))
function settings() {
  document.body.classList.remove('nav'); const over = (demo, title, text) => () => ask(title, text + (M.web ? '' : ' A backup is made first.'), title, async () => { await api('start-over', { demo }); for (const k in views) delete views[k]; await start(); toast(demo ? 'Demo data is back' : 'Everything is empty now') })
  box('Settings', h('div', { cls: 'list' }, h('button', { cls: 'btn', onclick: run(recycled) }, 'Recycle bin'), h('button', { cls: 'btn', onclick: () => { const l = document.documentElement.classList.toggle('light'); localStorage.setItem('light', l ? '1' : '') } }, 'Light or dark'), h('button', { cls: 'btn', onclick: run(exportAll) }, 'Export backup'), h('button', { cls: 'btn', onclick: importAll }, 'Import backup'), h('button', { cls: 'btn', onclick: over(true, 'Load demo data', 'Everything in Ops Board is replaced by made-up records.') }, 'Load demo data'), h('button', { cls: 'btn bad', onclick: over(false, 'Start empty', 'All records are removed.') }, 'Start empty'), h('p', {}, `Ops Board v${M.version}. ` + (M.web ? 'What you change here stays in this browser, nobody else sees it.' : `A backup of the records is made every day you use it. Data: ${M.folder}`))), [])
}

/** A bar in the pop-up: what is done, how far, and how long it still takes. */
function progress(title, what, all) {
  const text = h('p', {}, what), bar_ = h('progress', { max: Math.max(all, 1), value: 0, 'aria-label': title }), began = Date.now(); box(title, [text, bar_], [])
  return n => { const left = n ? Math.ceil((Date.now() - began) / n * (all - n) / 1000) : 0; bar_.value = n; text.textContent = `${what}, photo ${n} of ${all}` + (left > 1 ? `, about ${left} s left` : '') }
}
/** One file with everything: a line with the records, a line for each photo, a last line that says how many. So even many photos never have to fit into memory. */
async function exportAll() {
  const [all, pics] = [await api('export'), await api('photo-list')], step = progress('Export backup', 'Collecting everything', pics.length), parts = [JSON.stringify({ ...all, version: M.version }) + '\n']; let n = 0, lost = 0
  for (const [i, p] of pics.entries()) { step(i + 1); try { const { src } = await api('photo?id=' + p.id); parts.push(new Blob([JSON.stringify({ t: p.t, rec: p.rec, at: p.at, small: p.small, src }) + '\n'])); n++ } catch { lost++ } }
  parts.push(JSON.stringify({ end: n }) + '\n'); const a = h('a', { href: URL.createObjectURL(new Blob(parts, { type: 'application/octet-stream' })), download: `Ops Board backup ${today()} ${new Date().toTimeString().slice(0, 5).replace(':', '')}.opsboard` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); shut(); toast(lost ? `Backup saved to Downloads, but ${lost} photo${lost > 1 ? 's' : ''} could not be read` : 'Backup saved to Downloads')
}
async function* linesOf(file) { const r = file.stream().pipeThrough(new TextDecoderStream()).getReader(); let rest = ''; for (;;) { const { done, value } = await r.read(); if (done) break; const l = value.split('\n'); l[0] = rest + l[0]; rest = l.pop(); yield* l } if (rest.trim()) yield rest }
function importAll() {
  const file = h('input', { type: 'file', 'aria-label': 'Backup file' }), out = h('div'); let first_, n
  /** Reads the whole file once before anything is changed. */
  const check = async f => { let head_ = null, k = 0, end = null; try { for await (const l of linesOf(f)) { const x = JSON.parse(l); if (!head_) { if (x.app !== 'ops-board') throw 0; head_ = x } else if ('end' in x) end = x.end; else { if (!x.t || !x.rec || !x.src) throw 0; k++ } } } catch { throw Error(head_ ? 'This backup is damaged or not complete.' : 'This is not an Ops Board backup.') } if (!head_) throw Error('This is not an Ops Board backup.'); if (end !== k) throw Error('This backup is damaged or not complete.'); return [head_, k] }
  const yes = h('button', { cls: 'btn main', disabled: true, onclick: run(async () => {
    const f = file.files[0]; yes.disabled = true; try { await api('import-all', first_) } catch (e) { out.replaceChildren(h('p', {}, e.message)); return }
    dirty = true; const step = progress('Import backup', 'Putting everything back', n); let k = 0, lost = 0, started = false
    try { for await (const l of linesOf(f)) { if (!started) { started = true; continue } const x = JSON.parse(l); if ('end' in x) break; step(++k); try { await api('photo-add', { t: x.t, id: x.rec, at: x.at, src: x.src, small: x.small }) } catch { lost++ } } } finally { dirty = false }
    for (const k in views) delete views[k]; cart = { to: '', asset: null, ticket: null, lines: [] }; shut(); history.replaceState(null, '', '#home'); shown = '#home'; await start(); toast(lost ? `Backup imported, but ${lost} photo${lost > 1 ? 's' : ''} could not be saved` : 'Backup imported') }) }, 'Replace everything')
  file.onchange = async () => { yes.disabled = true; if (!file.files[0]) return; out.replaceChildren(h('p', {}, 'Checking the file...')); try { [first_, n] = await check(file.files[0]); const c = t => (first_.records?.[t] || []).length; out.replaceChildren(h('p', {}, `Backup of ${niceDate(first_.at.slice(0, 10))}, ${first_.at.slice(11, 16)}: ${c('assets')} assets, ${c('inventory')} parts, ${c('clients')} clients, ${c('pm')} PMs, ${c('service')} tickets, ${c('fsr')} FSRs, ${n} photos.`), h('p', {}, h('b', { cls: 'warn' }, 'Everything in Ops Board now is replaced by this backup.'), M.web ? ' Export a backup first if you want to keep it.' : ' The records you have now are kept in the Backups folder; export a backup first if you also want to keep the photos.')); yes.disabled = false } catch (e) { out.replaceChildren(h('p', {}, e.message)) } }
  box('Import backup', [h('p', {}, 'Choose a file made with Export backup. Nothing changes until you confirm.'), file, out], [yes])
}
/** What was deleted in the last 7 days, records and photos. */
async function recycled() {
  const [gone, pics] = await Promise.all([api('bin'), api('photo-bin')]), when = x => `Deleted ${niceDate(x.at.slice(0, 10))} · ${x.left === 1 ? 'last day' : x.left + ' days left'}`
  const back = (what, act) => h('button', { cls: 'btn', onclick: run(async e => { const b = e.currentTarget; b.disabled = true; try { await act() } finally { b.disabled = false } await count(); if (!dirty) draw(); await recycled(); toast(what + ' restored') }) }, 'Restore'), all = [...gone.map(x => [x.at, h('div', { cls: 'item' }, svg(T(x.t).icon), h('div', {}, h('b', {}, x.name), h('small', {}, [T(x.t).one, x.line, x.more && `with ${x.more} more that belong${x.more === 1 ? 's' : ''} to it`].filter(Boolean).join(' · ')), h('small', {}, when(x))), back(x.name, () => api('restore', { batch: x.batch })))]),
    ...pics.map(x => [x.at + ' 99', h('div', { cls: 'item' }, h('img', { src: x.small, alt: '' }), h('div', {}, h('b', {}, 'Photo of ' + x.name), h('small', {}, when(x))), back('Photo', () => api('photo-remove', { id: x.id, back: true })))])].sort((a, b) => a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0).map(a => a[1])
  box('Recycle bin', [h('p', {}, 'What you delete stays here for 7 days.'), h('div', { cls: 'bin' }, all.length ? all : none('Empty'))], [])
}

// ---- home ----------------------------------------------------------------------------------------------------------
const plus = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return local(x) }, monday = d => plus(d, -((new Date(d + 'T12:00').getDay() + 6) % 7)), shortDay = d => new Date(d + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const rowsOf = (...t) => Promise.all(t.map(a => api('rows?t=' + a))), none = text => h('div', { cls: 'empty small' }, text), block = (title, body, more) => h('section', {}, h('h2', {}, title, more), body)
/** Whose page: the office or one engineer. */
const whose = team => h('select', { cls: 'who', 'aria-label': 'Whose page', onchange: e => { me = e.target.value; localStorage.setItem('who', me); draw(true) } }, h('option', { value: '' }, 'Office view'), [...new Set([...team, me].filter(Boolean))].map(n => h('option', { value: n, selected: n === me }, n)))
const visits = (service, pm, who) => [...service.filter(r => r.v.status !== 'Closed').map(r => ['service', r]), ...pm.filter(r => !r.v.done).map(r => ['pm', r])].filter(([, r]) => !who || r.v.engineer === who)
async function home() {
  const { team } = await api('suggest'), title = h('div', { cls: 'head' }, h('h1', {}, me ? me : 'Home', M.web && h('small', {}, 'Demo with made-up data. What you change stays in your browser.')), whose(team)); return [title, ...await (me ? engineerHome() : officeHome(team))]
}
async function officeHome(team) {
  const [d, fsr, service, pm, moves] = await Promise.all([api('home'), ...['fsr', 'service', 'pm', 'moves'].map(t => api('rows?t=' + t))]), from = monday(today()), to = plus(from, 6), all = visits(service, pm), check = fsr.filter(r => r.v.status === 'To review').sort((a, b) => compare(a.v.date, b.v.date))
  const open = x => () => { views[x.t] = view(x.t, x.report) }, quick = (name, icon, act, main) => h('button', { cls: 'btn' + (main ? ' main' : ''), onclick: act }, svg(icon), name)
  const line = n => { const back = fsr.filter(r => r.v.engineer === n && r.v.status === 'Sent back').length, c = [all.filter(([, r]) => r.v.engineer === n && r.v.visit >= from && r.v.visit <= to).length, service.filter(r => r.v.engineer === n && r.v.status !== 'Closed').length, moves.filter(r => on(r.v.to, n) && r.v.stage === 'Handed out').length, back]; return h('tr', { tabIndex: 0, title: `See what ${n} sees`, onclick: () => { me = n; localStorage.setItem('who', n); draw(true) }, onkeydown: e => { if (e.key === 'Enter') e.currentTarget.click() } }, h('td', {}, n), c.map((x, i) => h('td', { cls: 'n' + (i === 3 && x ? ' bad' : '') }, String(x)))) }
  return [h('div', { cls: 'quick' }, quick('Assign parts', 'hand', () => go('assign'), true), quick('New part', 'box', () => quickPart()), quick('Plan the week', 'calendar', () => go('schedule')), quick('New asset', 'scanner', () => go('new', 'assets')), quick('New ticket', 'wrench', () => go('new', 'service')), quick('New PM', 'check', () => go('new', 'pm'))),
    h('div', { cls: 'tiles' }, d.tiles.filter(x => x.daily).map(x => h('a', { cls: `tile tap ${x.count ? x.tone : 'none'}`, href: '#t/' + x.t, onclick: open(x) }, h('b', {}, String(x.count)), h('span', {}, x.name)))),
    h('div', { cls: 'two' }, block('FSRs to review', check.length ? check.slice(0, 6).map(r => item('fsr', r, `${r.v.engineer} · ${r.v.customer} · ${niceDate(r.v.date)}`)) : none('All reviewed')),
      block('Team', h('div', { cls: 'sheet' }, h('table', { cls: 'team' }, h('thead', {}, h('tr', {}, ['Engineer', 'Visits this week', 'Open tickets', 'Parts with them', 'FSRs sent back'].map((n, i) => h('th', { cls: i ? 'n' : '' }, n)))), h('tbody', {}, team.map(line)))))),
    h('div', { cls: 'two' }, block('Also open', h('div', { cls: 'kinds' }, d.tiles.filter(x => !x.daily).map(x => h('a', { cls: 'tap', href: '#t/' + x.t, onclick: open(x), css: { '--k': x.count ? `var(--${x.tone})` : 'var(--dim)' } }, x.name, h('b', {}, String(x.count)))))), block('Assets in use', h('div', { cls: 'kinds' }, Object.keys(M.kinds).filter(k => d.kinds[k]).map(k => h('a', { cls: 'tap', href: '#t/assets', css: { '--k': M.kinds[k] }, onclick: () => { views.assets = { ...view('assets', 'All assets'), quick: { kind: k }, where: [['status', 'not', 'Inactive']] } } }, k, h('b', {}, String(d.kinds[k])))))))]
}
async function engineerHome() {
  const [fsr, service, pm, moves] = await rowsOf('fsr', 'service', 'pm', 'moves'), mine = fsr.filter(r => r.v.engineer === me), back = mine.filter(r => r.v.status === 'Sent back'), drafts = mine.filter(r => r.v.status === 'Draft'), end = plus(today(), 7)
  const next = visits(service, pm, me).filter(([, r]) => r.v.visit && r.v.visit <= end).sort((a, b) => compare(a[1].v.visit, b[1].v.visit)), parts = moves.filter(r => on(r.v.to, me) && r.v.stage === 'Handed out')
  return [back.map(r => returned(r, true)), h('div', { cls: 'quick' }, h('button', { cls: 'btn main', onclick: () => go('new', 'fsr', null, { engineer: me }) }, svg('plus'), 'New FSR')),
    h('div', { cls: 'two' }, block('Next visits', next.length ? next.map(([t, r]) => item(t, r, `${shortDay(r.v.visit)} · ${t === 'pm' ? r.v.type : r.v.problem} · ${r.v.customer}`)) : none('Nothing planned')), block('Parts with me', parts.length ? parts.map(r => item('moves', r, `${r.v.qty} x ${r.l.part}${r.v.asset ? ' · for ' + r.l.asset : ''}`)) : none('No parts'))), drafts.length ? block('FSRs not sent in yet', drafts.map(r => item('fsr', r, `${r.v.customer} · ${niceDate(r.v.date)}`))) : '']
}

// ---- buttons on records, FSRs that go back ---------------------------------------------------------------------------
const usable = (t, r) => (T(t).acts || []).filter(a => hit(r.v[a.when[0]], a.when[1], a.when[2]) && (!a.who || a.who === (me ? 'engineer' : 'office')))
const refresh = async (said, b) => { await count(); await draw(); toast(said, b) }
const actButton = (t, r, a) => h('button', { cls: 'btn' + (a.main || T(t).acts.length === 1 ? ' main' : ''), onclick: run(async e => { if (a.name === 'send_back') return sendBack(r); e.currentTarget.disabled = true; try { const x = await api('act', { name: a.name, t, id: r.id }); await refresh(x.said, x.batch) } catch (x) { draw(); throw x } }) }, a.label)
/** A record in a list, with its buttons next to it. */
const item = (t, r, text, not) => { const b = not ? [] : usable(t, r); return h('div', { cls: 'item', css: stripe(t, r) }, h('a', { href: `#r/${t}/${r.id}` }, h('b', {}, t === 'moves' ? r.v.partname : r.v[T(t).title] + (r.v.assetname ? ' · ' + r.v.assetname : '')), h('small', {}, text)), not && h('span', { cls: 'chip warn' }, not), b.map(a => actButton(t, r, a))) }
const returned = (r, link) => h('div', { cls: 'notice' }, h('div', {}, h('b', {}, `${r.v.no} was sent back`), h('p', {}, r.v.back), h('small', {}, [r.v.engineer, `sent back ${niceDate(r.v.backon)}`, r.v.seen ? `opened ${niceDate(r.v.seen)}` : 'not opened yet'].join(' · '))), link && h('a', { cls: 'btn main', href: '#r/fsr/' + r.id }, 'Open'))
function sendBack(r) {
  const why = h('textarea', { 'aria-label': 'What has to be changed', placeholder: 'What has to be changed?' }), add = t => { why.value = (why.value.trim() ? why.value.trim() + '\n' : '') + t; why.focus() }
  box(`Send ${r.v.no} back to ${r.v.engineer}`, [h('div', { cls: 'kinds', css: { margin: '0 0 12px' } }, ['Hours are missing.', 'Part number is missing.', 'Customer signature is missing.', 'Please describe the work better.', 'Wrong asset.'].map(t => h('button', { cls: 'pill', onclick: () => add(t) }, t))), why, h('p', {}, `It goes to the top of ${r.v.engineer}'s page, and you see when it is opened. Planned for the real version: a phone notification and an email, repeated until it is opened.`)], [h('button', { cls: 'btn main', onclick: run(async () => { const x = await api('act', { name: 'send_back', t: 'fsr', id: r.id, more: { why: why.value } }); shut(); await refresh(x.said, x.batch) }) }, 'Send back')]); why.focus()
}
/** The bell: what the office or this engineer has to know, worked out from the records. */
async function bell() {
  let out; try {
    const [fsr, moves, service, pm, stock] = await rowsOf('fsr', 'moves', 'service', 'pm', 'inventory'), has = Object.fromEntries(stock.map(r => [r.id, r.v.stock])), old = plus(today(), -2)
    out = me ? [...fsr.filter(r => r.v.engineer === me && r.v.status === 'Sent back').map(r => ['bad', `${r.v.no} was sent back`, r.v.back, 'r/fsr/' + r.id]), ...visits(service, pm, me).filter(([, r]) => r.v.visit === today()).map(([t, r]) => ['info', `Today: ${r.v.customer}`, `${r.v.no} · ${r.v.assetname}`, `r/${t}/${r.id}`]), ...moves.filter(r => on(r.v.to, me) && r.v.stage === 'Handed out' && r.v.date >= old).map(r => ['info', `New part: ${r.v.partname}`, r.v.asset ? 'For ' + r.l.asset : '', 'r/moves/' + r.id])]
      : [...fsr.filter(r => r.v.status === 'Sent back' && !r.v.seen && r.v.backon <= old).map(r => ['bad', `${r.v.engineer} has not opened ${r.v.no}`, `Sent back ${niceDate(r.v.backon)}`, 'r/fsr/' + r.id]), ...moves.filter(r => r.v.stage === 'Waiting for stock' && has[r.v.part] >= r.v.qty).map(r => ['good', `${r.v.partname} is in stock now`, `${crew(r.v.to).map(p => p[0]).join(', ') || r.l.asset} waits for it`, 'r/moves/' + r.id]), ...fsr.filter(r => r.v.status === 'To review').map(r => ['info', `${r.v.no} is ready to review`, `${r.v.engineer} · ${r.v.customer}`, 'r/fsr/' + r.id])]
  } catch { return }
  const b = $('#bell b'); if (!b) return; b.hidden = !out.length; b.textContent = String(out.length); $('#bell').setAttribute('aria-label', `Notifications: ${out.length}`); $('#news').replaceChildren(...out.length ? out.map(([tone, a, c, to]) => h('a', { href: '#' + to, onclick: () => { $('#news').hidden = true } }, h('span', { cls: 'chip ' + tone }), h('div', {}, a, h('small', {}, c)))) : [h('p', {}, 'Nothing new')])
}

// ---- picking a record while typing, new parts --------------------------------------------------------------------------
/** A list under an input. all() = [[id, name, what it is]]; pick gets the chosen one; make(text) offers to create what is missing. */
function picker(input, all, { pick, make, word = 'Create', whole } = {}) {
  const pop = h('div', { cls: 'pick', hidden: true }); let at = 0, now = [], typed = !whole          // whole = everything is shown until something is typed
  const choose = a => { pop.hidden = true; input.value = a[1]; input.dispatchEvent(new Event('input')); pop.hidden = true; pick?.(a) }, show = () => {
    if (!pop.isConnected) input.after(pop); for (const p of document.querySelectorAll('.pick')) if (p !== pop) p.hidden = true; const words = typed ? input.value.toLowerCase().split(/\s+/).filter(Boolean) : []; now = all().filter(a => words.every(w => `${a[1]} ${a[2] || ''}`.toLowerCase().includes(w))).slice(0, 40); at = typed ? 0 : now.findIndex(a => a[1] === input.value)
    const rows = now.map((a, i) => h('button', { type: 'button', tabIndex: -1, cls: i === at ? 'on' : '', onclick: () => choose(a) }, a[1], h('small', {}, a[2] || ''))); if (make && input.value.trim() && !(word === 'Add' && now.some(a => a[1].toLowerCase() === input.value.trim().toLowerCase()))) rows.push(h('button', { type: 'button', tabIndex: -1, cls: rows.length ? 'make' : 'make on', onclick: () => { pop.hidden = true; make(input.value.trim()) } }, svg('plus'), `${word} "${input.value.trim()}"`)); pop.replaceChildren(...rows); pop.hidden = !rows.length || document.activeElement !== input; if (at > 0) pop.scrollTop = rows[at].offsetTop - 60 }
  input.setAttribute('role', 'combobox'); input.addEventListener('input', () => { typed = true; show() }); input.addEventListener('focus', () => { if (whole) { typed = false; input.select() } show() }); input.addEventListener('click', () => { if (whole && pop.hidden) { typed = false; show() } }); input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) pop.hidden = true }, 200)); pop.addEventListener('pointerdown', e => e.preventDefault())
  input.addEventListener('keydown', e => { const b = [...pop.children]; if (pop.hidden || !b.length) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + b.length) % b.length; b.forEach((x, i) => x.classList.toggle('on', i === at)); b[at].scrollIntoView({ block: 'nearest' }) } else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); b[at].click() } else if (e.key === 'Escape') { e.stopPropagation(); pop.hidden = true } })
}
/** A list to choose from that can also be searched by typing. options = [[value, text, small text]]. find() = the chosen one, ['', ''] when empty, nothing when the text fits none or several. */
function chooser(options, value, attrs, pick) {
  const input = h('input', { autocomplete: 'off', placeholder: 'Choose or type', ...attrs, value: options.find(o => o[0] === value)?.[1] || '' }), find = () => { const s = input.value.trim().toLowerCase(), some = options.filter(o => o[1].toLowerCase().includes(s)); return !s ? ['', ''] : options.find(o => o[1].toLowerCase() === s) || (some.length === 1 ? some[0] : null) }
  picker(input, () => options, { whole: true, pick }); input.addEventListener('blur', () => { const f = find(); if (f) input.value = f[1] }); return { el: h('div', { cls: 'field chooser' }, input, svg('down')), input, find }
}
/** Several people, each a head engineer (star) or an engineer (square). */
function crewField(id, value, team, changed = () => { }) {
  let all = crew(value); const input = h('input', { id, autocomplete: 'off', placeholder: 'Add a name' }), list = h('div', { cls: 'crew' }), box = h('div', { cls: 'field' }, input)
  const mark = (p, head) => h('button', { type: 'button', cls: 'icon mark' + (p[1] === head ? ' on' : ''), 'aria-pressed': String(p[1] === head), 'aria-label': `${p[0]}: ${head ? 'head engineer' : 'engineer'}`, title: head ? 'Head engineer' : 'Engineer', onclick: () => { p[1] = head; fill(); changed(marked(all)) } }, svg(head ? 'star' : 'square'))
  const fill = () => list.replaceChildren(...all.map(p => h('div', {}, mark(p, true), mark(p, false), h('span', {}, p[0]), h('button', { type: 'button', cls: 'icon', 'aria-label': `Remove ${p[0]}`, title: 'Remove', onclick: () => { all = all.filter(a => a !== p); fill(); changed(marked(all)) } }, svg('close')))), all.length ? h('small', { cls: 'key' }, svg('star'), 'Head engineer', svg('square'), 'Engineer') : '')
  const add = name => { for (const [n] of crew(name)) if (!all.some(p => p[0].toLowerCase() === n.toLowerCase())) all.push([team.find(a => a.toLowerCase() === n.toLowerCase()) || n, false]); input.value = ''; fill(); changed(marked(all)) }
  picker(input, () => team.filter(n => !all.some(p => p[0] === n)).map(n => [n, n]), { pick: a => add(a[1]), make: add, word: 'Add' }); fill()
  return { el: h('div', {}, box, list), get: () => { if (input.value.trim()) add(input.value); return marked(all) }, set: v => { all = crew(v); fill(); changed(marked(all)) }, empty: () => !all.length && !input.value.trim() }
}
/** The boxes people add to a record themselves, each with its own title. */
function ownFields(value, titles) {
  const all = h('div', { cls: 'own' }), end = h('div', { cls: 'long' }, h('button', { id: 'add-field', type: 'button', cls: 'btn', onclick: () => { add('', ''); dirty = true; end.previousElementSibling.querySelector('input').focus() } }, svg('plus'), 'Add field'))
  const add = (k, v) => { const title = h('input', { cls: 'title', placeholder: 'Title', 'aria-label': 'Title of the field', maxLength: 60, value: k, list: 'l-more', autocomplete: 'off' }), box = h('div', { cls: 'field' }, h('div', { cls: 'named' }, title, h('button', { type: 'button', cls: 'icon', 'aria-label': 'Remove field', title: 'Remove field', onclick: () => { box.remove(); dirty = true } }, svg('close'))), h('input', { cls: 'value', 'aria-label': 'Value', autocomplete: 'off', value: v })); end.before(box) }
  all.append(end); for (const [k, v] of pairs(value)) add(k, v); all.addEventListener('input', () => { dirty = true })
  return { el: all, list: h('datalist', { id: 'l-more' }, titles.map(a => h('option', { value: a }))), get: () => [...all.querySelectorAll('.field')].map(b => { const title = b.querySelector('.title'), k = title.value.replace(/[:\s]+/g, ' ').trim(), v = b.querySelector('.value').value.trim(); if (!k && v) { title.focus(); throw Error('Give the field a title.') } return k && `${k}: ${v}` }).filter(Boolean).join('\n') }
}
/** New part: the number comes by itself, parts that sound the same are shown while typing. */
async function quickPart(start = '', done) {
  const known = await api('rows?t=inventory').catch(e => { toast(e.message); return [] }), f = {}, field = (k, label, more = {}) => { f[k] = h('input', { id: 'q-' + k, autocomplete: 'off', ...more }); return h('div', {}, h('label', { for: 'q-' + k }, label), f[k]) }, like = h('div', { cls: 'like' })
  const look = () => { const words = f.name.value.toLowerCase().split(/\s+/).filter(w => w.length > 2), found = words.length ? known.map(r => [words.filter(w => `${r.v.name} ${r.v.no} ${r.v.mpn || ''}`.toLowerCase().includes(w)).length, r]).filter(a => a[0] >= Math.ceil(words.length / 2)).sort((a, b) => b[0] - a[0]).slice(0, 3) : []; like.replaceChildren(...found.length ? [h('small', {}, 'Already there:'), ...found.map(([, r]) => h('button', { onclick: () => { shut(); done ? done([r.id, r.v.no, r.v.name]) : go('r', 'inventory', r.id) } }, `${r.v.no} ${r.v.name}`, h('small', {}, ` ${r.v.stock} in stock`)))] : []) }
  const kind = chooser(Object.keys(M.kinds).map(k => [k, k]), 'Any', { id: 'q-kind' })
  const save = more => run(async () => { const v = Object.fromEntries(Object.entries(f).map(([k, e]) => [k, e.value])); if (v.least === '') delete v.least; const r = await api('part', { ...v, kind: kind.find()?.[0] ?? kind.input.value }); await count(); if (more) { known.push({ id: r.id, v: { no: r.no, name: v.name, mpn: v.mpn, stock: +v.qty || 0 } }); for (const k of ['name', 'no', 'mpn', 'qty', 'price']) f[k].value = ''; like.replaceChildren(); f.name.focus(); toast(`${r.no} ${v.name} added`, r.batch) } else { shut(); if (done) { done([r.id, r.no, v.name, +v.qty || 0]); toast(`${r.no} added`) } else { go('r', 'inventory', r.id); setTimeout(() => toast(`${r.no} added`, r.batch), 60) } } })
  const form = h('form', { cls: 'fast', onsubmit: e => { e.preventDefault(); save(false)() } }, h('div', { cls: 'all' }, h('label', { for: 'q-name' }, 'Part name'), f.name = h('input', { id: 'q-name', autocomplete: 'off', value: start, oninput: look }), like), field('qty', 'In stock now', { inputmode: 'numeric', placeholder: '0' }), h('div', {}, h('label', { for: 'q-kind' }, 'Modality'), kind.el), field('shelf', 'Shelf'), field('price', 'Price each', { inputmode: 'decimal' }), field('mpn', 'Maker part #'), field('least', 'Keep at least', { inputmode: 'numeric', placeholder: '1' }), h('div', { cls: 'all' }, h('label', { for: 'q-no' }, 'Part #'), f.no = h('input', { id: 'q-no', autocomplete: 'off', placeholder: 'Leave empty for automatic number' })), h('button', { hidden: true }))
  box('New part', form, [done ? '' : h('button', { cls: 'btn', onclick: save(true) }, 'Save and next'), h('button', { cls: 'btn main', onclick: save(false) }, 'Save')].filter(Boolean)); f.name.focus(); look()
}

// ---- assigning parts ---------------------------------------------------------------------------------------------------
let cart = { to: '', asset: null, ticket: null, lines: [] }
async function assign(given) {
  const [stock, moves, assets, tickets, { team }] = await Promise.all([api('rows?t=inventory'), api('rows?t=moves'), api('names?t=assets').then(l => l.filter(a => !a[3] || a[0] === (+given.asset || cart.asset))), api('rows?t=service'), api('suggest')]), of = id => stock.find(r => r.id === id)
  if (given.asset || given.part || given.ticket) { cart = { to: given.to || '', asset: +given.asset || null, ticket: +given.ticket || null, lines: cart.lines }; if (given.part && !cart.lines.some(l => l.part === +given.part)) cart.lines.push({ part: +given.part, qty: 1 }); history.replaceState(null, '', '#assign'); shown = '#assign' }
  cart.lines = cart.lines.filter(l => of(l.part)); if (!assets.some(a => a[0] === cart.asset)) cart.asset = null
  const list = h('div', { cls: 'lines' }), who = crewField('a-to', cart.to, team, v => { cart.to = v }), machine = h('input', { id: 'a-asset', autocomplete: 'off', placeholder: 'Number, type or customer', value: assets.find(a => a[0] === cart.asset)?.[1] || '' }), about = h('small', { cls: 'about' }), part = h('input', { id: 'a-part', autocomplete: 'off', placeholder: 'Name or number' })
  const ticket = h('select', { id: 'a-ticket', onchange: e => { cart.ticket = +e.target.value || null } }), send = h('button', { id: 'assign', cls: 'btn main', onclick: run(async () => { if (machine.value.trim() && !cart.asset) throw Error(`Machine ${machine.value} was not found. Pick one from the list.`); cart.to = who.get(); send.disabled = true; try { const x = await api('assign', cart); cart = { to: '', asset: null, ticket: null, lines: [] }; await refresh(x.said, x.batch) } finally { send.disabled = false } }) }, 'Assign')
  const lead = async () => { const a = assets.find(a => a[0] === cart.asset); about.textContent = a ? a[2] : ''; const own = tickets.filter(r => r.v.asset === cart.asset && r.v.status !== 'Closed'); if (!own.some(r => r.id === cart.ticket)) cart.ticket = null; ticket.replaceChildren(h('option', { value: '' }, own.length ? 'No ticket' : 'No open tickets'), ...own.map(r => h('option', { value: String(r.id), selected: r.id === cart.ticket }, `${r.v.no} ${r.v.problem}`))); ticket.disabled = !own.length; if (a && who.empty()) { const e = (await api('record?t=assets&id=' + a[0])).row.v.engineer; if (e && who.empty()) who.set(e) } }
  const fill = () => { list.replaceChildren(...cart.lines.map((l, i) => { const r = of(l.part), short = r.v.stock < l.qty, step = n => { l.qty = Math.max(1, (+l.qty || 0) + n); fill() }; return h('div', { cls: 'line', css: { '--k': M.kinds[r.v.kind] } }, h('div', {}, h('b', {}, r.v.name), h('small', {}, r.v.no + (r.v.shelf ? ' · shelf ' + r.v.shelf : ''))), h('span', { cls: 'chip ' + (short ? 'warn' : 'good') }, short ? `${r.v.stock} in stock, will wait` : `${r.v.stock} in stock`), h('div', { cls: 'step' }, h('button', { cls: 'icon', 'aria-label': 'One less', onclick: () => step(-1) }, svg('minus')), h('input', { inputmode: 'numeric', 'aria-label': 'How many', value: String(l.qty), onchange: e => { l.qty = Math.max(1, parseInt(e.target.value) || 1); fill() } }), h('button', { cls: 'icon', 'aria-label': 'One more', onclick: () => step(1) }, svg('plus'))), h('button', { cls: 'icon', 'aria-label': 'Remove', onclick: () => { cart.lines.splice(i, 1); fill() } }, svg('close'))) })); send.disabled = !cart.lines.length; send.textContent = cart.lines.length > 1 ? `Assign ${cart.lines.length} parts` : 'Assign' }
  const add = id => { const l = cart.lines.find(l => l.part === id); if (l) l.qty++; else cart.lines.push({ part: id, qty: 1 }); part.value = ''; fill(); part.focus() }
  picker(machine, () => assets, { pick: a => { cart.asset = a[0]; lead() } }); machine.addEventListener('input', () => { cart.asset = assets.find(a => a[1].toLowerCase() === machine.value.trim().toLowerCase())?.[0] || null; lead() })
  picker(part, () => stock.map(r => [r.id, r.v.name, `${r.v.no} · ${r.v.stock} in stock${r.v.mpn ? ' · ' + r.v.mpn : ''}`]), { pick: a => add(a[0]), make: s => quickPart(s, async a => { if (!of(a[0])) stock.push((await api('record?t=inventory&id=' + a[0])).row); add(a[0]) }) }); fill(); await lead()
  const by = {}; for (const r of moves) if (r.v.stage === 'Handed out') for (const n of crew(r.v.to).length ? crew(r.v.to).map(p => p[0]) : ['No person']) (by[n] ||= []).push(r); const waits = moves.filter(r => r.v.stage === 'Waiting for stock'), text = r => `${r.v.qty} x ${r.l.part}${r.v.asset ? ` · ${r.l.asset} ${r.v.assetname || ''}` : ''} · ${niceDate(r.v.date)}${crew(r.v.to).length > 1 ? ' · ' + r.v.to : ''}`
  return [h('div', { cls: 'head' }, h('h1', {}, 'Assign parts')), h('div', { cls: 'grid edit give' }, h('div', { cls: 'field' }, h('label', { for: 'a-asset' }, 'Machine'), machine, about), h('div', { cls: 'field' }, h('label', { for: 'a-to' }, 'Engineers'), who.el), h('div', { cls: 'field' }, h('label', { for: 'a-ticket' }, 'Ticket'), ticket), h('div', { cls: 'long' }, h('div', { cls: 'field' }, h('label', { for: 'a-part' }, 'Add parts'), part), list), h('div', { cls: 'long end' }, send)),
    waits.length ? block(`Waiting for stock (${waits.length})`, waits.map(r => item('moves', r, [crew(r.v.to).length === 1 && r.v.to, text(r)].filter(Boolean).join(' · '), (of(r.v.part)?.v.stock || 0) < r.v.qty && `${of(r.v.part)?.v.stock || 0} in stock`))) : '', h('div', { cls: 'two' }, Object.keys(by).sort().map(n => block(`${n} (${by[n].length})`, by[n].map(r => item('moves', r, text(r))))))]
}

// ---- schedule ----------------------------------------------------------------------------------------------------------
let week = 0, held = null
async function plan(t, r, who, day) {
  const put = async (engineer, visit) => { const v = r.id ? { engineer, visit } : { ...r.fresh, engineer, visit, due: r.v.due || visit }; if (t === 'service') v.status = visit && r.v.status === 'Open' ? 'Scheduled' : !visit && r.v.status === 'Scheduled' ? 'Open' : r.v.status; const x = await api('save', { t, id: r.id, rev: r.rev, v }); await refresh(visit ? `${r.v.no}: ${engineer || 'no engineer yet'}, ${shortDay(visit)}` : `${r.v.no} is not planned any more`, x.batch) }
  if (day !== undefined) return put(who, day); const { team } = await api('suggest'); let now = r.v.engineer || ''; const date = h('input', { type: 'date', value: r.v.visit || today(), 'aria-label': 'Day' }), names = h('div', { cls: 'kinds' }), fill = () => names.replaceChildren(...[...new Set([...team, now].filter(Boolean))].map(n => h('button', { cls: 'pill' + (n === now ? ' on' : ''), 'aria-pressed': String(n === now), onclick: () => { now = n; fill() } }, n))); fill()
  box(`Plan ${r.v.no}`, [h('p', {}, [r.v.assetname, r.v.customer, t === 'pm' ? r.v.due && `due ${niceDate(r.v.due)}` : r.v.problem].filter(Boolean).join(' · ')), h('p', {}, 'Engineer'), names, h('p', {}, 'Day'), date], [r.v.visit && h('button', { cls: 'btn', onclick: run(async () => { shut(); await put(now, '') }) }, 'Not planned'), r.id && h('a', { cls: 'btn', href: `#r/${t}/${r.id}`, onclick: shut }, 'Open'), h('button', { cls: 'btn main', onclick: run(async () => { if (!date.value) throw Error('Choose a day.'); shut(); await put(now, date.value) }) }, 'Plan')].filter(Boolean))
}
async function schedule() {
  const [[service, pm], { team }] = await Promise.all([rowsOf('service', 'pm'), api('suggest')]), from = plus(monday(today()), week * 7), all = visits(service, pm), days = [...Array(7).keys()].map(i => plus(from, i)).filter((d, i) => i < 5 || d === today() || all.some(([, r]) => r.v.visit === d)), names = [...team]; if (all.some(([, r]) => days.includes(r.v.visit) && !r.v.engineer)) names.push('')
  const drop = (el, act) => { el.addEventListener('dragover', e => { if (held) { e.preventDefault(); el.classList.add('over') } }); el.addEventListener('dragleave', () => el.classList.remove('over')); el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('over'); const x = held; held = null; if (x) run(act)(x) }); return el }
  const chip = ([t, r], text) => h('button', { cls: 'job', draggable: true, css: stripe(t, r), title: `${r.v.no} ${r.v.assetname}`, onclick: () => run(plan)(t, r), ondragstart: e => { held = [t, r]; e.dataTransfer.setData('text/plain', r.v.no) }, ondragend: () => { held = null } }, h('b', {}, r.v.customer || r.l.asset), h('small', {}, t === 'pm' ? `PM · ${r.v.assetname}` : r.v.problem), text)
  const wait = all.filter(([t, r]) => (!r.v.visit || r.v.visit < monday(today())) && (t === 'service' || r.v.status === 'Overdue' || r.v.status === 'Due soon')).sort((a, b) => (b[1].v.priority === 'System down') - (a[1].v.priority === 'System down') || compare(a[1].v.due || a[1].v.opened, b[1].v.due || b[1].v.opened)), move = n => () => { week = n ? week + n : 0; draw() }
  const why = ([t, r]) => h('small', { cls: r.v.status === 'Overdue' || r.v.priority === 'System down' ? 'bad' : '' }, [t === 'pm' ? `${r.v.status}: ${niceDate(r.v.due)}` : `${r.v.priority} · ${r.v.age} days open`, r.v.engineer].filter(Boolean).join(' · '))
  return [h('div', { cls: 'head' }, h('h1', {}, 'Schedule', h('small', {}, `${shortDay(days[0])} to ${shortDay(days.at(-1))}`)), h('button', { cls: 'icon', 'aria-label': 'Week before', onclick: move(-1) }, svg('back')), h('button', { cls: 'btn', onclick: move(0) }, 'This week'), h('button', { cls: 'icon turn', 'aria-label': 'Next week', onclick: move(1) }, svg('back'))),
    h('div', { cls: 'sheet week' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), days.map(d => h('th', { cls: d === today() ? 'now' : '' }, shortDay(d))))), h('tbody', {}, names.map(n => h('tr', {}, h('td', {}, n || 'No engineer'), days.map(d => drop(h('td', {}, all.filter(([, r]) => r.v.visit === d && (r.v.engineer || '') === n).map(x => chip(x))), ([t, r]) => plan(t, r, n, d)))))))),
    drop(h('section', { cls: 'wait' }, h('h2', {}, `To plan (${wait.length})`), wait.length ? h('div', { cls: 'jobs' }, wait.map(x => chip(x, why(x)))) : none('Everything is planned')), ([t, r]) => r.v.visit ? plan(t, r, r.v.engineer || '', '') : null)]
}
function card(t, r, side) { const drop = Object.values(T(t).byKey).find(x => x.drop), s = side ? side(r) : drop ? [h('span', {}, 'Assets ', cell(t, r, drop.key))] : TONED.filter(k => F(t, k) && k !== 'state' && r.v[k]).slice(0, 1).map(k => cell(t, r, k)); return h('a', { cls: 'card tap', href: `#r/${t}/${r.id}`, css: stripe(t, r) }, h('b', {}, h('span', {}, plain(t, r, T(t).title)), s[0]), h('small', {}, [line(t, r), typeof s[1] === 'string' ? s[1] : ''].filter(Boolean).join(' · '))) }

// ---- client outreach ---------------------------------------------------------------------------------------------------
const reach = { cycle: '', q: '' }
/** Assets with a PM schedule and no visit planned from today on, by client. One planned visit takes an asset off the list. */
async function outreach() {
  const [assets, pms, clients] = await rowsOf('assets', 'pm', 'clients'), open = {}; for (const p of pms) if (!p.v.done && (!open[p.v.asset] || p.v.due < open[p.v.asset].v.due)) open[p.v.asset] = p
  const all = assets.filter(a => a.v.status === 'Active' && a.v.every > 0 && !a.v.ahead).sort((a, b) => compare(a.v.nextpm, b.v.nextpm)), of = a => plain('assets', a, 'every'), body = h('div'), pills = h('div', { cls: 'kinds reach' }), search = h('input', { type: 'search', placeholder: 'Search clients and assets', 'aria-label': 'Search clients and assets', value: reach.q, oninput: e => { reach.q = e.target.value; fill() } }), n = {}; for (const a of all) n[a.v.every] = (n[a.v.every] || 0) + 1; if (!n[reach.cycle]) reach.cycle = ''
  const book = a => { const p = open[a.id]; return plan('pm', p || { v: { no: `PM of ${a.v.no}`, assetname: a.v.model, customer: a.v.customer, engineer: first(a.v.engineer) }, fresh: { asset: a.id } }) }
  const row = a => { const late = a.v.nextpm && a.v.nextpm < today(); return h('div', { cls: 'item', css: stripe('assets', a) }, h('a', { href: '#r/assets/' + a.id }, h('b', {}, `${a.v.no} · ${a.v.model}`), h('small', {}, [of(a), a.v.lastpm ? 'last PM ' + niceDate(a.v.lastpm) : 'no PM yet', a.v.nextpm && !late && 'due ' + niceDate(a.v.nextpm)].filter(Boolean).join(' · '))), late && h('span', { cls: 'chip bad' }, 'Overdue since ' + niceDate(a.v.nextpm)), h('button', { cls: 'btn', onclick: run(() => book(a)) }, 'Schedule')) }
  const fill = () => {
    pills.replaceChildren(...[['', `All (${all.length})`], ...Object.keys(n).map(Number).sort((a, b) => a - b).map(k => [k, `${cycle(F('assets', 'every'), k)} (${n[k]})`])].map(([k, text]) => h('button', { cls: 'pill' + (reach.cycle === k ? ' on' : ''), 'aria-pressed': String(reach.cycle === k), onclick: () => { reach.cycle = k; fill() } }, text)))
    const words = reach.q.toLowerCase().split(/\s+/).filter(Boolean), by = new Map(); for (const a of all) { const c = clients.find(c => c.v.place === a.v.customer), text = [a.v.no, a.v.model, a.v.customer, a.v.city, c?.v.name].join(' ').toLowerCase(); if (reach.cycle && a.v.every !== reach.cycle || !words.every(w => text.includes(w))) continue; const k = a.v.customer || ''; by.has(k) ? by.get(k).rows.push(a) : by.set(k, { c, rows: [a] }) }
    body.replaceChildren(...by.size ? [...by].map(([place, { c, rows }]) => h('section', { cls: 'client' }, h('h2', {}, h('div', {}, c ? h('a', { href: '#r/clients/' + c.id }, place) : place || 'No client', h('small', {}, [c?.v.name || 'no contact yet', `${rows.length} asset${rows.length > 1 ? 's' : ''}`].join(' · '))), c?.v.phone && h('a', { cls: 'btn', href: 'tel:' + c.v.phone.replace(/[^\d+]/g, '') }, svg('phone'), c.v.phone), c?.v.email && h('a', { cls: 'btn', href: 'mailto:' + encodeURIComponent(c.v.email).replace('%40', '@'), title: c.v.email }, svg('mail'), 'Email')), rows.map(row))) : [none(all.length ? 'Nothing fits this search' : 'Every asset has its next PM scheduled')])
  }
  fill(); return [h('div', { cls: 'head' }, h('h1', {}, 'Client Outreach', h('small', {}, 'Assets whose next PM is not scheduled yet'))), h('div', { cls: 'tools' }, search, pills), body]
}

// ---- a table --------------------------------------------------------------------------------------------------------
const reports = t => [...T(t).reports, ...M.reports.filter(r => r.t === t)]
function view(t, name) { const r = reports(t).find(r => r.name === name) || T(t).reports[0]; return { report: r.name, where: r.where, sort: r.sort, down: r.down, group: r.group, cols: r.cols?.length ? r.cols : T(t).cols, quick: {}, q: '' } }
/** off = the section with the inactive ones, which the table itself leaves out. */
async function list(t, off = false) {
  const d = T(t), rows = (await api('rows?t=' + t)).filter(r => isOff(t, r) === off), v = views[off ? 'inactive' : t] ||= { ...view(t), off }, body = h('div'), number = h('span', { cls: 'count' }); let now = []
  const change = more => { Object.assign(v, more); fill() }
  const tabs = h('div', { cls: 'tabs', role: 'tablist' }), picks = h('div', { css: { display: 'contents' } })
  function fill() {
    const own = M.reports.find(r => r.t === t && r.name === v.report), words = v.q.toLowerCase().split(/\s+/).filter(Boolean), base = rows.filter(r => v.where.every(([k, op, w]) => hit(r.v[k], op, w)) && words.every(w => Object.keys(d.byKey).some(k => plain(t, r, k).toLowerCase().includes(w))))
    const fits = (r, not) => Object.entries(v.quick).every(([k, w]) => k === not || (F(t, k).crew ? on(r.v[k], w) : plain(t, r, k) === w))
    if (!off) tabs.replaceChildren(...reports(t).map(r => h('button', { role: 'tab', 'aria-selected': String(r.name === v.report), cls: r.name === v.report ? 'on' : '', onclick: () => change({ ...view(t, r.name), q: v.q }) }, r.name))); tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    picks.replaceChildren(...d.quick.filter(k => !off || k !== d.off.field).map(k => { const n = {}; for (const r of base) if (fits(r, k)) for (const a of F(t, k).crew ? crew(r.v[k]).map(p => p[0]) : [plain(t, r, k)]) if (a) n[a] = (n[a] || 0) + 1; if (v.quick[k] && !n[v.quick[k]]) n[v.quick[k]] = 0
      const set = a => { const q = { ...v.quick }; if (a) q[k] = a; else delete q[k]; if (a !== (v.quick[k] || '')) change({ quick: q }) }, c = chooser([...v.quick[k] ? [['', 'All']] : [], ...Object.keys(n).sort(compare).map(a => [a, a, String(n[a])])], v.quick[k], { 'aria-label': F(t, k).label, placeholder: F(t, k).label, cls: v.quick[k] ? 'set' : '' }, a => set(a[0]))
      c.input.addEventListener('blur', () => { if (!c.el.isConnected) return; if (!c.input.value.trim()) set(''); else c.input.value = v.quick[k] || '' }); return c.el }))
    now = base.filter(r => fits(r)); if (v.sort) now.sort((a, b) => { const x = F(t, v.sort).type === 'ref' ? [a.l[v.sort], b.l[v.sort]] : F(t, v.sort).crew ? [first(a.v[v.sort]), first(b.v[v.sort])] : [a.v[v.sort], b.v[v.sort]], e = x.map(empty); return e[0] || e[1] ? compare(...x) : compare(...x) * (v.down ? -1 : 1) }); if (v.group) now = now.map((r, i) => [r, i]).sort((a, b) => compare(plain(t, a[0], v.group), plain(t, b[0], v.group)) || a[1] - b[1]).map(a => a[0])
    number.textContent = now.length === rows.length ? `${rows.length} records` : `${now.length} of ${rows.length}`
    body.replaceChildren(now.length ? grid(t, now, v, change) : h('div', { cls: 'empty' }, h('div', {}, rows.length ? 'Nothing fits this view' : off ? 'No inactive assets' : `No ${d.name} yet`), rows.length ? (v.q || Object.keys(v.quick).length ? h('button', { cls: 'btn', onclick: () => { search.value = ''; change({ q: '', quick: {} }) } }, 'Clear search and filters') : '') : off ? '' : h('button', { cls: 'btn main', onclick: () => make(t) }, svg('plus'), 'Add the first one'))); del.hidden = !own || off
  }
  let wait; const search = h('input', { type: 'search', placeholder: off ? 'Search inactive assets' : 'Search this table', 'aria-label': 'Search this table', value: v.q, oninput: e => { clearTimeout(wait); wait = setTimeout(() => change({ q: e.target.value }), 100) } })
  const del = twice('Remove report', async () => { await api('report-delete', { id: M.reports.find(r => r.t === t && r.name === v.report).id }); M.reports = (await api('meta')).reports; views[t] = view(t); draw(); toast('Report removed') })
  const more = () => box(d.name, h('div', { cls: 'list' }, h('button', { cls: 'btn', onclick: () => { shut(); csv(t, now, v.cols) } }, 'Save this view as CSV'), h('button', { cls: 'btn', onclick: () => bring(t) }, 'Import a CSV file')), [])
  fill(); return [h('div', { cls: 'head' }, h('h1', {}, off ? d.off.name : d.name, off && h('small', {}, 'Only found from here')), del, h('button', { cls: 'btn', onclick: () => arrange(t, v, change) }, svg('view'), 'View'), h('button', { cls: 'btn', onclick: more }, 'CSV'), !off && h('button', { cls: 'btn main', onclick: () => make(t) }, svg('plus'), d.one)), !off && tabs, h('div', { cls: 'tools' }, search, picks, number), body]
}
/** The rows: a table on a wide window, cards on a narrow one. More are added while scrolling. */
function grid(t, rows, v, change) {
  const STEP = 150, tb = h('tbody'), cards = h('div', { cls: 'cards' }), end = h('div', { css: { height: '1px' } }); let n = 0, group
  const sizes = {}; if (v.group) for (const r of rows) { const g = plain(t, r, v.group) || 'None'; sizes[g] = (sizes[g] || 0) + 1 }
  const add = () => { for (const r of rows.slice(n, n + STEP)) {
    if (v.group) { const g = plain(t, r, v.group) || 'None'; if (g !== group) { group = g; const name = () => [g, h('span', {}, ' ' + sizes[g])]; tb.append(h('tr', { cls: 'group' }, h('td', { colSpan: v.cols.length }, name()))); cards.append(h('h2', { css: { margin: '14px 4px 8px' } }, name())) } }
    const open = () => go('r', t, r.id); tb.append(h('tr', { tabIndex: 0, css: stripe(t, r), onclick: open, onkeydown: e => { if (e.key === 'Enter') open() } }, v.cols.map(k => h('td', { cls: numeric(F(t, k)) && shows(F(t, k)) !== 'percent' ? 'n' : '', title: plain(t, r, k) }, cell(t, r, k))))); cards.append(card(t, r)) } n += STEP; if (n >= rows.length) eye.disconnect() }
  const eye = new IntersectionObserver(e => e.some(x => x.isIntersecting) && add(), { root: page, rootMargin: '900px' }); add(); if (n < rows.length) eye.observe(end)
  return h('div', {}, h('div', { cls: 'sheet wide', css: { overflow: 'visible' } }, h('table', {}, h('thead', {}, h('tr', {}, v.cols.map(k => h('th', { cls: numeric(F(t, k)) ? 'n' : '', css: { top: '-20px' }, 'aria-sort': change && v.sort === k ? (v.down ? 'descending' : 'ascending') : null }, h('button', { disabled: !change, css: { opacity: 1 }, onclick: () => change({ sort: k, down: v.sort === k ? !v.down : false }) }, F(t, k).label, change && v.sort === k ? svg(v.down ? 'down' : 'up') : ''))))), tb)), cards, end)
}
function arrange(t, v, change) {
  const d = T(t), all = [...v.cols, ...Object.keys(d.byKey).filter(k => !v.cols.includes(k))], ticks = all.map(k => h('input', { type: 'checkbox', value: k, checked: v.cols.includes(k) })), choose = (now, none) => h('select', {}, h('option', { value: '' }, none), Object.values(d.byKey).filter(x => shows(x) !== 'long').map(x => h('option', { value: x.key, selected: now === x.key }, x.label)))
  const group = choose(v.group, 'No groups'), sort = choose(v.sort, 'As added'), name = h('input', { placeholder: 'Name of the report', maxLength: 60, 'aria-label': 'Name of the report' }), get = () => { const cols = ticks.filter(c => c.checked).map(c => c.value); return { group: group.value || null, sort: sort.value || null, cols: cols.length ? cols : v.cols } }
  box('View', [h('p', {}, 'Columns'), h('div', { cls: 'ticks' }, all.map((k, i) => h('label', {}, ticks[i], F(t, k).label))), h('p', {}, 'Groups'), group, h('p', {}, 'Sorted by'), sort, ...v.off ? [] : [h('p', {}, 'Keep as a report, with the filters you see now'), h('div', { cls: 'row', css: { 'margin-top': '0', 'flex-wrap': 'nowrap' } }, name, h('button', { cls: 'btn', onclick: run(async () => {
    const g = get(), cond = [...v.where, ...Object.entries(v.quick).map(([k, w]) => { const x = F(t, k); return [k, x.crew ? 'has' : 'is', x.type === 'num' ? +w : w] })]; if (d.reports.some(r => r.name.toLowerCase() === name.value.trim().toLowerCase())) throw Error('A report with this name is already there.')
    await api('report', { t, name: name.value, where: cond, down: v.down, ...g }); M.reports = (await api('meta')).reports; views[t] = view(t, name.value.trim()); shut(); draw(); toast('Report kept') }) }, 'Keep'))]], [h('button', { cls: 'btn main', onclick: () => { change(get()); shut() } }, 'Show')])
}
function csv(t, rows, cols) {
  const safe = s => { s = String(s); if (/^[=+\-@\t]/.test(s) && isNaN(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s }, get = (r, k) => F(t, k).type === 'ref' ? r.l[k] || '' : r.v[k] ?? '', p = n => String(n).padStart(2, '0'), d = new Date()
  const a = h('a', { href: URL.createObjectURL(new Blob(['\ufeff' + [cols.map(k => F(t, k).label), ...rows.map(r => cols.map(k => get(r, k)))].map(l => l.map(safe).join(',')).join('\r\n')], { type: 'text/csv' })), download: `Ops Board ${T(t).name.replace(/[\\/:*?"<>|]/g, '')} ${today()} ${p(d.getHours())}${p(d.getMinutes())}.csv` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); toast(`${rows.length} records saved to Downloads`)
}
function bring(t) {
  const file = h('input', { type: 'file', accept: '.csv,text/csv', 'aria-label': 'CSV file' }), out = h('div'); let text
  const yes = h('button', { cls: 'btn main', disabled: true, onclick: run(async () => { yes.disabled = true; const r = await api('import', { t, csv: text, go: true }); shut(); await count(); draw(); toast(`${r.new} new, ${r.changed} changed`, r.batch) }) }, 'Import')
  file.onchange = async () => { yes.disabled = true; out.replaceChildren(h('p', {}, 'Checking the file...')); try { text = await file.files[0].text(); const r = await api('import', { t, csv: text }); yes.disabled = !(r.new + r.changed); out.replaceChildren(h('p', {}, `${r.new} new, ${r.changed} changed, ${r.same} the same, ${r.bads} left out.`), r.unknown.length ? h('p', {}, 'Columns not used: ' + r.unknown.join(', ')) : '', h('ul', {}, r.bad.map(([n, m]) => h('li', {}, `Line ${n}: ${m}`)))) } catch (e) { out.replaceChildren(h('p', {}, e.message)) } }
  box('Import ' + T(t).name, [h('p', {}, 'The first line has the column names, the same as here. Nothing changes until you press Import.'), file, out], [yes])
}

// ---- photos of a record --------------------------------------------------------------------------------------------
/** A photo as JPEG text, not larger than this. That also takes out where it was taken. */
function smaller(pic, most, quality) {
  const by = Math.min(1, most / Math.max(pic.width, pic.height)), c = h('canvas', { width: Math.max(1, Math.round(pic.width * by)), height: Math.max(1, Math.round(pic.height * by)) }), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(pic, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', quality)
}
function photoButton(t, id, title) {
  const n = h('span', { id: 'photo-n' }, 'Photos'), look = () => api(`photos?t=${t}&id=${id}`).then(a => { const w = where(), now = !n.isConnected && w.t === t && w.id === id && $('#photo-n') || n; now.textContent = a.length ? `Photos (${a.length})` : 'Photos' }).catch(() => { }); look()
  return h('button', { cls: 'btn', onclick: () => photos(t, id, title, look) }, svg('photo'), n)
}
async function photos(t, id, title, changed) {
  let all = [], at = -1, busy = false; const body = h('div', { cls: 'photos' }), b = $('#box')
  const load = async () => { all = await api(`photos?t=${t}&id=${id}`); changed() }, day = p => `${niceDate(p.at.slice(0, 10))}, ${p.at.slice(11, 16)}`
  const add = run(async list => {
    const files = [...list]; if (!files.length || busy) return; busy = true; const bad = [], began = Date.now(), text = h('p', {}), meter = h('progress', { max: files.length, value: 0, 'aria-label': 'Adding photos' }); body.replaceChildren(text, meter); let problem = ''
    try { for (const [i, f] of files.entries()) {
      const left = i ? Math.ceil((Date.now() - began) / i * (files.length - i) / 1000) : 0; text.textContent = `Adding photo ${i + 1} of ${files.length}` + (left > 1 ? `, about ${left} s left` : ''); meter.value = i
      let pic; try { pic = await createImageBitmap(f, { imageOrientation: 'from-image' }) } catch { bad.push(f.name); continue }
      try { await api('photo-add', { t, id, src: smaller(pic, 2000, .85), small: smaller(pic, 360, .75) }) } catch (e) { problem = e.message; break } finally { pic.close() }
    } } finally { busy = false }
    await load(); if (b.open && body.isConnected) grid(); const n = files.length - bad.length; toast(problem || (bad.length ? `Not a photo this browser can open: ${bad.join(', ')}` : n > 1 ? `${n} photos added` : 'Photo added'))
  })
  const choose = more => { const f = h('input', { type: 'file', accept: 'image/*', ...more, onchange: () => add(f.files) }); b.input = f; f.click() }          // kept, or a browser may throw it away while the choice is open
  const grid = () => {
    at = -1; body.replaceChildren(all.length ? h('div', { cls: 'thumbs' }, all.map((p, i) => h('button', { 'aria-label': `Photo ${i + 1}, ${day(p)}`, onclick: () => show(i) }, h('img', { src: p.small, alt: '' })))) : h('div', { cls: 'empty small' }, 'No photos yet'))
    box(`Photos of ${title}`, body, [], 'wide'); b.querySelector('.row').prepend(matchMedia('(pointer: coarse)').matches ? h('button', { cls: 'btn', onclick: () => busy || choose({ capture: 'environment' }) }, svg('photo'), 'Take photo') : '', h('button', { cls: 'btn main', onclick: () => busy || choose({ multiple: true }) }, svg('plus'), 'Add photos'))
  }
  const show = run(async i => {
    at = (i + all.length) % all.length; const p = all[at], img = h('img', { src: p.small, alt: `Photo ${at + 1} of ${title}` }), frame = h('button', { cls: 'full', 'aria-label': 'Larger or smaller', onclick: () => frame.classList.toggle('big') }, img); body.replaceChildren(frame, h('p', {}, `${at + 1} of ${all.length} · ${day(p)}`))
    b.querySelector('.row').replaceChildren(twice('Delete', async () => { await api('photo-remove', { id: p.id }); await load(); grid(); toast('Photo deleted', async () => { await api('photo-remove', { id: p.id, back: true }); await load(); if (b.open && body.isConnected && !busy) grid() }) }),
      all.length > 1 && h('button', { cls: 'icon', 'aria-label': 'Photo before', onclick: () => show(at - 1) }, svg('back')) || '', all.length > 1 && h('button', { cls: 'icon turn', 'aria-label': 'Next photo', onclick: () => show(at + 1) }, svg('back')) || '', h('button', { cls: 'btn', onclick: grid }, 'All photos'))
    const { src } = await api('photo?id=' + p.id); img.src = src
  })
  body.addEventListener('dragover', e => e.preventDefault()); body.addEventListener('drop', e => { e.preventDefault(); add(e.dataTransfer.files) })
  b.onkeydown = e => { if (!body.isConnected || at < 0 || all.length < 2) return; if (e.key === 'ArrowLeft') show(at - 1); else if (e.key === 'ArrowRight') show(at + 1) }
  await run(load)(); grid()
}

// ---- one record ----------------------------------------------------------------------------------------------------
async function record(t, id) {
  const { row: r, kids, log } = await api(`record?t=${t}&id=${id}`), d = T(t), client = r.v.customer && (await api('names?t=clients')).find(c => c[1] === r.v.customer), acts = usable(t, r), title = plain(t, r, d.title), extra = { assets: () => [h('a', { cls: 'btn', href: '#assign?asset=' + id }, 'Assign parts'), copy()], inventory: () => [h('a', { cls: 'btn', href: '#assign?part=' + id }, 'Assign'), h('a', { cls: 'btn', href: `#new/moves?part=${id}&type=Received` }, 'Receive'), copy()], service: () => [h('button', { cls: 'btn', onclick: () => plan('service', r) }, 'Plan')], pm: () => r.v.done ? [] : [h('button', { cls: 'btn', onclick: () => plan('pm', r) }, 'Plan')] }, copy = () => h('a', { cls: 'btn', href: `#new/${t}?copy=${id}` }, 'Copy')
  const off = isOff(t, r); if (off) side('inactive')
  if (t === 'fsr' && me === r.v.engineer && r.v.status === 'Sent back' && !r.v.seen) api('act', { t, id, name: 'seen' }).then(() => bell()).catch(() => { })
  const start = (c, via) => { const g = { [via]: id }; if (c === 'fsr' && t === 'service') Object.assign(g, { asset: r.v.asset, engineer: r.v.engineer || '', problem: r.v.problem }); if (c === 'moves' && t === 'fsr') Object.assign(g, { type: 'Used', asset: r.v.asset, by: r.v.engineer || '', date: r.v.date }); if (c === 'moves' && t === 'inventory') g.type = 'Received'; if (['pm', 'service', 'fsr'].includes(c) && t === 'assets') g.engineer = first(r.v.engineer); if (c === 'steps') g.order = r.v.steps + 1; return g }
  return [h('div', { cls: 'head' }, h('a', { cls: 'icon', href: off ? '#inactive' : '#t/' + t, 'aria-label': 'Back to ' + (off ? d.off.name : d.name), title: off ? d.off.name : d.name }, svg('back')), h('h1', {}, title, h('small', {}, [d.one, line(t, r)].filter(Boolean).join(' · '))),
    acts.map(a => actButton(t, r, a)), extra[t]?.(), d.photos && photoButton(t, id, title), h('a', { cls: acts.some(a => a.main || d.acts.length === 1) ? 'btn' : 'btn main', href: `#edit/${t}/${id}` }, 'Edit'),
    twice('Delete', async () => { const a = await api('delete', { t, ids: [id] }); await count(); go('t', t); setTimeout(() => toast(title + ' deleted', a.batch), 50) })),
  t === 'fsr' && r.v.status === 'Sent back' && returned(r), h('dl', { cls: 'grid', css: { ...stripe(t, r), 'margin-top': '0' } }, d.fields.filter(x => !x.pairs && (x.type !== 'long' || r.v[x.key])).map(x => { const v = cell(t, r, x.key); return h('div', { cls: x.type === 'long' ? 'long' : '' }, h('dt', {}, x.label), h('dd', { cls: v === '' ? 'off' : '' }, v === '' ? '-' : x.key === 'customer' && client ? h('a', { href: '#r/clients/' + client[0] }, v) : t === 'clients' && x.key === 'phone' ? h('a', { href: 'tel:' + r.v.phone.replace(/[^\d+]/g, '') }, v) : t === 'clients' && x.key === 'email' ? h('a', { href: 'mailto:' + encodeURIComponent(r.v.email).replace('%40', '@') }, v) : x.type === 'ref' ? h('a', { href: `#r/${x.table}/${r.v[x.key]}` }, v) : v)) }), pairs(r.v.more).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', { cls: v ? '' : 'off' }, v || '-')))),
  kids.map(k => h('section', { cls: 'kid' }, h('h2', {}, `${k.name} (${k.rows.length})`, h('button', { cls: 'icon', 'aria-label': 'Add to ' + k.name, title: 'Add', onclick: () => k.t === 'moves' && (t === 'assets' || t === 'service') ? go('assign', null, null, t === 'assets' ? { asset: id } : { ticket: id, asset: r.v.asset, to: r.v.engineer || '' }) : go('new', k.t, null, start(k.t, k.via)) }, svg('plus'))), k.rows.length ? grid(k.t, [...k.rows].sort((a, b) => k.t === 'steps' ? compare(a.v.order, b.v.order) : k.t === 'kitparts' ? 0 : b.id - a.id), { cols: T(k.t).cols.filter(c => c !== k.via && !(t === 'assets' && ['assetname', 'customer', 'kind'].includes(c)) && !(t === 'inventory' && ['part', 'partname'].includes(c)) && !(t === 'plans' && c === 'engineer')) }) : '')),
  log.length ? h('details', { cls: 'log' }, h('summary', {}, 'History'), log.map(l => h('div', {}, h('b', {}, l.what), ' ', l.at.slice(0, 16), l.changes.map(([k, a, b]) => h('span', {}, ` · ${k}: ${a ?? 'empty'} → ${b ?? 'empty'}`))))) : '']
}
/** Add or change a record. */
async function form(t, id, given) {
  if (given.copy) { const from = (await api(`record?t=${t}&id=${given.copy}`)).row; given = Object.fromEntries(T(t).fields.filter(x => !['lookup', 'total', 'calc', 'auto', 'ref'].includes(x.type) && !x.unique && !['serial', 'mpn', 'notes', 'room'].includes(x.key)).map(x => [x.key, from.v[x.key] ?? ''])) }
  const d = T(t), [r, hints] = await Promise.all([id ? api(`record?t=${t}&id=${id}`).then(x => x.row) : null, api('suggest')]), typed = d.fields.filter(x => !['lookup', 'total', 'calc'].includes(x.type) && !x.fixed), names = {}, get = {}; await Promise.all([...new Set(typed.filter(x => x.type === 'ref').map(x => x.table))].map(async c => { names[c] = await api('names?t=' + c) }))
  const lists = [], start = x => r ? r.v[x.key] : given[x.key] !== undefined ? given[x.key] : x.default === 'today' ? today() : x.default
  const field = x => {
    const v = start(x), name = 'f-' + x.key; let e
    if (x.pairs) { const o = ownFields(v, hints[t + '.more'] || []); lists.push(o.list); get[x.key] = o.get; return o.el }
    if (x.type === 'choice') { const c = chooser(x.options.map(o => [o, o]), v, { id: name }); e = c.el; get[x.key] = () => { const f = c.find(); if (!f) { e.parentNode.classList.add('err'); c.input.focus(); throw Error(`${x.label}: "${c.input.value}" is not in the list. Pick one from it.`) } return f[0] } }
    else if (x.names) { const known = x.names.some(a => a[0] === v), c = chooser([['', 'No PMs'], ...x.names, ...empty(v) || known ? [] : [[v, cycle(x, v)]]], v ?? '', { id: name }); e = c.el; get[x.key] = () => c.find()?.[0] ?? c.input.value }
    else if (x.crew) { const c = crewField(name, v, hints.team || [], () => { dirty = true }); e = c.el; get[x.key] = c.get }
    else if (x.type === 'long') { e = h('textarea', { id: name }); e.value = v ?? ''; get[x.key] = () => e.value }
    else if (x.type === 'ref') {
      const all = names[x.table].filter(a => !a[3] || a[0] === +v); e = h('input', { id: name, autocomplete: 'off', placeholder: 'Type to search', value: all.find(a => a[0] === +v)?.[1] || '' }); picker(e, () => all, { make: x.table === 'inventory' && (s => quickPart(s, a => { all.push(a); e.value = a[1]; dirty = true })) })
      get[x.key] = () => { const s = e.value.trim().toLowerCase(); if (!s) return null; const f = all.find(a => a[1].toLowerCase() === s); if (!f) { const some = all.filter(a => (a[1] + ' ' + a[2]).toLowerCase().includes(s)); if (some.length === 1) { e.value = some[0][1]; return some[0][0] } e.parentNode.classList.add('err'); e.focus(); throw Error(`${x.label}: ${e.value} ${some.length ? 'fits more than one. Pick one from the list.' : 'was not found.'}`) } return f[0] }
    } else {
      const s = x.suggest && (hints[x.suggest === 'people' ? 'people' : `${t}.${x.key}`] || []); if (s) lists.push(h('datalist', { id: 'l-' + x.key }, s.map(a => h('option', { value: a }))))
      e = h('input', { id: name, type: x.type === 'date' ? 'date' : 'text', inputmode: x.type === 'num' || x.type === 'money' ? (t === 'moves' ? 'text' : 'decimal') : null, list: s ? 'l-' + x.key : null, autocomplete: 'off', placeholder: x.type === 'auto' && !v ? 'Leave empty for automatic number' : null }); e.value = v ?? ''; get[x.key] = () => e.value
    }
    e.addEventListener('input', () => { dirty = true; e.parentNode.classList.remove('err') }); return h('div', { cls: x.type === 'long' ? 'long' : 'field' }, h('label', { for: name, cls: x.need ? 'need' : '' }, x.label), e)
  }
  const fields = typed.map(field), back = id ? `#r/${t}/${id}` : (() => { for (const x of typed) if (x.type === 'ref' && given[x.key]) return `#r/${x.table}/${given[x.key]}`; return '#t/' + t })()
  const save = h('button', { id: 'save', cls: 'btn main', onclick: run(async () => { if (save.disabled) return; const v = {}; for (const k in get) v[k] = get[k](); save.disabled = true; try { const a = await api('save', { t, id, rev: r?.rev, v }); dirty = false; await count(); const to = id || back.startsWith('#t/') || t === 'fsr' ? `#r/${t}/${a.id}` : back; if (id && came === to) history.back(); else location.replace(to); setTimeout(() => toast(id ? (a.batch ? 'Saved' : 'Nothing changed') : `${d.one} added`, a.batch), 50) } finally { save.disabled = false } }) }, 'Save')
  $('#lists').replaceChildren(...lists); return [t === 'fsr' && r?.v.status === 'Sent back' && returned(r), h('div', { cls: 'head' }, h('h1', {}, id ? `Edit ${plain(t, r, d.title)}` : `New ${d.one}`), h('button', { cls: 'btn', onclick: () => { dirty = false; location.hash = back } }, 'Cancel'), save), h('form', { cls: 'grid edit', onsubmit: e => { e.preventDefault(); save.click() }, css: r ? stripe(t, r) : {} }, fields, h('button', { hidden: true }))]
}

// ---- start ---------------------------------------------------------------------------------------------------------
async function start() { M = await api('meta'); for (const d of Object.values(M.tables)) d.byKey = Object.fromEntries(d.fields.map(x => [x.key, x])); await count(); head(); await draw(true) }
if (localStorage.getItem('light')) document.documentElement.classList.add('light')
setInterval(() => api('ping').catch(() => { }), 20000)
addEventListener('focus', () => { if (M && !$('#box').open && !['edit', 'new'].includes(where().at) && !document.activeElement?.matches('input, select')) count().then(() => draw()).catch(() => { }) })
start().catch(e => page.replaceChildren(h('div', { cls: 'empty' }, e.message)))
