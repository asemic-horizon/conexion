/* 2026-12-26T14:31-03:00 · conexion interface */
{
const $ = id => document.getElementById(id), F = FCA, h = F.esc, EX = /*EXAMPLES*/[];
const coarse = matchMedia('(pointer:coarse)').matches, wide = () => innerWidth >= 1000, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const setx = (names, max = 99) => names.length ? names.slice(0, max).map(h).join(', ') + (names.length > max ? ` … +${names.length - max}` : '') : '∅';
const bitsOf = n => '0'.repeat(n), clone = o => JSON.parse(JSON.stringify(o));

// ---------- document, history
let doc = null, past = [], future = [];
const ui = { tab: 'lat', arrows: false, live: true, kind: 'auto', seed: 1, attract: 1, repulse: 1, angle: null, minsup: 0, objLab: 'names', attLab: true, radius: 'fixed', rmax: 9, edge: 'one', hl: 'both', font: 13, coll: true, move: 'ideal', snap: false, trim: false, rsup: 1, rconf: 0.5, rsort: 'conf', cw: null };
let ctx = null, gs = [], ms = [], sctx = null; // full context, active objects and attributes, sub-context
let lat = null, lay = null, base = null, rules = null, sel = -1, hov = -1, tooMany = null, ex = null, labOff = {}, ruleSel = -1;
const cur = { g: 0, m: 0, g1: 0, m1: 0, on: false };

function commit(next, o = {}) { // every change to the document passes here
  past.push(JSON.stringify(doc)); if (past.length > 120) past.shift(); future = []; doc = next; if (!o.keepEx && ex?.on && !o.posOnly) { ex.on = false; ex.note = 'The context was edited by hand, so the exploration stopped. The answers so far are kept below.'; }
  apply(o);
}
function apply(o = {}) { persist(); if (o.posOnly) { usePos(); draw(); status(); buttons(); return; } rebuild(); }
function travel(a, b) { if (!a.length) return; b.push(JSON.stringify(doc)); doc = JSON.parse(a.pop()); if (ex?.on) { ex.on = false; ex.note = 'Undo changed the context, so the exploration stopped.'; } apply(); }
let pt = 0; const saveNow = () => { clearTimeout(pt); pt = 0; try { localStorage.setItem('conexion.v1', JSON.stringify(state())); } catch { } };
function persist() { clearTimeout(pt); pt = setTimeout(saveNow, 250); }
addEventListener('pagehide', () => pt && saveNow()); // closing the tab must not lose the last edit
const state = () => ({ doc, ui, ex: ex && { L: ex.L, on: false, note: ex.on ? 'The page reloaded during an exploration. Start again to continue; confirmed objects are in the context.' : ex.note } });

// ---------- worker jobs. One worker per kind; a newer request replaces the running one
const JOBS = {
  lattice(a) { const c = F.fromBits(a.G, a.M, a.rows), l = F.lattice(c, { limit: 1200, minsup: a.minsup }); if (l.tooMany) return { tooMany: F.countConcepts(c, 300000, a.minsup), ice: F.icebergFor(c, 120) }; return { lat: l, lay: F.layout(l, a.kind, a.seed, a.opt) }; },
  layout: a => ({ lay: F.layout(a.lat, a.kind, a.seed, a.opt) }),
  count: a => F.countConcepts(F.fromBits(a.G, a.M, a.rows), 1201),
  base: a => F.stemBase(F.fromBits(a.G, a.M, a.rows)),
  rules(a) { const c = F.fromBits(a.G, a.M, a.rows), l = F.lattice(c, { limit: 20000, minsup: a.minsup }); if (l.tooMany) return { tooMany: true }; const lux = F.luxenburger(l, a.minconf), b = F.stemBase(c).filter(r => r.supp >= a.minsup).map(r => ({ p: r.p, c: r.c, psupp: r.supp, supp: r.supp, conf: 1, exact: true })); const R = b.concat(lux); R.forEach(r => { const s = F.count(F.extent(c, r.c)); r.lift = s && c.G ? r.conf * c.G / s : null; }); return { R }; }
};
const pool = {}; let wurl = null, seq = 0;
function job(kind, name, arg, cb) {
  const id = ++seq, p = pool[kind] || (pool[kind] = {}); if (p.busy && p.w) { p.w.terminate(); p.w = null; } p.busy = id; busy();
  const done = (r, e) => { if (p.busy !== id) return; p.busy = 0; busy(); if (e) toast(e); else cb(r); };
  const here = () => setTimeout(() => { if (p.busy !== id) return; try { done(JOBS[name](arg)); } catch (e) { done(null, e.message); } }, 0);
  if (!p.w && wurl !== false) try {
    wurl = wurl || URL.createObjectURL(new Blob([$('engine').textContent + ';const F=FCA,JOBS={' + Object.entries(JOBS).map(([k, f]) => { const s = f.toString(); return s.startsWith(k + '(') ? s : k + ':' + s; }).join(',') + '};onmessage=e=>{const d=e.data;try{postMessage({id:d.id,r:JOBS[d.name](d.arg)})}catch(x){postMessage({id:d.id,e:x.message})}}'], { type: 'text/javascript' }));
    p.w = new Worker(wurl);
  } catch { wurl = false; }
  if (!p.w) return here();
  p.w.onmessage = e => { if (e.data.id === id) done(e.data.r, e.data.e); };
  p.w.onerror = () => { wurl = false; p.w = null; here(); };
  p.w.postMessage({ id, name, arg });
}
const cancel = kind => { const p = pool[kind]; if (p?.busy) { p.w?.terminate(); p.w = null; p.busy = 0; busy(); } };
const busy = () => { $('busy').hidden = !pool.lat?.busy; };

// ---------- pipeline
const arg = () => ({ G: gs.length, M: ms.length, rows: gs.map(g => ms.map(m => doc.rows[g][m]).join('')) });
function setup() {
  ctx = F.fromBits(doc.objects.length, doc.attributes.length, doc.rows);
  gs = doc.objects.map((_, i) => i).filter(i => !doc.maskG || doc.maskG[i] === '1'); ms = doc.attributes.map((_, i) => i).filter(i => !doc.maskM || doc.maskM[i] === '1');
  sctx = F.mask(ctx, gs, ms); arrowCache = null; ui.minsup = Math.min(ui.minsup, gs.length);
}
function rebuild(force) {
  const keep = sel >= 0 && lat ? keyOf(sel) : null, old = lat && lay && !tooMany ? new Map(lay.x.map((x, i) => [keyOf(i), [x, lay.y[i]]])) : null; setup(); base = rules = null; ruleSel = -1; sel = hov = -1; grid(); buttons(); if (!$('opt').hidden) options();
  if (!doc.objects.length || !doc.attributes.length) { cancel('lat'); lat = lay = tooMany = null; $('dia').innerHTML = $('hid').textContent = ''; message(!doc.objects.length && !doc.attributes.length ? 'Name some attributes and objects in the table, or start from:' : `Add ${doc.objects.length ? 'an attribute' : 'an object'} to see the lattice.`, doc.objects.length || doc.attributes.length ? [] : [['Import data', () => $('open').click()], ...EX.map(x => [x.name, () => load(clone(x))])]); detail(); status(); panes(); return; }
  if (!ui.live && !force) { cancel('lat'); lat = lay = tooMany = null; message('Live update is off.', [['Rebuild', () => rebuild(true)]]); $('dia').innerHTML = ''; detail(); status(); panes(); return; }
  job('lat', 'lattice', { ...arg(), minsup: ui.minsup, kind: ui.kind, seed: ui.seed, opt: ui }, r => {
    if (r.tooMany) { tooMany = r; lat = lay = null; $('dia').innerHTML = ''; const n = r.tooMany.n, s = r.ice.minsup; message(`${r.tooMany.done ? n.toLocaleString('en') : 'More than ' + n.toLocaleString('en')} concepts. Past 1,200 a line diagram stops being legible, so none is drawn. An iceberg keeps only the concepts shared by many objects.`, [[`Show the ${r.ice.n} concepts with at least ${s} objects`, () => { ui.minsup = s; rebuild(true); }]]); detail(); status(); panes(); return; }
    tooMany = null; message(); lat = r.lat; lat.gn = gs.map(g => doc.objects[g]); lat.mn = ms.map(m => doc.attributes[m]); lay = r.lay; sel = hov = -1; ui.angle = lay.angle ?? null; usePos(); if (gone().size) recheck(); if (keep) sel = lat.int.findIndex((_, i) => keyOf(i) === keep); fit(false); tween(old); detail(); status(); grid(); if (!$('opt').hidden) options();
  });
  panes();
}
function relayout() { if (!lat) return rebuild(); if (doc.pos) { past.push(JSON.stringify(doc)); future = []; doc.pos = null; buttons(); } labOff = {}; persist(); const old = new Map(lay.x.map((x, i) => [keyOf(i), [x, lay.y[i]]])); job('lat', 'layout', { lat, kind: ui.kind, seed: ui.seed, opt: ui }, r => { lay = r.lay; ui.angle = lay.angle ?? null; if (gone().size) recheck(); fit(false); tween(old); status(); options(true); }); }
const keyOf = i => { const b = bitsOf(doc.attributes.length).split(''); for (const m of F.list(lat.int[i])) if (ms[m] !== undefined) b[ms[m]] = '1'; return b.join(''); };
function usePos() { // hand-made or loaded coordinates win when they cover the whole lattice
  if (!lat || !doc.pos) return; const p = lat.int.map((_, i) => doc.pos[keyOf(i)]); if (p.some(q => !q)) return; const x = p.map(q => q[0] / 75), y = p.map(q => q[1] / 55);
  if (F.edgesOf(lat).some(([a, b]) => y[b] <= y[a])) { doc.pos = null; toast('The stored diagram puts some concepts above their superconcepts, so it was redrawn.'); return; } lay = { ...lay, kind: 'manual', x, y }; recheck();
}
// Extremes that stand for nothing: a top without attributes or objects of its own, a bottom without objects or attributes of its own.
const hollow = () => { const s = new Set(); if (!lat) return s; const b = lat.n - 1; if (!F.count(lat.int[0]) && !lat.ownG[0].length) s.add(0); if (b && !lat.supp[b] && !lat.ownM[b].length) s.add(b); if (s.size === lat.n) s.clear(); return s; };
const gone = () => ui.trim ? hollow() : new Set(); // hidden from the drawing only; the lattice, rules and .cex files keep them
const shown = () => { const g = gone(); return lat.supp.map((_, i) => i).filter(i => !g.has(i)); };
function recheck() { // overlaps and crossings of what is actually drawn; edge numbers refer to the full edge list
  const g = gone(), ids = shown(), at = new Map(ids.map((v, k) => [v, k])), all = F.edgesOf(lat), en = all.map((_, k) => k).filter(k => !g.has(all[k][0]) && !g.has(all[k][1])), E = en.map(k => all[k].map(v => at.get(v))), x = ids.map(i => lay.x[i]), y = ids.map(i => lay.y[i]), c = F.collisions(x, y, E);
  lay.collisions = { c: c.c, nodes: c.nodes.map(k => ids[k]), edges: c.edges.map(k => en[k]) }; lay.crossings = E.length > 3000 ? null : F.crossings(x, y, E);
}
const posNow = () => Object.fromEntries(lay.x.map((x, i) => [keyOf(i), [Math.round(x * 750) / 10, Math.round(lay.y[i] * 550) / 10]]));

// ---------- context grid (windowed table)
const CW = coarse ? 40 : 33, RH = coarse ? 40 : 31, AW = 138; let arrowCache = null, win = '';
const concept = () => hov >= 0 ? hov : sel;
function grid() {
  const el = $('grid'), G = doc.objects.length, M = doc.attributes.length, W = el.clientWidth || 600, H = el.clientHeight || 400;
  const long = a => Math.max(4, ...a.slice(0, 2000).map(s => s.length)), NW = Math.min(W * 0.42, Math.max(104, long(doc.objects) * 8.2 + 22)), HH = Math.min(190, Math.max(64, long(doc.attributes) * 7.7 + 24));
  el.style.setProperty('--rh', RH + 'px'); el.style.setProperty('--hh', HH + 'px');
  const r0 = Math.max(0, Math.floor(el.scrollTop / RH) - 8), r1 = Math.min(G, r0 + Math.ceil(H / RH) + 18), c0 = Math.max(0, Math.floor(el.scrollLeft / CW) - 5), c1 = Math.min(M, c0 + Math.ceil(W / CW) + 12);
  win = [r0, r1, c0, c1].join(); let E = new Set(), N = new Set(); const k = concept();
  if (lat && k >= 0) { E = new Set(F.list(lat.ext[k]).map(g => gs[g])); N = new Set(F.list(lat.int[k]).map(m => ms[m])); }
  if (ui.arrows && !arrowCache && G * M < 90000) arrowCache = F.arrows(ctx); const ar = ui.arrows && arrowCache;
  const [a0, a1] = [cur.g, cur.g1].sort((p, q) => p - q), [b0, b1] = [cur.m, cur.m1].sort((p, q) => p - q), many = cur.on && (a0 !== a1 || b0 !== b1);
  const offG = g => doc.maskG && doc.maskG[g] !== '1', offM = m => doc.maskM && doc.maskM[m] !== '1', L = c0 * CW, R = (M - c1) * CW;
  let t = `<table style="width:${NW + M * CW + AW}px"><colgroup><col style="width:${NW}px">${L ? `<col style="width:${L}px">` : ''}${`<col style="width:${CW}px">`.repeat(c1 - c0)}${R ? `<col style="width:${R}px">` : ''}<col style="width:${AW}px"></colgroup><thead><tr><th class="k">${G} × ${M}</th>${L ? '<th class="pad"></th>' : ''}`;
  for (let m = c0; m < c1; m++) t += `<th class="c${N.has(m) ? ' n' : ''}${offM(m) ? ' off' : ''}" data-m="${m}" title="${h(doc.attributes[m])}"><span>${h(doc.attributes[m])}</span></th>`;
  t += `${R ? '<th class="pad"></th>' : ''}<th class="c a"><input id="am" class="add" placeholder="+ attribute" aria-label="New attribute: type a name and press Enter" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"></th></tr></thead><tbody>${r0 ? `<tr style="height:${r0 * RH}px"><td class="pad"></td></tr>` : ''}`;
  for (let g = r0; g < r1; g++) {
    t += `<tr><th class="r${E.has(g) ? ' e' : ''}${offG(g) ? ' off' : ''}" data-g="${g}" title="${h(doc.objects[g])}">${h(doc.objects[g])}</th>${L ? '<td class="pad"></td>' : ''}`; const row = doc.rows[g];
    for (let m = c0; m < c1; m++) { const x = row[m] === '1'; let s = x ? '×' : ''; if (!x && ar) { const d = F.has(ar.down[g], m), u = F.has(ar.up[m], g); s = d && u ? '<i>⤢</i>' : d ? '<i>↙</i>' : u ? '<i>↗</i>' : ''; } t += `<td data-g="${g}" data-m="${m}" class="${E.has(g) ? 'e' : ''}${N.has(m) ? ' n' : ''}${offG(g) || offM(m) ? ' off' : ''}${many && g >= a0 && g <= a1 && m >= b0 && m <= b1 ? ' s' : ''}${cur.on && g === cur.g1 && m === cur.m1 ? ' cur' : ''}">${s}</td>`; }
    t += (R ? '<td class="pad"></td>' : '') + '</tr>';
  }
  t += `${r1 < G ? `<tr style="height:${(G - r1) * RH}px"><td class="pad"></td></tr>` : ''}<tr><th class="r a"><input id="ag" class="add" placeholder="+ object" aria-label="New object: type a name and press Enter" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"></th></tr></tbody></table>`;
  const sx = el.scrollLeft, sy = el.scrollTop, f = document.activeElement, keep = ['ag', 'am'].map(i => $(i)).filter(Boolean).map(q => [q.id, q.value, q === f, q.selectionStart, q.selectionEnd]);
  el.innerHTML = t; el.scrollLeft = sx; el.scrollTop = sy; for (const [i, v, on, a, b] of keep) { $(i).value = v; if (on) { $(i).focus({ preventScroll: true }); $(i).setSelectionRange(a, b); } } // redraws must not eat a half-typed name
}
let gq = 0; const gridSoon = () => { if (!gq) gq = requestAnimationFrame(() => { gq = 0; grid(); }); };
$('grid').addEventListener('scroll', () => { const el = $('grid'), G = doc.objects.length, M = doc.attributes.length; const [r0, r1, c0, c1] = win.split(',').map(Number), a = el.scrollTop / RH, b = el.scrollLeft / CW; if ((a < r0 + 1 && r0) || (a + el.clientHeight / RH > r1 - 1 && r1 < G) || (b < c0 + 1 && c0) || (b + el.clientWidth / CW > c1 - 1 && c1 < M)) gridSoon(); });
const setCells = (cells, v) => { const rows = doc.rows.map(r => null); const get = g => rows[g] || (rows[g] = doc.rows[g].split('')); for (const [g, m] of cells) { const r = get(g); r[m] = v === 'inv' ? (r[m] === '1' ? '0' : '1') : v; } const nr = rows.map((r, g) => r ? r.join('') : doc.rows[g]); if (nr.some((r, g) => r !== doc.rows[g])) commit({ ...doc, rows: nr }); else gridSoon(); };
const block = () => { const G = doc.objects.length, M = doc.attributes.length, many = cur.on && (cur.g !== cur.g1 || cur.m !== cur.m1), c = []; const [a, b] = many ? [cur.g, cur.g1].sort((p, q) => p - q) : [0, G - 1], [d, e] = many ? [cur.m, cur.m1].sort((p, q) => p - q) : [0, M - 1]; for (let g = a; g <= b; g++) for (let m = d; m <= e; m++) c.push([g, m]); return c; };
let paint = null;
$('grid').addEventListener('pointerdown', e => {
  const c = e.target.closest('td[data-m]'); if (!c || e.button) return; const g = +c.dataset.g, m = +c.dataset.m;
  if (e.shiftKey) { e.preventDefault(); $('grid').focus({ preventScroll: true }); cur.on = true; cur.g1 = g; cur.m1 = m; paint = { sel: true }; return grid(); }
  if (e.pointerType !== 'mouse') return; e.preventDefault(); $('grid').focus({ preventScroll: true }); Object.assign(cur, { g, m, g1: g, m1: m, on: true }); paint = { v: doc.rows[g][m] === '1' ? '0' : '1', cells: [[g, m]] }; c.innerHTML = paint.v === '1' ? '×' : '';
});
$('grid').addEventListener('pointerover', e => { if (!paint) return; const c = e.target.closest('td[data-m]'); if (!c) return; const g = +c.dataset.g, m = +c.dataset.m; if (paint.sel) { cur.g1 = g; cur.m1 = m; return gridSoon(); } paint.cells.push([g, m]); c.innerHTML = paint.v === '1' ? '×' : ''; });
addEventListener('pointerup', () => { if (!paint) return; const p = paint; paint = null; if (p.cells) { const [g, m] = p.cells[p.cells.length - 1]; Object.assign(cur, { g, m, g1: g, m1: m }); setCells(p.cells, p.v); } });
let lastTouch = false; $('grid').addEventListener('pointerup', e => lastTouch = e.pointerType !== 'mouse');
$('grid').addEventListener('click', e => {
  const th = e.target.closest('th[data-g],th[data-m]'); if (th) return headMenu(th);
  const c = e.target.closest('td[data-m]'); if (c && lastTouch && !e.shiftKey) { const g = +c.dataset.g, m = +c.dataset.m; Object.assign(cur, { g, m, g1: g, m1: m, on: true }); setCells([[g, m]], 'inv'); }
});
const see = () => { const el = $('grid'), t = cur.g1 * RH, l = cur.m1 * CW, hh = parseFloat(el.style.getPropertyValue('--hh')), nw = el.querySelector('th.k').offsetWidth; if (t < el.scrollTop) el.scrollTop = t; else if (t + RH + hh > el.scrollTop + el.clientHeight) el.scrollTop = t + RH + hh - el.clientHeight; if (l < el.scrollLeft) el.scrollLeft = l; else if (l + CW + nw > el.scrollLeft + el.clientWidth) el.scrollLeft = l + CW + nw - el.clientWidth; };
$('grid').addEventListener('keydown', e => {
  if (e.target !== $('grid') || e.ctrlKey || e.metaKey) return; const G = doc.objects.length, M = doc.attributes.length, d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]; if (!G || !M) return;
  const at = (g, m, ext) => { cur.on = true; cur.g1 = Math.max(0, Math.min(G - 1, g)); cur.m1 = Math.max(0, Math.min(M - 1, m)); if (!ext) { cur.g = cur.g1; cur.m = cur.m1; } see(); };
  const next = () => cur.m1 + 1 < M ? at(cur.g1, cur.m1 + 1) : at(cur.g1 + 1 < G ? cur.g1 + 1 : 0, 0); // ConExp's fast entry
  if (d) at(cur.g1 + d[0], cur.m1 + d[1], e.shiftKey); else if (e.key === 'Escape') { cur.on = false; sel = -1; draw(); detail(); } else if (/^[x.]$/i.test(e.key)) { const c = [[cur.g1, cur.m1]]; const v = e.key === '.' ? '0' : '1'; next(); setCells(c, v); } else if (e.key === ' ') setCells([[cur.g1, cur.m1]], 'inv'); else if (e.key === 'Delete' || e.key === 'Backspace') setCells(cur.g !== cur.g1 || cur.m !== cur.m1 ? block() : [[cur.g1, cur.m1]], '0'); else return;
  e.preventDefault(); gridSoon();
});
$('fill').onclick = () => setCells(block(), '1'); $('clear').onclick = () => setCells(block(), '0'); $('invert').onclick = () => setCells(block(), 'inv');
$('arrows').onclick = () => { ui.arrows = !ui.arrows; $('arrows').classList.toggle('on', ui.arrows); if (ui.arrows && doc.objects.length * doc.attributes.length >= 90000) toast('Arrows are skipped above 90,000 cells.'); grid(); persist(); };
const fresh = (list, stem) => { let i = list.length + 1; while (list.includes(stem + ' ' + i)) i++; return stem + ' ' + i; };
function addNames(side, list) { // several names at once are fine: “;”, tabs and line breaks separate them
  const k = side === 'g' ? 'objects' : 'attributes', add = [...new Set(list.map(v => v.trim()).filter(Boolean))].filter(v => !doc[k].includes(v)), n = add.length; if (!n) { if (list.some(v => v.trim())) toast('That name is already taken.'); return; }
  commit(side === 'g' ? { ...doc, objects: [...doc.objects, ...add], rows: [...doc.rows, ...add.map(() => bitsOf(doc.attributes.length))], maskG: doc.maskG && doc.maskG + '1'.repeat(n) } : { ...doc, attributes: [...doc.attributes, ...add], rows: doc.rows.map(r => r + bitsOf(n)), maskM: doc.maskM && doc.maskM + '1'.repeat(n), pos: null });
  $('grid')[side === 'g' ? 'scrollTop' : 'scrollLeft'] = 1e7;
}
const addKey = e => e.target.id === 'ag' ? 'g' : e.target.id === 'am' ? 'm' : null;
$('grid').addEventListener('keydown', e => { // Enter adds and stays; Enter on an empty box moves on: attributes, objects, cells
  const side = addKey(e); if (!side || e.isComposing) return; if (e.key === 'Escape') { e.target.value = ''; return $('grid').focus(); } if (e.key !== 'Enter') return; e.preventDefault();
  const v = e.target.value; if (v.trim()) { e.target.value = ''; return addNames(side, v.split(';')); }
  if (side === 'm') { $('grid').scrollTop = 1e7; $('grid').scrollLeft = 0; $('ag').focus({ preventScroll: true }); } else if (doc.objects.length && doc.attributes.length) { Object.assign(cur, { g: 0, m: 0, g1: 0, m1: 0, on: true }); $('grid').scrollTop = $('grid').scrollLeft = 0; $('grid').focus({ preventScroll: true }); grid(); }
});
$('grid').addEventListener('paste', e => { const side = addKey(e), t = e.clipboardData.getData('text'); if (side && /[\t\n]/.test(t.trim())) { e.preventDefault(); addNames(side, t.split(/[\t\r\n]+/)); } });
const BLANK = { name: '', objects: [], attributes: [], rows: [], pos: null, maskG: null, maskM: null };
$('new').onclick = () => { ui.tab = 'ctx'; panes(); if (doc.objects.length || doc.attributes.length) load(clone(BLANK), 0, 'New context. Undo brings the previous one back.'); $('am').value = $('ag').value = ''; $('am').focus({ preventScroll: true }); };
const pick = (d, G, M) => ({ ...d, objects: G.map(g => d.objects[g]), attributes: M.map(m => d.attributes[m]), rows: G.map(g => M.map(m => d.rows[g][m]).join('')), maskG: d.maskG && G.map(g => d.maskG[g]).join(''), maskM: d.maskM && M.map(m => d.maskM[m]).join(''), pos: M.length === d.attributes.length && M.every((m, i) => m === i) ? d.pos : null });
const seqn = n => Array.from({ length: n }, (_, i) => i);
function headMenu(th) {
  const isG = th.dataset.g !== undefined, i = +(isG ? th.dataset.g : th.dataset.m), list = isG ? doc.objects : doc.attributes, G = seqn(doc.objects.length), M = seqn(doc.attributes.length), line = isG ? M.map(m => [i, m]) : G.map(g => [g, i]);
  const mv = d => { const a = seqn(list.length), j = i + d; if (j < 0 || j >= a.length) return;[a[i], a[j]] = [a[j], a[i]]; commit(isG ? pick(doc, a, M) : pick(doc, G, a)); };
  menu(th, [['Fill', () => setCells(line, '1')], ['Clear', () => setCells(line, '0')], ['Invert', () => setCells(line, 'inv')], 0, [isG ? 'Move up' : 'Move left', () => mv(-1)], [isG ? 'Move down' : 'Move right', () => mv(1)], ['Select its concept', () => { selectConcept(isG ? k => gs[k] === i : null, isG ? null : m => ms[m] === i); }], 0, ['Remove', () => commit(isG ? pick(doc, G.filter(g => g !== i), M) : pick(doc, G, M.filter(m => m !== i)))]],
    list[i], v => { v = v.trim(); if (!v || v === list[i]) return; if (list.includes(v)) return toast(`“${v}” is already taken.`); const l = list.slice(); l[i] = v; commit({ ...doc, [isG ? 'objects' : 'attributes']: l }); });
}
function selectConcept(fg, fm) { if (!lat) return; const i = fg ? lat.ownG.findIndex(o => o.some(fg)) : lat.ownM.findIndex(o => o.some(fm)); if (i < 0) return toast('Not part of the current diagram.'); sel = i; draw(); detail(); grid(); }
function menu(at, items, val, onval) {
  const m = $('menu'); m.innerHTML = (val !== undefined ? `<input id="mval" aria-label="Name" value="${h(val)}">` : '') + items.map((it, i) => it ? `<button role="menuitem" data-i="${i}">${h(it[0])}</button>` : '<hr>').join(''); m.hidden = false;
  const r = at.getBoundingClientRect(), b = m.getBoundingClientRect(); m.style.left = Math.max(6, Math.min(innerWidth - b.width - 6, r.left)) + 'px'; m.style.top = Math.max(6, Math.min(innerHeight - b.height - 6, r.bottom + 2)) + 'px';
  let once = false; const save = () => { if (once || val === undefined) return; once = true; const v = $('mval').value; m.hidden = true; onval(v); };
  m.onclick = e => { const k = e.target.closest('[data-i]'); if (k) { once = true; m.hidden = true; items[k.dataset.i][1](); } }; m.close = save;
  if (val !== undefined) { $('mval').onkeydown = e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { once = true; m.hidden = true; } }; if (!coarse) { $('mval').focus(); $('mval').select(); } } else m.close = null;
}
addEventListener('pointerdown', e => { const m = $('menu'); if (!m.hidden && !m.contains(e.target)) { m.close?.(); m.hidden = true; } }, true);
$('xform').onclick = e => {
  const G = seqn(doc.objects.length), M = seqn(doc.attributes.length);
  const clar = (d, side) => { const c = F.fromBits(d.objects.length, d.attributes.length, d.rows), m = side === 'g' ? F.groups(c.rows) : F.groups(c.cols), k = side === 'g' ? 'objects' : 'attributes', r = side === 'g' ? pick(d, m.map(x => x[0]), seqn(c.M)) : pick(d, seqn(c.G), m.map(x => x[0])); r[k] = F.uniq(m.map(x => x.map(i => d[k][i]).join(' = '))); return r; };
  const redu = (d, sides) => { for (const s of sides) d = clar(d, s); const c = F.fromBits(d.objects.length, d.attributes.length, d.rows), rg = sides.includes('g') ? F.reducible(c.rows, c.M) : [], rm = sides.includes('m') ? F.reducible(c.cols, c.G) : []; return pick(d, seqn(c.G).filter(g => !rg[g]), seqn(c.M).filter(m => !rm[m])); };
  const go = (f, what) => () => { const a = doc.objects.length, b = doc.attributes.length, d = f(clone({ ...doc, maskG: null, maskM: null })); commit(d); toast(`${what}: ${a} × ${b} → ${d.objects.length} × ${d.attributes.length}`); };
  menu(e.currentTarget, [...(imp && doc.src === imp.token ? [['Change the import…', () => importer(imp.raw, imp.name, imp)], 0] : []), ['Transpose', go(d => ({ ...d, objects: d.attributes, attributes: d.objects, rows: M.map(m => G.map(g => d.rows[g][m]).join('')), pos: null }), 'Transposed')], ['Complement', go(d => ({ ...d, rows: d.rows.map(r => r.replace(/./g, c => c === '1' ? '0' : '1')), pos: null }), 'Complemented')], 0,
  ['Clarify objects', go(d => clar(d, 'g'), 'Clarified')], ['Clarify attributes', go(d => clar(d, 'm'), 'Clarified')], 0, ['Reduce objects', go(d => redu(d, ['g']), 'Reduced')], ['Reduce attributes', go(d => redu(d, ['m']), 'Reduced')], ['Reduce context', go(d => redu(d, ['g', 'm']), 'Reduced')]]);
};

