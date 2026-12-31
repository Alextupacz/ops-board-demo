'use strict'
const token = document.querySelector('meta[name=token]')?.content, $ = s => document.querySelector(s), page = $('#page')
let M, counts = {}, dirty = false, going = 0
const views = {}                                                      // how each table was left: report, search, filters, sorting

// ---- small helpers -------------------------------------------------------------------------------------------------
/** Makes an element. Text always goes in as text, never as HTML. */
function h(tag, more, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(more || {})) if (v === undefined || v === null || v === false) continue; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'css') for (const [a, b] of Object.entries(v)) b && e.style.setProperty(a, b); else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v; else e.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v)
  e.append(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== false)); return e
}
const ICONS = { home: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6', report: 'M7 3h7l4 4v14H7zM10 12h5M10 16h5', scanner: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M3 21h18', box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', check: 'M5 5h14v15H5zM9 3v4M15 3v4M9 13l2 2 4-4', wrench: 'M14.5 6.5a4 4 0 0 1 5-1l-2.6 2.6 1.4 1.4 2.4-2.5a4 4 0 0 1-5.4 5L8 19.300a2 2 0 0 1-2.800-2.800L12.500 9.200a4 4 0 0 1 2-2.700', kit: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16M12 11.500v3', gauge: 'M4 17a8 8 0 1 1 16 0zM12 16l4-5', log: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3', doc: 'M4 6h16M4 12h16M4 18h16M10 6v12', flag: 'M6 21V4M6 5h12l-3 4 3 4H6', cap: 'M2.500 9L12 5l9.500 4L12 13zM6.500 11v5c3 2.500 8 2.500 11 0v-5', steps: 'M4 19h5v-5h5V9h6V4', search: 'M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M15.500 15.500L20 20', plus: 'M12 5v14M5 12h14', menu: 'M4 7h16M4 12h16M4 17h16', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', back: 'M14 6l-6 6 6 6', up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6', view: 'M4 6h16M7 12h10M10 18h4', close: 'M6 6l12 12M18 6L6 18' }
function svg(name) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[name]); s.append(p); return s }
async function api(path, body) {
  if (self.Engine) return Engine.ask(path, body)                      // the website: no program behind it
  let r; try { r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'X-Token': token }, body: body && JSON.stringify(body) }) } catch { throw Error('Ops Board is not running any more. Close this window and start it again.') }
  const d = await r.json(); if (!r.ok) throw Error(r.status === 403 ? 'Ops Board was started again. Close this window and open it again.' : d.error); return d
}
function toast(text, undo) {
  const t = $('#toast'); clearTimeout(toast.t); t.replaceChildren(h('span', {}, text), undo ? h('button', { onclick: async () => { t.classList.remove('on'); try { await api('undo', { batch: undo }); toast('Undone'); gone(); } catch (e) { toast(e.message) } } }, 'Undo') : h('span', { css: { width: '6px' } })); t.classList.add('on'); toast.t = setTimeout(() => t.classList.remove('on'), undo ? 8000 : Math.max(3500, text.length * 70))
  const gone = async () => { await count(); const here = where(); if (here.at === 'r') { try { await api(`record?t=${here.t}&id=${here.id}`) } catch { return go('t', here.t) } } draw() }
}
const run = f => async (...a) => { try { await f(...a) } catch (e) { toast(e.message) } }
const local = d => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }, today = () => local(new Date())
const niceDate = s => new Date(s + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), money = v => v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: v % 1 ? 2 : 0, minimumFractionDigits: v % 1 ? 2 : 0 })
const T = t => M.tables[t], F = (t, k) => T(t).byKey[k], shows = x => x.shows || x.type, numeric = x => ['num', 'money', 'percent'].includes(shows(x)), tone = v => Object.keys(M.tones).find(k => M.tones[k].includes(v)), empty = v => v === null || v === undefined || v === ''
const plain = (t, r, k) => { const x = F(t, k), v = r.v[k]; return empty(v) ? '' : x.type === 'ref' ? r.l[k] || 'deleted' : shows(x) === 'date' ? niceDate(v) : shows(x) === 'money' ? money(v) : shows(x) === 'percent' ? v + '%' : String(v) }
const TONED = ['status', 'priority', 'timing', 'result', 'state', 'worked']
/** A value as it is shown in lists and on a record. */
function cell(t, r, k) {
  const x = F(t, k), v = r.v[k], s = plain(t, r, k); if (empty(v)) return ''
  if (k === 'kind') return h('span', { cls: 'chip', css: { '--c': M.kinds[v] } }, s)
  if (shows(x) === 'percent') return h('span', { cls: 'meter' }, h('i', { css: { '--p': v + '%' } }), s)
  return TONED.includes(k) && k !== 'state' || k === 'missing' && v ? h('span', { cls: 'chip ' + (k === 'missing' ? 'bad' : tone(v) || '') }, s) : s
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
  const w = where(), mine = ++going, spot = page.scrollTop; document.body.classList.remove('nav'); side(w.t || 'home')
  try {
    const el = w.at === 'home' || !M.tables[w.t] ? await home() : w.at === 't' ? await list(w.t) : w.at === 'r' ? await record(w.t, w.id) : await form(w.t, w.at === 'edit' ? w.id : null, w.given)
    if (mine !== going) return; dirty = false; page.replaceChildren(...[el].flat(9).filter(Boolean)); page.scrollTop = fresh ? 0 : spot; if (fresh && w.at !== 'edit' && w.at !== 'new') page.focus({ preventScroll: true }); else if (w.at === 'new') page.querySelector('.grid input, .grid select')?.focus()
  } catch (e) { if (mine === going) page.replaceChildren(h('div', { cls: 'empty' }, h('p', {}, e.message), h('a', { cls: 'btn', href: '#' + (w.t && M.tables[w.t] ? 't/' + w.t : 'home') }, 'Back'))) }
}
const count = async () => { counts = await api('counts') }

