/* 2026-12-26T14:09-03:00 · conexion engine. No DOM. Runs in page, worker and node.
   Bit sets are Uint32Array. A context is {G, M, rows, cols}: rows[g] = g' over M, cols[m] = m' over G.
   Concept enumeration follows FCbO as in xflr6/concepts (MIT, (c) Sebastian Bank). */
const FCA = (() => {
  // ---------- bit sets
  const words = n => (n + 31) >>> 5;
  const mk = n => new Uint32Array(words(n));
  const has = (b, i) => (b[i >>> 5] >>> (i & 31)) & 1;
  const add = (b, i) => { b[i >>> 5] |= 1 << (i & 31); return b; };
  const del = (b, i) => { b[i >>> 5] &= ~(1 << (i & 31)); return b; };
  const full = n => { const b = mk(n); for (let i = 0; i < n; i++) add(b, i); return b; };
  const and = (a, b) => { const r = a.slice(); for (let i = 0; i < r.length; i++) r[i] &= b[i]; return r; };
  const or = (a, b) => { const r = a.slice(); for (let i = 0; i < r.length; i++) r[i] |= b[i]; return r; };
  const minus = (a, b) => { const r = a.slice(); for (let i = 0; i < r.length; i++) r[i] &= ~b[i]; return r; };
  const sub = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] & ~b[i]) return false; return true; };
  const eq = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  const pop = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; };
  const count = b => { let c = 0; for (let i = 0; i < b.length; i++) c += pop(b[i]); return c; };
  const list = b => { const r = []; for (let w = 0; w < b.length; w++) { let v = b[w]; while (v) { const l = v & -v; r.push(w * 32 + 31 - Math.clz32(l)); v ^= l; } } return r; };
  const of = (n, xs) => { const b = mk(n); for (const x of xs) add(b, x); return b; };
  const key = b => { let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i] & 0xffff, b[i] >>> 16); return s; };
  // a ∩ {0..j-1} ⊆ b
  const subBelow = (a, b, j) => { const w = j >>> 5; for (let i = 0; i < w; i++) if (a[i] & ~b[i]) return false; const r = j & 31; return !r || !(a[w] & ~b[w] & ((1 << r) - 1)); };

  // ---------- context
  function context(G, M, rows) {
    const cols = Array.from({ length: M }, () => mk(G));
    rows.forEach((r, g) => { for (const m of list(r)) add(cols[m], g); });
    return { G, M, rows, cols };
  }
  const fromBits = (G, M, strs) => context(G, M, strs.map(s => { const b = mk(M); for (let i = 0; i < M; i++) if (s[i] === '1') add(b, i); return b; }));
  const intent = (c, ext) => { const r = full(c.M); for (let w = 0; w < ext.length; w++) { let v = ext[w]; while (v) { const l = v & -v, g = w * 32 + 31 - Math.clz32(l); const row = c.rows[g]; let any = 0; for (let i = 0; i < r.length; i++) any |= (r[i] &= row[i]); if (!any) return r; v ^= l; } } return r; };
  const extent = (c, int) => { const r = full(c.G); for (const m of list(int)) { const col = c.cols[m]; for (let i = 0; i < r.length; i++) r[i] &= col[i]; } return r; };
  const closure = (c, int) => intent(c, extent(c, int));
  const mask = (c, gs, ms) => context(gs.length, ms.length, gs.map(g => { const b = mk(ms.length); ms.forEach((m, i) => { if (has(c.rows[g], m)) add(b, i); }); return b; }));

  // ---------- concepts (FCbO). visit(ext,int) may return false to stop. minsup prunes to the iceberg.
  function enumerate(c, visit, minsup = 0) {
    const all = full(c.G), empty = mk(c.M);
    if (c.G < minsup) return true;
    const stack = [[all, intent(c, all), 0, new Array(c.M).fill(empty)]];
    while (stack.length) {
      const [E, I, y, N0] = stack.pop();
      if (visit(E, I) === false) return false;
      if (y >= c.M) continue;
      const N = N0.slice();
      for (let j = c.M - 1; j >= y; j--) {
        if (has(I, j) || !subBelow(N[j], I, j)) continue;
        const E2 = and(E, c.cols[j]);
        if (minsup && count(E2) < minsup) continue;
        const I2 = intent(c, E2);
        if (subBelow(I2, I, j)) stack.push([E2, I2, j + 1, N]); else N[j] = I2;
      }
    }
    return true;
  }
  function countConcepts(c, limit = Infinity, minsup = 0) { let n = 0; const done = enumerate(c, () => ++n < limit, minsup); return { n, done }; }

  // ---------- lattice: covering relation, reduced labels, stability
  function lattice(c, { limit = 1200, minsup = 0 } = {}) {
    const cs = [];
    if (!enumerate(c, (E, I) => { cs.push({ ext: E, int: I, supp: count(E) }); return cs.length <= limit; }, minsup)) return { tooMany: true, limit };
    cs.sort((a, b) => b.supp - a.supp || count(a.int) - count(b.int) || (key(a.int) < key(b.int) ? -1 : 1));
    const byExt = new Map(cs.map((k, i) => [key(k.ext), i])), byInt = new Map(cs.map((k, i) => [key(k.int), i]));
    const n = cs.length, up = cs.map(() => []), down = cs.map(() => []), isz = cs.map(k => count(k.int));
    cs.forEach((k, i) => {
      // d is a lower cover of k iff every m in int(d)\int(k) already yields ext(d)
      const hit = new Map();
      for (let m = 0; m < c.M; m++) if (!has(k.int, m)) { const j = byExt.get(key(and(k.ext, c.cols[m]))); if (j !== undefined) hit.set(j, (hit.get(j) || 0) + 1); }
      for (const [j, h] of hit) if (h === isz[j] - isz[i]) { down[i].push(j); up[j].push(i); }
    });
    const ownG = cs.map(() => []), ownM = cs.map(() => []);
    c.rows.forEach((r, g) => { const i = byInt.get(key(r)); if (i !== undefined) ownG[i].push(g); });
    c.cols.forEach((e, m) => { const i = byExt.get(key(e)); if (i !== undefined) ownM[i].push(m); });
    // intensional stability: 1 - Σ_{D<C} σ(D)·2^{|D|-|C|}. Undefined on an iceberg, whose order ideals are cut off.
    let stab = null;
    if (!minsup) { stab = new Array(n).fill(1); for (let i = n - 1; i >= 0; i--) { let s = 1; for (let j = i + 1; j < n; j++) if (cs[j].supp < cs[i].supp && sub(cs[j].ext, cs[i].ext)) s -= stab[j] * 2 ** (cs[j].supp - cs[i].supp); stab[i] = Math.max(0, s); } }
    return { n, G: c.G, M: c.M, ext: cs.map(k => k.ext), int: cs.map(k => k.int), supp: cs.map(k => k.supp), up, down, ownG, ownM, stab, minsup };
  }
  // smallest support whose iceberg has at most `limit` concepts
  function icebergFor(c, limit) { let lo = 1, hi = c.G; while (lo < hi) { const mid = (lo + hi) >> 1; countConcepts(c, limit + 1, mid).n > limit ? lo = mid + 1 : hi = mid; } return { minsup: lo, n: countConcepts(c, Infinity, lo).n }; }

  // ---------- implications
  function close(L, X) {
    const r = X.slice(); let ch = true; const left = L.slice();
    while (ch) { ch = false; for (let i = 0; i < left.length; i++) { const l = left[i]; if (l && sub(l.p, r)) { for (let w = 0; w < r.length; w++) r[w] |= l.c[w]; left[i] = null; ch = true; } } }
    return r;
  }
  function nextClosure(A, M, clos) {
    A = A.slice();
    for (let i = M - 1; i >= 0; i--) {
      if (has(A, i)) { del(A, i); continue; }
      const B = clos(add(A.slice(), i));
      if (subBelow(B, A, i)) return B;
    }
    return null;
  }
  // Duquenne–Guigues base, Ganter's algorithm
  function stemBase(c, tick) {
    const L = []; let A = mk(c.M), k = 0;
    while (A) {
      const E = extent(c, A), B = intent(c, E);
      if (!eq(A, B)) L.push({ p: A, c: minus(B, A), supp: count(E) });
      if (tick && !(++k & 1023)) tick(L.length, k);
      A = nextClosure(A, c.M, X => close(L, X));
    }
    return L;
  }
  // Luxenburger base: one partial rule per covering pair of the iceberg lattice
  function luxenburger(lat, minconf) {
    const R = [];
    for (let i = 0; i < lat.n; i++) for (const j of lat.down[i]) { const conf = lat.supp[i] ? lat.supp[j] / lat.supp[i] : 1; if (conf >= minconf - 1e-12 && conf < 1) R.push({ p: lat.int[i], c: minus(lat.int[j], lat.int[i]), psupp: lat.supp[i], supp: lat.supp[j], conf }); }
    return R.sort((a, b) => b.conf - a.conf || b.supp - a.supp);
  }

  // ---------- arrows, clarification, reduction
  function arrowSide(vecs, n) { // per vector v: intersection of all vectors strictly above v (full set when none)
    return vecs.map(v => { const r = full(n); for (const h of vecs) if (sub(v, h) && !eq(v, h)) for (let i = 0; i < r.length; i++) r[i] &= h[i]; return r; });
  }
  const arrows = c => ({ down: arrowSide(c.rows, c.M), up: arrowSide(c.cols, c.G) }); // g↙m: m∈down[g], g↗m: g∈up[m]  (for non-incident pairs)
  const groups = vecs => { const m = new Map(); vecs.forEach((v, i) => { const k = key(v); m.has(k) ? m.get(k).push(i) : m.set(k, [i]); }); return [...m.values()]; };
  const reducible = (vecs, n) => { const s = arrowSide(vecs, n); return vecs.map((v, i) => eq(v, s[i])); };

  // ---------- attribute exploration, one step at a time
  function exploreStep(c, L, A) { // returns {A, premise, conclusion} for the next open question, or null
    while (A) { if (eq(close(L, A), A)) { const B = closure(c, A); if (!eq(A, B)) return { A, p: A, c: minus(B, A) }; } A = nextClosure(A, c.M, X => close(L, X)); }
    return null;
  }

  // ---------- geometry helpers. y grows downwards; one layer = 1 unit
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const edgesOf = lat => { const e = []; lat.down.forEach((d, i) => d.forEach(j => e.push([i, j]))); return e; };
  function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / q)) : 0; return Math.hypot(px - ax - t * dx, py - ay - t * dy); }
  const cross = (ax, ay, bx, by, cx, cy, dx, dy) => { const o = (px, py, qx, qy, rx, ry) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px)); return o(ax, ay, bx, by, cx, cy) * o(ax, ay, bx, by, dx, dy) < 0 && o(cx, cy, dx, dy, ax, ay) * o(cx, cy, dx, dy, bx, by) < 0; };
  function collisions(x, y, E, r = 0.2) { // nodes lying on (or nearly on) a foreign edge or node
    const nodes = new Set(), edges = new Set(); let c = 0;
    for (let i = 0; i < x.length; i++) for (let j = i + 1; j < x.length; j++) if (Math.abs(x[i] - x[j]) < 2 * r && Math.abs(y[i] - y[j]) < 2 * r && Math.hypot(x[i] - x[j], y[i] - y[j]) < 2 * r) { c += 3; nodes.add(i); nodes.add(j); }
    E.forEach(([a, b], k) => { const x0 = Math.min(x[a], x[b]) - r, x1 = Math.max(x[a], x[b]) + r; for (let i = 0; i < x.length; i++) if (i !== a && i !== b && y[i] > y[a] && y[i] < y[b] && x[i] > x0 && x[i] < x1 && segDist(x[i], y[i], x[a], y[a], x[b], y[b]) < r) { c++; nodes.add(i); edges.add(k); } });
    return { c, nodes: [...nodes], edges: [...edges] };
  }
  function crossings(x, y, E) { let c = 0; for (let i = 0; i < E.length; i++) { const [a, b] = E[i]; for (let j = i + 1; j < E.length; j++) { const [d, e] = E[j]; if (a === d || a === e || b === d || b === e || y[b] <= y[d] || y[e] <= y[a]) continue; if (cross(x[a], y[a], x[b], y[b], x[d], y[d], x[e], y[e])) c++; } } return c; }
  function score(x, y, E) { const col = collisions(x, y, E).c, big = E.length > 420; let len = 0; for (const [a, b] of E) len += Math.abs(x[a] - x[b]); return col * 12 + (big ? 0 : crossings(x, y, E)) + len / Math.max(1, E.length) * 1.5 + (Math.max(...x) - Math.min(...x)) * 0.15; }

  function depths(lat) { // longest chains from top and to bottom; indices are already a linear extension
    const d = new Array(lat.n).fill(0), h = new Array(lat.n).fill(0);
    for (let i = 0; i < lat.n; i++) for (const u of lat.up[i]) d[i] = Math.max(d[i], d[u] + 1);
    for (let i = lat.n - 1; i >= 0; i--) for (const l of lat.down[i]) h[i] = Math.max(h[i], h[l] + 1);
    return { d, h, H: Math.max(0, ...d) };
  }

  // ---------- layered: longest-path ranks, barycentre sweeps with restarts, exact x by isotonic regression
  function layered(lat, seed = 1, ms = 500) {
    const n = lat.n, { d } = depths(lat), L = d.slice(), R = rng(seed);
    for (let pass = 0; pass < 3; pass++) for (let i = n - 1; i >= 0; i--) if (lat.down[i].length && lat.up[i].length && lat.down[i].length > lat.up[i].length) L[i] = Math.min(...lat.down[i].map(j => L[j])) - 1;
    const layer = L.slice(), up = lat.up.map(() => []), dn = lat.up.map(() => []); let N = n;
    for (const [a, b] of edgesOf(lat)) { let p = a; for (let l = L[a] + 1; l < L[b]; l++) { layer.push(l); up.push([p]); dn.push([]); dn[p].push(N); p = N++; } dn[p].push(b); up[b].push(p); }
    const H = Math.max(...layer) + 1, base = Array.from({ length: H }, () => []); layer.forEach((l, i) => base[l].push(i));
    const pos = new Float64Array(N), put = o => o.forEach(r => r.forEach((v, i) => pos[v] = i));
    const between = (A, B) => { let c = 0; const es = []; A.forEach(a => dn[a].map(b => pos[b]).sort((p, q) => p - q).forEach(p => es.push(p))); const T = new Int32Array(B.length + 2); es.forEach((p, k) => { let s = 0; for (let i = p + 1; i; i -= i & -i) s += T[i]; c += k - s; for (let i = p + 1; i <= B.length; i += i & -i) T[i]++; }); return c; };
    const total = o => { let c = 0; for (let l = 0; l + 1 < H; l++) c += between(o[l], o[l + 1]); return c; };
    let best = null, bc = Infinity; const t0 = Date.now(), tries = N > 1500 ? 1 : 30;
    for (let t = 0; t < tries && (t < 1 || Date.now() - t0 < ms * 0.6) && bc > 0; t++) {
      const o = base.map(r => { r = r.slice(); if (t || seed > 1) for (let i = r.length - 1; i > 0; i--) { const j = R() * (i + 1) | 0;[r[i], r[j]] = [r[j], r[i]]; } return r; }); put(o);
      let stale = 0;
      for (let s = 0; s < 24 && stale < 5; s++) {
        const downw = s % 2 === 0;
        for (let q = 1; q < H; q++) { const l = downw ? q : H - 1 - q, nb = downw ? up : dn; const b = new Map(o[l].map(v => [v, nb[v].length ? nb[v].reduce((a, u) => a + pos[u], 0) / nb[v].length : pos[v]])); o[l].sort((a, z) => b.get(a) - b.get(z) || pos[a] - pos[z]); o[l].forEach((v, i) => pos[v] = i); }
        const c = total(o); if (c < bc) { bc = c; best = o.map(r => r.slice()); stale = 0; } else stale++;
      }
    }
    put(best);
    const x = new Float64Array(N); best.forEach(r => r.forEach((v, i) => x[v] = i - (r.length - 1) / 2));
    const sep = (a, b) => a < n && b < n ? 1 : a < n || b < n ? 0.6 : 0.35;
    const fit = (r, want) => { // least squares subject to minimum separations = isotonic regression after shifting
      let s = 0; const off = r.map((v, i) => i ? s += sep(r[i - 1], v) : 0), bl = [];
      r.forEach((v, i) => { let b = { s: want[i] - off[i], n: 1 }; while (bl.length && bl[bl.length - 1].s / bl[bl.length - 1].n >= b.s / b.n) { const p = bl.pop(); b = { s: b.s + p.s, n: b.n + p.n }; } bl.push(b); });
      let i = 0; for (const b of bl) for (let k = 0; k < b.n; k++, i++) x[r[i]] = b.s / b.n + off[i];
    };
    for (let it = 0; it < 40; it++) { const o = it % 2 ? best.slice().reverse() : best; for (const r of o) fit(r, r.map(v => { const nb = up[v].concat(dn[v]); return nb.length ? nb.reduce((a, u) => a + x[u], 0) / nb.length : x[v]; })); }
    const X = Array.from(x.slice(0, n)), Y = L.slice(0, n);
    declash(X, Y, edgesOf(lat), 60);
    return { x: X, y: Y };
  }
  function declash(x, y, E, iters) { // push nodes sideways off edges they sit on
    const r = 0.26, n = x.length;
    for (let it = 0; it < iters; it++) {
      const f = new Float64Array(n); let any = false;
      for (const [a, b] of E) for (let i = 0; i < n; i++) if (i !== a && i !== b && y[i] > y[a] && y[i] < y[b]) { const ex = x[a] + (x[b] - x[a]) * (y[i] - y[a]) / (y[b] - y[a]), dx = x[i] - ex; if (Math.abs(dx) < r) { const s = (dx || (i % 2 ? 1e-3 : -1e-3)) > 0 ? 1 : -1, p = (r - Math.abs(dx)) * 0.6; f[i] += s * p; f[a] -= s * p * 0.35; f[b] -= s * p * 0.35; any = true; } }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Math.abs(y[i] - y[j]) < 0.5) { const dx = x[j] - x[i]; if (Math.abs(dx) < 0.8) { const p = (0.8 - Math.abs(dx)) / 2, s = dx >= 0 ? 1 : -1; f[i] -= s * p; f[j] += s * p; any = true; } }
      if (!any) break; for (let i = 0; i < n; i++) x[i] += Math.max(-0.5, Math.min(0.5, f[i]));
    }
  }

  // ---------- additive: one vector per meet-irreducible, shared along the chains of a minimum chain cover
  function additive(lat, seed = 1, ms = 500) {
    const n = lat.n, R = rng(seed), irr = []; for (let i = 0; i < n; i++) if (lat.up[i].length === 1) irr.push(i);
    const k = irr.length, below = irr.map(a => irr.map(b => a !== b && lat.supp[a] < lat.supp[b] && sub(lat.ext[a], lat.ext[b])));
    const mt = new Array(k).fill(-1), aug = (a, seen) => { for (let b = 0; b < k; b++) if (below[a][b] && !seen[b]) { seen[b] = 1; if (mt[b] < 0 || aug(mt[b], seen)) { mt[b] = a; return true; } } return false; }; // Dilworth via bipartite matching
    for (let a = 0; a < k; a++) aug(a, new Uint8Array(k));
    const nxt = new Array(k).fill(-1); mt.forEach((a, b) => { if (a >= 0) nxt[a] = b; });
    const chain = new Array(k).fill(-1); let w = 0; for (let a = 0; a < k; a++) if (mt[a] < 0) { for (let b = a; b >= 0; b = nxt[b]) chain[b] = w; w++; }
    const F = lat.ext.map((e, i) => irr.reduce((r, m, q) => (m === i || (lat.supp[i] < lat.supp[m] && sub(e, lat.ext[m])) ? (r.push(q), r) : r), []));
    const E = edgesOf(lat), y = F.map(f => f.length);
    const bot = n > 1 && !lat.down[n - 1].length && lat.up[n - 1].length > 1 ? n - 1 : -1;
    let pull = false; if (bot >= 0) { const mx = Math.max(...lat.up[bot].map(u => y[u])); if (y[bot] - mx > 1) { y[bot] = mx + 1; pull = true; } }
    const place = d => { const x = F.map(f => { let s = 0; for (const q of f) s += d[chain[q]]; return s; }); if (pull) { const u = lat.up[bot]; x[bot] = u.reduce((a, i) => a + x[i], 0) / u.length; } return x; };
    const grid = w > 7 ? 0.5 : 0.25, lim = Math.max(1.5, w * 0.45);
    let best = null, bs = Infinity; const t0 = Date.now(), span = (w - 1) / 2;
    for (let t = 0; t < 400 && (t < 1 || Date.now() - t0 < ms); t++) {
      const perm = [...Array(w).keys()]; if (t || seed > 1) for (let i = w - 1; i > 0; i--) { const j = R() * (i + 1) | 0;[perm[i], perm[j]] = [perm[j], perm[i]]; }
      let d = perm.map(p => { const v = p - span, b = t % 3; return Math.round((b === 0 ? v * Math.min(1, 3 / Math.max(1, span)) : Math.sign(v) * Math.abs(v) ** (b === 1 ? 0.7 : 1.25) * Math.min(1, 2.5 / Math.max(1, span))) / grid) * grid; });
      let s = score(place(d), y, E), better = true;
      while (better && Date.now() - t0 < ms) { better = false; for (let q = 0; q < w; q++) for (const st of [grid, -grid, 2 * grid, -2 * grid, -2 * d[q]]) { if (!st || Math.abs(d[q] + st) > lim) continue; const e = d.slice(); e[q] += st; const z = score(place(e), y, E); if (z < s - 1e-9) { s = z; d = e; better = true; } } for (let q = 0; q < w; q++) for (let r = q + 1; r < w; r++) { const e = d.slice();[e[q], e[r]] = [e[r], e[q]]; const z = score(place(e), y, E); if (z < s - 1e-9) { s = z; d = e; better = true; } } }
      if (s < bs) { bs = s; best = d; }
    }
    return { x: place(best || []), y, chains: w };
  }

  // ---------- Freese: 3-D forces, order-theoretic ranks as height, then pick the best projection angle
  function freese(lat, seed = 1, { attract = 1, repulse = 1 } = {}) {
    const n = lat.n, R = rng(seed), { d, h, H } = depths(lat), y = d.map((v, i) => (v - h[i] + H) / 2), E = edgesOf(lat);
    const X = new Float64Array(n), Z = new Float64Array(n); for (let i = 0; i < n; i++) { const t = 2 * Math.PI * (i * 0.61803 + R() * 0.2), r = i && i < n - 1 ? 1 + R() * 0.4 : 0; X[i] = r * Math.cos(t); Z[i] = r * Math.sin(t); }
    const phases = n > 500 ? [[25, .5, 3], [25, 3, .5], [25, .5, 1.2]] : [[80, .5, 3], [80, 3, .5], [100, .5, 1.2]];
    const cmp = (i, j) => sub(lat.ext[j], lat.ext[i]);
    const inc = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (!cmp(i, j)) inc.push(i, j);
    for (const [it, a, r] of phases) for (let t = 0; t < it; t++) {
      const fx = new Float64Array(n), fz = new Float64Array(n), ka = a * attract * 0.06, kr = r * repulse * 0.12;
      for (const [i, j] of E) { const dx = X[j] - X[i], dz = Z[j] - Z[i]; fx[i] += dx * ka; fz[i] += dz * ka; fx[j] -= dx * ka; fz[j] -= dz * ka; }
      for (let q = 0; q < inc.length; q += 2) { const i = inc[q], j = inc[q + 1], dx = X[j] - X[i], dz = Z[j] - Z[i], dy = y[j] - y[i], e = 0.15 + dx * dx + dz * dz + dy * dy, f = kr / (e * Math.sqrt(e)); fx[i] -= dx * f; fz[i] -= dz * f; fx[j] += dx * f; fz[j] += dz * f; }
      const cool = 1 - 0.7 * t / it; for (let i = 0; i < n; i++) { X[i] += Math.max(-.4, Math.min(.4, fx[i] * cool)); Z[i] += Math.max(-.4, Math.min(.4, fz[i] * cool)); }
    }
    let m = 0; for (const [i, j] of E) m += Math.hypot(X[i] - X[j], Z[i] - Z[j]); m = m / Math.max(1, E.length) || 1; for (let i = 0; i < n; i++) { X[i] *= 1.1 / m; Z[i] *= 1.1 / m; }
    const proj = t => Array.from(X, (v, i) => v * Math.cos(t) + Z[i] * Math.sin(t)); let ba = 0, bs = Infinity;
    for (let q = 0; q < 36; q++) { const s = score(proj(q * Math.PI / 36), y, E); if (s < bs) { bs = s; ba = q * 5; } }
    return { x: proj(ba * Math.PI / 180), y, X: Array.from(X), Z: Array.from(Z), angle: ba };
  }

  // ---------- force: planar, heights fixed by rank; springs + node and edge repulsion
  function force(lat, seed = 1, { attract = 1, repulse = 1 } = {}) {
    const s = freese(lat, seed, { attract, repulse }), x = s.x.slice(), y = s.y, n = lat.n, E = edgesOf(lat);
    for (let t = 0; t < 160; t++) {
      const f = new Float64Array(n), cool = 0.5 * (1 - 0.8 * t / 160);
      for (const [a, b] of E) { const k = (x[b] - x[a]) * 0.12 * attract / Math.max(1, y[b] - y[a]); f[a] += k; f[b] -= k; }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const dy = y[j] - y[i], dx = x[j] - x[i] || 1e-3; if (Math.abs(dy) < 1.2) { const k = 0.22 * repulse * dx / (0.05 + dx * dx + 2 * dy * dy); f[i] -= k; f[j] += k; } }
      for (let i = 0; i < n; i++) x[i] += Math.max(-.5, Math.min(.5, f[i] * cool));
    }
    declash(x, y, E, 80); return { x, y };
  }

  function layout(lat, kind = 'auto', seed = 1, opt = {}) {
    if (lat.n === 1) return { kind: kind === 'auto' ? 'additive' : kind, x: [0], y: [0], crossings: 0, collisions: { c: 0, nodes: [], edges: [] } };
    const E = edgesOf(lat), done = (k, p) => ({ kind: k, ...p, crossings: E.length > 3000 ? null : crossings(p.x, p.y, E), collisions: collisions(p.x, p.y, E) });
    if (kind === 'auto') {
      const l = done('layered', layered(lat, seed, 400)); if (lat.n > 160) return l;
      const a = done('additive', additive(lat, seed, 600)); return a.collisions.c <= l.collisions.c && score(a.x, a.y, E) <= score(l.x, l.y, E) * 1.6 + 4 ? a : l;
    }
    return done(kind, kind === 'layered' ? layered(lat, seed) : kind === 'additive' ? additive(lat, seed, 900) : kind === 'freese' ? freese(lat, seed, opt) : force(lat, seed, opt));
  }

  // ---------- file formats. Plain form: {name, objects:[..], attributes:[..], rows:['0101',..], pos?, maskG?, maskM?}
  const uniq = names => { const s = new Set(); return names.map((v, i) => { let b = String(v ?? '').trim() || '#' + (i + 1), t = b, k = 2; while (s.has(t)) t = b + ' (' + k++ + ')'; s.add(t); return t; }); };
  const plain = (name, objects, attributes, rows, extra) => { if (!objects.length && !attributes.length) throw Error('No objects or attributes found.'); return { name, objects: uniq(objects), attributes: uniq(attributes), rows, ...extra }; };
  function readCXT(t) {
    const L = t.replace(/^\uFEFF/, '').split(/\r?\n/); let i = 0; while (i < L.length && L[i].trim() !== 'B') i++; if (i === L.length) throw Error('Not a Burmeister file: the leading “B” is missing.');
    let j = i + 1; const num = s => /^\s*\d+\s*$/.test(s ?? ''); while (j < L.length && !(num(L[j]) && num(L[j + 1]))) j++; if (j >= L.length) throw Error('Burmeister file: object and attribute counts not found.');
    const name = L.slice(i + 1, j).join(' ').trim(), G = +L[j], M = +L[j + 1]; j += 2; if (L[j]?.trim() === '' && L.length - j > G + M + G) j++;
    const obj = L.slice(j, j + G), att = L.slice(j + G, j + G + M), rows = L.slice(j + G + M, j + 2 * G + M).map(r => r.trim());
    if (rows.length < G || rows.some(r => r.length !== M || /[^xX.]/.test(r))) throw Error(`Burmeister file: expected ${G} rows of ${M} characters (X or .).`);
    return plain(name, obj, att, rows.map(r => r.replace(/[xX]/g, '1').replace(/\./g, '0')));
  }
  // the title line stays blank: the PyPI concepts loader rejects a filled one
  const writeCXT = d => ['B', '', d.objects.length, d.attributes.length, '', ...d.objects, ...d.attributes, ...d.rows.map(r => r.replace(/1/g, 'X').replace(/0/g, '.')), ''].join('\n');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  const unesc = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e] ?? m));
  function readCEX(t) { // small regular subset of XML; no DOM so that it runs in node and workers too
    const block = (s, tag) => { const m = s.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`)); return m ? m[1] : ''; };
    const ctx = block(t, 'Context'); if (!ctx) throw Error('No <Context> element in this .cex file.');
    const at = [...block(ctx, 'Attributes').matchAll(/<Attribute\s[^>]*?Identifier="([^"]*)"[^>]*>([\s\S]*?)<\/Attribute>/g)], ids = new Map(at.map((m, i) => [m[1], i])), M = at.length;
    const nameOf = s => unesc(block(s, 'Name')), bits = s => { const r = new Array(M).fill('0'); for (const m of s.matchAll(/AttributeIdentifier="([^"]*)"/g)) { const i = ids.get(m[1]); if (i !== undefined) r[i] = '1'; } return r.join(''); };
    const objs = [...block(ctx, 'Objects').matchAll(/<Object(?:\s[^>]*)?>([\s\S]*?)<\/Object>/g)].map(m => m[1]);
    const ex = {}, lat = block(t, 'Lattice'), pos = {};
    for (const f of lat.matchAll(/<LineDiagramFigure\s[^>]*Type="Concept"[^>]*>([\s\S]*?)<\/LineDiagramFigure>/g)) { const p = f[1].match(/<Point2D\s+x="([^"]+)"\s+y="([^"]+)"/); if (p) pos[bits(f[1])] = [+p[1], +p[2]]; }
    if (Object.keys(pos).length) ex.pos = pos;
    const mk1 = (tag, n) => { const b = block(lat, tag); if (!b) return; const on = new Set([...b.matchAll(/Identifier="([^"]*)"/g)].map(m => +m[1])); if (on.size && on.size < n) return Array.from({ length: n }, (_, i) => on.has(i) ? '1' : '0').join(''); };
    const a = mk1('AttributeMask', M), g = mk1('ObjectMask', objs.length); if (a) ex.maskM = a; if (g) ex.maskG = g;
    return plain('', objs.map(nameOf), at.map(m => nameOf(m[2])), objs.map(o => bits(block(o, 'Intent'))), ex);
  }
  function writeCEX(d) {
    const ha = r => [...r].map((v, i) => v === '1' ? `<HasAttribute AttributeIdentifier="${i}"/>` : '').join(''), mk2 = (t, m) => m ? `<${t}>${ha(m)}</${t}>` : '';
    const figs = Object.entries(d.pos || {}).map(([k, p]) => `<LineDiagramFigure Type="Concept"><FigureCooords><Point2D x="${Math.round(p[0] * 10) / 10}" y="${Math.round(p[1] * 10) / 10}"/></FigureCooords><Intent>${ha(k)}</Intent></LineDiagramFigure>`).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<ConceptualSystem>\n<Version MajorNumber="1" MinorNumber="0"/>\n<Contexts><Context Identifier="0" Type="Binary">\n<Attributes>\n${d.attributes.map((a, i) => `<Attribute Identifier="${i}"><Name>${esc(a)}</Name></Attribute>`).join('\n')}\n</Attributes>\n<Objects>\n${d.objects.map((o, i) => `<Object><Name>${esc(o)}</Name><Intent>${ha(d.rows[i])}</Intent></Object>`).join('\n')}\n</Objects>\n</Context></Contexts>\n` +
      (figs ? `<Lattices><Lattice>${mk2('AttributeMask', d.maskM)}${mk2('ObjectMask', d.maskG)}<LineDiagram><ConceptFigures>\n${figs}\n</ConceptFigures></LineDiagram></Lattice></Lattices>\n` : '<Lattices/>\n') + '</ConceptualSystem>\n';
  }
  function parseTable(t, delim) { // RFC 4180 with delimiter sniffing
    t = t.replace(/^\uFEFF/, ''); const first = t.split(/\r?\n/).find(l => l.trim()) || ''; delim = delim || ['\t', ';', ',', '|'].map(c => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const R = [[]]; let f = '', q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"' && !f.trim()) { q = true; f = ''; } else if (c === delim) { R[R.length - 1].push(f.trim()); f = ''; } else if (c === '\n') { R[R.length - 1].push(f.trim()); f = ''; R.push([]); } else if (c !== '\r') f += c; }
    R[R.length - 1].push(f.trim()); const rows = R.filter(r => r.some(v => v !== '')); return { delim, rows };
  }
  const YES = new Set(['1', 'x', 'true', '×', '✓']), NO = new Set(['0', '', '.', 'false', '-']);
  function readCSV(t) { // returns a context, or {table} when the cells are many-valued
    const { rows, delim } = parseTable(t); if (rows.length < 2) throw Error('The table needs a header row and at least one object.');
    let head = rows[0], body = rows.slice(1); if (delim === '|') { head = head.slice(0, head[head.length - 1] === '' ? -1 : undefined); }
    const w = head.length; body = body.map(r => Array.from({ length: w }, (_, i) => r[i] ?? ''));
    if (w > 1 && body.every(r => r.slice(1).every(v => YES.has(v.toLowerCase()) || NO.has(v.toLowerCase())))) return plain('', body.map(r => r[0]), head.slice(1), body.map(r => r.slice(1).map(v => YES.has(v.toLowerCase()) ? '1' : '0').join('')));
    return { table: { head, body, delim } };
  }
  const q = (s, d) => new RegExp(`["${d}\\n]`).test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  const writeCSV = (d, sep = ';') => [['', ...d.attributes].map(s => q(s, sep)).join(sep), ...d.objects.map((o, i) => [q(o, sep), ...d.rows[i]].join(sep))].join('\n') + '\n';
  function readOAL(t) { const o = [], a = new Map(), I = []; for (const l of t.split(/\r?\n/)) { if (!l.trim()) continue; const k = l.indexOf(':'); if (k < 0) throw Error('OAL file: each line must read “object: attribute; attribute”.'); o.push(l.slice(0, k)); I.push(l.slice(k + 1).split(';').map(s => s.trim()).filter(Boolean).map(s => { if (!a.has(s)) a.set(s, a.size); return a.get(s); })); } return plain('', o, [...a.keys()], I.map(r => { const b = new Array(a.size).fill('0'); r.forEach(i => b[i] = '1'); return b.join(''); })); }
  const writeOAL = d => d.objects.map((o, i) => o.replace(/[:;\n]/g, ' ') + ':' + d.attributes.filter((_, m) => d.rows[i][m] === '1').map(s => s.replace(/[;\n]/g, ' ')).join(';')).join('\n') + '\n';
  function readJSON(t) { const j = JSON.parse(t); if (!Array.isArray(j.objects) || !Array.isArray(j.properties) || !Array.isArray(j.context)) throw Error('JSON must hold objects, properties and context (the PyPI “concepts” format).'); return plain('', j.objects, j.properties, j.context.map(r => { const b = new Array(j.properties.length).fill('0'); r.forEach(i => b[i] = '1'); return b.join(''); })); }
  const writeJSON = d => JSON.stringify({ objects: d.objects, properties: d.attributes, context: d.rows.map(r => [...r].flatMap((v, i) => v === '1' ? [i] : [])) });
  function read(text, file = '') {
    const ext = (file.match(/\.(\w+)$/) || [])[1]?.toLowerCase(), s = text.replace(/^\uFEFF/, '').trimStart();
    const r = ext === 'cxt' || /^B\s*\r?\n/.test(s) ? readCXT(text) : ext === 'cex' || s.startsWith('<') ? readCEX(text) : ext === 'json' || s.startsWith('{') ? readJSON(text) : ext === 'oal' || (!ext && /^[^;,\t|\n]+:[^\n]*(\n|$)/.test(s)) ? readOAL(text) : readCSV(text);
    if (!r.table && !r.name) r.name = file.replace(/\.\w+$/, ''); return r;
  }

  // ---------- binning, after sklearn's KBinsDiscretizer. Returns k+1 edges; bins are [a, b), the last one closed
  function binEdges(values, k, method) {
    const x = Float64Array.from(values).sort(), n = x.length; if (!n) return []; const lo = x[0], hi = x[n - 1]; if (lo === hi) return [lo, hi];
    let e;
    if (method === 'uniform') return Array.from({ length: k + 1 }, (_, i) => i === k ? hi : lo + (hi - lo) * i / k);
    if (method === 'quantile') e = Array.from({ length: k + 1 }, (_, i) => { const t = n * i, j = Math.floor(t / k); return !i ? lo : i === k ? hi : t % k ? x[j] : (x[j - 1] + x[j]) / 2; }); // averaged inverted CDF, sklearn's default
    else if (method === 'kmeans') { const c = kmeans1d(x, k); e = [lo, ...c.slice(1).map((v, i) => (v + c[i]) / 2), hi]; }
    else throw Error('Unknown binning method ' + method);
    return e.filter((v, i) => !i || v - e[i - 1] > 1e-8);
  }
  // Exact 1-D k-means on sorted data: dynamic programming with divide and conquer, so no starting points and no local optima
  function kmeans1d(x, k) {
    const v = [], w = []; for (const a of x) if (v.length && v[v.length - 1] === a) w[w.length - 1]++; else { v.push(a); w.push(1); }
    const m = v.length; k = Math.min(k, m); const mid = v.reduce((a, b, i) => a + b * w[i], 0) / x.length, W = new Float64Array(m + 1), S = new Float64Array(m + 1), Q = new Float64Array(m + 1);
    for (let i = 0; i < m; i++) { const d = v[i] - mid; W[i + 1] = W[i] + w[i]; S[i + 1] = S[i] + w[i] * d; Q[i + 1] = Q[i] + w[i] * d * d; }
    const cost = (a, b) => { const s = S[b] - S[a]; return Math.max(0, Q[b] - Q[a] - s * s / (W[b] - W[a])); }; // items a..b-1
    let D = new Float64Array(m + 1).fill(Infinity); D[0] = 0; const from = [];
    for (let q = 1; q <= k; q++) {
      const E = new Float64Array(m + 1).fill(Infinity), T = new Int32Array(m + 1), todo = [[q, m, q - 1, m - 1]];
      while (todo.length) { const [a, b, oa, ob] = todo.pop(); if (a > b) continue; const c = (a + b) >> 1; let best = Infinity, at = oa; for (let o = oa; o <= Math.min(ob, c - 1); o++) { const z = D[o] + cost(o, c); if (z < best) { best = z; at = o; } } E[c] = best; T[c] = at; todo.push([a, c - 1, oa, at], [c + 1, b, at, ob]); }
      D = E; from.push(T);
    }
    const c = []; for (let q = k, b = m; q > 0; q--) { const a = from[q - 1][b]; c.unshift(mid + (S[b] - S[a]) / (W[b] - W[a])); b = a; } return c;
  }
  // Shortest number near the cut that sorts the data the same way, so that a label never disagrees with its column
  function neat(c, x) { let lo = -Infinity, hi = Infinity, a = Infinity, b = -Infinity; for (const v of x) { if (v < c) { if (v > lo) lo = v; } else if (v < hi) hi = v; if (v < a) a = v; if (v > b) b = v; } for (let p = 1; p < 16; p++) { const r = +c.toPrecision(p); if (r > lo && r <= hi && Math.abs(r - c) <= (b - a) * .01) return r; } return c; }

  // ---------- conceptual scaling of many-valued tables
  const GAP = /^(|n\/?a|#n\/a|nan|null|\.\.|\.\.\.)$/i, SEPS = [';', '|', ',', '/'];
  const TRUE = /^(1|x|×|✓|true|yes|sim)$/i, FALSE = /^(0|false|no|não|nao)$/i;
  function decimalMark(vals) { // vote on unambiguous numbers; 1.234 and 1,234 alone decide nothing
    let c = 0, p = 0; for (let v of vals) { v = v.replace(/[^\d.,]/g, ''); const nc = v.split(',').length - 1, np = v.split('.').length - 1, tri = /^\d{1,3}[.,]\d{3}$/.test(v); if (nc && np) v.lastIndexOf(',') > v.lastIndexOf('.') ? c++ : p++; else if (nc > 1) p++; else if (np > 1) c++; else if (!tri) { if (nc) c++; if (np) p++; } }
    return c > p ? ',' : p > c ? '.' : null;
  }
  function number(v, mark) { let s = v.replace(/^(R\$|US\$|[$€£])|[\s\u00a0%]/g, '').replace(/^(R\$|US\$|[$€£])/, '').replace(/^\((.+)\)$/, '-$1').replace('−', '-'); s = mark === ',' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? +s : NaN; }
  function profile(table, mark = 'auto') { // one import spec per column, with sensible defaults
    const digits = i => table.body.map(r => r[i]).filter(x => /^[^\p{L}]*\d[^\p{L}]*$/u.test(x.replace(/^(R|US)\$/, ''))), file = decimalMark(table.head.flatMap((_, i) => digits(i))); // columns that cannot tell follow the rest of the file
    return table.head.map((h, i) => {
      const v = table.body.map(r => r[i]), f = v.filter(x => !GAP.test(x)), d = [...new Set(f)], mk1 = mark === 'auto' ? decimalMark(digits(i)) || file || (table.delim === ',' || !f.some(x => x.includes(',')) ? '.' : ',') : mark, nums = v.map(x => GAP.test(x) ? NaN : number(x, mk1)), ok = nums.filter(x => !isNaN(x)), numeric = ok.length > 0 && ok.length >= f.length * .9;
      const bin = d.length > 0 && d.every(x => TRUE.test(x) || FALSE.test(x)), items = q => f.flatMap(x => x.split(q).map(y => y.trim()).filter(Boolean)), sep = numeric || bin ? null : SEPS.find(q => { if (f.filter(x => x.includes(q)).length < f.length * .3) return false; const t = items(q); return t.length >= 1.5 * new Set(t).size && t.every(y => y.length <= 40); });
      const ident = !numeric && d.length > 12 && d.length > f.length * .8;
      return { name: h || 'column ' + (i + 1), mark: mk1, distinct: d.length, missing: v.length - f.length, odd: numeric ? [...new Set(v.filter((x, g) => isNaN(nums[g]) && !GAP.test(x)))] : [], canNum: ok.length > 0, nums, min: ok.length ? ok.reduce((a, b) => a < b ? a : b) : null, max: ok.length ? ok.reduce((a, b) => a > b ? a : b) : null, kind: !d.length ? 'skip' : bin ? 'bin' : numeric ? 'num' : sep ? 'list' : ident ? 'skip' : 'cat', method: numeric && new Set(ok).size <= 5 && ok.length >= 2 * new Set(ok).size ? 'each' : 'quantile', k: 4, enc: 'bin', cuts: [], top: 20, sep: sep || ',' };
    });
  }
  function nameColumn(table) { const U = table.head.map((_, i) => { const v = table.body.map(r => r[i]); return v.every(x => x !== '') && new Set(v).size === v.length; }), text = i => table.body.some(r => isNaN(number(r[i], '.')) && isNaN(number(r[i], ','))); const t = U.findIndex((u, i) => u && text(i)); return t >= 0 ? t : U[0] && (!table.head[0] || /^(id|key|code|c[oó]d.*|name|nome|year|ano)$/i.test(table.head[0])) ? 0 : -1; }
  function cutsOf(s) { const x = s.nums.filter(v => !isNaN(v)); return s.method === 'own' ? [...new Set(s.cuts)].sort((a, b) => a - b) : s.method === 'each' ? [] : [...new Set(binEdges(x, s.k, s.method).slice(1, -1).map(c => neat(c, x)))]; }
  function expand(table, i, s, gaps = false) { // attributes made from one column: {out: [[name, [bool]]], dropped}
    const v = table.body.map(r => r[i]), out = [], n = s.name; let dropped = 0; const put = (name, bits) => { if (!bits.some(Boolean) || out.some(o => o[1].every((b, g) => b === bits[g]))) dropped++; else out.push([name, bits]); };
    const freq = xs => { const m = new Map(); for (const x of xs) m.set(x, (m.get(x) || 0) + 1); return m; }, pickTop = m => { const all = [...m.keys()]; if (all.length <= s.top) return [all, []]; const k = new Set([...all].sort((a, b) => m.get(b) - m.get(a)).slice(0, s.top)); return [all.filter(x => k.has(x)), all.filter(x => !k.has(x))]; };
    if (s.kind === 'skip') return { out, dropped };
    if (s.kind === 'bin') out.push([n, v.map(x => TRUE.test(x))]);
    if (s.kind === 'cat') { const [keep, rest] = pickTop(freq(v.filter(x => !GAP.test(x)))), r = new Set(rest); for (const d of keep) out.push([n + ': ' + d, v.map(x => x === d)]); if (rest.length) out.push([`${n}: other (${rest.length})`, v.map(x => r.has(x))]); }
    if (s.kind === 'list') { const L = v.map(x => GAP.test(x) ? [] : [...new Set(x.split(s.sep).map(y => y.trim()).filter(Boolean))]), [keep, rest] = pickTop(freq(L.flat())), r = new Set(rest); for (const d of keep) out.push([n + ': ' + d, L.map(x => x.includes(d))]); if (rest.length) out.push([`${n}: other (${rest.length})`, L.map(x => x.some(y => r.has(y)))]); }
    if (s.kind === 'num') {
      const x = s.nums; // NaN fails every comparison, so gaps get no cross
      if (s.method === 'each') { const u = [...new Set(x.filter(a => !isNaN(a)))].sort((a, b) => a - b).slice(0, 200); if (s.enc === 'bin') u.forEach(c => put(`${n} = ${c}`, x.map(a => a === c))); if (s.enc === 'le' || s.enc === 'both') u.slice(0, -1).forEach(c => put(`${n} ≤ ${c}`, x.map(a => a <= c))); if (s.enc === 'ge' || s.enc === 'both') u.slice(1).forEach(c => put(`${n} ≥ ${c}`, x.map(a => a >= c))); }
      else { const c = cutsOf(s), m = c.length; if (s.enc === 'bin' && m) { put(`${n} < ${c[0]}`, x.map(a => a < c[0])); for (let q = 1; q < m; q++) put(`${n} [${c[q - 1]}, ${c[q]})`, x.map(a => a >= c[q - 1] && a < c[q])); put(`${n} ≥ ${c[m - 1]}`, x.map(a => a >= c[m - 1])); } if (s.enc === 'le' || s.enc === 'both') c.forEach(t => put(`${n} < ${t}`, x.map(a => a < t))); if (s.enc === 'ge' || s.enc === 'both') c.forEach(t => put(`${n} ≥ ${t}`, x.map(a => a >= t))); }
    }
    if (gaps) { const g = v.map((x, r) => GAP.test(x) || (s.kind === 'num' && isNaN(s.nums[r]))); if (g.some(Boolean)) out.push([n + ': missing', g]); }
    return { out, dropped };
  }
  function scale(table, specs, { id = -1, gaps = false } = {}) {
    const cols = specs.flatMap((s, i) => i === id ? [] : expand(table, i, s, gaps).out); if (!cols.length) throw Error('Nothing to import: every column is skipped or constant.');
    return plain('', table.body.map((r, g) => id >= 0 ? r[id] : String(g + 1)), cols.map(c => c[0]), table.body.map((_, g) => { let t = ''; for (const c of cols) t += c[1][g] ? '1' : '0'; return t; }));
  }

  return { words, mk, has, add, del, full, and, or, minus, sub, eq, count, list, of, key, context, fromBits, intent, extent, closure, mask, enumerate, countConcepts, lattice, icebergFor, close, nextClosure, stemBase, luxenburger, arrows, groups, reducible, exploreStep, edgesOf, crossings, collisions, layout, uniq, read, readCXT, writeCXT, readCEX, writeCEX, readCSV, writeCSV, readOAL, writeOAL, readJSON, writeJSON, binEdges, kmeans1d, profile, nameColumn, cutsOf, expand, scale, esc };
})();
if (typeof module !== 'undefined') module.exports = FCA;