// ---------- line diagram
const V = { sx: 80, sy: 70, z: 1, tx: 0, ty: 0 }; const SCR = { ink: 'var(--ink)', bg: 'var(--bg)', blue: 'var(--blue)', red: 'var(--red)', mute: 'var(--mute)', lab: 'var(--lab)', line: 'var(--line)' }, PAPER = { ink: '#14161a', bg: '#ffffff', blue: '#1d49d8', red: '#cc1f2d', mute: '#5b616b', lab: '#e3e5e9', line: '#d9dce1' };
const meas = document.createElement('canvas').getContext('2d'), tw = s => { meas.font = ui.font + 'px ' + getComputedStyle(document.body).fontFamily; return meas.measureText(s).width; };
function fit(redraw = true) {
  if (!lat) return; const W = $('stage').clientWidth || 600, H = $('stage').clientHeight || 400, ids = shown(), xs = ids.map(i => lay.x[i]), ys = ids.map(i => lay.y[i]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), dx = x1 - x0 || 1, dy = y1 - y0 || 1, px = Math.min(70, W * 0.13), py = 40;
  V.sx = Math.min(150, (W - 2 * px) / dx); V.sy = Math.min(120, (H - 2 * py) / dy); V.sx = Math.min(V.sx, V.sy * 2.6); V.sy = Math.min(V.sy, V.sx * 5); V.z = 1; V.tx = W / 2 - (x0 + x1) / 2 * V.sx; V.ty = H / 2 - (y0 + y1) / 2 * V.sy; if (redraw) draw();
}
let anim = 0; function tween(old) { cancelAnimationFrame(anim); if (calm || !old || lat.n > 400) return draw(); const X = lay.x, Y = lay.y, from = X.map((x, i) => old.get(keyOf(i)) || [x, Y[i]]), t0 = performance.now(), me = lay; const f = t => { if (lay !== me) return; const p = Math.min(1, Math.max(0, t - t0) / 320), e = 1 - (1 - p) ** 3; if (p < 1) { draw({ x: X.map((x, i) => from[i][0] + (x - from[i][0]) * e), y: Y.map((y, i) => from[i][1] + (y - from[i][1]) * e) }); anim = requestAnimationFrame(f); } else draw(); }; anim = requestAnimationFrame(f); }
const cone = (i, dir) => { const s = new Set([i]), q = [i]; while (q.length) for (const j of lat[dir][q.pop()]) if (!s.has(j)) { s.add(j); q.push(j); } return s; };
const lit = () => { const k = concept(); if (k < 0 || ui.hl === 'none') return null; const s = new Set([k]), a = x => x.forEach(i => s.add(i)); if (ui.hl === 'both' || ui.hl === 'filter') a(cone(k, 'up')); if (ui.hl === 'both' || ui.hl === 'ideal') a(cone(k, 'down')); if (ui.hl === 'near') { a(lat.up[k]); a(lat.down[k]); } return s; };
let room = 99; // half the tightest gap between neighbours on a level, in pixels
const rad = i => { const m = ui.rmax, s = v => 3 + (m - 3) * Math.sqrt(Math.max(0, v)); return ui.radius === 'fixed' ? Math.min(m, room) : ui.radius === 'own' ? s(lat.ownG[i].length / Math.max(1, ...lat.ownG.map(o => o.length))) : ui.radius === 'ext' ? s(lat.supp[i] / Math.max(1, lat.G)) : s(lat.stab ? lat.stab[i] : 0); };
const oname = g => lat.gn[g], aname = m => lat.mn[m], // names as they were when this lattice was built
   cut = (s, n = 26) => s.length > n ? s.slice(0, n - 1) + '…' : s;