// ---- side bar, search ----------------------------------------------------------------------------------------------
function side(on) {
  on = T(on)?.side === false ? { moves: 'inventory', kitparts: 'kits' }[on] : on
  const a = (href, icon, name, n, me) => h('a', { href, cls: me ? 'on' : '', 'aria-current': me ? 'page' : null }, svg(icon), h('span', {}, name), n === undefined ? '' : h('b', {}, String(n)))
  $('#side').replaceChildren(h('div', { cls: 'brand' }, h('img', { src: 'icon.png', alt: '' }), 'Ops Board'), a('#home', 'home', 'Home', undefined, on === 'home'), ...Object.entries(M.tables).filter(([, d]) => d.side !== false).map(([t, d]) => a('#t/' + t, d.icon, d.name, counts[t], on === t)), h('div', { cls: 'foot' }, h('span', {}, `v${M.version}${M.demo ? ' · demo data' : ''}`), h('button', { cls: 'icon', 'aria-label': 'Settings', title: 'Settings', onclick: settings }, svg('gear'))))
}
function head() {
  const input = h('input', { type: 'search', placeholder: 'Search everything', 'aria-label': 'Search everything', autocomplete: 'off' }), out = h('div', { id: 'hits', hidden: true }); let n = 0, wait, at = -1
  const close = () => { out.hidden = true; at = -1 }, links = () => [...out.querySelectorAll('a')], mark = () => links().forEach((a, i) => { a.classList.toggle('on', i === at); if (i === at) a.scrollIntoView({ block: 'nearest' }) })
  const look = run(async () => { const q = input.value.trim(), me = ++n; if (!q) return close(); const r = await api('find?q=' + encodeURIComponent(q)); if (me !== n) return; at = -1; out.hidden = false; out.replaceChildren(...r.length ? r.map(x => h('a', { href: `#r/${x.t}/${x.id}`, onclick: close }, svg(T(x.t).icon), h('div', {}, x.name, h('small', {}, `${T(x.t).one}${x.line ? ' · ' + x.line : ''}`)))) : [h('p', {}, 'Nothing found')]) })
  input.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(look, 120) }); input.addEventListener('focus', () => input.value && look())
  input.addEventListener('keydown', e => { const l = links(); if (e.key === 'Escape') { close(); input.value = ''; input.blur() } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (l.length) at = (at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + l.length) % l.length; mark() } else if (e.key === 'Enter' && l.length) { l[Math.max(at, 0)].click(); input.blur() } })
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.find')) close() })
  $('#top').replaceChildren(h('button', { id: 'menu', cls: 'icon', 'aria-label': 'Tables', onclick: () => document.body.classList.toggle('nav') }, svg('menu')), h('div', { cls: 'find' }, svg('search'), input, out), h('button', { cls: 'btn', onclick: () => pickNew() }, svg('plus'), 'New')); $('#shade').onclick = () => document.body.classList.remove('nav')
}
function pickNew() { box('New', h('div', { cls: 'list' }, ['service', 'fsr', 'pm', 'moves', 'assets', 'inventory', 'capa'].map(t => h('button', { cls: 'btn', onclick: () => { shut(); go('new', t) } }, svg(T(t).icon), T(t).one))), []) }
addEventListener('keydown', e => {
  if ($('#box').open) return; const typing = e.target.matches('input, select, textarea')
  if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); $('#save')?.click() } else if (typing || e.ctrlKey || e.altKey || e.metaKey) return
  else if (e.key === '/') { e.preventDefault(); $('.find input').focus() } else if (e.key === 'n' && M.tables[where().t]) { e.preventDefault(); go('new', where().t) } else if (e.key === 'Escape' && where().at === 'r') go('t', where().t)
})

