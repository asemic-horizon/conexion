// node test/import.test.js: binning against sklearn's KBinsDiscretizer (bins_oracle.json), then import rules
const F = require('../src/engine.js'), A = require('assert'), O = JSON.parse(require('fs').readFileSync(__dirname + '/bins_oracle.json'));
const code = (x, c) => x.map(v => c.filter(t => v >= t).length), sse = (x, g) => { const m = {}; x.forEach((v, i) => (m[g[i]] = m[g[i]] || []).push(v)); return Object.values(m).reduce((a, q) => { const u = q.reduce((s, v) => s + v, 0) / q.length; return a + q.reduce((s, v) => s + (v - u) ** 2, 0); }, 0); };
let same = 0, better = 0;
for (const o of O) for (const s of ['uniform', 'quantile', 'kmeans']) if (o[s]) {
  const e = F.binEdges(o.x, o.k, s), g = code(o.x, e.slice(1, -1)), tol = 1e-9 * Math.max(1, ...o.x.map(Math.abs));
  if (s !== 'kmeans') { A.equal(e.length, o[s].edges.length, s); const srt = [...o.x].sort((a, b) => a - b), n = srt.length;
    // sklearn's percentile levels carry float error (n·p = 28.000000000000004), so on exact splits it may return the next data point instead of the midpoint
    e.forEach((v, i) => A(Math.abs(v - o[s].edges[i]) <= tol || (s === 'quantile' && srt.some((q, j) => j && Math.abs(o[s].edges[i] - q) <= tol && Math.abs(v - (q + srt[j - 1]) / 2) <= tol)), s)); A.deepEqual(g, o[s].code, s + ' membership'); }
  else { const a = sse(o.x, g), b = sse(o.x, o[s].code); A(a <= b * (1 + 1e-6) + 1e-9, `k-means ${a} > ${b}`); a < b * (1 - 1e-6) ? better++ : same++; }
  // labels are rounded, membership is not
  const spec = { nums: o.x, method: s, k: o.k }; A.deepEqual(code(o.x, F.cutsOf(spec)).map((v, _, all) => [...new Set(all)].sort((p, q) => p - q).indexOf(v)), g.map((v, _, all) => [...new Set(all)].sort((p, q) => p - q).indexOf(v)), 'neat ' + s);
}
// exact k-means against brute force
for (let t = 0; t < 200; t++) { const n = 3 + t % 7, x = Array.from({ length: n }, () => Math.round(Math.random() * 40) / 4).sort((a, b) => a - b), k = 2 + t % 2; if (new Set(x).size < k) continue; let b = Infinity; for (let i = 1; i < n; i++) for (let j = k === 2 ? n : i + 1; j <= (k === 2 ? n : n - 1); j++) b = Math.min(b, sse(x, x.map((_, q) => q < i ? 0 : q < j ? 1 : 2))); A(Math.abs(sse(x, code(x, F.binEdges(x, k, 'kmeans').slice(1, -1))) - b) < 1e-9); }
const read = t => F.read(t).table, get = (t, o, f) => { const T = read(t), P = F.profile(T); f && f(P); return F.scale(T, P, { id: F.nameColumn(T), ...o }); };
let T = read('UF;PIB;regiao;tags;ativo;pop\nSP;R$ 1.062,1;SE;a, b;sim;1.234\nBA;24,8;NE;b;não;2.500\nRS;NA;S;a, c;sim;3.100\nAM;28,0;N;a, b;não;900\nRJ;55,0;SE;c, b;sim;1.000'), P = F.profile(T);
A.deepEqual(P.map(p => p.kind), ['cat', 'num', 'cat', 'list', 'bin', 'num']); A.equal(F.nameColumn(T), 0); A.deepEqual([P[1].nums[0], P[1].max, P[1].missing], [1062.1, 1062.1, 1]); A.equal(P[5].max, 3100); A.equal(F.profile(T, '.')[5].max, 900); // 1.234 follows the file's decimal comma

A.deepEqual(F.expand(T, 2, P[2]).out.map(o => o[0]), ['regiao: SE', 'regiao: NE', 'regiao: S', 'regiao: N']); A.deepEqual(F.expand(T, 3, P[3]).out.map(o => o[0]), ['tags: a', 'tags: b', 'tags: c']); // N and S are regions, not no and yes
A.deepEqual(F.expand(T, 1, P[1], true).out.pop(), ['PIB: missing', [false, false, true, false, false]]);
for (const enc of ['bin', 'ge', 'le', 'both']) { const o = F.expand(T, 1, { ...P[1], method: 'quantile', k: 2, enc }).out; A.equal(o.length, enc === 'bin' || enc === 'both' ? 2 : 1); A(o.every(q => !q[1][2])); }
A.deepEqual(F.expand(T, 1, { ...P[1], method: 'own', cuts: [50, 26] }).out.map(o => o[0]), ['PIB < 26', 'PIB [26, 50)', 'PIB ≥ 50']);
A.equal(F.expand(T, 1, { ...P[1], method: 'uniform', k: 4 }).dropped, 2); // empty bins make no attributes
const many = 'n,c\n' + Array.from({ length: 60 }, (_, i) => `r${i},v${i % 30 < 25 ? i % 5 : i % 30}`).join('\n'); A.deepEqual(F.expand(read(many), 1, { ...F.profile(read(many))[1], top: 5 }).out.map(o => o[0]).slice(-1), ['c: other (5)']);
A.equal(F.profile(read('a,b\nx,"1,234.5"\ny,"2,000"'))[1].max, 2000); A.equal(F.profile(read('a,b\nx,1.5\ny,oops\n' + 'z,2\n'.repeat(20)))[1].odd[0], 'oops'); A.equal(F.nameColumn(read('x,y\n1,5\n2,5')), -1);
A.equal(get('a,b\nx,1\ny,2\nz,3\nw,9\nv,8\nu,7').rows.length, 6);
let t0 = Date.now(); F.binEdges(Array.from({ length: 20000 }, Math.random), 20, 'kmeans'); console.log(`binning ok (${O.length} samples; k-means equals sklearn on ${same}, beats it on ${better}; 20,000 rows in ${Date.now() - t0} ms)`);