let hidden = 0;
function svgBody(P, pos, W, H) {
  const off0 = gone();
  const X = pos.x.map(x => x * V.sx * V.z + V.tx), Y = pos.y.map(y => y * V.sy * V.z + V.ty); { const q = shown().sort((a, b) => Y[a] - Y[b] || X[a] - X[b]), g = []; for (let i = 1; i < q.length; i++) if (Math.abs(Y[q[i]] - Y[q[i - 1]]) < 6) g.push(Math.abs(X[q[i]] - X[q[i - 1]])); g.sort((a, b) => a - b); room = g.length ? Math.max(3.2, g[g.length * .1 | 0] * .46) : 99; } const on = P === SCR ? lit() : null, r = X.map((_, i) => rad(i)), col = ui.coll && lay.collisions, rn = new Set(col ? col.nodes : []), re = new Set(col ? col.edges : []); let s = '<g stroke-linecap="round">';
  F.edgesOf(lat).forEach(([a, b], k) => { if (ui.edge === 'none' || off0.has(a) || off0.has(b)) return; const w = ui.edge === 'count' ? 1 + 5 * lat.supp[b] / Math.max(1, lat.G) : ui.edge === 'conf' ? 0.8 + 5 * lat.supp[b] / Math.max(1, lat.supp[a]) : 1.2, h1 = on && on.has(a) && on.has(b); s += `<line x1="${X[a].toFixed(1)}" y1="${Y[a].toFixed(1)}" x2="${X[b].toFixed(1)}" y2="${Y[b].toFixed(1)}" stroke="${re.has(k) ? P.red : h1 ? P.blue : P.ink}" stroke-width="${(h1 ? w + 0.8 : w).toFixed(1)}" opacity="${on && !h1 ? .16 : ui.edge === 'one' && !h1 ? .62 : .9}"/>`; });
  s += '</g>'; const k0 = concept();
  X.forEach((x, i) => { if (off0.has(i)) return; const y = Y[i], q = r[i], o = on && !on.has(i) ? ' opacity=".28"' : ''; s += `<g class="nd" data-i="${i}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"${o}>${P === SCR ? `<circle r="${Math.max(q, coarse ? 17 : 11)}" fill="transparent"/>` : ''}<circle r="${q.toFixed(1)}" fill="${P.bg}"/>${lat.ownM[i].length ? `<path d="M${-q} 0a${q} ${q} 0 0 1 ${2 * q} 0z" fill="${P.blue}"/>` : ''}${lat.ownG[i].length ? `<path d="M${-q} 0a${q} ${q} 0 0 0 ${2 * q} 0z" fill="${P.ink}"/>` : ''}<circle r="${q.toFixed(1)}" fill="none" stroke="${rn.has(i) ? P.red : i === k0 && P === SCR ? P.blue : P.ink}" stroke-width="${i === k0 && P === SCR ? 3 : 1.4}"/></g>`; });
  // labels: attributes above in grey, objects below in white; first free slot wins, none free means hidden
  const fs = ui.font, lh = fs * 1.22, boxes = []; hidden = 0; X.forEach((x, i) => off0.has(i) || boxes.push([x - r[i], Y[i] - r[i], x + r[i], Y[i] + r[i], i]));
  const items = []; const order = shown().sort((a, b) => (b === k0) - (a === k0) || (on ? on.has(b) - on.has(a) : 0) || Y[a] - Y[b]);
  const wrapN = (names, f) => { const a = names.slice(0, 4).map(n => cut(f(n))); if (names.length > 4) a[3] = `+${names.length - 3} more`; return a; };
  for (const i of order) { if (ui.attLab && lat.ownM[i].length) items.push([i, 'a', wrapN(lat.ownM[i], aname)]);
    const nO = lat.supp[i]; if (ui.objLab === 'names' && lat.ownG[i].length) items.push([i, 'o', wrapN(lat.ownG[i], oname)]); else if (ui.objLab === 'own' && lat.ownG[i].length) items.push([i, 'o', [`${lat.ownG[i].length}`]]); else if (ui.objLab === 'count') items.push([i, 'o', [`${nO} (${lat.G ? Math.round(100 * nO / lat.G) : 0}%)`]]); else if (ui.objLab === 'stab' && lat.stab) items.push([i, 'o', [lat.stab[i].toFixed(2)]]); }
  for (const [i, t, ln] of items) {
    const w = Math.max(...ln.map(tw)) + 9, hh = ln.length * lh + 4, d = r[i] + 4, x = X[i], y = Y[i], up = t === 'a', off = labOff[t + keyOf(i)]; if (P === SCR && (x < -w || x > W + w || y < -60 || y > H + 60)) continue;
    const yy = up ? y - d - hh : y + d, slots = [[x - w / 2, yy], [x - w + r[i], yy], [x - r[i], yy], [x + r[i] + 5, y + (up ? -hh : 0)], [x - r[i] - 5 - w, y + (up ? -hh : 0)], [x - w - 4, yy + (up ? -lh : lh), 1], [x + 4, yy + (up ? -lh : lh), 1], [x - w / 2, yy + (up ? -hh - 5 : hh + 5), 1], [x - w - 4, yy + (up ? -hh - 14 : hh + 14), 1], [x + 4, yy + (up ? -hh - 14 : hh + 14), 1]];
    const free = ([a, b]) => !boxes.some(q => q[0] < a + w && q[2] > a && q[1] < b + hh && q[3] > b); let p = off ? [x - w / 2 + off[0], yy + off[1]] : slots.find(free); if (!p) { if (i === k0 && P === SCR) p = slots[0]; else { hidden++; continue; } } boxes.push([p[0], p[1], p[0] + w, p[1] + hh]);
    const far = off ? Math.hypot(...off) > 14 : p[2]; s += `<g class="lb" data-i="${i}" data-l="${t}"${on && !on.has(i) ? ' opacity=".28"' : ''}>${far ? `<line x1="${x}" y1="${y}" x2="${p[0] + w / 2}" y2="${p[1] + hh / 2}" stroke="${P.mute}" stroke-dasharray="2 3"/>` : ''}<rect x="${p[0].toFixed(1)}" y="${p[1].toFixed(1)}" width="${w.toFixed(1)}" height="${hh.toFixed(1)}" rx="2" fill="${up ? P.lab : P.bg}" stroke="${up ? 'none' : P.line}"/>${ln.map((q, k) => `<text x="${(p[0] + 4.5).toFixed(1)}" y="${(p[1] + 1 + lh * (k + .8)).toFixed(1)}" fill="${P.ink}">${h(q)}</text>`).join('')}</g>`;
  }
  return s;
}
function draw(pos) { if (!lat || !lay) return; const st = $('stage'), W = st.clientWidth, H = st.clientHeight; $('dia').setAttribute('font-size', ui.font); $('dia').innerHTML = svgBody(SCR, pos?.x ? pos : lay, W, H); $('hid').textContent = hidden && !pos?.x ? `${hidden} label${hidden > 1 ? 's' : ''} hidden, zoom in to see ${hidden > 1 ? 'them' : 'it'}` : pos?.x ? '' : ''; }
let dq = 0; const drawSoon = () => { if (!dq) dq = requestAnimationFrame(() => { dq = 0; draw(); }); };
const zoom = (f, x = $('stage').clientWidth / 2, y = $('stage').clientHeight / 2) => { const z = Math.max(.15, Math.min(14, V.z * f)); f = z / V.z; V.tx = x - (x - V.tx) * f; V.ty = y - (y - V.ty) * f; V.z = z; drawSoon(); };
$('zi').onclick = () => zoom(1.35); $('zo').onclick = () => zoom(1 / 1.35); $('fit').onclick = () => fit();
const dia = $('dia'), ptr = new Map(); let drag = null;
dia.addEventListener('wheel', e => { e.preventDefault(); const b = dia.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), e.clientX - b.left, e.clientY - b.top); }, { passive: false });
dia.addEventListener('pointerdown', e => {
  if (!lat) return; dia.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 2) { drag = null; return; }
  const lb = e.target.closest('.lb'), nd = e.target.closest('.nd'), i = +(lb || nd)?.dataset.i; drag = { x: e.clientX, y: e.clientY, i: lb || nd ? i : -1, moved: false, tx: V.tx, ty: V.ty };
  if (lb) { drag.lab = lb.dataset.l + keyOf(i); drag.o = labOff[drag.lab] || [0, 0]; }
  else if (nd) { const g = gone(), S = drag.S = ui.move === 'node' ? new Set([i]) : cone(i, ui.move === 'ideal' ? 'down' : 'up'); drag.px = lay.x.slice(); drag.py = lay.y.slice(); let lo = -Infinity, hi = Infinity; for (const s of S) { for (const u of lat.up[s]) if (!S.has(u) && !g.has(u)) lo = Math.max(lo, lay.y[u] + .15 - lay.y[s]); for (const d of lat.down[s]) if (!S.has(d) && !g.has(d)) hi = Math.min(hi, lay.y[d] - .15 - lay.y[s]); } drag.lo = Math.min(0, lo); drag.hi = Math.max(0, hi); }
});
dia.addEventListener('pointermove', e => {
  if (!lat) return; const was = ptr.get(e.pointerId);
  if (!was) { if (e.pointerType === 'mouse') { const n = e.target.closest('.nd,.lb'), i = n ? +n.dataset.i : -1; if (i !== hov) { hov = i; drawSoon(); gridSoon(); detail(); } } return; }
  if (ptr.size === 2) { const o = [...ptr.keys()].find(k => k !== e.pointerId), q = ptr.get(o), b = dia.getBoundingClientRect(), d0 = Math.hypot(was[0] - q[0], was[1] - q[1]), d1 = Math.hypot(e.clientX - q[0], e.clientY - q[1]); ptr.set(e.pointerId, [e.clientX, e.clientY]); V.tx += (e.clientX - was[0]) / 2; V.ty += (e.clientY - was[1]) / 2; if (d0 > 8) zoom(d1 / d0, (e.clientX + q[0]) / 2 - b.left, (e.clientY + q[1]) / 2 - b.top); return; }
  ptr.set(e.pointerId, [e.clientX, e.clientY]); if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 3 : 9)) return; drag.moved = true;
  if (drag.lab) labOff[drag.lab] = [drag.o[0] + dx, drag.o[1] + dy];
  else if (drag.S) { let ux = dx / (V.sx * V.z), uy = dy / (V.sy * V.z); if (ui.snap) { const i = drag.i; ux = Math.round((drag.px[i] + ux) * 4) / 4 - drag.px[i]; uy = Math.round((drag.py[i] + uy) * 4) / 4 - drag.py[i]; } uy = Math.max(drag.lo, Math.min(drag.hi, uy)); lay = { ...lay, x: drag.px.map((v, i) => drag.S.has(i) ? v + ux : v), y: drag.py.map((v, i) => drag.S.has(i) ? v + uy : v) }; for (const k of gone()) lay.y[k] = k ? Math.max(lay.y[k], ...lat.up[k].map(u => lay.y[u] + .5)) : Math.min(lay.y[k], ...lat.down[k].map(d => lay.y[d] - .5)); }
  else { V.tx = drag.tx + dx; V.ty = drag.ty + dy; } drawSoon();
});
const release = e => { if (!ptr.delete(e.pointerId)) return; const d = drag; drag = null; if (!d || !lat) return; if (!d.moved) { if (e.type === 'pointerup') { sel = d.i === sel ? -1 : d.i; hov = -1; draw(); detail(); grid(); } } else if (d.S) { lay.kind = 'manual'; recheck(); commit({ ...doc, pos: posNow() }, { posOnly: true }); } };
dia.addEventListener('pointerup', release); dia.addEventListener('pointercancel', release); dia.addEventListener('pointerleave', () => { if (hov >= 0) { hov = -1; drawSoon(); gridSoon(); detail(); } });
dia.addEventListener('dblclick', e => { if (!e.target.closest('.nd,.lb')) fit(); });
function detail() {
  const k = concept(); if (!lat || k < 0) { $('det').innerHTML = `<p class="w">${lat ? (coarse ? 'Tap' : 'Hover or click') + ' a node to read its concept. Drag a node to move it, or the ground to pan.' : 'No diagram.'}</p>`; return; }
  const E = F.list(lat.ext[k]).map(oname), I = F.list(lat.int[k]).map(aname); $('det').innerHTML = `<div><h3 class="o">Extent, ${E.length}</h3><p>${setx(E, 60)}</p></div><div><h3>Intent, ${I.length}</h3><p>${setx(I, 60)}</p></div><p class="w">support ${lat.G ? (100 * lat.supp[k] / lat.G).toFixed(0) : 0}%${lat.stab ? ` · stability ${lat.stab[k].toFixed(3)}` : ''} · ${lat.up[k].length} above · ${lat.down[k].length} below${gone().has(k) ? ' · hidden in the diagram' : ''}</p>`;
}
function message(t, btns = []) { const m = $('msg'); m.hidden = !t; if (!t) return; m.innerHTML = `<p>${h(t)}</p><div class="wrap">${btns.map((b, i) => `<button${i ? '' : ' class="go"'} data-i="${i}">${h(b[0])}</button>`).join('')}</div>`; m.onclick = e => { const b = e.target.closest('[data-i]'); if (b) btns[b.dataset.i][1](); }; }
$('kind').onchange = e => { ui.kind = e.target.value; ui.seed = 1; relayout(); }; $('shuffle').onclick = () => { ui.seed++; relayout(); };