// ---- pop-ups -------------------------------------------------------------------------------------------------------
const shut = () => $('#box').close()
function box(title, body, buttons) { const b = $('#box'); b.replaceChildren(h('h2', {}, title), ...[body].flat(), h('div', { cls: 'row' }, ...buttons, h('button', { cls: 'btn', onclick: shut }, buttons.length ? 'Cancel' : 'Close'))); if (!b.open) b.showModal() }
function ask(title, text, yes, act) { box(title, h('p', {}, text), [h('button', { cls: 'btn main', onclick: run(async () => { shut(); await act() }) }, yes)]) }
$('#box').addEventListener('click', e => { if (e.target === $('#box')) shut() })
function settings() {
  document.body.classList.remove('nav'); const over = (demo, title, text) => () => ask(title, text + (M.web ? '' : ' A backup is made first.'), title, async () => { await api('start-over', { demo }); for (const k in views) delete views[k]; await start(); toast(demo ? 'Demo data is back' : 'Everything is empty now') })
  box('Settings', h('div', { cls: 'list' }, h('button', { cls: 'btn', onclick: () => { const l = document.documentElement.classList.toggle('light'); localStorage.setItem('light', l ? '1' : '') } }, 'Light or dark'), M.web ? '' : h('button', { cls: 'btn', onclick: run(async () => { const r = await api('backup', {}); shut(); toast('Backup made: ' + r.file.split(/[\\/]/).pop()) }) }, 'Make a backup'), h('button', { cls: 'btn', onclick: over(true, 'Load demo data', 'Everything in Ops Board is replaced by made-up records.') }, 'Load demo data'), h('button', { cls: 'btn bad', onclick: over(false, 'Start empty', 'All records are removed.') }, 'Start empty'), h('p', {}, `Ops Board v${M.version}. ` + (M.web ? 'What you change here stays in this browser, nobody else sees it.' : `Data: ${M.folder}`))), [])
}

