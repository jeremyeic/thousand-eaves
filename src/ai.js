// ===== AI: the computer players and the advice. Needs maps.js and engine.js. =====
// A seat knows only AI.view. What a tile does is found out by asking the engine (E.places, E.settle), so there is no second copy of the rules.
// Work is counted in tiles tried, not in milliseconds: every device finds the same move for the same view.
const AI = (() => {
const names = ['Tavi', 'Orrel', 'Mirren', 'Selka', 'Bodwin', 'Fennel', 'Juniper'];
const levels = [['Gardener', 'Plants what looks nice and minds its own towers.'], ['Builder', 'Guards its gardens and counts the villages.'], ['Master', 'Thinks about what you could do next, and gets there first.']];
const {SEATS, KINDS, NEAR, X, HAND} = E, PLANTS = ['', 'maple', 'grain', 'iris'];
const seeded = seed => { let s = seed | 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------- what a seat may know ----------
// Everything on the map and in the open is copied. What lies face down (the pile and the other hands) is pooled, sorted so that its real order leaves
// no trace, and dealt again by a seed made of the public part. So a view is a whole state the engine can work with, and says nothing it shouldn't.
const OPEN = ['v', 'n', 'map', 'x', 'round', 'on', 'cur', 'first', 'by', 'show', 'need', 'twice', 'ask', 'sum', 'past', 'over'], clone = o => o == null ? null : JSON.parse(JSON.stringify(o));
function view(S, w){
  const V = {}; for (const k of OPEN) V[k] = clone(S[k]); V.b = E.copyB(S.b); V.seat = w; V.fx = []; V.rng = 1;
  const pool = S.deck.slice(), size = {}; for (const o of E.seatsOf(S)) { size[o] = S.hand[o].length; if (o !== w) pool.push(...S.hand[o]); } pool.sort((a, z) => a - z);
  V.unseen = [0, 0, 0, 0, 0, 0]; for (const k of pool) V.unseen[k]++;                // how many of each kind are still face down: anyone who watched can count that
  const rand = seeded(E.hash(JSON.stringify([w, size, S.b.c, S.b.v, S.b.left, S.hand[w], V.unseen, V.show, V.ask, V.v]))); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  V.hand = {}; for (const o of E.seatsOf(S)) V.hand[o] = o === w ? S.hand[w].slice() : pool.splice(-size[o], size[o]).sort(); V.deck = pool; return V;
}
const seedOf = V => E.hash(JSON.stringify([V.seat, V.v, V.b.c, V.b.left, V.hand[V.seat], V.ask]));

// ---------- judging a map: how likely is each seat to win from here? ----------
// Each seat gets a number of marks (scan) and the marks are weighed (WEIGH, by how near the end is). The chances follow from the difference.
const FEATS = ['left', 'g2', 'g3', 'g4', 'great', 'shut', 'risk', 'hunt', 'v0', 'v1', 'v2', 'vsafe', 'near0', 'near1', 'next', 'nrisk', 'nhunt', 'nnear0', 'ng4'], NF = FEATS.length;
const PREP = {}, prep = id => PREP[id] || (PREP[id] = (() => { const m = E.MAPS[id], cells = []; m.open.forEach((o, i) => { if (o) cells.push(i); }); return {id, m, cells, near: cells.map(i => NEAR[i].filter(k => m.open[k])), vn: m.vill.map(v => v.near), gates: m.gates}; })());
const F = new Float64Array(4 * NF), edge = new Int16Array(400), risk = new Int8Array(400), seen = new Int32Array(400), tal = [0, 0, 0, 0]; let mark = 0;
function scan(M, b, next){
  const {c, p, pr} = b, n = b.left.length, {cells, near, vn} = M; F.fill(0); for (let g = 0; g < pr.length; g++) edge[g] = risk[g] = 0;
  for (let z = 0; z < cells.length; z++) { if (c[cells[z]]) continue; const l = near[z]; let two = 0;
    for (let j = 0; j < l.length; j++) { const pl = c[l[j]]; if (!pl) continue; const g = p[l[j]]; if (pr[g][1] < 0) continue; edge[g]++; for (let i = 0; i < j; i++) if (c[l[i]] === pl && p[l[i]] !== g) two = pl; }
    if (two) { const list = E.touched(b, two, [cells[z]]), o = E.owner(b, list); if (typeof o === 'number' && o >= 0) for (const g of list) { const q = pr[g]; if (q[1] >= 0 && q[1] !== o && !risk[g]) { risk[g] = 1; F[q[1] * NF + 6] += q[2]; F[o * NF + 7] += q[2]; } } } }
  for (let g = 0; g < pr.length; g++) { const q = pr[g]; if (!q || q[1] < 0) continue; const s = q[3]; F[q[1] * NF + (s >= 5 ? 4 : edge[g] ? s - 1 : 5)]++; }
  for (let v = 0; v < vn.length; v++) { const l = vn[v]; tal[0] = tal[1] = tal[2] = tal[3] = 0; let room = 0, any = 0; mark++;
    for (let j = 0; j < l.length; j++) { const g = p[l[j]]; if (g < 0) { room++; continue; } if (seen[g] === mark) continue; seen[g] = mark; const q = pr[g]; if (q[1] >= 0) { tal[q[1]] += q[2]; any = 1; } }
    const o = b.v[v]; if (o < 0 && !any) continue; let top = 0; for (let i = 0; i < n; i++) if (i !== o && tal[i] > top) top = tal[i];
    if (o >= 0) { const lead = tal[o] - top; F[o * NF + (!room ? 11 : lead <= 0 ? 8 : lead === 1 ? 9 : 10)]++; }
    if (room) for (let i = 0; i < n; i++) { if (i === o) continue; let hi = 0; for (let k = 0; k < n; k++) if (k !== i && tal[k] > hi) hi = tal[k]; const d = hi - tal[i]; if (d <= 0) F[i * NF + 12]++; else if (d === 1) F[i * NF + 13]++; } }
  for (let i = 0; i < n; i++) F[i * NF] = b.left[i]; const k = next * NF; F[k + 14] = 1; F[k + 15] = F[k + 6]; F[k + 16] = F[k + 7]; F[k + 17] = F[k + 12]; F[k + 18] = F[k + 3];
}
// Fitted to games the computer players played against each other: how the marks tell who will win (FIT), and how many towers a seat will have left at the
// end (LEFT, for the long road, where that is what counts). For each number of players a row of marks, each with its weight when the leader has 0, 3, 8 and 24 towers left.
// @fit
const KNOTS = [0, 3, 8, 24], FIT = {2: '-1.34,-.73,-.5,-.35 .08,.04,.02,0 .14,.06,.16,.3 .19,.31,.39,.32 .28,.25,.12,.28 .04,.05,-.06,-.16 -.11,-.12,-.05,-.19 .11,.12,.05,.19 -.09,-.21,-.13,-.22 .07,-.05,-.06,-.14 .16,.04,-.02,-.22 .2,-0,-.04,-.08 .09,.21,.13,.22 -.07,.05,.06,.14 1.05,.59,.35,.31 .14,-.07,-.02,-.09 .25,.04,.03,.1 .36,.01,.02,.03 .07,.03,.01,-.01',
  3: '-1.19,-.63,-.4,-.12 .2,.1,.04,-.2 .06,.07,.15,.16 .02,.26,.34,.18 .43,.23,.1,-.15 .12,.11,.07,.65 .1,-.22,-.09,-.12 .28,-.02,.05,.06 .08,-.11,-.3,-.31 -.06,-.08,-.11,-.22 -.03,-.06,.06,.25 -.05,-.11,-.02,-.09 -.12,.08,-.01,.39 -.13,.1,-.01,-.2 .88,.46,.29,.21 .08,.05,-0,-.04 .04,.01,.08,-.01 .28,-.01,.06,.13 -.02,-.01,.02,.05',
  4: '-1.28,-.66,-.45,-.18 .1,.04,-.04,-.31 .01,.19,.16,.73 .11,.24,.17,.36 .36,.25,.22,.41 .14,.07,.04,-.41 -.18,-.13,-.08,-.04 .1,-.13,.04,.63 .06,-.23,-.13,-.46 0,-.14,-.09,-.25 .09,.01,.01,-.37 .04,-.02,-.11,.07 .14,0,.1,-.16 -.01,.03,.1,.01 .96,.48,.29,.31 .17,.01,.04,-.01 .12,-0,.07,.17 .24,.01,.04,-.17 .12,-.03,.06,.09'},
LEFT = {2: '1.02,.85,.68,.42 0,-.05,-.1,-.18 .01,-.07,-.14,-.71 .02,-.06,-.29,-.75 .03,-.11,-.13,-.77 0,-.03,-.01,.23 .07,.09,.18,.48 .05,-.09,-.15,-.54 0,.23,.38,.09 -.04,.04,.08,.02 -.03,-.05,-.07,-.16 -.04,-.01,-.07,-.13 .11,-.11,-.25,-.51 .03,-.08,-.11,-.3 -.5,-.67,-.73,-.82 -.06,.08,.03,.1 -.15,-.03,-.03,-.07 -.31,-.15,-.11,-.06 -.1,-.08,-.1,-.07 .04,.03,.01,-.11 .02,-.2,-.33,-.31',
  3: '.97,.74,.55,-.06 -.01,-.04,-.06,.01 -.02,-.05,-.17,-.53 .04,-.17,-.41,-.27 0,-.09,-.1,-.33 0,-.02,-.01,-.61 .01,.21,.18,.83 0,-.04,-.03,-.23 -.05,.23,.31,.37 -.08,.09,.12,-.14 -.05,.01,-.07,-.67 -.02,.09,.06,.15 .07,-.1,-.21,-.15 .02,-.05,-.07,.13 -.48,-.54,-.48,-.28 .06,-.04,.03,-.11 -.03,-.03,-.09,-.03 -.15,-.1,-.08,-.22 -.14,-.04,-.04,-.14 .04,.04,.01,-.13 -.01,-.32,-.28,.11',
  4: '.97,.74,.53,-.53 -.01,-.01,-.07,-.14 -0,-.08,-.23,-1.66 .01,-.24,-.29,-.42 -.01,-.03,-.29,-1.06 -.01,.04,-.08,.07 .08,.13,.24,.26 -.03,-.02,-.15,-.4 -.02,.26,.18,.03 -0,.03,.03,-.43 -.03,-.12,-.16,-.51 .01,-.06,.03,-.9 .01,-.04,-.06,.96 -.01,-.05,-.09,.43 -.48,-.51,-.42,-.4 .01,-.02,-.01,-.12 -.11,.01,-.18,-.35 -.21,-.09,-.08,.24 -.22,-.05,-.1,-.08 .06,.03,-.04,-.44 -.1,-.27,-.2,.49'};
const SPREAD = {2: [.74, 1.6, 2.6, 3.24, 3.51], 3: [.98, 1.66, 2.38, 2.61, 2.67], 4: [.97, 1.56, 2.13, 2.3, 2.37]};   // how far off LEFT is at each knot, and how unlike whole maps are
// @end
const knot = m => { let k = 0; while (k < KNOTS.length - 2 && m > KNOTS[k + 1]) k++; const f = Math.min(1, (m - KNOTS[k]) / (KNOTS[k + 1] - KNOTS[k])); return r => r[k] * (1 - f) + r[k + 1] * f; };
// one row of weights for every number of towers the leader may still have
const read = t => t.split(' ').map(r => r.split(',').map(Number)), table = R => [...Array(41)].map((_, m) => Float64Array.from(R, knot(m))), each = (o, f) => Object.fromEntries(Object.entries(o).map(([n, v]) => [n, f(v)]));
let WEIGH = each(FIT, t => table(read(t))), TOTAL = each(LEFT, t => table(read(t)));
let LONG = true; const context = V => { const rounds = LONG ? E.rounds(V.x) : 1; return {M: prep(V.map), map: V.map, n: V.n, W: rounds > 1 ? TOTAL[V.n] : WEIGH[V.n], long: rounds > 1, rest: rounds - 1 - V.round, sum: E.seatsOf(V).map(w => V.sum[w]), x: V.x, tries: 0}; };
const soft = (s, n) => { let hi = -1e9, t = 0; for (let i = 0; i < n; i++) if (s[i] > hi) hi = s[i]; for (let i = 0; i < n; i++) t += s[i] = Math.exp(s[i] - hi); for (let i = 0; i < n; i++) s[i] /= t; return s; };
// The chances of every seat. last: who has just placed the last tower (-1: nobody); next: who moves then
function judge(C, b, last, next){
  const n = C.n, s = [0, 0, 0, 0].slice(0, n); C.tries++;
  if (last >= 0 && !C.long) { s[last] = 1; return s; }
  const far = SPREAD[n], whole = far[KNOTS.length];                               // the long road: the lowest total wins, so every tower left over counts
  if (last >= 0) { for (let i = 0; i < n; i++) s[i] = C.sum[i] + b.left[i]; if (!C.rest) { const low = Math.min(...s), k = s.filter(z => z === low).length; return s.map(z => z === low ? 1 / k : 0); } for (let i = 0; i < n; i++) s[i] *= -1.2 / (whole * Math.sqrt(C.rest)); return soft(s, n); }
  scan(C.M, b, next); let m = b.left[0]; for (let i = 1; i < n; i++) if (b.left[i] < m) m = b.left[i]; const W = C.W[m];
  for (let i = 0; i < n; i++) { let t = 0; for (let f = 0; f < NF; f++) t += W[f] * F[i * NF + f]; s[i] = t; }
  if (C.long) { const k = -1.2 / Math.sqrt(knot(m)(far) ** 2 + C.rest * whole * whole); for (let i = 0; i < n; i++) { let r = 99; for (let j = 0; j < n; j++) if (j !== i && b.left[j] < r) r = b.left[j]; s[i] = k * (C.sum[i] + Math.max(0, s[i] + W[NF] + W[NF + 1] * r)); } }
  return soft(s, n);
}

// ---------- trying tiles ----------
const DEC = {}, dec = c => DEC[c] || (DEC[c] = E.dec(c)), JUNK = [];
function put(C, b, w, code){ const t = dec(code), B = E.copyB(b); JUNK.length = 0; const last = E.settle(C.map, B, w, t.kind, t.a, t.b, JUNK); return {B, last}; }
// For the thousands of tiles that are only looked at: one board that is written over each time, which is quicker than a new copy. T.last: who placed the last tower on it
const T = {c: Array(E.N).fill(0), p: Array(E.N).fill(-1), pr: [], v: [], left: [], last: -1}, ROWS = [];
function trial(C, b, w, t){
  const {c, p, pr, v, left} = b, k = pr.length, Tc = T.c, Tp = T.p; for (let i = 0; i < E.N; i++) { Tc[i] = c[i]; Tp[i] = p[i]; } T.pr.length = k; T.v.length = v.length; T.left.length = left.length; for (let i = 0; i < v.length; i++) T.v[i] = v[i]; for (let i = 0; i < left.length; i++) T.left[i] = left[i];
  for (let i = 0; i < k; i++) { const q = pr[i]; if (!q) { T.pr[i] = null; continue; } const r = ROWS[i] || (ROWS[i] = [0, 0, 0, 0, 0]); r[0] = q[0]; r[1] = q[1]; r[2] = q[2]; r[3] = q[3]; r[4] = q[4]; T.pr[i] = r; }
  JUNK.length = 0; T.last = E.settle(C.map, T, w, t.kind, t.a, t.b, JUNK); return T;
}
const gateOf = (C, t) => (C.x & X.GATES) > 0 && (C.M.gates.includes(t.a) || C.M.gates.includes(t.b));
// The best a seat can do with each kind of tile: [{v, P, code, last, gate}] by kind (null: no place). It looks after itself. A gate gives it the next move as well, unless it has had that (twice).
function* answers(C, b, w, codes, next, twice){
  const out = [null, null, null, null, null, null]; let k = 0;
  for (const code of codes) { const t = dec(code), gate = !twice && gateOf(C, t), z = trial(C, b, w, t), P = judge(C, z, z.last, gate ? w : next), kind = t.kind, o = out[kind]; if (!o || P[w] > o.v) out[kind] = {v: P[w], P, code, last: z.last, gate}; if (++k % 24 === 0) yield; }
  return out;
}
// How likely is it that none of a kinds' worth of tiles is among h drawn from t?
function none(t, a, h){ let p = 1; for (let i = 0; i < h; i++) p *= Math.max(0, t - a - i) / (t - i); return p; }
// What comes out on average when a seat holds `sure` and h more tiles out of those unseen, and plays the best it has: [{p, o}], likeliest shares of the best answers
function shares(out, sure, U, h){
  const t = U.reduce((a, z) => a + z, 0); h = Math.min(h, t); const L = [0, 1, 2, 3, 4, 5].filter(k => out[k] && (U[k] && h || sure.includes(k))).sort((a, z) => out[z].v - out[a].v || a - z), R = []; let above = 0, p = 1;
  for (const k of L) { if (sure.includes(k)) { if (p > 0) R.push({p, o: out[k]}); p = 0; break; } above += U[k]; const q = none(t, above, h); if (p - q > 1e-9) R.push({p: p - q, o: out[k]}); p = q; if (p <= 0) break; }
  if (p > 1e-9) R.push({p, o: null}); return R;                                    // null: holds nothing it can place
}
const less = (hand, kind) => { const h = hand.slice(); h.splice(h.indexOf(kind), 1); return h; };
const ALL = [0, 1, 2, 3, 4, 5];

// ---------- choosing ----------
// Every place this seat has, judged as it leaves the map: [{code, v, P, B, last}], best first. A tile on a gate counts with the second tile it allows.
function* first(C, V, hand){
  const w = E.idx(V.cur), next = (w + 1) % V.n, L = []; let k = 0;
  for (const code of E.places(V.map, V.b, hand)) { const z = trial(C, V.b, w, dec(code)), P = judge(C, z, z.last, next); L.push({code, v: P[w], P, last: z.last}); if (++k % 24 === 0) yield; }
  if (C.x & X.GATES && !V.twice && V.ask.k === 'place') for (const m of L) { const t = dec(m.code); if (m.last >= 0 || !gateOf(C, t)) continue; const B = put(C, V.b, w, m.code).B; for (const o of yield* answers(C, B, w, E.places(V.map, B, less(hand, t.kind)), next, true)) if (o && o.v > m.v) { m.v = o.v; m.P = o.P; m.then = o.code; } }
  return L.sort((a, z) => z.v - a.v || (a.code < z.code ? -1 : 1));
}
const asks = V => V.ask && V.ask.k;
// Which marks the gentlest player sees: its own towers and gardens and the villages it leads. It doesn't look at anybody else, nor at what could be lost.
let NOISE = .5, MINE = ['left', 'g2', 'g3', 'g4', 'great', 'near0'];
function* easy(V){
  const C = context(V), w = E.idx(V.cur), rand = seeded(seedOf(V)), L = [], W = WEIGH[V.n], see = MINE.map(h => FEATS.indexOf(h)); let k = 0;
  if (asks(V) === 'draw') { const L = E.legal(V); return L[Math.floor(rand() * L.length)]; }
  const eye = (b, last) => { if (last === w) return 9; scan(C.M, b, w); const r = W[Math.min(...b.left)]; let t = 0; for (const f of see) t += r[f] * F[w * NF + f]; return t + rand() * NOISE; };
  for (const code of E.places(V.map, V.b, V.hand[V.cur])) { const z = trial(C, V.b, w, dec(code)); L.push([eye(z, z.last), code]); if (++k % 24 === 0) yield; }
  L.sort((a, z) => z[0] - a[0]); if (asks(V) === 'more' && (!L.length || L[0][0] < eye(V.b, -1))) return 'n'; return L[0][1];
}
function* middle(V){
  const C = context(V); if (asks(V) === 'draw') return yield* drawing(C, V, 0); const w = E.idx(V.cur), L = yield* first(C, V, V.hand[V.cur]);
  if (asks(V) === 'more') { const v = judge(C, V.b, -1, (w + 1) % V.n)[w]; if (!L.length || v >= L[0].v) return 'n'; } return L[0].code;
}
// How wide the strongest player looks: how many of its best places, at each depth (1: the next player's answer, 2: and what comes after it, ...)
const LOOK = {2: [14, 8, 4], 3: [12, 6, 3], 4: [12, 5, 2]}, SLIM = .06; let WIDE = LOOK, TOP = 7, BLOCK = 0;
// A few tiles don't change the whole valley. So every place is judged once, for every seat, on the map as it is now (the book), and further on only the
// best few of these are looked at again, together with all places beside the tiles laid since.
function* book(C, V){ const K = []; for (let q = 0; q < C.n; q++) { const L = []; let k = 0; for (const code of E.places(C.map, V.b, ALL)) { const z = trial(C, V.b, q, dec(code)); L.push([judge(C, z, z.last, (q + 1) % C.n)[q], code]); if (++k % 24 === 0) yield; } L.sort((a, z) => z[0] - a[0] || (a[1] < z[1] ? -1 : 1)); K.push(ALL.map(k => L.filter(z => +z[1][1] === k).map(z => z[1]))); } return K; }
function worthALook(C, b, q, kinds, laid){
  const {c} = b, open = C.M.m.open, out = new Set(), fits = t => E.whyB(b, t.ca, t.cb, t.a, t.b) === ''; for (const k of kinds) { let n = 0; for (const code of C.book[q][k]) { if (!fits(dec(code))) continue; out.add(code); if (++n >= TOP) break; } }
  const has = (i, plant) => { for (const k of NEAR[i]) if (c[k] === plant) return true; return false; };
  for (const l of laid) for (const s of NEAR[l]) { if (!open[s] || c[s]) continue; for (let d = 0; d < 4; d++) { const t = E.step(s, d); if (t < 0 || !open[t] || c[t]) continue;
    for (const k of kinds) { const [x, y] = KINDS[k]; if (x === y) { const e = E.enc(k, s, d); if (!out.has(e) && fits(dec(e))) out.add(e); } else { if (has(s, x) || has(t, y)) { const e = E.enc(k, s, d); if (!out.has(e) && fits(dec(e))) out.add(e); } if (has(s, y) || has(t, x)) { const e = E.enc(k, t, d + 2 & 3); if (!out.has(e) && fits(dec(e))) out.add(e); } } } } }
  return out;
}
// The chances once `deep` more seats have played, each as well as it can judge at once. Whoever is looking knows its own hand, `mine`; for the others every hand counts as often as it is likely.
function* look(C, V, b, q, deep, mine, laid, path, twice){
  const next = (q + 1) % C.n, me = q === C.me, out = C.memo[path] || (C.memo[path] = yield* answers(C, b, q, worthALook(C, b, q, me && !V.deck.length ? mine : ALL, laid), next, twice)), P = Array(C.n).fill(0); let sum = 0;
  const S = me ? shares(out, mine, V.unseen, twice ? 0 : HAND - mine.length) : shares(out, [], V.unseen, V.hand[SEATS[q]].length - (twice ? 1 : 0));
  for (const {p, o} of S) { if (p < SLIM && sum > 0) continue; sum += p; let Q;
    if (!o) Q = deep > 1 ? yield* look(C, V, b, next, deep - 1, mine, laid, path + '-') : judge(C, b, -1, next);
    else if (deep > 1 && o.last < 0) { const t = dec(o.code); Q = yield* look(C, V, put(C, b, q, o.code).B, o.gate ? q : next, deep - 1, me && mine.includes(t.kind) ? less(mine, t.kind) : mine, [...laid, t.a, t.b], path + o.code, o.gate); } else Q = o.P;
    for (let i = 0; i < C.n; i++) P[i] += p * Q[i]; }
  for (let i = 0; i < C.n; i++) P[i] /= sum; return P;
}
// The best places, looked at more and more deeply: [{code, v}], best first
function* deeper(C, V, hand, wide, note = {}){
  const w = C.me = E.idx(V.cur), q = (w + 1) % V.n; let L = yield* first(C, V, hand), rest = [];
  if (asks(V) === 'more') { const P = judge(C, V.b, -1, q); L.push({code: 'n', v: P[w], P, last: -1}); L.sort((a, z) => z.v - a.v); } if (L.length < 2 || L[0].last === w && !C.long) return L;
  note.code = L[0].code; C.memo = {}; C.book = yield* book(C, V);
  if (BLOCK) { const hot = new Set(); for (const k of ALL) for (const c of C.book[q][k].slice(0, 2)) { const t = dec(c); hot.add(t.a); hot.add(t.b); } const more = L.slice(wide[0]).filter(m => { if (m.code === 'n') return true; const t = dec(m.code); return hot.has(t.a) || hot.has(t.b); }).slice(0, BLOCK); L = [...L.slice(0, wide[0]), ...more, ...L.slice(wide[0]).filter(m => !more.includes(m))]; wide = [wide[0] + more.length, ...wide.slice(1)]; }
  for (let d = 1; d <= wide.length; d++) { rest = [...L.slice(wide[d - 1]), ...rest]; L = L.slice(0, wide[d - 1]); if (L.length < 2) break;
    for (const m of L) { if (m.last >= 0) continue; let B = V.b, h = hand; const laid = []; let over = false; for (const c of [m.code, m.then]) if (c && c !== 'n') { const r = put(C, B, w, c), t = dec(c); if (r.last >= 0) over = true; B = r.B; h = less(h, t.kind); laid.push(t.a, t.b); } if (!over) m.v = (yield* look(C, V, B, q, d, h, laid, m.code + (m.then || '')))[w]; }
    L.sort((a, z) => z.v - a.v || (a.code < z.code ? -1 : 1)); note.code = L[0].code; }
  return [...L, ...rest];
}
function* hard(V, note){ const C = context(V); if (asks(V) === 'draw') return yield* drawing2(C, V); return (yield* deeper(C, V, V.hand[V.cur], WIDE[V.n], note))[0].code; }
// Which tile to take: what the hand could do with it on the map as it is now; the keener player also thinks of what it leaves lying there
function* drawing(C, V, keen){
  const L = E.legal(V); if (L.length < 2) return L[0]; const w = E.idx(V.cur), q = (w + 1) % V.n, base = judge(C, V.b, -1, q)[w], mine = (yield* answers(C, V.b, w, E.places(V.map, V.b, ALL), q)).map(o => o ? o.v - base : -.05), hand = V.hand[V.cur];
  const good = h => { const l = h.map(k => mine[k]).sort((a, z) => z - a); return l[0] + .35 * (l[1] || 0) + .12 * (l[2] || 0); }, t = V.unseen.reduce((a, z) => a + z, 0) || 1, blind = V.unseen.reduce((a, z, k) => a + (z ? z * good([...hand, k]) : 0), 0) / t; let theirs = null;
  if (keen) { const bq = judge(C, V.b, -1, q)[q]; theirs = (yield* answers(C, V.b, q, E.places(V.map, V.b, ALL), (q + 1) % V.n)).map(o => o ? o.v - bq : -.05); }
  let best = null, bv = -1e9; for (const c of L) { const k = c === 'd3' ? -1 : V.show[+c[1]]; let v = k < 0 ? blind : good([...hand, k]); if (keen && k >= 0) v += .3 * Math.max(0, theirs[k]) / (V.n - 1); if (v > bv + 1e-9) { bv = v; best = c; } } return best;
}
// The strongest player asks instead what its next turn would be like with each of them, once the others have played
function* drawing2(C, V){
  const L = E.legal(V); if (L.length < 2) return L[0]; const w = C.me = E.idx(V.cur), q = (w + 1) % V.n, hand = V.hand[V.cur], total = V.unseen.reduce((a, z) => a + z, 0) || 1, worth = []; C.memo = {}; C.book = yield* book(C, V);
  const ask = function* (k){ return worth[k] === undefined ? worth[k] = (yield* look(C, V, V.b, q, V.n, [...hand, k], [], 'd'))[w] : worth[k]; };
  let best = null, bv = -1e9; for (const c of L) { let v = 0; if (c !== 'd3') v = yield* ask(V.show[+c[1]]); else for (const k of ALL) if (V.unseen[k]) v += V.unseen[k] / total * (yield* ask(k)); if (v > bv + 1e-9) { bv = v; best = c; } } return best;
}
const think = (V, level, note) => level <= 0 ? easy(V) : level === 1 ? middle(V) : hard(V, note), one = V => { if (!V || !V.ask || V.over) return []; const L = V.ask.k === 'place' ? null : E.legal(V); return L; };
function run(g, stop){ let r; do r = g.next(); while (!r.done && !(stop && stop())); return r.done ? r.value : null; }
const sound = (V, c) => c && E.isLegal(V, c) ? c : E.legal(V)[0] || null;
function move(V, level, ms){ const L = one(V); if (L && L.length < 2) return L[0] || null; const note = {}, end = ms == null ? 0 : Date.now() + ms; return sound(V, run(think(V, level, note), end && (() => note.code && Date.now() >= end)) || note.code); }     // out of time: the best so far
function moveAsync(V, level, done){
  let off = false; const L = one(V), say = c => setTimeout(() => { if (!off) done(c); }, 0); if (L && L.length < 2) { say(L[0] || null); return () => { off = true; }; }
  const g = think(V, level), go = () => { if (off) return; const t = Date.now(); let r; try { do r = g.next(); while (!r.done && Date.now() - t < 7); } catch (e) { console.warn('computer player', e); off = true; return done(E.legal(V)[0] || null); } if (r.done) done(sound(V, r.value)); else setTimeout(go, 0); };
  setTimeout(go, 0); return () => { off = true; };
}

// ---------- advice: a reason for a move, in a sentence. Everything it says is read off what the engine does with the tile. ----------
const many = (n, w) => n + ' ' + w + (n === 1 ? '' : 's'), NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six'], num = n => NUM[n] || '' + n, cap = s => s ? s[0].toUpperCase() + s.slice(1) : '', tile = k => { const [a, b] = KINDS[k]; return a === b ? 'double ' + PLANTS[a] : PLANTS[a] + ' and ' + PLANTS[b]; };
// What seat q could do to seat w with its next tile, whatever tile that is: gardens and villages of w it could win, gardens of its own it could make great, and whether it could win outright
function* danger(C, b, q, w){
  const D = {lost: new Set(), vill: new Set(), great: new Set(), wins: false}, mine = [], theirs = []; let k = 0; for (const g of b.pr) if (g && g[1] === w) mine.push(g[4]); else if (g && g[1] === q && g[3] < E.GREAT) theirs.push(g[4]);
  for (const code of E.places(C.map, b, ALL)) { const z = trial(C, b, q, dec(code)); C.tries++; if (z.last === q) D.wins = true; for (const c of mine) if (z.pr[z.p[c]][1] !== w) D.lost.add(c); for (const c of theirs) if (z.pr[z.p[c]][3] >= E.GREAT && z.pr[z.p[c]][1] === q) D.great.add(c); for (let v = 0; v < b.v.length; v++) if (b.v[v] === w && z.v[v] !== w) D.vill.add(v); if (++k % 24 === 0) yield; }
  return D;
}
function facts(V, code){
  const me = V.cur, T = E.apply(V, code), b = V.b, B = T.b, over = T.fx.find(z => z.k === 'over'), ends = over ? T.past[T.past.length - 1].left : null, now = w => ends ? ends[w] : B.left[E.idx(w)], was = w => b.left[E.idx(w)], fresh = i => !b.pr[i] || b.pr[i][1] < 0;
  const f = {T, me, up: was(me) - now(me), started: [], great: [], joined: [], gave: [], took: [], grew: [], over, last: !!over && now(me) === 0, back: [], on: []};
  for (const w of E.seatsOf(V)) if (w !== me) { const d = now(w) - was(w); if (d > 0) f.back.push([w, d]); else if (d < 0) f.on.push([w, -d]); }
  for (const z of T.fx) {
    if (z.k === 'join') { const l = z.gone.map(i => b.pr[i]), theirs = l.filter(q => SEATS[q[1]] !== z.w); (z.w === me ? f.joined : f.gave).push({plant: z.plant, i: z.i, theirs: theirs.length, own: l.length - theirs.length, from: new Set(theirs.map(q => q[1])).size}); }
    const alone = !T.fx.some(j => j.k === 'join' && j.i === z.i);
    if (z.k === 'tower' && z.w === me && alone && (z.n === 1 && fresh(z.i))) f.started.push({plant: B.pr[z.i][0], i: z.i, great: B.pr[z.i][3] >= E.GREAT}); if (z.k === 'tower' && z.w === me && alone && z.n === 2 && !fresh(z.i)) f.great.push({plant: B.pr[z.i][0], i: z.i});
    if (z.k === 'grow' && alone) f.grew.push({w: z.w, plant: B.pr[z.i][0], i: z.i, from: z.from, to: z.to}); if (z.k === 'take' && z.w === me) f.took.push(z);
  }
  return f;
}
function because(V, code, before){
  if (code === 'e') return 'There is nothing left to draw. End your turn.'; if (code === 'w') return 'On to the next map.'; if (code[0] === 'd') return whyDraw(V, code); if (code === 'n') return `Keep your other ${V.hand[V.cur].length > 1 ? num(V.hand[V.cur].length) + ' tiles' : 'tile'} for later.`;
  const f = facts(V, code), C = context(V), w = E.idx(f.me), q = (w + 1) % V.n, two = V.n === 2, m = E.MAPS[V.map], L = [], P = i => PLANTS[i];
  if (f.over) {                                                             // on the long road the last tower ends a map, and only the total says who has won
    if (!f.last) return `This lets ${two ? 'them' : 'another player'} place the last tower, and ${f.over.more ? 'the map' : 'the game'} is over.`; if (f.over.more) return 'Your last tower: you win this map!';
    return !f.over.win.includes(f.me) ? 'Your last tower ends the game, but somebody else has fewer left over in all.' : f.over.win.length > 1 ? 'Your last tower: you share the win!' : 'Your last tower: you win!'; }
  const their = two ? 'their' : 'another player’s', the = two ? 'their next' : 'the next player’s', made = [];
  for (const j of f.joined) { made.push(j.i); L.push(j.theirs ? `joins ${j.theirs > 1 ? (j.from > 1 ? 'the others’ ' : their + ' ') + num(j.theirs) + ' ' + P(j.plant) + ' gardens' : their + ' ' + P(j.plant) + ' garden'} into yours` : `joins your ${num(j.own + 1)} ${P(j.plant)} gardens into a great one`); }
  for (const g of f.great) { made.push(g.i); L.push(`makes your ${P(g.plant)} garden great`); }
  if (f.started.length > 1) { made.push(f.started[0].i, f.started[1].i); L.push(`starts two gardens (${P(f.started[0].plant)} and ${P(f.started[1].plant)})`); } else for (const g of f.started) { made.push(g.i); L.push(`starts ${g.great ? 'a great' : g.plant === 3 ? 'an' : 'a'} ${P(g.plant)} garden`); }
  if (f.took.length) { const from = f.took.filter(z => z.from).length, beside = L.length === 1 && made.length === 1 && m.vill[f.took[0].v].near.some(c => f.T.b.p[c] === made[0]); L.push(f.took.length > 1 ? `takes ${num(f.took.length)} villages` + (from === f.took.length && two ? ' from them' : '') : `takes ${beside ? 'the village beside it' : 'a village'}` + (from && two ? ' from them' : '')); }
  let s = cap(L.length > 2 ? L[0] + ', ' + L.slice(1, -1).join(', ') + ' and ' + L[L.length - 1] : L.join(' and ')); if (L.length === 1 && f.great.length) s += ', so nobody can take it';
  const back = f.back.reduce((a, z) => a + z[1], 0), on = f.on.reduce((a, z) => a + z[1], 0), R = []; if (f.up > 0) R.push(many(f.up, 'tower')); if (f.up < 0) R.push(`you take ${many(-f.up, 'tower')} back`);
  if (back) R.push(`${two ? 'they take' : f.back.length > 1 ? 'others take' : 'another player takes'} ${many(back, 'tower')} back`); if (on) R.push(`${two ? 'they place' : f.on.length > 1 ? 'others place' : 'another player places'} ${many(on, 'tower')} too`);
  // what it is good for besides
  const X1 = []; if (before) { const D = before, A = run(danger(C, f.T.b, q, w)), still = c => f.T.b.pr[f.T.b.p[c]][1], plant = c => P(V.b.c[c]);
    if (D.wins && !A.wins) X1.push(`stops ${two ? 'them' : 'the next player'} from placing the last tower with one tile`); for (const c of D.lost) if (still(c) === w && !A.lost.has(f.T.b.pr[f.T.b.p[c]][4]) && !A.lost.has(c)) { X1.push(`keeps your ${plant(c)} garden safe from ${the} tile`); break; }
    for (const v of D.vill) if (f.T.b.v[v] === w && !A.vill.has(v)) { X1.push(`keeps a village of yours safe from ${the} tile`); break; } for (const c of D.great) if (still(c) === q && !A.great.has(c) && f.T.b.pr[f.T.b.p[c]][3] < E.GREAT) { X1.push(`stops ${two ? 'their' : the} ${plant(c)} garden from turning great with one tile`); break; } }
  if (s) { s += (R.length ? ': ' + R.join(', and ') : '') + '.'; const more = X1.map(x => ' It also ' + x + '.').find(x => s.length + x.length <= 170); return s + (more || ''); }
  const g = f.grew.find(z => z.w === f.me && z.to < E.GREAT) || f.grew.find(z => z.w === f.me), grown = g && `grows your ${P(g.plant)} garden to ${g.to} spaces`; if (X1.length) s = X1[0] + (g && X1[0].length + grown.length + R.join().length < 150 ? ' and ' + grown : ''); else if (g) s = grown + (g.to === E.GREAT - 1 ? ', one short of a great one' : ''); else s = R.length ? 'the best use for a tile you can spare' : 'a quiet place: nobody gains a tower';
  return cap(s) + (R.length ? ': ' + R.join(', and ') : '') + '.';
}
// The most towers one tile of this kind could bring its player on the map as it is now
function gain(C, V, kind){ const w = E.idx(V.cur); let hi = 0; for (const code of E.places(V.map, V.b, [kind])) { const z = trial(C, V.b, w, dec(code)); hi = Math.max(hi, V.b.left[w] - z.left[w]); } return hi; }
function whyDraw(V, code){
  if (!V.show || !V.show.some(k => k != null)) return 'Draw a tile from the pile.'; const C = context(V); if (code !== 'd3') { const k = V.show[+code[1]], g = gain(C, V, k); return `Take the ${tile(k)} tile: ` + (g ? `on the map as it is now it could bring ${many(g, 'tower')}.` : 'nothing for it yet, but it suits what you hold.'); }
  const best = Math.max(...V.show.map(k => k == null ? 0 : gain(C, V, k))); return best ? 'Draw an unknown tile: it may well suit you better than the open ones.' : 'Draw an unknown tile: none of the open ones would bring you a tower now.';
}
function advice(V){
  const only = one(V); if (!V || !V.ask || V.over || only && !only.length) return []; if (only && (only.length < 2 || V.ask.k === 'draw')) { const c = only.length < 2 ? only[0] : move(V, 1, null); return [{code: c, why: because(V, c)}]; }
  const C = context(V), w = E.idx(V.cur), L = run(deeper(C, V, V.hand[V.cur], [12])).slice(0, 12), before = run(danger(C, V.b, (w + 1) % V.n, w)), out = [], used = [], said = new Set(), sort = s => s.replace(/:.*|\..*/s, '');
  for (const m of L) { if (out.length > 2 || m.v < L[0].v - .1) break; const t = m.code[0] === 'p' ? dec(m.code) : null; if (t && (used.includes(t.a) || used.includes(t.b))) continue; const why = because(V, m.code, before); if (said.has(sort(why))) continue; said.add(sort(why)); if (t) used.push(t.a, t.b); out.push({code: m.code, why}); }
  return out;
}
return {names, levels, view, move, moveAsync, advice, because, _: {danger, gain, scan, F, NF, FEATS, KNOTS, judge, context, prep, facts, first, book, look, worthALook, deeper, trial, answers, shares, none, run, think, tile, put, set: o => { if (o.wide) WIDE = Object.assign({}, LOOK, o.wide); if (o.top) TOP = o.top; if (o.long != null) LONG = o.long; if (o.block != null) BLOCK = o.block; if (o.noise != null) NOISE = o.noise; if (o.mine) MINE = o.mine; }, setW: (n, J, long) => { (long ? TOTAL : WEIGH)[n] = table(Array.isArray(J) ? J : [...FEATS, ...(long ? ['one', 'rival'] : [])].map(h => J[h])); }}};
})();