// ---------- diagram options and sub-context
const OPT = [['objLab', 'Objects', { names: 'Names', own: 'Own count', count: 'Extent count', stab: 'Stability', none: 'Hidden' }], ['radius', 'Node size', { fixed: 'Fixed', own: 'Own objects', ext: 'Extent', stab: 'Stability' }], ['edge', 'Edge width', { one: 'Hairline', count: 'Object count', conf: 'Confidence', none: 'No edges' }], ['hl', 'Highlight', { both: 'Filter and ideal', filter: 'Filter', ideal: 'Ideal', near: 'Neighbours', self: 'Concept only', none: 'Nothing' }], ['move', 'Dragging', { ideal: 'Moves the ideal', filter: 'Moves the filter', node: 'Moves one node' }]];
function options(soft) {
  const o = $('opt'); if (soft && o.hidden) return; const top = o.scrollTop, rg = (id, lab, v, a, b, st) => `<label class="f"><span>${lab}</span><input type="range" id="o-${id}" data-k="${id}" min="${a}" max="${b}" step="${st}" value="${v}"></label>`;
  const chk = (side, names, mask) => `<h3>${side === 'G' ? 'Objects' : 'Attributes'} in the diagram</h3><div class="row"><b></b><button data-all="${side}">All</button><button data-non="${side}">None</button></div>` + names.slice(0, 400).map((n, i) => `<label class="ck"><input type="checkbox" id="k${side}${i}" data-side="${side}" data-i="${i}"${!mask || mask[i] === '1' ? ' checked' : ''}><span>${h(n)}</span></label>`).join('') + (names.length > 400 ? `<p>Only the first 400 are listed.</p>` : '');
  o.innerHTML = '<h3>Drawing</h3>' + OPT.map(([k, l, v]) => `<label class="f"><span>${l}</span><select id="o-${k}" data-k="${k}">${Object.entries(v).map(([a, b]) => `<option value="${a}"${ui[k] === a ? ' selected' : ''}>${b}</option>`).join('')}</select></label>`).join('') + `<label class="ck"><input type="checkbox" id="o-attLab" data-k="attLab"${ui.attLab ? ' checked' : ''}>Attribute names</label><label class="ck"><input type="checkbox" id="o-coll" data-k="coll"${ui.coll ? ' checked' : ''}>Mark overlaps in red</label><label class="ck"><input type="checkbox" id="o-snap" data-k="snap"${ui.snap ? ' checked' : ''}>Snap to grid</label><label class="ck"><input type="checkbox" id="o-trim" data-k="trim"${ui.trim ? ' checked' : ''}><span>Hide empty top and bottom${lat && !hollow().size ? ' (neither is empty here)' : ''}</span></label>` + rg('rmax', 'Radius', ui.rmax, 4, 22, 1) + rg('font', 'Label size', ui.font, 9, 22, 1)
    + (lay?.X ? rg('angle', 'Rotation', ui.angle ?? 0, 0, 180, 1) : '') + (['freese', 'force'].includes(ui.kind) ? rg('attract', 'Attraction', ui.attract, .2, 3, .1) + rg('repulse', 'Repulsion', ui.repulse, .2, 3, .1) : '')
    + `<h3>Iceberg</h3><label class="f"><span id="o-ms">${ui.minsup ? 'At least ' + ui.minsup : 'All concepts'}</span><input type="range" id="o-minsup" data-k="minsup" min="0" max="${gs.length}" value="${ui.minsup}"></label>` + chk('M', doc.attributes, doc.maskM) + chk('G', doc.objects, doc.maskG); o.scrollTop = top;
}
$('optb').onclick = () => { const o = $('opt'); o.hidden = !o.hidden; $('optb').classList.toggle('on', !o.hidden); $('optb').setAttribute('aria-expanded', !o.hidden); if (!o.hidden) options(); };
$('opt').addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; ui[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value; if (k === 'minsup') { $('o-ms').textContent = ui.minsup ? 'At least ' + ui.minsup : 'All concepts'; return; } if (k === 'angle' && lay.X) { const t = ui.angle * Math.PI / 180; lay = { ...lay, x: lay.X.map((v, i) => v * Math.cos(t) + lay.Z[i] * Math.sin(t)) }; recheck(); status(); } if (k === 'trim' && lat) { recheck(); fit(false); status(); detail(); } if (!['attract', 'repulse'].includes(k)) draw(); persist(); });
const maskSet = (side, f) => { const n = (side === 'G' ? doc.objects : doc.attributes).length, k = 'mask' + side, m = seqn(n).map(i => f(i, doc[k] ? doc[k][i] === '1' : true) ? '1' : '0').join(''); commit({ ...doc, [k]: m.includes('0') ? m : null }); };
$('opt').addEventListener('change', e => { const d = e.target.dataset; if (d.side) maskSet(d.side, (i, v) => i === +d.i ? e.target.checked : v); else if (d.k === 'minsup') rebuild(true); else if (['attract', 'repulse'].includes(d.k)) relayout(); });
$('opt').addEventListener('click', e => { const d = e.target.dataset; if (d.all) maskSet(d.all, () => true); if (d.non) maskSet(d.non, () => false); });