// ---- home ----------------------------------------------------------------------------------------------------------
async function home() {
  const d = await api('home'), small = (t, rows, side) => rows.length ? rows.map(r => card(t, r, side)) : h('div', { cls: 'empty' }, 'Nothing to do')
  return [h('div', { cls: 'head' }, h('h1', {}, 'Home', M.web && h('small', {}, 'Demo with made-up data. What you change stays in your browser.'))), h('div', { cls: 'tiles' }, d.tiles.map(x => h('a', { cls: `tile tap ${x.count ? x.tone : 'none'}`, href: '#t/' + x.t, onclick: () => { views[x.t] = view(x.t, x.report) } }, h('b', {}, String(x.count)), h('span', {}, x.name)))),
    h('div', { cls: 'two' }, h('section', {}, h('h2', {}, 'Next PMs'), small('pm', d.pm, r => [cell('pm', r, 'status'), plain('pm', r, 'due')])), h('section', {}, h('h2', {}, 'Open tickets'), small('service', d.service, r => [cell('service', r, 'priority'), r.v.age + (r.v.age === 1 ? ' day' : ' days')]))),
    h('section', {}, h('h2', { css: { 'margin-bottom': '12px' } }, 'Assets in use'), h('div', { cls: 'kinds' }, Object.keys(M.kinds).filter(k => d.kinds[k]).map(k => h('a', { cls: 'tap', href: '#t/assets', css: { '--k': M.kinds[k] }, onclick: () => { views.assets = { ...view('assets', 'All assets'), quick: { kind: k }, where: [['status', 'not', 'Inactive']] } } }, k, h('b', {}, String(d.kinds[k]))))))]
}
function card(t, r, side) { const s = side ? side(r) : TONED.filter(k => F(t, k) && k !== 'state' && r.v[k]).slice(0, 1).map(k => cell(t, r, k)); return h('a', { cls: 'card tap', href: `#r/${t}/${r.id}`, css: stripe(t, r) }, h('b', {}, h('span', {}, plain(t, r, T(t).title)), s[0]), h('small', {}, [line(t, r), typeof s[1] === 'string' ? s[1] : ''].filter(Boolean).join(' · '))) }

