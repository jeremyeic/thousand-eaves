// ===== ENGINE: the rules of Thousand Eaves. DESIGN.md says them in words. No screen, no sound, no clock; every device gets the same result. =====
const E = (() => {
const W = 12, H = 14, N = W * H, SEATS = ['A', 'B', 'C', 'D'], PLANT = {m: 1, g: 2, i: 3}, KINDS = [[1, 1], [2, 2], [3, 3], [1, 2], [1, 3], [2, 3]], EACH = 12, HAND = 3, GREAT = 5;
const X = {OPEN: 1, GATES: 2, EVEN: 16}, rounds = x => (x >> 2 & 3) + 1, TOWERS = {2: 24, 3: 19, 4: 15};
// The option "even start": how many towers fewer the first, second, third and fourth to play have to place. Measured: tests/run_balance.py
const EVEN = {2: [0, 1], 3: [0, 0, 1], 4: [0, 0, 1, 1]}, start = (S, w) => TOWERS[S.n] - (S.x & X.EVEN ? EVEN[S.n][(idx(w) - idx(S.first) + S.n) % S.n] : 0);
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const NEAR = [...Array(N)].map((_, i) => { const x = i % W, y = i / W | 0, o = []; for (let d = 0; d < 4; d++) { const a = x + DX[d], b = y + DY[d]; if (a >= 0 && a < W && b >= 0 && b < H) o.push(b * W + a); } return o; });   // the spaces beside each space
const step = (i, d) => { const x = i % W + DX[d], y = (i / W | 0) + DY[d]; return x < 0 || x >= W || y < 0 || y >= H ? -1 : y * W + x; };
const MAPS = {}; for (const [id, name, line, src] of MAPS_SRC) {
  const rows = src.trim().split('\n'), all = rows.join(''), m = {id, name, line, rows, terrain: '', vill: [], starts: [], gates: []}, at = {};
  if (rows.length !== H || rows.some(r => r.length !== W)) throw new Error('map ' + id + ' has the wrong size');
  [...all].forEach((c, i) => { if (/[A-Z]/.test(c)) { if (at[c] == null) { at[c] = m.vill.length; m.vill.push({cells: [], near: []}); } m.vill[at[c]].cells.push(i); m.terrain += 'v'; } else { if (PLANT[c]) m.starts.push([i, PLANT[c]]); if (c === '*') m.gates.push(i); m.terrain += c === '~' || c === '^' ? c : '.'; } });
  for (const v of m.vill) v.near = [...new Set(v.cells.flatMap(i => NEAR[i]))].filter(i => m.terrain[i] === '.'); m.open = [...m.terrain].map(c => c === '.'); MAPS[id] = m;
}
// ---------- luck: one number that every device turns the same way ----------
const hash = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h || 1; };
const roll = (S, n) => { let a = S.rng = (S.rng + 0x6D2B79F5) >>> 0; a = Math.imul(a ^ a >>> 15, a | 1); a ^= a + Math.imul(a ^ a >>> 7, a | 61); return ((a ^ a >>> 14) >>> 0) % n; };
// ---------- the land: b is everything on the map ----------
const copyB = b => ({c: b.c.slice(), p: b.p.slice(), pr: b.pr.map(q => q && q.slice()), v: b.v.slice(), left: b.left.slice()});
const seatsOf = S => SEATS.slice(0, S.n), idx = w => SEATS.indexOf(w);
const enc = (kind, a, dir) => { const [x, y] = KINDS[kind]; if (x === y && dir > 1) { a = step(a, dir); dir -= 2; } return 'p' + kind + a.toString(36).padStart(2, '0') + dir; };
const dec = c => { const kind = +c[1], a = parseInt(c.slice(2, 4), 36), dir = +c[4]; return {kind, a, dir, b: a < N ? step(a, dir) : -1, ca: KINDS[kind][0], cb: KINDS[kind][1]}; };
// The gardens and patches of one plant that a set of new spaces touches
function touched(b, plant, cells){ const o = []; for (const c of cells) for (const k of NEAR[c]) if (b.c[k] === plant) { const i = b.p[k]; if (!o.includes(i)) o.push(i); } return o; }
// Who owns what a join makes: a seat number; -1 when no garden is there yet; 'greats' or 'tie' when it isn't allowed
function owner(b, list){
  let great = -1, gn = 0; const sum = [0, 0, 0, 0]; let any = false;
  for (const i of list) { const q = b.pr[i]; if (q[1] < 0) continue; any = true; sum[q[1]] += q[3]; if (q[3] >= GREAT) { gn++; great = q[1]; } }
  if (!any) return -1; if (gn > 1) return 'greats'; if (gn) return great; const top = Math.max(...sum); return sum.filter(n => n === top).length > 1 ? 'tie' : sum.indexOf(top);
}
// '' when a tile may lie there, else what is in the way
function why(S, kind, a, dir){ const m = MAPS[S.map], t = a < 0 || a >= N ? -1 : step(a, dir); if (t < 0 || !m.open[a] || !m.open[t]) return 'off'; return whyB(S.b, KINDS[kind][0], KINDS[kind][1], a, t); }
function whyB(b, ca, cb, a, t){
  if (b.c[a] || b.c[t]) return 'built'; if (!NEAR[a].some(k => b.c[k]) && !NEAR[t].some(k => b.c[k])) return 'alone';
  if (ca === cb) { const o = owner(b, touched(b, ca, [a, t])); return typeof o === 'string' ? o : ''; }
  const o = owner(b, touched(b, ca, [a])); if (typeof o === 'string') return o; const u = owner(b, touched(b, cb, [t])); return typeof u === 'string' ? u : '';
}
// Every legal place for these kinds. The two halves of a mixed tile never matter to each other, so each space is judged once per plant.
function places(map, b, kinds){
  const m = MAPS[map], out = [], ks = [...new Set(kinds)].sort(), ok = [null, [], [], []], fits = (plant, i) => { const l = ok[plant]; return l[i] === undefined ? l[i] = typeof owner(b, touched(b, plant, [i])) !== 'string' : l[i]; };
  const edge = i => NEAR[i].some(k => b.c[k]);
  for (let a = 0; a < N; a++) { if (!m.open[a] || b.c[a]) continue; const ea = edge(a);
    for (let d = 0; d < 2; d++) { const t = step(a, d); if (t < 0 || !m.open[t] || b.c[t] || !ea && !edge(t)) continue;
      for (const k of ks) { const [x, y] = KINDS[k]; if (x === y) { if (typeof owner(b, touched(b, x, [a, t])) !== 'string') out.push(enc(k, a, d)); } else { if (fits(x, a) && fits(y, t)) out.push(enc(k, a, d)); if (fits(x, t) && fits(y, a)) out.push(enc(k, t, d + 2)); } } } }
  return out;
}
const anyPlace = (map, b, kinds) => kinds.length > 0 && places(map, b, kinds).length > 0;
// How many towers each seat has on the gardens touching a village
function tallyB(map, b, v){ const o = b.left.map(() => 0), seen = []; for (const k of MAPS[map].vill[v].near) { const i = b.p[k]; if (i < 0 || seen.includes(i)) continue; seen.push(i); const q = b.pr[i]; if (q[1] >= 0) o[q[1]] += q[2]; } return o; }
// Puts a tile on the land and settles it. Changes b, tells fx, and returns the seat that placed its last tower, or -1.
function settle(map, b, w, kind, a, t, fx){
  const [ca, cb] = KINDS[kind], n = b.left.length, turn = [...Array(n)].map((_, i) => (w + i) % n), up = [];
  b.c[a] = ca; b.c[t] = cb;
  const parts = ca === cb ? [[ca, [a, t]]] : [[ca, [a]], [cb, [t]]];
  for (const [plant, cells] of parts) {
    const list = touched(b, plant, cells).filter(i => i >= 0), gs = list.filter(i => b.pr[i][1] >= 0), o = owner(b, list), add = cells.length + list.reduce((s, i) => s + (b.pr[i][1] < 0 ? b.pr[i][3] : 0), 0);
    let i, q;
    if (!gs.length) {                                                       // nothing but patches here
      const size = add; i = list.length ? list[0] : b.pr.length; q = b.pr[i] = [plant, -1, 0, size, cells[0]]; if (size > 1) { q[1] = w; up.push(i); }
    } else {
      const mine = gs.filter(k => b.pr[k][1] === o).sort((x, y) => b.pr[y][3] - b.pr[x][3] || x - y); i = mine[0]; q = b.pr[i]; const from = q[3], size = gs.reduce((s, k) => s + b.pr[k][3], 0) + add;
      if (gs.length > 1) { fx.push({k: 'join', w: SEATS[o], i, plant, at: q[4], gone: gs.filter(k => k !== i)});
        for (const k of gs) if (k !== i) { const z = b.pr[k]; b.left[z[1]] += z[2]; fx.push({k: 'back', w: SEATS[z[1]], at: z[4], n: z[2]}); } }
      q[3] = size; fx.push({k: 'grow', w: SEATS[o], i, at: q[4], from, to: size}); if (size >= GREAT && q[2] < 2) up.push(i);
    }
    for (const k of list) if (k !== i) b.pr[k] = null; for (let c = 0; c < N; c++) if (list.includes(b.p[c]) && b.p[c] !== i) b.p[c] = i; for (const c of cells) b.p[c] = i;
  }
  const put = o => { b.left[o]--; return b.left[o] <= 0; };
  for (const o of turn) for (const i of up) { const q = b.pr[i]; if (q[1] !== o) continue; while (q[2] < (q[3] >= GREAT ? 2 : 1)) { q[2]++; const last = put(o); fx.push({k: 'tower', w: SEATS[o], at: q[4], n: q[2], i}); if (last) return o; } }
  const won = []; MAPS[map].vill.forEach((_, v) => { const c = tallyB(map, b, v), top = Math.max(...c); if (!top || c.filter(z => z === top).length > 1) return; const o = c.indexOf(top); if (b.v[v] !== o) won.push([o, v]); });
  for (const o of turn) for (const [z, v] of won) { if (z !== o) continue; const was = b.v[v]; if (was >= 0) { b.left[was]++; fx.push({k: 'back', w: SEATS[was], at: MAPS[map].vill[v].cells[0], n: 1, v}); } b.v[v] = o; const last = put(o); fx.push({k: 'take', w: SEATS[o], v, from: was >= 0 ? SEATS[was] : null}); if (last) return o; }
  return -1;
}
// ---------- a game ----------
const mapAt = S => { const L = Object.keys(MAPS); return L[(L.indexOf(S.map) + 1) % L.length]; };        // the long road goes on to the next letter
function deal(S){
  const m = MAPS[S.map], b = S.b = {c: Array(N).fill(0), p: Array(N).fill(-1), pr: [], v: m.vill.map(() => -1), left: seatsOf(S).map(w => start(S, w))};
  for (const [i, plant] of m.starts) { b.c[i] = plant; b.p[i] = b.pr.length; b.pr.push([plant, -1, 0, 1, i]); }
  const d = S.deck = KINDS.flatMap((_, k) => Array(EACH).fill(k)); for (let i = d.length - 1; i > 0; i--) { const j = roll(S, i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  S.hand = {}; for (const w of seatsOf(S)) S.hand[w] = d.splice(-HAND).sort(); S.show = S.x & X.OPEN ? d.splice(-3) : null; S.need = 0; S.twice = false;
}
function newGame({gid, n = 2, map = 'a', x = 0}){
  if (!TOWERS[n] || !MAPS[map] || x < 0 || x > 31) throw new Error('no such game'); const S = {v: 0, n, map, x, rng: hash('eaves:' + gid), round: 0, sum: {}, past: [], fx: [], over: null, by: null}; for (const w of seatsOf(S)) S.sum[w] = 0;
  S.first = SEATS[roll(S, n)]; deal(S); S.on = S.cur = S.first; S.ask = {k: 'place', w: S.on}; return S;
}
const drawable = S => S.deck.length + (S.show ? S.show.filter(k => k != null).length : 0);
function legal(S){
  if (S.over || !S.cur) return []; const h = S.hand[S.cur];
  switch (S.ask.k) { case 'place': return places(S.map, S.b, h); case 'more': return [...places(S.map, S.b, h), 'n']; case 'end': return ['e']; case 'next': return ['w'];
    case 'draw': return [...(S.show || []).flatMap((k, i) => k == null ? [] : ['d' + i]), ...(S.deck.length ? ['d3'] : [])]; } return [];
}
const isLegal = (S, c) => { if (c[0] !== 'p') return legal(S).includes(c); if (!/^p[0-5][0-9a-z]{2}[0-3]$/.test(c) || S.over || S.ask.k !== 'place' && S.ask.k !== 'more') return false; const t = dec(c); return S.hand[S.cur].includes(t.kind) && enc(t.kind, t.a, t.dir) === c && !why(S, t.kind, t.a, t.dir); };
function finish(S, win, cause){                                             // a map is over; with a long road the next one may follow
  const left = {}; for (const w of seatsOf(S)) { left[w] = S.b.left[idx(w)]; S.sum[w] += left[w]; } S.past.push({map: S.map, left, win});
  if (S.round + 1 < rounds(S.x)) { const L = seatsOf(S), from = idx(S.first), order = L.map((_, i) => L[(from + 1 + i) % S.n]), most = Math.max(...L.map(w => S.sum[w])), w = order.find(z => S.sum[z] === most); S.fx.push({k: 'over', win, why: cause, more: true}); S.on = S.cur = w; S.ask = {k: 'next', w}; return; }
  if (rounds(S.x) > 1) { const L = seatsOf(S), low = Math.min(...L.map(w => S.sum[w])); win = L.filter(w => S.sum[w] === low); cause = 'sum'; }
  S.over = {win, why: cause}; S.cur = null; S.ask = null; S.fx.push({k: 'over', win, why: cause});
}
function pass(S){                                                           // on to the next player who can place something
  for (let i = 1; i <= S.n; i++) { const w = SEATS[(idx(S.on) + i) % S.n]; if (anyPlace(S.map, S.b, S.hand[w])) { S.on = S.cur = w; S.ask = {k: 'place', w}; S.need = 0; S.twice = false; return; } S.fx.push({k: 'pass', w}); }
  S.fx = S.fx.filter(f => f.k !== 'pass'); const low = Math.min(...S.b.left); finish(S, seatsOf(S).filter(w => S.b.left[idx(w)] === low), 'full');
}
const toDraw = S => { S.need = Math.min(HAND - S.hand[S.on].length, drawable(S)); S.ask = {k: S.need ? 'draw' : 'end', w: S.on}; };
function apply(S0, code){
  if (!isLegal(S0, code)) throw new Error('not allowed now: ' + code);
  const S = Object.assign({}, S0, {v: S0.v + 1, fx: [], by: S0.cur, hand: Object.assign({}, S0.hand), sum: Object.assign({}, S0.sum), past: S0.past.slice(), ask: Object.assign({}, S0.ask)}), w = S.cur;
  if (code[0] === 'p') {
    const t = dec(code), again = S.ask.k === 'more', m = MAPS[S.map]; S.b = copyB(S0.b); const h = S.hand[w] = S.hand[w].slice(); h.splice(h.indexOf(t.kind), 1); if (again) S.twice = true;
    S.fx.push({k: 'place', w, kind: t.kind, a: t.a, b: t.b}); const last = settle(S.map, S.b, idx(w), t.kind, t.a, t.b, S.fx); if (last >= 0) { finish(S, [SEATS[last]], 'last'); return S; }
    const gate = S.x & X.GATES && !S.twice ? m.gates.find(g => g === t.a || g === t.b) : null;
    if (gate != null) { S.fx.push({k: 'gate', w, at: gate}); if (anyPlace(S.map, S.b, h)) { S.ask = {k: 'more', w}; return S; } } toDraw(S); return S;
  }
  if (code === 'n') { toDraw(S); return S; } if (code === 'e') { pass(S); return S; }
  if (code === 'w') { S.map = mapAt(S); S.round++; S.first = w; deal(S); S.on = S.cur = w; S.ask = {k: 'place', w}; S.fx.push({k: 'next', map: S.map}); return S; }
  const k = +code[1]; let got; S.deck = S.deck.slice(); if (k === 3) got = S.deck.pop(); else { S.show = S.show.slice(); got = S.show[k]; S.show[k] = S.deck.length ? S.deck.pop() : null; }
  S.hand[w] = [...S.hand[w], got].sort(); S.fx.push({k: 'draw', w, from: k}); if (--S.need > 0 && drawable(S)) return S; pass(S); return S;
}
// ---------- what others ask ----------
function garden(S, at){ const i = S.b.p[at]; if (i == null || i < 0) return null; const q = S.b.pr[i], cells = []; S.b.p.forEach((k, c) => { if (k === i) cells.push(c); }); return {i, plant: q[0], w: q[1] < 0 ? null : SEATS[q[1]], towers: q[2], size: q[3], at: q[4], cells}; }
const tally = (S, v) => { const o = {}; tallyB(S.map, S.b, v).forEach((n, i) => { o[SEATS[i]] = n; }); return o; }, villAt = (S, at) => MAPS[S.map].vill.findIndex(v => v.cells.includes(at)), left = (S, w) => S.b.left[idx(w)];
return {W, H, N, SEATS, KINDS, EACH, HAND, GREAT, X, TOWERS, EVEN, start, NEAR, MAPS, rounds, step, enc, dec, why, whyB, places, owner, touched, settle, copyB, tallyB, newGame, legal, isLegal, apply, garden, tally, villAt, left, seatsOf, idx, drawable, hash};
})();