// ---------- implications and rules
const names = b => F.list(b).map(m => doc.attributes[ms[m]]); let filterI = '', filterR = '';
const visible = (R, f) => { const q = f.trim().toLowerCase(); return R.map((r, i) => [r, i]).filter(([r]) => !q || names(r.p).concat(names(r.c)).some(n => n.toLowerCase().includes(q))); };
const ruleHtml = ([r, i], k) => `<button class="rule ${r.exact === undefined && r.conf !== undefined ? 'green' : (r.psupp ?? r.supp) ? 'blue' : 'red'}${ruleSel === i ? ' on' : ''}" data-r="${i}"><span class="q">${k + 1}</span><span class="t">${setx(names(r.p))} ⟹ ${setx(names(r.c))}</span><span class="m">${r.conf === undefined ? `${r.supp} object${r.supp === 1 ? '' : 's'}` : `${r.psupp} → ${r.supp} objects · confidence ${(100 * r.conf).toFixed(r.conf === 1 ? 0 : 1)}%${r.lift ? ` · lift ${r.lift.toFixed(2)}` : ''}`}</span></button>`;
const CAP = 600;
function showImp() {
  const el = $('imp'); if (!base) { el.innerHTML = '<p class="note">Computing the stem base… <button id="stopb">Stop</button></p>'; $('stopb').onclick = () => { pool.base.w?.terminate(); pool.base = null; el.innerHTML = '<p class="note">Stopped.</p>'; }; job('base', 'base', arg(), r => { base = r; if (ui.tab === 'imp') showImp(); status(); }); return; }
  const V = visible(base, filterI); el.innerHTML = `<div class="tools"><input id="fi" placeholder="Filter by attribute" value="${h(filterI)}" style="flex:1;max-width:260px"><span class="sp"></span><button id="ci">Copy</button></div><p class="note">${base.length ? `Duquenne–Guigues base, ${base.length} implication${base.length > 1 ? 's' : ''}. Blue ones have objects behind them; red ones hold vacuously.` : 'No non-trivial implications: the attributes are independent in this context.'}</p><div class="list" id="li">${V.slice(0, CAP).map(ruleHtml).join('')}${V.length > CAP ? `<p class="note">${V.length - CAP} more. Filter, or copy the full list.</p>` : ''}</div>`;
  $('fi').oninput = e => { filterI = e.target.value; const W = visible(base, filterI); $('li').innerHTML = W.slice(0, CAP).map(ruleHtml).join(''); }; $('ci').onclick = () => copy(textRules(base)); $('li').onclick = e => pickRule(e, base);
}
const textRules = R => R.map((r, i) => `${i + 1}\t${r.psupp ?? r.supp}\t${names(r.p).join(', ') || '∅'} ==> ${names(r.c).join(', ')}${r.conf !== undefined ? `\t${r.supp}\t${r.conf.toFixed(3)}` : ''}`).join('\n');
function pickRule(e, R) { const b = e.target.closest('[data-r]'); if (!b) return; ruleSel = +b.dataset.r; b.parentElement.querySelectorAll('.on').forEach(x => x.classList.remove('on')); b.classList.add('on'); if (!lat) return; const c = F.closure(sctx, R[ruleSel].p); sel = lat.int.findIndex(x => F.eq(x, c)); hov = -1; draw(); detail(); grid(); if (sel < 0) toast('The premise lies outside the drawn iceberg.'); else if (!wide()) toast('Its concept is now selected in the lattice.'); }
function showRul() {
  const el = $('rul'); if (!$('rl')) { el.innerHTML = `<div class="ctl"><label><span id="rsv"></span><input type="range" id="rs"></label><label><span id="rcv"></span><input type="range" id="rc" min="0" max="100" step="1"></label></div><div class="tools"><input id="fr" placeholder="Filter by attribute" style="flex:1;max-width:220px"><select id="ro" aria-label="Sort"><option value="conf">By confidence</option><option value="supp">By support</option><option value="lift">By lift</option></select><span class="sp"></span><button id="cr">Copy</button></div><p class="note" id="rn"></p><div class="list" id="rl"></div>`;
    $('rs').oninput = () => { ui.rsup = +$('rs').value; labels(); }; $('rc').oninput = () => { ui.rconf = $('rc').value / 100; labels(); }; $('rs').onchange = $('rc').onchange = () => { rules = null; persist(); showRul(); }; $('fr').oninput = e => { filterR = e.target.value; list(); }; $('ro').onchange = e => { ui.rsort = e.target.value; list(); }; $('cr').onclick = () => rules?.R && copy(textRules(rules.R)); $('rl').onclick = e => rules?.R && pickRule(e, rules.R); }
  function labels() { $('rsv').textContent = `Minimum support: ${ui.rsup} object${ui.rsup === 1 ? '' : 's'}`; $('rcv').textContent = `Minimum confidence: ${Math.round(ui.rconf * 100)}%`; }
  function list() { const V = visible(rules.R, filterR); const k = ui.rsort; if (k !== 'conf') V.sort((a, b) => (b[0][k] ?? 0) - (a[0][k] ?? 0)); $('rl').innerHTML = V.slice(0, CAP).map(ruleHtml).join('') + (V.length > CAP ? `<p class="note">${V.length - CAP} more. Filter, raise a threshold, or copy the full list.</p>` : ''); }
  $('rs').min = 0; $('rs').max = gs.length; ui.rsup = Math.min(ui.rsup, gs.length); $('rs').value = ui.rsup; $('rc').value = Math.round(ui.rconf * 100); $('ro').value = ui.rsort; labels();
  if (!rules) { $('rn').textContent = 'Computing…'; $('rl').innerHTML = ''; job('rules', 'rules', { ...arg(), minsup: ui.rsup, minconf: ui.rconf }, r => { rules = r; if (ui.tab === 'rul') showRul(); }); return; }
  if (rules.tooMany) { $('rn').textContent = 'More than 20,000 frequent concepts at this support. Raise the minimum support.'; return; }
  const a = rules.R.filter(r => r.exact).length; $('rn').textContent = `${a} exact (stem base, blue or red) and ${rules.R.length - a} approximate (Luxenburger base, green).`; list();
}

