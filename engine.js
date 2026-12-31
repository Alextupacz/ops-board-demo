'use strict'
/* The website version of store.py + app.py: the same logic, but everything stays in the visitor's own browser. A change in store.py or in the formulas of schema.py
   belongs here too; test_site.py does the same things in both and compares. OPS (data.js) = tables, texts and demo records, made by make_site.py. */
self.Engine = (() => {
  const TABLES = OPS.tables, FIELDS = {}, COMPUTED = ['lookup', 'total', 'calc'], KEY = 'ops-board-demo', nil = v => v === null || v === undefined || v === '', n = v => v || 0, copy = v => JSON.parse(JSON.stringify(v))
  for (const t in TABLES) FIELDS[t] = Object.fromEntries(TABLES[t].fields.map(x => [x.key, x]))
  let S, today = () => { const d = new Date(), p = a => String(a).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }
  const now = () => today() + ' ' + new Date().toTimeString().slice(0, 8), ms = d => Date.parse(d + 'T00:00:00Z'), apart = (a, b) => Math.round((ms(a) - ms(b)) / 864e5), shift = (d, by) => new Date(ms(d) + by * 864e5).toISOString().slice(0, 10), days = d => apart(d, today())
  const later = (d, months) => { let [y, m, a] = d.split('-').map(Number); m = m - 1 + Math.trunc(months); y += Math.floor(m / 12); m = (m % 12 + 12) % 12; const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m, Math.min(a, last))).toISOString().slice(0, 10) }
  const wrong = text => { throw Error(text) }

  // ---- formulas (schema.py, FUN) -----------------------------------------------------------------------------------
  const FUN = {
    hours: g => n(g('labor')) + n(g('travel')), stock: g => n(g('stock')) <= 0 ? 'Out' : g('stock') < n(g('least')) ? 'Low' : 'In stock', value: g => n(g('stock')) * n(g('price')),
    due: g => g('done') ? 'Done' : !g('due') ? 'Scheduled' : days(g('due')) < 0 ? 'Overdue' : days(g('due')) <= 30 ? 'Due soon' : 'Scheduled', age: g => g('opened') ? Math.max(0, apart(g('closed') || today(), g('opened'))) : null,
    kit: g => !g('parts') ? 'Empty' : g('short') ? 'Missing parts' : 'Ready', caldue: g => g('needs') !== 'Not needed' && g('last') ? later(g('last'), g('every') || 12) : null,
    tool: g => g('needs') === 'Not needed' ? 'Not needed' : !g('due') ? 'No calibration' : days(g('due')) < 0 ? 'Overdue' : days(g('due')) <= 30 ? 'Due soon' : 'OK', doc: g => g('state') !== 'Released' ? g('state') : !g('review') || days(g('review')) > 30 ? 'Current' : days(g('review')) < 0 ? 'Review overdue' : 'Review soon',
    plan: g => g('steps') && g('ready') === g('steps') ? 'Done' : g('target') && days(g('target')) < 0 ? 'Behind' : g('ready') ? 'Under way' : 'Not started', capa: g => g('status') === 'Closed' ? 'Closed' : g('due') && days(g('due')) < 0 ? 'Overdue' : 'On time', progress: g => g('steps') ? Math.floor(100 * g('ready') / g('steps') + .5) : 0,
    ahead: g => g('visit') && !g('done') && days(g('visit')) >= 0 ? g('visit') : null, change: g => g('type') === 'Assigned' ? (['Handed out', 'Installed'].includes(g('stage')) ? -n(g('qty')) : 0) : g('type') === 'Used' ? -n(g('qty')) : n(g('qty')), cost: g => ['Assigned', 'Used', 'Returned'].includes(g('type')) ? -g('change') * n(g('each')) || 0 : 0, plaincost: g => n(g('qty')) * n(g('each')), missing: g => Math.max(0, n(g('qty')) - n(g('stock')))
  }
  function hit(v, op, want) {
    if (op === 'empty') return nil(v); if (op === 'filled') return !nil(v); v = v === undefined ? null : v; if (op === 'is') return v === want; if (op === 'not') return v !== want; if (op === 'in') return want.includes(v); if (op === 'has') return String(v ?? '').toLowerCase().includes(String(want).toLowerCase())
    if (nil(v)) return false; if (op === 'more') return v > want; if (op === 'less') return v < want; if (op === 'within') return days(v) >= 0 && days(v) <= want; return true
  }
  const ids = t => Object.keys(S.d[t]).map(Number).sort((a, b) => a - b), has = (t, i) => !nil(i) && Object.hasOwn(S.d[t], i)

  /** The values of all records at one moment, calculated ones too. */
  function View() {
    const known = new Map(), links = {}
    const kids = (t, via, id) => { const m = links[t + '.' + via] ||= (() => { const m = new Map(); for (const i of ids(t)) { const p = S.d[t][i].v[via]; m.has(p) ? m.get(p).push(i) : m.set(p, [i]) } return m })(); return m.get(id) || [] }
    const val = (t, id, key) => { const x = FIELDS[t][key]; if (!COMPUTED.includes(x.type)) return S.d[t][id].v[key] ?? null; const k = `${t}/${id}/${key}`; if (!known.has(k)) known.set(k, work(t, id, x)); return known.get(k) }
    const work = (t, id, x) => {
      if (x.type === 'calc') return FUN[x.fun](k => val(t, id, k)); if (x.type === 'lookup') { const to = FIELDS[t][x.via].table, r = val(t, id, x.via); return has(to, r) ? val(to, r, x.field) : null }
      const c = x.table, w = x.where, all = kids(c, x.via, x.match ? val(t, id, x.match) : id).filter(i => !w || hit(val(c, i, w[0]), w[1], w[2])); if (x.how === 'count') return all.length
      const v = all.map(i => val(c, i, x.field)).filter(a => a !== null); if (x.how === 'sum') return Math.round(v.reduce((a, b) => a + b, 0) * 100) / 100; return v.length ? v.reduce((a, b) => (x.how === 'min' ? b < a : b > a) ? b : a) : null
    }
    const label = (t, id) => has(t, id) ? String(val(t, id, TABLES[t].title) || `${TABLES[t].one} ${id}`) : null
    const row = (t, id) => { const v = {}, l = {}; for (const k in FIELDS[t]) { v[k] = val(t, id, k); if (FIELDS[t][k].type === 'ref' && v[k]) l[k] = label(FIELDS[t][k].table, v[k]) } return { id, rev: S.d[t][id].rev, v, l } }
    return { kids, val, label, row }
  }

  // ---- changing records --------------------------------------------------------------------------------------------
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch { } }                       // private mode or full: it works until the page is closed
  const left = at => 7 + days(at.slice(0, 10))                             // days in the recycle bin
  const newId = (t, taken = []) => Math.max(S.top[t] || 0, ...ids(t), ...taken, 0) + 1, same = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => (a[k] ?? null) === (b[k] ?? null))
  function apply(what, changes) {
    const old = changes.map(([t, i]) => [t, i, S.d[t][i]])
    for (const [t, i, v] of changes) if (v === null) delete S.d[t][i]; else S.d[t][i] = { rev: (S.d[t][i]?.rev || 0) + 1, v }
    try { check(changes, old) } catch (e) { for (const [t, i, o] of old.reverse()) if (o) S.d[t][i] = o; else delete S.d[t][i]; throw e }
    const batch = ++S.batch, at = now(); changes.forEach(([t, i, v], k) => { S.top[t] = Math.max(S.top[t] || 0, i); S.log.push({ batch, at, what, t, id: i, old: old[k][2]?.v ?? null, new: v }) }); S.log = S.log.filter((l, k, a) => k >= a.length - 600 || l.what === 'Deleted' && left(l.at) > 0); keep(); return batch
  }
  function check(changes, old) {
    const w = View()
    changes.forEach(([to, i, v], n) => { if (v !== null) return; for (const t in TABLES) for (const k in FIELDS[t]) if (FIELDS[t][k].type === 'ref' && FIELDS[t][k].table === to) { const u = w.kids(t, k, i).length; if (u) wrong(`${old[n][2].v[TABLES[to].title] || TABLES[to].one} can't be deleted: ${u} in ${TABLES[t].name} still belong${u === 1 ? 's' : ''} to it.`) } })
    old.forEach(([t, , o], n) => { if (t !== 'clients' || changes[n][2] !== null) return; const u = w.kids('assets', 'customer', o.v.place).length; if (u) wrong(`${o.v.place} can't be deleted: ${u} in Assets still belong${u === 1 ? 's' : ''} to it.`) })
    const parts = new Set(changes.flatMap(([t, , v], n) => t === 'moves' ? [v?.part, old[n][2]?.v.part] : []).filter(p => has('inventory', p)))
    for (const p of parts) if (w.val('inventory', p, 'stock') < 0) wrong(`Not enough ${w.label('inventory', p)} in stock: ${-w.val('inventory', p, 'stock')} missing.`)
  }
  const crew = text => { const out = new Map(); for (let a of String(text || '').split(/[,;\n]/)) { a = a.trim(); const name = a.replace(/^[★■*\s]+/, ''), key = name.toLowerCase(), old = out.get(key); if (name) out.set(key, [old?.[0] ?? name, !!old?.[1] || '★*'.includes(a[0])]) } return [...out.values()].sort((a, b) => b[1] - a[1]) }, marked = people => people.map(([name, head]) => `${head ? '★' : '■'} ${name}`).join(', ')      // store.py has the same
  const pairs = text => String(text || '').split(/\r\n|\r|\n/).filter(l => l.trim()).map(l => { const at = l.indexOf(':'); return at < 0 ? [l.trim().slice(0, 60), ''] : [l.slice(0, at).trim().slice(0, 60), l.slice(at + 1).trim()] })
  function clean(t, given, before, autos = {}) {
    const v = { ...before }
    for (const [k, x] of Object.entries(FIELDS[t])) {
      if (COMPUTED.includes(x.type)) continue; const name = x.label
      if (k in given) {
        let a = given[k]; if (typeof a === 'string') a = a.trim(); if (a === '' || a === undefined) a = null
        if (a !== null) {
          if (x.names) a = x.names.find(([, w]) => low(w) === low(a))?.[0] ?? a
          if (x.type === 'num' || x.type === 'money') { const s = String(a).replace(/[,$]/g, ''); if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) wrong(`${name}: "${given[k]}" is not a number.`); a = Number(s); if (a < 0 && !(t === 'moves' && k === 'qty')) wrong(`${name} can't be below 0.`) }
          else if (x.type === 'date') { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(a), p = s => s.padStart(2, '0'); a = m ? `${m[3]}-${p(m[1])}-${p(m[2])}` : String(a).slice(0, 10); if (!/^\d{4}-\d\d-\d\d$/.test(a) || isNaN(ms(a)) || shift(a, 0) !== a) wrong(`${name}: "${given[k]}" is not a date.`) }
          else if (x.type === 'choice') { const o = x.options.find(o => o.toLowerCase() === String(a).toLowerCase()); if (!o) wrong(`${name}: "${given[k]}" is not one of: ${x.options.join(', ')}.`); a = o }
          else if (x.type === 'ref') { if (!Number.isInteger(a) || !has(x.table, a)) wrong(`${name}: this record is not there any more.`) } else { a = String(a).slice(0, 5000); if (x.crew) a = marked(crew(a)) || null; if (x.pairs) { const some = pairs(a), names = some.map(p => low(p[0])); if (names.includes('')) wrong('A field you added has no title.'); const twice = some.find(p => names.filter(n => n === low(p[0])).length > 1); if (twice) wrong(`There are two fields called ${twice[0]}.`); a = some.map(([k, v]) => `${k}: ${v}`.trim()).join('\n') || null } }
        } v[k] = a
      } else if (!before && 'default' in x) v[k] = x.default === 'today' ? today() : x.default
      if (x.type === 'auto' && !v[k]) { if (!autos[t]) { autos[t] = [1000, x.prefix]; for (const i of ids(t)) { const m = /^(.*?)(\d{1,9})$/.exec(String(S.d[t][i].v[k] || '')); if (m && (x.follow || m[1] === x.prefix) && (+m[2] > autos[t][0] || +m[2] === autos[t][0] && m[1] > autos[t][1])) autos[t] = [+m[2], m[1]] } } v[k] = autos[t][1] + ++autos[t][0] }
      if (x.need && nil(v[k])) wrong(`${name} is missing.`)
    }
    if (t === 'assets' && v.customer) { const c = ids('clients').find(i => low(S.d.clients[i].v.place) === low(v.customer)); if (c) v.customer = S.d.clients[c].v.place }
    if (t === 'moves') { if (!v.qty) wrong("How many can't be 0."); if (v.qty < 0 && v.type !== 'Count correction') wrong('How many can only be below 0 for a count correction.'); if (v.type !== 'Assigned') v.stage = null; else { if (!v.to && !v.asset) wrong('Choose a person or a machine for this part.'); v.stage ||= 'Handed out' } } return v
  }
  function follow(changes) {                                            // what has to change with it: see store.py
    const here = new Set(changes.map(([t, i]) => t + '/' + i)), out = [], known = new Set([...ids('clients').filter(i => !here.has('clients/' + i)).map(i => low(S.d.clients[i].v.place)), ...changes.filter(([t, , v]) => t === 'clients' && v).map(c => low(c[2].place))])
    for (const [t, i, v] of changes) if (t === 'clients' && v && has(t, i) && S.d[t][i].v.place !== v.place) for (const a of ids('assets')) if (!here.has('assets/' + a) && S.d.assets[a].v.customer === S.d[t][i].v.place) out.push(['assets', a, { ...S.d.assets[a].v, customer: v.place }])
    for (const [t, , v] of [...changes, ...out]) if (t === 'assets' && v?.customer && v.status !== 'In storage' && !known.has(low(v.customer))) { known.add(low(v.customer)); out.push(['clients', newId('clients', [...changes, ...out].filter(c => c[0] === 'clients').map(c => c[1])), { place: v.customer, city: v.city ?? null }]) }
    return [...changes, ...out]
  }
  const low = s => String(s).toLowerCase(), single = t => FIELDS[t][TABLES[t].title].unique || FIELDS[t][TABLES[t].title].type === 'auto'
  function save({ t, id, rev, v: given }) {
    const before = id ? S.d[t][id] : null, k = TABLES[t].title; if (id && !before) wrong('This record was deleted in the meantime.'); if (before && rev !== before.rev) wrong('This record was changed somewhere else in the meantime. Open it again to see the newest version.')
    const v = clean(t, given, before?.v); if (t === 'service' || t === 'capa') { if (v.status !== 'Closed') v.closed = null; else v.closed ||= today() }
    const i = id || newId(t); if (single(t) && ids(t).some(j => j !== i && low(S.d[t][j].v[k]) === low(v[k]))) wrong(`${FIELDS[t][k].label} ${v[k]} is already used.`)
    if (before && same(v, before.v)) return { id: i, batch: null }; return { id: i, batch: apply(before ? 'Changed' : 'Added', follow([[t, i, v]])) }
  }
  function remove({ t, ids: which }) { const w = View(), out = []; for (const i of which) { if (!has(t, i)) wrong('This record was already deleted.'); for (const c of TABLES[t].owns || []) out.push(...w.kids(c, TABLES[c].fields.find(x => x.type === 'ref' && x.table === t).key, i).map(k => [c, k, null])); out.push([t, i, null]) } return { batch: apply('Deleted', out) } }
  function bin() {
    S.log = S.log.filter(l => left(l.at) > 0 || has(l.t, l.id)); keep(); const last = new Map(), seen = new Set(), out = []
    for (const l of S.log) if (l.what === 'Deleted' && l.old) last.set(l.batch, { l, more: last.has(l.batch) ? last.get(l.batch).more + 1 : 0 })
    for (const [batch, { l, more }] of [...last].sort((a, b) => b[0] - a[0])) { const key = l.t + '/' + l.id, d = TABLES[l.t]; if (has(l.t, l.id) || seen.has(key)) continue; seen.add(key); out.push({ batch, t: l.t, name: String(l.old[d.title] || `${d.one} ${l.id}`), line: d.line.filter(k => l.old[k] && FIELDS[l.t][k].type !== 'ref').map(k => l.old[k]).join(' · '), more, at: l.at, left: left(l.at) }) }
    return out
  }
  function undo({ batch }, what = 'Undone') {
    const rows = S.log.filter(l => l.batch === batch).reverse(); if (!rows.length) wrong('There is nothing to undo.'); for (const r of rows) { const v = S.d[r.t][r.id]?.v ?? null; if (v === null || r.new === null ? v !== r.new : !same(v, r.new)) wrong("This can't be undone any more: it was changed again since.") }
    const here = new Set(rows.filter(r => r.old).map(r => r.t + '/' + r.id))
    for (const { t, id, old: v } of rows) if (v) { const k = TABLES[t].title; if (single(t) && ids(t).some(j => j !== id && low(S.d[t][j].v[k]) === low(v[k]))) wrong(`${FIELDS[t][k].label} ${v[k]} is already used.`); for (const [k, x] of Object.entries(FIELDS[t])) if (x.type === 'ref' && v[k] && !has(x.table, v[k]) && !here.has(x.table + '/' + v[k])) wrong(`The ${TABLES[x.table].one.toLowerCase()} it belongs to was deleted too. Restore that first.`) }
    return { batch: apply(what, follow(rows.map(r => [r.t, r.id, r.old]))) }
  }
  function assign(d) {
    const lines = d.lines || [], w = View(), left = {}, autos = {}, out = []; let to = d.to || null; if (!lines.length) wrong('Choose at least one part.'); if (!to && has('assets', d.asset)) to = S.d.assets[d.asset].v.engineer ?? null
    for (const l of lines) { const v = clean('moves', { type: 'Assigned', part: l.part ?? null, qty: l.qty ?? null, to, asset: d.asset ?? null, ticket: d.ticket ?? null, notes: d.notes ?? null }, null, autos), p = v.part; if (v.qty < 0) wrong("How many can't be below 0."); left[p] ??= w.val('inventory', p, 'stock'); if (left[p] >= v.qty) left[p] -= v.qty; else v.stage = 'Waiting for stock'; out.push(['moves', newId('moves', out.map(o => o[1])), v]) }
    const waits = out.filter(o => o[2].stage !== 'Handed out').length; return { batch: apply('Assigned', out), said: `${out.length} part${out.length > 1 ? 's' : ''} assigned${crew(to).length ? ' to ' + crew(to).map(p => p[0]).join(', ') : ''}${waits ? `, ${waits} not in stock yet` : ''}` }
  }
  function quickPart(d) {
    const k = TABLES.inventory.title, v = clean('inventory', Object.fromEntries(Object.entries(d).filter(([k]) => k in FIELDS.inventory))), i = newId('inventory'), out = [['inventory', i, v]]; if (ids('inventory').some(j => low(S.d.inventory[j].v[k]) === low(v[k]))) wrong(`${FIELDS.inventory[k].label} ${v[k]} is already used.`); let m = null
    S.d.inventory[i] = { rev: 0, v }; try { if (![null, undefined, '', 0, '0'].includes(d.qty)) m = clean('moves', { type: 'Received', part: i, qty: d.qty, notes: 'First stock' }) } finally { delete S.d.inventory[i] } if (m && m.qty < 0) wrong("How many can't be below 0."); if (m) out.push(['moves', newId('moves'), m]); return { id: i, no: v.no, batch: apply('Added', out) }
  }
  function act({ name, t, id, more }) {
    const r = S.d[t][id], day = today(); if (r && name === 'seen' && t === 'fsr') return { batch: r.v.status === 'Sent back' && !r.v.seen ? apply('Opened by engineer', [[t, id, { ...r.v, seen: day }]]) : null }
    const a = (TABLES[t].acts || []).find(a => a.name === name); if (!r || !a) wrong('This record was deleted in the meantime.'); const v = r.v, w = View(), [k, op, want] = a.when, put = (what, said, add) => ({ batch: apply(what, [[t, id, { ...v, ...add }]]), said })
    if (!hit(w.val(t, id, k), op, want)) wrong(name === 'kit_take' ? 'Not all parts of this kit are in stock.' : 'Someone was faster: this is already done.')
    if (name === 'retire') return put('Made inactive', `${v.no} is now in Inactive Assets`, { status: 'Inactive' }); if (name === 'revive') return put('Made active', `${v.no} is active again`, { status: 'Active' })
    if (name === 'step_done') return put('Done', 'Step done', { done: day }); if (name === 'close') return put('Closed', 'Closed', { status: 'Closed', closed: day }); if (name === 'approve') return put('Approved', `${v.no} approved`, { status: 'Approved' })
    if (name === 'send_back') { const why = String(more?.why || '').trim().slice(0, 2000); if (!why) wrong('Say what has to be changed.'); return put('Sent back', `${v.no} sent back to ${v.engineer}`, { status: 'Sent back', back: why, backon: day, seen: null }) }
    if (name === 'send_in') { if (!v.work) wrong('Work performed is still empty.'); return put('Sent in', `${v.no} sent in`, { status: 'To review' }) } if (name === 'hand_out') return put('Handed out', 'Handed out', { stage: 'Handed out' })
    if (name === 'installed') { if (!v.asset) wrong('Choose the machine first: Edit, Asset.'); return put('Installed', 'Installed', { stage: 'Installed' }) } if (name === 'put_back') return put('Back to stock', 'Back in stock', { stage: 'Returned' })
    if (name === 'pm_done') {
      const out = [[t, id, { ...v, done: day }]], a = S.d.assets[v.asset].v; let said = 'PM done'
      if (a.every && a.status === 'Active' && !ids('pm').some(i => { const p = S.d.pm[i].v; return i !== id && p.asset === v.asset && p.type === v.type && !p.done })) { let next = later(v.due, a.every); if (next <= day) next = later(day, a.every); out.push(['pm', newId('pm'), clean('pm', { asset: v.asset, type: v.type, engineer: v.engineer, due: next })]); said = `PM done, the next one is due ${new Date(ms(next)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}` }
      return { batch: apply('Done', out), said }
    }
    const autos = {}, out = []; for (const i of w.kids('kitparts', 'kit', id)) { const p = S.d.kitparts[i].v; out.push(['moves', newId('moves', out.map(o => o[1])), clean('moves', { part: p.part, qty: p.qty, type: 'Used', kit: id, by: v.keeper, notes: `Kit ${v.name}` }, null, autos)]) } return { batch: apply('Taken from stock', out), said: `${out.length} parts taken from stock` }
  }

  // ---- asking ------------------------------------------------------------------------------------------------------
  function record({ t, id }) {
    id = +id; if (!has(t, id)) wrong('This record is not there any more.'); const w = View(), show = (k, a) => a === null || a === undefined ? null : FIELDS[t][k].type === 'ref' ? w.label(FIELDS[t][k].table, a) || 'deleted' : a
    return { row: w.row(t, id), kids: (TABLES[t].kids || []).map(([c, via, name]) => ({ t: c, via, name, rows: w.kids(c, via, id).map(i => w.row(c, i)) })), log: S.log.filter(l => l.t === t && l.id === id).reverse().slice(0, 30).map(l => ({ at: l.at, what: l.what, changes: l.old && l.new ? Object.keys(FIELDS[t]).filter(k => (l.old[k] ?? null) !== (l.new[k] ?? null)).map(k => [FIELDS[t][k].label, show(k, l.old[k]), show(k, l.new[k])]) : [] })) }
  }
  function suggest() { const out = { team: new Set(Object.keys(FIELDS).flatMap(t => ids(t).flatMap(i => crew(S.d[t][i].v.engineer).map(p => p[0])))) }; for (const t in FIELDS) for (const [k, x] of Object.entries(FIELDS[t])) if (x.suggest) for (const i of ids(t)) if (S.d[t][i].v[k]) for (const a of x.crew ? crew(S.d[t][i].v[k]).map(p => p[0]) : [S.d[t][i].v[k]]) (out[x.suggest === 'people' ? 'people' : `${t}.${k}`] ||= new Set()).add(a); for (const t in FIELDS) { const titles = new Set(ids(t).flatMap(i => pairs(S.d[t][i].v.more).map(p => p[0]))); if (titles.size) out[t + '.more'] = titles } for (const i of ids('clients')) (out['assets.customer'] ||= new Set()).add(S.d.clients[i].v.place); return Object.fromEntries(Object.entries(out).map(([k, s]) => [k, [...s].sort().slice(0, 500)])) }
  const isOff = (t, i) => { const o = TABLES[t].off; return !!o && S.d[t][i].v[o.field] === o.value }
  function find({ q, off }) {
    const words = low(q).split(/\s+/).filter(Boolean), out = [], w = View(); if (!words.length) return out
    for (const [t, d] of Object.entries(TABLES)) if (d.side !== false) for (const i of ids(t)) { if (!off && isOff(t, i)) continue; const r = w.row(t, i), text = low(Object.values({ ...r.v, ...r.l }).filter(v => v !== null).join(' ')); if (!words.every(a => text.includes(a))) continue; const name = w.label(t, i), l = low(name); out.push([l === low(q) ? 0 : l.startsWith(words[0]) ? 1 : l.includes(words[0]) ? 2 : 3, { t, id: i, name, line: d.line.filter(k => r.v[k]).map(k => r.l[k] || r.v[k]).join(' · '), kind: r.v.kind ?? null }]) }
    return out.sort((a, b) => a[0] - b[0]).slice(0, 60).map(a => a[1])
  }
  function home() {
    const w = View(), picked = (t, name) => ids(t).filter(i => TABLES[t].reports.find(r => r.name === name).where.every(([k, op, a]) => hit(w.val(t, i, k), op, a))), kinds = {}
    for (const i of ids('assets')) { const v = S.d.assets[i].v; if (v.status !== 'Inactive') kinds[v.kind] = (kinds[v.kind] || 0) + 1 }
    return { tiles: OPS.home.map(([t, report, name, tone, daily]) => ({ t, report, name, tone, daily, count: picked(t, report).length })), kinds }
  }
  function report(r) {
    const name = String(r.name || '').trim().slice(0, 60), keys = FIELDS[r.t]; if (!name) wrong('The report needs a name.'); S.reports = S.reports.filter(a => a.t !== r.t || a.name !== name); const id = Math.max(0, ...S.reports.map(a => a.id)) + 1
    S.reports.push({ id, t: r.t, name, where: (r.where || []).filter(w => w[0] in keys), sort: r.sort in keys ? r.sort : null, down: !!r.down, group: r.group in keys ? r.group : null, cols: (r.cols || []).filter(c => c in keys) }); keep(); return { id }
  }
  function lines(text) { const out = [[]]; let cell = '', quoted = false, i = 0; text = text.replace(/^\ufeff/, ''); for (; i < text.length; i++) { const c = text[i]; if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++ } else quoted = false } else if (c === '"' && !cell) quoted = true; else if (c === ',') { out.at(-1).push(cell); cell = '' } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; out.at(-1).push(cell); cell = ''; out.push([]) } else cell += c } out.at(-1).push(cell); return out.filter(l => l.some(c => c.trim())) }
  function bring({ t, csv, go }) {
    const all = lines(csv); if (all.length < 2) wrong('The file has no lines with data.'); const names = {}, title = TABLES[t].title; for (const [k, x] of Object.entries(FIELDS[t])) { names[low(x.label)] = k; names[k] ??= k }
    const head = all[0].map(h => names[low(h.trim())]); if (!head.some(k => k && !COMPUTED.includes(FIELDS[t][k].type))) wrong(`None of the columns are known. ${TABLES[t].name} has: ${TABLES[t].fields.filter(x => !COMPUTED.includes(x.type)).map(x => x.label).join(', ')}.`)
    const w = View(), can = single(t), mine = new Map(can ? ids(t).map(i => [low(S.d[t][i].v[title]), i]) : []), by = {}, seen = new Set(), bad = [], out = [], autos = {}; for (const x of TABLES[t].fields) if (x.type === 'ref') by[x.key] = new Map(ids(x.table).map(i => [low(w.label(x.table, i)), i]))
    let fresh = 0, changed = 0, equal = 0, last = newId(t) - 1
    all.slice(1).forEach((l, no) => { try {
      const g = {}; head.forEach((k, j) => { let c = (l[j] || '').trim(); if (/^'[=+\-@]/.test(c)) c = c.slice(1); if (!c || !k || COMPUTED.includes(FIELDS[t][k].type)) return; if (by[k]) { if (!by[k].has(low(c))) wrong(`${FIELDS[t][k].label}: ${c} is not known.`); c = by[k].get(low(c)) } g[k] = c })
      const key = low(g[title] || ''); let i = can && key ? mine.get(key) : null; if (can && key) { if (seen.has(key)) wrong(`${g[title]} is in the file twice.`); seen.add(key) }
      const before = i ? S.d[t][i].v : null, v = clean(t, g, before, autos); if (before && same(before, v)) { equal++; return } if (i) changed++; else { i = ++last; fresh++ } out.push([t, i, v])
    } catch (e) { bad.push([no + 2, e.message]) } })
    return { new: fresh, changed, same: equal, bad: bad.slice(0, 20), bads: bad.length, unknown: all[0].filter((h, j) => !head[j] && h.trim()), batch: go && out.length ? apply('Imported', follow(out)) : null }
  }

  // ---- photos: in IndexedDB, localStorage is too small for them. They belong to one filling of the demo (S.set) -------------
  let opened, loose = []                                                // loose = without IndexedDB they stay until the page is closed
  const base = () => opened ||= new Promise((yes, no) => { const r = indexedDB.open('ops-board-photos', 1); r.onupgradeneeded = () => { r.result.createObjectStore('small', { keyPath: 'id', autoIncrement: true }).createIndex('of', 'of'); r.result.createObjectStore('full') }; r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(Error('blocked')) }).catch(() => null)
  async function photoStore(what, a) {
    const db = self.indexedDB ? await base() : null
    if (!db) { if (what === 'clear') loose = []; else if (what === 'add') { a.id = loose.push(a); return a.id } else if (what === 'list') return loose.filter(p => p.of === a); else if (what === 'all') return loose; else if (what === 'drop') return; else if (what === 'full') return loose[a - 1]?.src; else if (loose[a.id - 1]) loose[a.id - 1].gone = a.gone; return }
    return new Promise((yes, no) => {
      const x = db.transaction(['small', 'full'], ['list', 'full', 'all'].includes(what) ? 'readonly' : 'readwrite'), small = x.objectStore('small'), full = x.objectStore('full'); let r
      if (what === 'clear') { small.clear(); full.clear() } else if (what === 'add') { const { src, ...rest } = a; r = small.add(rest); r.onsuccess = () => full.add(src, r.result) } else if (what === 'list') r = small.index('of').getAll(a); else if (what === 'full') r = full.get(a); else if (what === 'all') r = small.getAll(); else if (what === 'drop') { small.delete(a); full.delete(a) } else { const g = small.get(a.id); g.onsuccess = () => g.result && small.put({ ...g.result, gone: a.gone }) }
      x.oncomplete = () => yes(r?.result); x.onerror = x.onabort = () => no(Error(x.error?.name === 'QuotaExceededError' ? 'There is no room for more photos in this browser.' : 'The photo could not be saved or read.'))
    })
  }
  async function photos(p, q, b) {
    const of = (t, id) => `${S.set}/${t}/${id}`
    if (p === 'photos') return (await photoStore('list', of(q.t, q.id))).filter(a => !a.gone).map(({ id, at, small }) => ({ id, at, small }))
    if (p === 'photo') { const src = await photoStore('full', +q.id); if (!src) wrong('This photo is not there any more.'); return { src } }
    if (p === 'photo-list') return (await photoStore('all')).filter(a => !a.gone && a.of.startsWith(S.set + '/')).map(a => { const [, t, rec] = a.of.split('/'); return { id: a.id, t, rec: +rec, at: a.at, small: a.small } }).filter(a => has(a.t, a.rec)).sort((a, b) => a.id - b.id)
    if (p === 'photo-remove') { await photoStore('mark', { id: b.id, gone: b.back ? '' : today() }); return {} }
    if (p === 'photo-bin') { const out = []; for (const a of await photoStore('all')) { const [set, t, id] = a.of.split('/'); if (set !== S.set || !a.gone) continue; if (left(a.gone) < 1) await photoStore('drop', a.id); else if (has(t, id)) out.push({ id: a.id, t, name: View().label(t, +id), at: a.gone, small: a.small, left: left(a.gone) }) } return out.sort((a, b) => a.at < b.at ? 1 : a.at > b.at ? -1 : b.id - a.id) }
    if (!TABLES[b.t]?.photos) wrong('Photos do not belong here.'); if (!has(b.t, b.id)) wrong('This record was deleted in the meantime.'); if (![b.src, b.small].every(a => /^data:image\/jpeg;base64,\/9j\//.test(a))) wrong('This is not a photo.')
    return { id: await photoStore('add', { of: of(b.t, b.id), at: b.at && !isNaN(Date.parse(b.at.replace(' ', 'T'))) ? b.at : now(), small: b.small, src: b.src, gone: '' }) }
  }

  // ---- everything in one file, without the photos (store.py makes and reads the same) ----------------------------------------
  function exportAll() { bin(); return { app: 'ops-board', format: 1, at: now(), demo: !!S.demo, records: Object.fromEntries(Object.keys(TABLES).map(t => [t, ids(t).map(i => [i, S.d[t][i].v])])), reports: S.reports.map(({ id, ...r }) => r), log: S.log.map(l => [l.batch, l.at, l.what, l.t, l.id, l.old, l.new]) } }
  function bringAll(b) {
    if (b?.app !== 'ops-board' || !b.records || typeof b.records !== 'object') wrong('This is not an Ops Board backup.'); if (b.format !== 1) wrong('This backup comes from a newer Ops Board.')
    const before = S, d = {}; for (const t in TABLES) { d[t] = {}; for (const [i, v] of b.records[t] || []) { if (!Number.isInteger(i) || i < 1) wrong('This backup is damaged.'); d[t][i] = { rev: 1, v: Object.fromEntries(Object.keys(FIELDS[t]).filter(k => !COMPUTED.includes(FIELDS[t][k].type) && k in v).map(k => [k, v[k]])) } } }
    S = { made: OPS.made, set: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), d, top: {}, log: [], batch: 0, reports: [], demo: !!b.demo }
    try {
      for (const t in TABLES) for (const i of ids(t)) try { const v = clean(t, d[t][i].v, d[t][i].v); if (!same(v, d[t][i].v)) d[t][i].v = v } catch (e) { wrong(`This backup can't be used. ${TABLES[t].one} ${d[t][i].v[TABLES[t].title] || i}: ${e.message}`) }
      const w = View(), out = ids('inventory').find(i => w.val('inventory', i, 'stock') < 0); if (out) wrong(`This backup can't be used: less than nothing of ${w.label('inventory', out)} in stock.`)
      for (const [batch, at, what, t, id, old, fresh] of b.log || []) if (t in TABLES && Number.isInteger(id) && Number.isInteger(batch)) { S.log.push({ batch, at: String(at), what: String(what), t, id, old: old ?? null, new: fresh ?? null }); S.batch = Math.max(S.batch, batch); S.top[t] = Math.max(S.top[t] || 0, id) }
      for (const r of b.reports || []) if (r.t in TABLES) report(r)
    } catch (e) { S = before; throw e }
    keep(); photoStore('clear').catch(() => { }); return {}
  }

  // ---- starting ----------------------------------------------------------------------------------------------------
  function fill({ demo }) {
    const by = apart(today(), OPS.base); S = { made: OPS.made, set: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), d: {}, top: {}, log: [], batch: 0, reports: [], demo }
    for (const t in TABLES) { S.d[t] = {}; if (demo) for (const [i, v] of OPS.demo[t]) { const r = { ...v }; for (const x of TABLES[t].fields) if (x.type === 'date' && r[x.key]) { r[x.key] = shift(r[x.key], by); if (x.key === 'visit') { const wd = new Date(ms(r.visit)).getUTCDay(); if (wd === 6 || !wd) r.visit = shift(r.visit, wd ? 2 : 1) } } S.d[t][i] = { rev: 1, v: r } } } keep(); photoStore('clear').catch(() => { }); return {}
  }
  function load() { let s = null; try { s = JSON.parse(localStorage.getItem(KEY)) } catch { } if (s?.made === OPS.made) S = s; else if (!S) fill({ demo: true }) }
  const GET = { ping: () => ({}), bin, export: exportAll, meta: () => ({ version: OPS.version, tables: copy(TABLES), kinds: OPS.kinds, tones: OPS.tones, reports: S.reports, demo: S.demo, web: true }), counts: () => { const n = ids('assets').filter(i => isOff('assets', i)).length; return { ...Object.fromEntries(Object.keys(TABLES).map(t => [t, ids(t).length])), assets: ids('assets').length - n, inactive: n } }, home, rows: ({ t }) => { const w = View(); return ids(t).map(i => w.row(t, i)) }, record, suggest, find, names: ({ t }) => { const w = View(); return ids(t).map(i => [i, w.label(t, i), TABLES[t].line.map(k => w.val(t, i, k)).filter(Boolean).map(String).join(' · '), isOff(t, i)]) } }
  const POST = { save, delete: remove, undo: b => undo(b), restore: b => undo(b, 'Restored'), act, assign, part: quickPart, report, 'report-delete': ({ id }) => { S.reports = S.reports.filter(r => r.id !== id); keep(); return {} }, import: bring, 'import-all': bringAll, 'start-over': fill }
  return { ask(path, body) { load(); const [p, q] = path.split('?'); if (p.startsWith('photo')) return photos(p, Object.fromEntries(new URLSearchParams(q || '')), body); return copy(body ? POST[p](body) : GET[p](Object.fromEntries(new URLSearchParams(q || '')))) }, setToday(f) { today = f }, state: () => S }
})()