// ---- a table --------------------------------------------------------------------------------------------------------
const reports = t => [...T(t).reports, ...M.reports.filter(r => r.t === t)]
function view(t, name) { const r = reports(t).find(r => r.name === name) || T(t).reports[0]; return { report: r.name, where: r.where, sort: r.sort, down: r.down, group: r.group, cols: r.cols?.length ? r.cols : T(t).cols, quick: {}, q: '' } }
async function list(t) {
  const d = T(t), rows = await api('rows?t=' + t), v = views[t] ||= view(t), body = h('div'), number = h('span', { cls: 'count' }); let now = []
  const change = more => { Object.assign(v, more); fill() }
  const tabs = h('div', { cls: 'tabs', role: 'tablist' }), picks = h('div', { css: { display: 'contents' } })
  function fill() {
    const own = M.reports.find(r => r.t === t && r.name === v.report), words = v.q.toLowerCase().split(/\s+/).filter(Boolean), base = rows.filter(r => v.where.every(([k, op, w]) => hit(r.v[k], op, w)) && words.every(w => Object.keys(d.byKey).some(k => plain(t, r, k).toLowerCase().includes(w))))
    const fits = (r, not) => Object.entries(v.quick).every(([k, w]) => k === not || plain(t, r, k) === w)
    tabs.replaceChildren(...reports(t).map(r => h('button', { role: 'tab', 'aria-selected': String(r.name === v.report), cls: r.name === v.report ? 'on' : '', onclick: () => change({ ...view(t, r.name), q: v.q }) }, r.name))); tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    picks.replaceChildren(...d.quick.map(k => { const n = {}; for (const r of base) if (fits(r, k)) { const a = plain(t, r, k); if (a) n[a] = (n[a] || 0) + 1 } if (v.quick[k] && !n[v.quick[k]]) n[v.quick[k]] = 0
      return h('select', { cls: v.quick[k] ? 'set' : '', 'aria-label': F(t, k).label, onchange: e => { const q = { ...v.quick }; if (e.target.value) q[k] = e.target.value; else delete q[k]; change({ quick: q }) } }, h('option', { value: '' }, F(t, k).label), Object.keys(n).sort(compare).map(a => h('option', { value: a, selected: v.quick[k] === a }, `${a} (${n[a]})`))) }))
    now = base.filter(r => fits(r)); if (v.sort) now.sort((a, b) => { const x = F(t, v.sort).type === 'ref' ? [a.l[v.sort], b.l[v.sort]] : [a.v[v.sort], b.v[v.sort]], e = x.map(empty); return e[0] || e[1] ? compare(...x) : compare(...x) * (v.down ? -1 : 1) }); if (v.group) now = now.map((r, i) => [r, i]).sort((a, b) => compare(plain(t, a[0], v.group), plain(t, b[0], v.group)) || a[1] - b[1]).map(a => a[0])
    number.textContent = now.length === rows.length ? `${rows.length} records` : `${now.length} of ${rows.length}`
    body.replaceChildren(now.length ? grid(t, now, v, change) : h('div', { cls: 'empty' }, h('div', {}, rows.length ? 'Nothing fits this view' : `No ${d.name} yet`), rows.length ? (v.q || Object.keys(v.quick).length ? h('button', { cls: 'btn', onclick: () => { search.value = ''; change({ q: '', quick: {} }) } }, 'Clear search and filters') : '') : h('a', { cls: 'btn main', href: '#new/' + t }, svg('plus'), 'Add the first one'))); del.hidden = !own
  }
  let wait; const search = h('input', { type: 'search', placeholder: 'Search this table', 'aria-label': 'Search this table', value: v.q, oninput: e => { clearTimeout(wait); wait = setTimeout(() => change({ q: e.target.value }), 100) } })
  const del = h('button', { cls: 'btn', onclick: run(async () => { await api('report-delete', { id: M.reports.find(r => r.t === t && r.name === v.report).id }); M.reports = (await api('meta')).reports; views[t] = view(t); draw(); toast('Report removed') }) }, 'Remove report')
  const more = () => box(d.name, h('div', { cls: 'list' }, h('button', { cls: 'btn', onclick: () => { shut(); csv(t, now, v.cols) } }, 'Save this view as CSV'), h('button', { cls: 'btn', onclick: () => bring(t) }, 'Import a CSV file')), [])
  fill(); return [h('div', { cls: 'head' }, h('h1', {}, d.name), del, h('button', { cls: 'btn', onclick: () => arrange(t, v, change) }, svg('view'), 'View'), h('button', { cls: 'btn', onclick: more }, 'CSV'), h('a', { cls: 'btn main', href: '#new/' + t }, svg('plus'), d.one)), tabs, h('div', { cls: 'tools' }, search, picks, number), body]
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
  box('View', [h('p', {}, 'Columns'), h('div', { cls: 'ticks' }, all.map((k, i) => h('label', {}, ticks[i], F(t, k).label))), h('p', {}, 'Groups'), group, h('p', {}, 'Sorted by'), sort, h('p', {}, 'Keep as a report, with the filters you see now'), h('div', { cls: 'row', css: { 'margin-top': '0', 'flex-wrap': 'nowrap' } }, name, h('button', { cls: 'btn', onclick: run(async () => {
    const g = get(), cond = [...v.where, ...Object.entries(v.quick).map(([k, w]) => { const x = F(t, k); return [k, 'is', x.type === 'num' ? +w : w] })]; if (d.reports.some(r => r.name.toLowerCase() === name.value.trim().toLowerCase())) throw Error('A report with this name is already there.')
    await api('report', { t, name: name.value, where: cond, down: v.down, ...g }); M.reports = (await api('meta')).reports; views[t] = view(t, name.value.trim()); shut(); draw(); toast('Report kept') }) }, 'Keep'))], [h('button', { cls: 'btn main', onclick: () => { change(get()); shut() } }, 'Show')])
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

// ---- one record ----------------------------------------------------------------------------------------------------
async function record(t, id) {
  const { row: r, kids, log } = await api(`record?t=${t}&id=${id}`), d = T(t), act = d.act && hit(r.v[d.act.when[0]], d.act.when[1], d.act.when[2]) && d.act, title = plain(t, r, d.title)
  const again = async (said, b) => { await count(); await draw(); toast(said, b) }
  const start = (c, via) => { const g = { [via]: id }; if (c === 'fsr' && t === 'service') Object.assign(g, { asset: r.v.asset, engineer: r.v.engineer || '', problem: r.v.problem }); if (c === 'moves' && t === 'fsr') Object.assign(g, { by: r.v.engineer || '', date: r.v.date }); if (['pm', 'service', 'fsr'].includes(c) && t === 'assets') g.engineer = r.v.engineer || ''; if (c === 'steps') g.order = r.v.steps + 1; return g }
  return [h('div', { cls: 'head' }, h('a', { cls: 'icon', href: '#t/' + t, 'aria-label': 'Back to ' + d.name, title: d.name }, svg('back')), h('h1', {}, title, h('small', {}, [d.one, line(t, r)].filter(Boolean).join(' · '))),
    act && h('button', { cls: 'btn main', onclick: run(async e => { e.currentTarget.disabled = true; try { const a = await api('act', { name: act.name, t, id }); await again(a.said, a.batch) } catch (x) { draw(); throw x } }) }, act.label), h('a', { cls: act ? 'btn' : 'btn main', href: `#edit/${t}/${id}` }, 'Edit'),
    h('button', { cls: 'btn bad', onclick: run(async () => { const a = await api('delete', { t, ids: [id] }); await count(); go('t', t); setTimeout(() => toast(title + ' deleted', a.batch), 50) }) }, 'Delete')),
  h('dl', { cls: 'grid', css: { ...stripe(t, r), 'margin-top': '0' } }, d.fields.filter(x => x.type !== 'long' || r.v[x.key]).map(x => { const v = cell(t, r, x.key); return h('div', { cls: x.type === 'long' ? 'long' : '' }, h('dt', {}, x.label), h('dd', { cls: v === '' ? 'off' : '' }, v === '' ? '-' : x.type === 'ref' ? h('a', { href: `#r/${x.table}/${r.v[x.key]}` }, v) : v)) })),
  kids.map(k => h('section', { cls: 'kid' }, h('h2', {}, `${k.name} (${k.rows.length})`, h('button', { cls: 'icon', 'aria-label': 'Add to ' + k.name, title: 'Add', onclick: () => go('new', k.t, null, start(k.t, k.via)) }, svg('plus'))), k.rows.length ? grid(k.t, [...k.rows].sort((a, b) => k.t === 'steps' ? compare(a.v.order, b.v.order) : k.t === 'kitparts' ? 0 : b.id - a.id), { cols: T(k.t).cols.filter(c => c !== k.via && !(t === 'assets' && ['assetname', 'customer', 'kind'].includes(c)) && !(t === 'inventory' && ['part', 'partname'].includes(c)) && !(t === 'plans' && c === 'engineer')) }) : '')),
  log.length ? h('details', { cls: 'log' }, h('summary', {}, 'History'), log.map(l => h('div', {}, h('b', {}, l.what), ' ', l.at.slice(0, 16), l.changes.map(([k, a, b]) => h('span', {}, ` · ${k}: ${a ?? 'empty'} → ${b ?? 'empty'}`))))) : '']
}
/** Add or change a record. */
async function form(t, id, given) {
  const d = T(t), [r, hints] = await Promise.all([id ? api(`record?t=${t}&id=${id}`).then(x => x.row) : null, api('suggest')]), typed = d.fields.filter(x => !['lookup', 'total', 'calc'].includes(x.type)), names = {}, get = {}; await Promise.all([...new Set(typed.filter(x => x.type === 'ref').map(x => x.table))].map(async c => { names[c] = await api('names?t=' + c) }))
  const lists = [], start = x => r ? r.v[x.key] : given[x.key] !== undefined ? given[x.key] : x.default === 'today' ? today() : x.default
  const field = x => {
    const v = start(x), name = 'f-' + x.key; let e
    if (x.type === 'choice') { e = h('select', { id: name }, x.need && v ? '' : h('option', { value: '' }, ''), x.options.map(o => h('option', { value: o, selected: o === v }, o))); get[x.key] = () => e.value }
    else if (x.type === 'long') { e = h('textarea', { id: name }); e.value = v ?? ''; get[x.key] = () => e.value }
    else if (x.type === 'ref') {
      const all = names[x.table], l = h('datalist', { id: 'l-' + x.key }, all.map(([, a, b]) => h('option', { value: a }, b))); lists.push(l); e = h('input', { id: name, list: 'l-' + x.key, autocomplete: 'off', placeholder: 'Type to search', value: all.find(a => a[0] === +v)?.[1] || '' })
      get[x.key] = () => { const s = e.value.trim().toLowerCase(); if (!s) return null; const f = all.find(a => a[1].toLowerCase() === s); if (!f) { const some = all.filter(a => (a[1] + ' ' + a[2]).toLowerCase().includes(s)); if (some.length === 1) { e.value = some[0][1]; return some[0][0] } e.parentNode.classList.add('err'); e.focus(); throw Error(`${x.label}: ${e.value} ${some.length ? 'fits more than one. Pick one from the list.' : 'was not found.'}`) } return f[0] }
    } else {
      const s = x.suggest && (hints[x.suggest === 'people' ? 'people' : `${t}.${x.key}`] || []); if (s) lists.push(h('datalist', { id: 'l-' + x.key }, s.map(a => h('option', { value: a }))))
      e = h('input', { id: name, type: x.type === 'date' ? 'date' : 'text', inputmode: x.type === 'num' || x.type === 'money' ? (t === 'moves' ? 'text' : 'decimal') : null, list: s ? 'l-' + x.key : null, autocomplete: 'off', placeholder: x.type === 'auto' && !v ? 'Given when saved' : null }); e.value = v ?? ''; get[x.key] = () => e.value
    }
    e.addEventListener('input', () => { dirty = true; e.parentNode.classList.remove('err') }); return h('div', { cls: x.type === 'long' ? 'long' : '' }, h('label', { for: name, cls: x.need ? 'need' : '' }, x.label), e)
  }
  const fields = typed.map(field), back = id ? `#r/${t}/${id}` : (() => { for (const x of typed) if (x.type === 'ref' && given[x.key]) return `#r/${x.table}/${given[x.key]}`; return '#t/' + t })()
  const save = h('button', { id: 'save', cls: 'btn main', onclick: run(async () => { if (save.disabled) return; const v = {}; for (const k in get) v[k] = get[k](); save.disabled = true; try { const a = await api('save', { t, id, rev: r?.rev, v }); dirty = false; await count(); const to = id || Object.keys(given).length === 0 || t === 'fsr' ? `#r/${t}/${a.id}` : back; if (id && came === to) history.back(); else location.replace(to); setTimeout(() => toast(id ? (a.batch ? 'Saved' : 'Nothing changed') : `${d.one} added`, a.batch), 50) } finally { save.disabled = false } }) }, 'Save')
  $('#lists').replaceChildren(...lists); return [h('div', { cls: 'head' }, h('h1', {}, id ? `Edit ${plain(t, r, d.title)}` : `New ${d.one}`), h('button', { cls: 'btn', onclick: () => { dirty = false; location.hash = back } }, 'Cancel'), save), h('form', { cls: 'grid edit', onsubmit: e => { e.preventDefault(); save.click() }, css: r ? stripe(t, r) : {} }, fields, h('button', { hidden: true }))]
}

// ---- start ---------------------------------------------------------------------------------------------------------
async function start() { M = await api('meta'); for (const d of Object.values(M.tables)) d.byKey = Object.fromEntries(d.fields.map(x => [x.key, x])); await count(); head(); await draw(true) }
if (localStorage.getItem('light')) document.documentElement.classList.add('light')
setInterval(() => api('ping').catch(() => { }), 20000)
addEventListener('focus', () => { if (M && !$('#box').open && !['edit', 'new'].includes(where().at) && !document.activeElement?.matches('input, select')) count().then(() => draw()).catch(() => { }) })
start().catch(e => page.replaceChildren(h('div', { cls: 'empty' }, e.message)))