// ---------- attribute exploration
const bitsM = b => F.of(doc.attributes.length, b);
function nextQ() { const L = ex.L.map(r => ({ p: bitsM(r.p), c: bitsM(r.c) })), s = F.exploreStep(ctx, L, bitsM(ex.A)); ex.q = s && { p: F.list(s.p), c: F.list(s.c) }; if (s) ex.A = F.list(s.A); else { ex.on = false; ex.end = true; } ex.ce = null; }
const an = i => h(doc.attributes[i]), and1 = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1], em = a => and1(a.map(i => `<em>${an(i)}</em>`));
const snap = () => ex.hist.push(JSON.stringify({ doc, L: ex.L, A: ex.A }));
function beginEx() { if (!doc.attributes.length) return toast('Add some attributes first.'); if (doc.maskG || doc.maskM) commit({ ...doc, maskG: null, maskM: null }); ex = { on: true, L: [], A: [], hist: [], q: null }; nextQ(); showExp(); }
const judge = () => { const s = new Set(ex.ce.on), q = ex.q; if (!q.p.every(i => s.has(i))) return `It must have ${and1(q.p.filter(i => !s.has(i)).map(an))}, or it says nothing about the question.`; if (q.c.every(i => s.has(i))) return `It must lack at least one of ${and1(q.c.map(an))}.`; const v = ex.L.find(r => r.p.every(i => s.has(i)) && !r.c.every(i => s.has(i))); if (v) return `It contradicts an answer you gave: ${v.p.length ? and1(v.p.map(an)) : 'everything'} ⟹ ${and1(v.c.map(an))}.`; return ''; };
function showExp() {
  const el = $('exp'), li = r => `<li>${r.p.length ? r.p.map(an).join(', ') : '∅'} ⟹ ${r.c.map(an).join(', ')}</li>`, seen = ex?.L?.length && ex.L.every(r => r.p.concat(r.c).every(i => i < doc.attributes.length)) ? `<h3>Accepted, ${ex.L.length}</h3><ol>${ex.L.map(li).join('')}</ol>` : '';
  if (!ex?.on) { el.innerHTML = `<div class="in"><h2>${ex?.end ? 'Exploration complete' : 'Attribute exploration'}</h2><p>${ex?.end ? `${ex.L.length} accepted implication${ex.L.length === 1 ? '' : 's'} and ${doc.objects.length} objects now determine the domain: every other implication between these attributes either follows or has a counterexample in the table.` : h(ex?.note || '') || 'You are the domain expert. The program asks, in lectic order, whether an implication holds in general and not just in this table. Confirm it, or supply an object that breaks it.'}</p><div class="bt"><button class="go" id="xb">${ex ? 'Start again' : 'Start'}</button>${ex?.end ? '<button id="xc">Copy implications</button>' : ''}</div>${seen}</div>`; $('xb').onclick = beginEx; if ($('xc')) $('xc').onclick = () => copy(ex.L.map(r => `${r.p.map(i => doc.attributes[i]).join(', ') || '∅'} ==> ${r.c.map(i => doc.attributes[i]).join(', ')}`).join('\n')); return; }
  const q = ex.q, ce = ex.ce, bad = ce && judge(), n = q.p.length ? F.count(F.extent(ctx, bitsM(q.p))) : doc.objects.length;
  el.innerHTML = `<div class="in"><h2>${q.p.length ? `Does every object with ${em(q.p)} also have ${em(q.c)}?` : `Does every object have ${em(q.c)}?`}</h2><p>${n ? `True of all ${n} matching object${n > 1 ? 's' : ''} in the table so far.` : 'No object in the table matches the premise yet.'}</p>` + (ce ? `<h3>Counterexample</h3><input id="cen" value="${h(ce.name)}" placeholder="Name of the object" aria-label="Name of the object"><div class="chips">${doc.attributes.map((_, i) => `<button data-c="${i}" aria-pressed="${ce.on.includes(i)}">${an(i)}</button>`).join('')}</div><p class="err" id="cer">${bad}</p><div class="bt"><button class="go" id="xa"${bad ? ' disabled' : ''}>Add object</button><button id="xq">Cancel</button></div>` : `<div class="bt"><button class="go" id="xy">Yes, always</button><button id="xn">No, I know a counterexample</button><button id="xu"${ex.hist.length ? '' : ' disabled'}>Back</button><button id="xs">Stop</button></div>`) + seen + '</div>';
  if (ce) { $('cen').oninput = e => ce.name = e.target.value; el.querySelector('.chips').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; const i = +b.dataset.c; ce.on = ce.on.includes(i) ? ce.on.filter(k => k !== i) : [...ce.on, i]; showExp(); }; $('xq').onclick = () => { ex.ce = null; showExp(); };
    $('xa').onclick = () => { const nm = ce.name.trim() || fresh(doc.objects, 'object'); if (doc.objects.includes(nm)) return toast(`“${nm}” is already in the table.`); snap(); commit({ ...doc, objects: [...doc.objects, nm], rows: [...doc.rows, seqn(doc.attributes.length).map(i => ce.on.includes(i) ? '1' : '0').join('')] }, { keepEx: true }); nextQ(); showExp(); }; }
  else { $('xy').onclick = () => { snap(); ex.L.push(q); nextQ(); showExp(); }; $('xn').onclick = () => { ex.ce = { name: '', on: q.p.slice() }; showExp(); if (!coarse) $('cen').focus(); }; $('xs').onclick = () => { ex.on = false; ex.note = 'Stopped early. The answers so far are kept below.'; showExp(); };
    $('xu').onclick = () => { const s = JSON.parse(ex.hist.pop()); ex.L = s.L; ex.A = s.A; if (JSON.stringify(s.doc) !== JSON.stringify(doc)) commit(s.doc, { keepEx: true }); nextQ(); ex.on = true; ex.end = false; showExp(); }; }
}

