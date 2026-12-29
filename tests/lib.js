// Shared by the rules tests (macOS jsc)
let passed = 0, failed = 0; const ok = (n, c, d) => { if (c) passed++; else { failed++; print('FAIL ' + n + (d === undefined ? '' : '  ' + (typeof d === 'string' ? d : JSON.stringify(d)))); } };
const eq = (n, a, b) => ok(n, JSON.stringify(a) === JSON.stringify(b), {got: a, want: b});
const at = (x, y) => y * E.W + x, PL = {m: 1, g: 2, i: 3};
// A test map of its own: meadow everywhere, villages where the drawing has letters V-Z. Drawn from its top left corner.
let mapN = 0;
function scene(rows, own, o = {}){
  const id = '_' + mapN++, big = [...Array(E.H)].map((_, y) => [...Array(E.W)].map((_, x) => (rows[y] || '')[x] || '.')), m = {id, name: id, line: '', rows, terrain: '', vill: [], starts: [], gates: o.gates || []}, vat = {};
  big.flat().forEach((c, i) => { if (/[V-Z]/.test(c)) { if (vat[c] == null) { vat[c] = m.vill.length; m.vill.push({cells: [], near: []}); } m.vill[vat[c]].cells.push(i); m.terrain += 'v'; } else m.terrain += c === '~' ? '~' : '.'; });
  for (const v of m.vill) v.near = [...new Set(v.cells.flatMap(i => E.NEAR[i]))].filter(i => m.terrain[i] === '.'); m.open = [...m.terrain].map(c => c === '.'); Object.defineProperty(E.MAPS, id, {value: m, enumerable: false});
  const n = o.n || 2, S = E.newGame({gid: 'test' + mapN, n, map: 'a', x: o.x || 0}); S.map = id; const b = S.b = {c: Array(E.N).fill(0), p: Array(E.N).fill(-1), pr: [], v: m.vill.map(() => -1), left: Array(n).fill(o.towers || 24)};
  big.flat().forEach((c, i) => { if (PL[c]) b.c[i] = PL[c]; });
  for (let i = 0; i < E.N; i++) if (b.c[i] && b.p[i] < 0) { const k = b.pr.length, cells = [i]; b.p[i] = k; for (let q = 0; q < cells.length; q++) for (const z of E.NEAR[cells[q]]) if (b.p[z] < 0 && b.c[z] === b.c[i]) { b.p[z] = k; cells.push(z); }
    const w = Object.entries(own || {}).find(([s, l]) => l.some(([x, y]) => cells.includes(at(x, y)))), t = cells.length < 2 ? 0 : cells.length >= 5 ? 2 : 1; if (t && !w) throw new Error('nobody owns the garden at ' + i); b.pr.push([b.c[i], w ? E.idx(w[0]) : -1, t, cells.length, w ? at(...w[1].find(([x, y]) => cells.includes(at(x, y)))) : i]); if (w) b.left[E.idx(w[0])] -= t; }
  for (const [c, w] of Object.entries(o.vill || {})) { b.v[vat[c]] = E.idx(w); b.left[E.idx(w)]--; }
  if (o.left) for (const [w, k] of Object.entries(o.left)) b.left[E.idx(w)] = k;
  S.on = S.cur = o.on || 'A'; S.first = 'A'; S.ask = {k: 'place', w: S.on}; S.hand = {}; for (const w of E.seatsOf(S)) S.hand[w] = [0, 3, 5]; if (o.hand) S.hand[S.on] = o.hand.slice(); return S;
}
const KIND = (a, b) => E.KINDS.findIndex(([x, y]) => x === a && y === b);
// Lays plants p and q on two neighbouring spaces, however the tile has to be turned
function code(S, p, x, y, q, x2, y2){ let a = at(x, y), b = at(x2, y2), P1 = PL[p], Q = PL[q]; if (P1 > Q) { [a, b] = [b, a]; [P1, Q] = [Q, P1]; } const dir = [0, 1, 2, 3].find(d => E.step(a, d) === b); return E.enc(KIND(P1, Q), a, dir); }
function lay(S, ...t){ const c = code(S, ...t), k = E.dec(c).kind; if (!S.hand[S.cur].includes(k)) { S.hand[S.cur] = [k, ...S.hand[S.cur].slice(1)].sort(); } return E.apply(S, c); }
const no = (S, ...t) => { const c = code(S, ...t), z = E.dec(c); return E.why(S, z.kind, z.a, z.dir); };
const owns = (S, x, y) => { const g = E.garden(S, at(x, y)); return g ? [g.w, g.towers, g.size] : null; }, vil = (S, v = 0) => S.b.v[v] < 0 ? null : E.SEATS[S.b.v[v]];