// ---------- open, import, export
const dlg = $('dlg'); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
const frame = (t, sub, body) => { dlg.classList.remove('big'); dlg.innerHTML = `<div class="in"><header><div><h2>${t}</h2><p>${sub}</p></div><button id="dx" aria-label="Close">✕</button></header>${body}</div>`; $('dx').onclick = () => dlg.close(); if (!dlg.open) dlg.showModal(); };
function load(d, how, say) { if (d.objects.length > 20000 || d.attributes.length > 2000) return toast('Too large for the browser: the ceiling is 20,000 objects by 2,000 attributes.'); if (d.pos && !how) labOff = {}; ui.minsup = 0; ex = null; cur.on = false; $('grid').scrollTop = $('grid').scrollLeft = 0; commit({ name: d.name || '', objects: d.objects, attributes: d.attributes, rows: d.rows, pos: d.pos || null, maskG: d.maskG || null, maskM: d.maskM || null, ...(d.src && { src: d.src }) }); $('docname').value = doc.name; dlg.close(); toast(say || 'Opened. Undo brings the previous context back.'); }
function take(text, file) { try { const r = F.read(text, file); r.table ? importer(r.table, (file || '').replace(/\.\w+$/, '')) : load(r); } catch (e) { const el = $('oe'); el ? el.textContent = e.message : toast(e.message); } }
const GEN = { empty: ['Blank', (g, m) => seqn(g).map(() => bitsOf(m))], random: ['Random, 30% filled', (g, m) => seqn(g).map(() => seqn(m).map(() => Math.random() < .3 ? '1' : '0').join(''))], bool: ['Contranominal scale', n => seqn(n).map(i => seqn(n).map(j => i !== j ? '1' : '0').join(''))], nom: ['Nominal scale', n => seqn(n).map(i => seqn(n).map(j => i === j ? '1' : '0').join(''))], ord: ['Ordinal scale', n => seqn(n).map(i => seqn(n).map(j => i <= j ? '1' : '0').join(''))], inter: ['Interordinal scale', n => seqn(n).map(i => seqn(n).map(j => i <= j ? '1' : '0').join('') + seqn(n).map(j => i >= j ? '1' : '0').join(''))] };
$('open').onclick = () => {
  frame('Open or import', 'Contexts: ConExp .cex, Burmeister .cxt, .oal, 0/1 .csv, JSON from PyPI concepts. Data: any .csv or .tsv, whose numbers and categories you turn into attributes in the next step. Files stay in this browser.', `<div class="wrap" style="margin-top:12px"><button class="go" id="of">Choose a file</button><input type="file" id="ofi" hidden></div><h3>Examples</h3><div class="wrap">${EX.map((x, i) => `<button data-x="${i}">${h(x.name)}</button>`).join('')}</div><h3>Generate</h3><div class="wrap"><select id="nk" aria-label="Kind">${Object.entries(GEN).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select><label><input type="number" id="ng" min="1" max="500" value="6">objects</label><label id="nml"><input type="number" id="nm" min="1" max="200" value="6">attributes</label><button id="nn">Create</button></div><h3>Paste a table</h3><textarea id="ot" placeholder="Cells copied from a spreadsheet, or any of the formats above." aria-label="Table text"></textarea><p class="err" id="oe"></p><button id="og">Read text</button><p style="margin-top:20px;color:var(--mute);font-size:13px">Modelled on <a style="color:inherit" href="https://conexp.sourceforge.net/">Concept Explorer</a>. Concept enumeration ported from <a style="color:inherit" href="https://github.com/xflr6/concepts">concepts</a> by Sebastian Bank, MIT, which also supplies the examples.</p>`);
  $('of').onclick = () => $('ofi').click(); $('ofi').onchange = e => takeFile(e.target.files[0]); $('og').onclick = () => take($('ot').value, ''); dlg.querySelectorAll('[data-x]').forEach(b => b.onclick = () => load(clone(EX[b.dataset.x]))); $('nk').onchange = () => $('nml').hidden = !['empty', 'random'].includes($('nk').value);
  $('nn').onclick = () => { const k = $('nk').value, g = Math.max(1, Math.min(500, +$('ng').value || 1)), m = Math.max(1, Math.min(200, +$('nm').value || 1)), rows = GEN[k][1](g, m), M = rows[0].length, sc = !['empty', 'random'].includes(k); load({ name: k === 'empty' ? 'Untitled' : GEN[k][0], objects: seqn(rows.length).map(i => sc ? `${i + 1}` : `object ${i + 1}`), attributes: seqn(M).map(j => k === 'bool' ? `≠ ${j + 1}` : k === 'nom' ? `= ${j + 1}` : k === 'ord' ? `≤ ${j + 1}` : k === 'inter' ? (j < g ? `≤ ${j + 1}` : `≥ ${j - g + 1}`) : `attribute ${j + 1}`), rows }); };
};
// ---------- import of ordinary tables: every column becomes yes/no attributes
let imp = null; // the last imported table and its settings, kept so that the bins can be revisited
const IMPKEY = 'conexion.import', SETS = ['name', 'kind', 'method', 'k', 'enc', 'cuts', 'top', 'sep'];
const saveImp = () => { try { const t = JSON.stringify(imp); t.length < 1.5e6 ? localStorage.setItem(IMPKEY, t) : localStorage.removeItem(IMPKEY); } catch { } };
const KIND = { num: 'Numbers', cat: 'Categories', list: 'List of items', bin: 'Yes / no', skip: 'Skip' }, METHOD = { uniform: 'Equal width', quantile: 'Quantiles', kmeans: 'k-means', each: 'Each value', own: 'My own cuts' }, ENC = { bin: 'One per bin', ge: 'At least (≥)', le: 'Below (<)', both: 'Both directions' };
const opts = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('');
const fmtN = v => Math.abs(v) >= 1e5 ? v.toLocaleString('en', { maximumFractionDigits: 0 }) : String(+v.toPrecision(5));
const cutList = t => t.split(/[;\s]+/).filter(Boolean).map(v => +(v.includes(',') && !v.includes('.') ? v.replace(',', '.') : v)).filter(v => !isNaN(v)); // “;” or spaces separate, so 2,5 can be a number
function importer(raw, name, prev) {
  let T, P, o = prev?.opt ? { ...prev.opt } : { header: true, mark: 'auto', gaps: false, id: null }, timer = 0;
  const setup = keep => { T = o.header ? raw : { ...raw, head: raw.head.map((_, i) => 'column ' + (i + 1)), body: [raw.head, ...raw.body] }; if (o.id === null) o.id = F.nameColumn(T); const old = keep || P; P = F.profile(T, o.mark); if (old) P.forEach((p, i) => { for (const k of SETS) if (old[i] && k in old[i] && (k !== 'kind' || old[i].kind !== 'num' || p.canNum)) p[k] = old[i][k]; }); };
  setup(prev?.spec);
  const nums = () => P.filter((p, i) => p.kind === 'num' && i !== o.id), same = k => { const v = new Set(nums().map(p => p[k])); return v.size === 1 ? [...v][0] : ''; }, mixed = (O, v) => (v === '' ? '<option value="" selected>Mixed</option>' : '') + opts(O, v);
  const stats = p => [p.kind === 'num' ? `${fmtN(p.min)} to ${fmtN(p.max)}` : `${p.distinct} value${p.distinct === 1 ? '' : 's'}`, p.missing ? `${p.missing} missing` : ''].filter(Boolean).join(', ');
  const controls = (p, i) => `<select id="ik${i}" data-k="kind" aria-label="Treat ${h(p.name)} as">${opts(Object.fromEntries(Object.entries(KIND).filter(([k]) => k !== 'num' || p.canNum)), p.kind)}</select>` + (p.kind === 'num' ? `<select id="im${i}" data-k="method" aria-label="Binning method">${opts(METHOD, p.method)}</select>` + (['uniform', 'quantile', 'kmeans'].includes(p.method) ? `<label><input type="number" id="in${i}" data-k="k" min="2" max="20" value="${p.k}">bins</label>` : '') + `<select id="ie${i}" data-k="enc" aria-label="Attributes per cut">${opts(ENC, p.enc)}</select>` + (p.method === 'each' ? '' : `<input id="ic${i}" class="cut" data-k="cuts" aria-label="Cut points, separated by semicolons" placeholder="cuts, e.g. 10 ; 25">`) : p.kind === 'cat' || p.kind === 'list' ? (p.kind === 'list' ? `<label>split at <input id="is${i}" class="sp1" data-k="sep" value="${h(p.sep)}" maxlength="3"></label>` : '') + `<label>keep top <input type="number" id="it${i}" data-k="top" min="1" max="200" value="${p.top}"></label>` : '');
  function hist(p) { const x = p.nums.filter(v => !isNaN(v)), B = 48, c = new Array(B).fill(0), w = p.max - p.min || 1; x.forEach(v => c[Math.min(B - 1, Math.floor((v - p.min) / w * B))]++); const m = Math.max(...c), X = v => ((v - p.min) / w * 240).toFixed(1); return `<svg viewBox="0 0 240 46" preserveAspectRatio="none" aria-hidden="true">${c.map((v, i) => v ? `<rect x="${i * 5 + .4}" y="${46 - 42 * v / m}" width="4.2" height="${42 * v / m}"/>` : '').join('')}${F.cutsOf(p).filter(v => v >= p.min && v <= p.max).map(v => `<path d="M${X(v)} 0V46"/>`).join('')}</svg>`; }
  function output(i) {
    const p = P[i], el = dlg.querySelector(`[data-c="${i}"] .out`); if (!el) return; const { out, dropped } = F.expand(T, i, p, o.gaps), short = n => n.startsWith(p.name) && n !== p.name ? n.slice(p.name.length).replace(/^:/, '').trim() : n;
    el.innerHTML = (p.kind === 'num' && p.max > p.min ? hist(p) : '') + `<p>${out.slice(0, 30).map(([n, b]) => `<span>${h(short(n))} <i>${b.reduce((a, v) => a + v, 0)}</i></span>`).join('')}${out.length > 30 ? `<span>+${out.length - 30} more</span>` : ''}</p>` + [p.kind !== 'skip' && !out.length ? 'Constant, so it adds nothing.' : '', dropped && out.length ? `${dropped} empty or repeated ${dropped > 1 ? 'attributes' : 'attribute'} left out.` : '', p.kind === 'num' && p.odd.length ? `Not numbers, treated as missing: ${p.odd.slice(0, 5).map(v => `“${h(v)}”`).join(', ')}${p.odd.length > 5 ? ' …' : ''}` : ''].filter(Boolean).map(t => `<small>${t}</small>`).join('');
    const c = $('ic' + i); if (c && document.activeElement !== c) c.value = F.cutsOf(p).join(' ; ');
  }
  const card = i => { const p = P[i], el = dlg.querySelector(`[data-c="${i}"]`), f = document.activeElement?.id; el.classList.toggle('no', p.kind === 'skip'); el.innerHTML = `<div class="hd"><b>${h(p.name)}</b> <small>${stats(p)}</small></div><div class="wrap">${controls(p, i)}</div><div class="out"></div>`; output(i); if (f) $(f)?.focus(); };
  const build = () => F.scale(T, P, o);
  function total() { clearTimeout(timer); timer = setTimeout(() => { if (!$('isum')) return; let d; try { d = build(); } catch (e) { cancel('imp'); $('isum').textContent = e.message; $('ig').disabled = true; return; } const t = `${d.objects.length.toLocaleString('en')} objects × ${d.attributes.length} attributes`; $('ig').disabled = false; $('isum').textContent = t; job('imp', 'count', { G: d.objects.length, M: d.attributes.length, rows: d.rows }, c => { if ($('isum')) $('isum').textContent = t + (c.done ? `, ${c.n.toLocaleString('en')} concept${c.n === 1 ? '' : 's'}` : '. Over 1,200 concepts, too many to draw whole: use fewer bins or skip columns.'); }); }, 200); }
  function bulk() { const el = $('ib'); if (!el) return; el.hidden = nums().length < 2; if (!el.hidden) el.innerHTML = `<b>All ${nums().length} numeric columns</b><select id="bm" data-b="method" aria-label="Method for all">${mixed(METHOD, same('method')).replace(/<option value="own".*?<\/option>/, '')}</select><label><input type="number" id="bk" data-b="k" min="2" max="20" value="${same('k')}">bins</label><select id="be" data-b="enc" aria-label="Attributes for all">${mixed(ENC, same('enc'))}</select>`; }
  function render() {
    frame('Import data', `${T.body.length.toLocaleString('en')} rows, ${T.head.length} columns. Each column becomes yes/no attributes; the numbers beside them count rows.`, `<div class="wrap set"><label>Row names <select id="io">${opts({ '-1': 'Row numbers', ...Object.fromEntries(T.head.map((_, i) => [i, h(P[i].name)])) }, String(o.id))}</select></label><label>Decimals <select id="id">${opts({ auto: `Detect${P.some(p => p.kind === 'num') ? ` (${P.find(p => p.kind === 'num').mark === ',' ? '1,5' : '1.5'})` : ''}`, ',': '1.234,5', '.': '1,234.5' }, o.mark)}</select></label><label><input type="checkbox" id="ih"${o.header ? ' checked' : ''}>First row is a header</label><label><input type="checkbox" id="ix"${o.gaps ? ' checked' : ''}>Attribute for missing values</label></div><div class="wrap bulk" id="ib"></div><div id="ics">${P.map((_, i) => i === o.id ? '' : `<section class="cl" data-c="${i}"></section>`).join('')}</div><div class="foot"><p id="isum" role="status"></p><button class="go" id="ig">Build context</button></div>`);
    dlg.classList.add('big'); P.forEach((_, i) => i !== o.id && card(i)); bulk(); total();
    $('io').onchange = e => { o.id = +e.target.value; render(); }; $('id').onchange = e => { o.mark = e.target.value; setup(); render(); }; $('ih').onchange = e => { o.header = e.target.checked; o.id = null; P = null; setup(); render(); }; $('ix').onchange = e => { o.gaps = e.target.checked; P.forEach((_, i) => output(i)); total(); };
    const set = (p, k, v) => { if (k === 'k') { v = Math.round(+v); if (!(v >= 2 && v <= 20)) return; } if (k === 'top') { v = Math.round(+v); if (!(v >= 1)) return; } if (k === 'sep' && !v) return; if (k === 'method' && v === 'own') p.cuts = F.cutsOf(p); p[k] = v; };
    $('ics').oninput = e => { const k = e.target.dataset.k, c = e.target.closest('[data-c]'); if (!k || e.target.tagName === 'SELECT') return; const i = +c.dataset.c; if (k === 'cuts') { P[i].cuts = cutList(e.target.value); P[i].method = 'own'; $('im' + i).value = 'own'; $('in' + i)?.closest('label').remove(); } else set(P[i], k, e.target.value); output(i); bulk(); total(); };
    $('ics').onchange = e => { const k = e.target.dataset.k; if (!k || e.target.tagName !== 'SELECT') return; const i = +e.target.closest('[data-c]').dataset.c; set(P[i], k, e.target.value); card(i); bulk(); total(); };
    $('ib').onchange = e => { const k = e.target.dataset.b; if (!k || e.target.value === '') return; P.forEach((p, i) => { if (p.kind === 'num' && i !== o.id) { set(p, k, e.target.value); card(i); } }); total(); };
    $('ig').onclick = () => { try { const d = build(); imp = { raw, name, opt: o, spec: P.map(p => Object.fromEntries(SETS.map(k => [k, p[k]]))), token: Date.now().toString(36) }; saveImp(); load({ ...d, name, src: imp.token }, 0, prev ? 'Rebuilt from the imported table. Undo brings the previous context back.' : 'Imported. Transform → Change the import brings this step back.'); } catch (e) { $('isum').textContent = e.message; } };
  }
  render();
}
async function readFile(f) { // UTF-8, else UTF-16 (Excel’s “Unicode text”), else Windows-1252 as Excel writes in Brazil and Western Europe
  const b = new Uint8Array(await f.arrayBuffer()); if (b[0] === 0x50 && b[1] === 0x4b) throw Error('This is an Excel workbook or a zip. Copy the cells and paste them here, or save the sheet as CSV.');
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}
const takeFile = async f => { if (!f) return; let t; try { t = await readFile(f); } catch (e) { const el = $('oe'); return el ? el.textContent = e.message : toast(e.message); } take(t, f.name); };
function svgFile() { const W = $('stage').clientWidth || 800, H = $('stage').clientHeight || 600, keep = hidden, b = svgBody(PAPER, lay, W, H), ids = shown(), X = ids.map(i => lay.x[i] * V.sx * V.z + V.tx), Y = ids.map(i => lay.y[i] * V.sy * V.z + V.ty), x0 = Math.min(...X) - 110, y0 = Math.min(...Y) - 90, w = Math.max(...X) + 110 - x0, hh = Math.max(...Y) + 90 - y0; hidden = keep; return { w, h: hh, s: `<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(0)}" height="${hh.toFixed(0)}" viewBox="${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${hh.toFixed(1)}" font-family="Archivo,Helvetica,Arial,sans-serif" font-size="${ui.font}"><rect x="${x0}" y="${y0}" width="${w}" height="${hh}" fill="#fff"/>${b}</svg>` }; }
function tikz() { const t = s => s.replace(/[\\{}$&#^_%~]/g, c => ({ '\\': '\\textbackslash{}', '^': '\\^{}', '~': '\\~{}' }[c] || '\\' + c)), f = v => (+v).toFixed(2), g = gone(), ids = shown(), y1 = Math.max(...ids.map(i => lay.y[i])); return `% requires \\usepackage{tikz}\n\\begin{tikzpicture}[x=${f(1.9 * Math.max(.4, Math.min(2.5, V.sx / V.sy)))}cm,y=1.4cm,every node/.style={font=\\scriptsize,inner sep=2pt}]\n` + ids.map(i => `\\coordinate (c${i}) at (${f(lay.x[i])},${f(y1 - lay.y[i])});`).join('\n') + '\n' + F.edgesOf(lat).filter(([a, b]) => !g.has(a) && !g.has(b)).map(([a, b]) => `\\draw (c${a}) -- (c${b});`).join('\n') + '\n' + ids.map(i => `\\filldraw[fill=white] (c${i}) circle (3pt);` + (lat.ownM[i].length ? `\n\\fill[blue!80!black] (c${i}) ++(3pt,0) arc (0:180:3pt) -- cycle;\n\\node[above=4pt] at (c${i}) {${lat.ownM[i].map(m => t(aname(m))).join(', ')}};` : '') + (lat.ownG[i].length ? `\n\\fill (c${i}) ++(3pt,0) arc (0:-180:3pt) -- cycle;\n\\node[below=4pt] at (c${i}) {${lat.ownG[i].map(g => t(oname(g))).join(', ')}};` : '')).join('\n') + '\n\\end{tikzpicture}\n'; }
const OUT = { cex: ['ConExp .cex', () => F.writeCEX({ ...doc, pos: lat && lay ? shiftPos() : null })], cxt: ['Burmeister .cxt', () => F.writeCXT(doc)], csv: ['CSV, 0/1', () => F.writeCSV(doc)], oal: ['Object list .oal', () => F.writeOAL(doc)], json: ['JSON for Python', () => F.writeJSON(doc)], svg: ['Diagram .svg', () => svgFile().s, 1], png: ['Diagram .png', null, 1], tex: ['Diagram, TikZ', tikz, 1], txt: ['Implications .txt', () => textRules(base || (base = F.stemBase(sctx)))] };
const shiftPos = () => { const p = posNow(), v = Object.values(p), x = 30 - Math.min(...v.map(q => q[0])), y = 30 - Math.min(...v.map(q => q[1])); return Object.fromEntries(Object.entries(p).map(([k, q]) => [k, [q[0] + x, q[1] + y]])); };
async function pngBlob() { const o = svgFile(), im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(o.s); await im.decode(); const k = Math.min(3, 8000 / Math.max(o.w, o.h)), c = document.createElement('canvas'); c.width = o.w * k; c.height = o.h * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/png')); }
function zip(name, text) { // stored, single entry: claude.ai only passes known extensions, so .cex/.cxt/.oal/.tex travel zipped
  const e = new TextEncoder(), n = e.encode(name), d = e.encode(text); let c = ~0; for (const b of d) { c ^= b; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } c = ~c >>> 0;
  const u = (v, s) => Array.from({ length: s }, (_, i) => v >>> 8 * i & 255), com = [...u(20, 2), ...u(0x800, 2), ...u(0, 2), ...u(0, 2), ...u(0x5c21, 2), ...u(c, 4), ...u(d.length, 4), ...u(d.length, 4), ...u(n.length, 2), ...u(0, 2)], loc = [...u(0x04034b50, 4), ...com], cen = [...u(0x02014b50, 4), ...u(20, 2), ...com, ...u(0, 2), ...u(0, 2), ...u(0, 2), ...u(0, 4), ...u(0, 4)], off = loc.length + n.length + d.length;
  return new Blob([new Uint8Array(loc), n, d, new Uint8Array(cen), n, new Uint8Array([...u(0x06054b50, 4), ...u(0, 4), ...u(1, 2), ...u(1, 2), ...u(cen.length + n.length, 4), ...u(off, 4), ...u(0, 2)])]);
}
let dl; const useDl = async () => dl !== undefined ? dl : dl = window.claude?.use ? await claude.use('downloads') : 0; if (window.claude?.use) useDl();
async function saveAs(name, data) {
  const cap = dl === undefined ? await useDl() : dl;
  if (cap === null) return toast('Saving files is not available in this view. Use Copy.');
  if (cap) { if (/\.(cex|cxt|oal|tex)$/.test(name)) { data = zip(name, data); name += '.zip'; } try { await cap.save({ filename: name, data }); toast('Saved ' + name); } catch (e) { if (e.code !== 'declined') toast(e.message || 'Could not save.'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
let fmt = 'cex'; $('save').onclick = () => {
  frame('Export', 'The .cex file carries the table and the diagram’s coordinates.', `<div class="wrap" style="margin:12px 0">${Object.entries(OUT).map(([k, v]) => `<button data-f="${k}"${v[2] && !lat ? ' disabled' : ''}>${v[0]}</button>`).join('')}</div><textarea id="et" readonly aria-label="Preview"></textarea><p id="en"></p><div class="wrap"><button class="go" id="es">Save file</button><button id="ec">Copy</button></div>`); let data = '';
  const show = k => { fmt = OUT[k][2] && !lat ? 'cex' : k; dlg.querySelectorAll('[data-f]').forEach(b => b.classList.toggle('on', b.dataset.f === fmt)); data = fmt === 'png' ? '' : OUT[fmt][1](); $('et').value = data.slice(0, 20000); $('et').hidden = $('ec').hidden = fmt === 'png'; $('en').textContent = dl && /^(cex|cxt|oal|tex)$/.test(fmt) ? `Saved here as a .zip holding the .${fmt}, because Claude only passes common file types.` : ''; };
  dlg.querySelectorAll('[data-f]').forEach(b => b.onclick = () => show(b.dataset.f)); $('ec').onclick = () => copy(data); $('es').onclick = async () => saveAs((doc.name || 'context').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim() + '.' + fmt, fmt === 'png' ? await pngBlob() : data); show(fmt);
};
async function copy(t) { try { await navigator.clipboard.writeText(t); toast('Copied'); } catch { toast('The browser refused. Select the text and copy it by hand.'); } }
let tt; function toast(t) { const e = $('toast'); if (dlg.open) dlg.append(e); else document.body.append(e); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, 3400); }

// ---------- frame: tabs, status, keys
const TABS = { ctx: 'Context', lat: 'Lattice', imp: 'Implications', rul: 'Association rules', exp: 'Exploration' };
$('tabs').innerHTML = Object.entries(TABS).map(([k, v]) => `<button role="tab" data-t="${k}">${v}</button>`).join(''); $('tabs').onclick = e => { const t = e.target.dataset.t; if (t) { ui.tab = t; persist(); panes(); } };
function panes() {
  if (wide() && ui.tab === 'ctx') ui.tab = 'lat'; $('main').dataset.t = ui.tab; $('tabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === ui.tab)); for (const k of ['lat', 'imp', 'rul', 'exp']) $(k).hidden = k !== ui.tab;
  if (ui.tab === 'imp') showImp(); if (ui.tab === 'rul') showRul(); if (ui.tab === 'exp') showExp();
}
const buttons = () => { $('undo').disabled = !past.length; $('redo').disabled = !future.length; if (document.activeElement !== $('docname')) $('docname').value = doc.name || ''; $('docname').placeholder = 'Untitled'; };
function status() {
  const G = doc.objects.length, M = doc.attributes.length, n = doc.rows.reduce((a, r) => a + (r.match(/1/g) || []).length, 0), pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, p = [pl(G, 'object'), pl(M, 'attribute'), `${G * M ? Math.round(100 * n / G / M) : 0}% filled`]; if (gs.length < G || ms.length < M) p.push(`showing ${gs.length} × ${ms.length}`);
  if (lat) { p.push(`${pl(lat.n, 'concept')}${lat.minsup ? ` with ≥ ${lat.minsup} objects` : ''}${gone().size ? `, ${gone().size} empty hidden` : ''}`, `${{ additive: 'additive', layered: 'layered', freese: 'Freese', force: 'force', manual: 'hand-placed' }[lay.kind]}`); if (lay.crossings !== null) p.push(pl(lay.crossings, 'crossing')); if (lay.collisions.c) p.push(`${lay.collisions.nodes.length} overlapping`); }
  $('status').innerHTML = p.map(s => `<span>${s}</span>`).join('') + `<label><input type="checkbox" id="live"${ui.live ? ' checked' : ''}>Live update</label>`; $('live').onchange = e => { ui.live = e.target.checked; persist(); if (ui.live) rebuild(); };
}
$('docname').onchange = e => { doc.name = e.target.value.trim(); persist(); }; $('undo').onclick = () => travel(past, future); $('redo').onclick = () => travel(future, past);
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key) && !/INPUT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); /y/i.test(e.key) || e.shiftKey ? travel(future, past) : travel(past, future); } });
addEventListener('paste', e => { if (/INPUT|TEXTAREA/.test(e.target.tagName) || dlg.open) return; const t = e.clipboardData.getData('text'); if (t.includes('\n')) { e.preventDefault(); take(t, ''); } });
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); takeFile(e.dataTransfer.files[0]); });
$('split').onpointerdown = e => { $('split').setPointerCapture(e.pointerId); $('split').onpointermove = q => { ui.cw = Math.max(18, Math.min(75, 100 * q.clientX / innerWidth)); $('ctx').style.setProperty('--cw', ui.cw + '%'); }; $('split').onpointerup = () => { $('split').onpointermove = null; persist(); }; };
const stageRO = new ResizeObserver(() => { if ($('stage').clientWidth && lat) { fit(); } }); stageRO.observe($('stage')); const gridRO = new ResizeObserver(() => doc && $('grid').clientWidth && gridSoon()); gridRO.observe($('grid'));
document.fonts?.ready.then(() => drawSoon());

const start = s => {
  let d = s; if (!d?.doc) try { d = JSON.parse(localStorage.getItem('conexion.v1')); } catch { }
  if (d?.doc?.objects) { doc = d.doc; Object.assign(ui, d.ui || {}); ex = d.ex || null; if (ex) ex.hist = []; } else { doc = clone(BLANK); ui.tab = 'ctx'; }
  try { imp = JSON.parse(localStorage.getItem(IMPKEY)); } catch { }
  $('kind').value = ui.kind; $('arrows').classList.toggle('on', ui.arrows); if (ui.cw) $('ctx').style.setProperty('--cw', ui.cw + '%'); panes(); rebuild();
  const x = EX.find(x => x.slug && '#' + x.slug === location.hash); if (x) { history.replaceState(null, '', location.pathname); if (JSON.stringify(doc.rows) !== JSON.stringify(x.rows)) load(clone(x)); } // deep link to a bundled example
};
window.claude?.hot?.snapshot(() => state()); window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
}
