// ===== AI: the computer players and the advice. Needs maps.js and engine.js. =====
// A seat knows only AI.view. What a tile does is found out by asking the engine (E.places, E.settle), so there is no second copy of the rules.
// Work is counted in tiles tried, not in milliseconds: every device finds the same move for the same view.
const AI = (() => {
const names = ['Tavi', 'Orrel', 'Mirren', 'Selka', 'Bodwin', 'Fennel', 'Juniper'];
const levels = [['Gardener', 'Plants what looks nice and minds its own towers.'], ['Builder', 'Guards its gardens and counts the villages.'], ['Master', 'Thinks about what you could do next, and gets there first.']];
const {SEATS, KINDS, NEAR, X} = E, PLANTS = ['', 'maple', 'grain', 'iris'];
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
const KNOTS = [0, 3, 8, 24], blank = () => FEATS.map(() => 0);
const HANDY = {left: [-1.1, -.6, -.35, -.22], g2: [.05, .08, .08, .06], g3: [.1, .12, .12, .1], g4: [.4, .3, .25, .2], great: [.2, .2, .2, .18], shut: [.1, .1, .1, .1], risk: [-.3, -.25, -.2, -.15], hunt: [.1, .1, .1, .1], v0: [-.1, -.1, -.08, -.05], v1: [0, 0, 0, 0], v2: [.1, .1, .1, .1], vsafe: [.2, .2, .15, .12],
  near0: [.1, .1, .1, .08], near1: [.05, .05, .04, .03], next: [.6, .4, .3, .2], nrisk: [.2, .15, .1, .1], nhunt: [.4, .3, .2, .15], nnear0: [.2, .15, .1, .1], ng4: [.4, .3, .2, .15]};
// one row of weights for every number of towers the leader may still have
const table = J => [...Array(41)].map((_, m) => { let k = 0; while (k < KNOTS.length - 2 && m > KNOTS[k + 1]) k++; const f = Math.min(1, (m - KNOTS[k]) / (KNOTS[k + 1] - KNOTS[k])); return Float64Array.from(FEATS, h => { const r = J[h] || [0, 0, 0, 0]; return r[k] * (1 - f) + r[k + 1] * f; }); });
let WEIGH = {2: table(HANDY), 3: table(HANDY), 4: table(HANDY)};
const context = V => { const rounds = E.rounds(V.x); return {M: prep(V.map), map: V.map, n: V.n, W: WEIGH[V.n], long: rounds > 1, rest: rounds - 1 - V.round, sum: E.seatsOf(V).map(w => V.sum[w]), x: V.x, tries: 0}; };
const soft = (s, n) => { let hi = -1e9, t = 0; for (let i = 0; i < n; i++) if (s[i] > hi) hi = s[i]; for (let i = 0; i < n; i++) t += s[i] = Math.exp(s[i] - hi); for (let i = 0; i < n; i++) s[i] /= t; return s; };
// The chances of every seat. last: who has just placed the last tower (-1: nobody); next: who moves then
function judge(C, b, last, next){
  const n = C.n, s = [0, 0, 0, 0].slice(0, n); C.tries++;
  if (last >= 0 && !C.long) { s[last] = 1; return s; }
  if (last >= 0) { for (let i = 0; i < n; i++) s[i] = C.sum[i] + b.left[i]; if (!C.rest) { const low = Math.min(...s), k = s.filter(z => z === low).length; return s.map(z => z === low ? 1 / k : 0); } for (let i = 0; i < n; i++) s[i] *= -.3 / Math.sqrt(C.rest); return soft(s, n); }
  scan(C.M, b, next); let m = b.left[0]; for (let i = 1; i < n; i++) if (b.left[i] < m) m = b.left[i]; const W = C.W[m];
  for (let i = 0; i < n; i++) { let t = 0; for (let f = 0; f < NF; f++) t += W[f] * F[i * NF + f]; s[i] = t; }
  if (C.long) for (let i = 0; i < n; i++) s[i] = (s[i] * .8 - .3 * C.sum[i]) / Math.sqrt(1 + C.rest);
  return soft(s, n);
}

// ---------- trying tiles ----------
const DEC = {}, dec = c => DEC[c] || (DEC[c] = E.dec(c)), JUNK = [];
function put(C, b, w, code){ const t = dec(code), B = E.copyB(b); JUNK.length = 0; const last = E.settle(C.map, B, w, t.kind, t.a, t.b, JUNK); return {B, last}; }
const gateOf = (C, t) => C.x & X.GATES && (C.M.gates.includes(t.a) || C.M.gates.includes(t.b));
// The best a seat can do with each kind of tile: [{v, P, code}] by kind (null: no place). It looks after itself.
function* answers(C, b, w, kinds, next){
  const out = [null, null, null, null, null, null]; let k = 0;
  for (const code of E.places(C.map, b, kinds)) { const {B, last} = put(C, b, w, code), P = judge(C, B, last, next), kind = +code[1], o = out[kind]; if (!o || P[w] > o.v) out[kind] = {v: P[w], P, code}; if (++k % 40 === 0) yield; }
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
  for (const code of E.places(V.map, V.b, hand)) { const {B, last} = put(C, V.b, w, code), P = judge(C, B, last, next); L.push({code, v: P[w], P, B, last}); if (++k % 40 === 0) yield; }
  if (C.x & X.GATES && !V.twice && V.ask.k === 'place') for (const m of L) { const t = dec(m.code); if (m.last >= 0 || !gateOf(C, t)) continue; for (const o of yield* answers(C, m.B, w, less(hand, t.kind), next)) if (o && o.v > m.v) { m.v = o.v; m.P = o.P; m.then = o.code; } }
  return L.sort((a, z) => z.v - a.v || (a.code < z.code ? -1 : 1));
}
// The chances after the next seat has answered as well as it can
function* replied(C, V, m, hand){
  const w = E.idx(V.cur), q = (w + 1) % V.n; if (m.last >= 0) return m.P; let B = m.B; if (m.then) { const r = put(C, B, w, m.then); if (r.last >= 0) return m.P; B = r.B; }
  const out = yield* answers(C, B, q, ALL, (q + 1) % V.n), P = Array(V.n).fill(0);
  for (const {p, o} of shares(out, [], V.unseen, V.hand[SEATS[q]].length)) { const Q = o ? o.P : judge(C, B, -1, (q + 1) % V.n); for (let i = 0; i < V.n; i++) P[i] += p * Q[i]; } return P;
}
const asks = V => V.ask && V.ask.k;
function* easy(V){
  const C = context(V), w = E.idx(V.cur), rand = seeded(seedOf(V)), before = V.b.left[w], L = []; let k = 0;
  if (asks(V) === 'draw') { const L = E.legal(V); return L[Math.floor(rand() * L.length)]; }
  for (const code of E.places(V.map, V.b, V.hand[V.cur])) { const {B, last} = put(C, V.b, w, code); let others = 0; B.left.forEach((z, i) => { if (i !== w) others += V.b.left[i] - z; }); L.push([(last === w ? 9 : 0) + before - B.left[w] - others * .3 + rand() * 1.4, code]); if (++k % 40 === 0) yield; }
  L.sort((a, z) => z[0] - a[0]); if (asks(V) === 'more' && (!L.length || L[0][0] < 1)) return 'n'; return L[0][1];
}
function* middle(V){
  const C = context(V); if (asks(V) === 'draw') return yield* drawing(C, V, 0); const w = E.idx(V.cur), L = yield* first(C, V, V.hand[V.cur]);
  if (asks(V) === 'more') { const v = judge(C, V.b, -1, (w + 1) % V.n)[w]; if (!L.length || v >= L[0].v) return 'n'; } return L[0].code;
}
function* hard(V){
  const C = context(V); if (asks(V) === 'draw') return yield* drawing(C, V, 1); const w = E.idx(V.cur), hand = V.hand[V.cur], L = (yield* first(C, V, hand)).slice(0, 14);
  if (asks(V) === 'more') { const P = judge(C, V.b, -1, (w + 1) % V.n); L.push({code: 'n', v: P[w], P, B: V.b, last: -1}); } if (L[0].last === w && !C.long) return L[0].code;
  for (const m of L) m.v2 = (yield* replied(C, V, m, hand))[w]; L.sort((a, z) => z.v2 - a.v2 || z.v - a.v); return L[0].code;
}
// Which tile to take: what the hand could do with it on the map as it is now; the keener player also thinks of what it leaves lying there
function* drawing(C, V, keen){
  const L = E.legal(V); if (L.length < 2) return L[0]; const w = E.idx(V.cur), q = (w + 1) % V.n, base = judge(C, V.b, -1, q)[w], mine = (yield* answers(C, V.b, w, ALL, q)).map(o => o ? o.v - base : -.05), hand = V.hand[V.cur];
  const good = h => { const l = h.map(k => mine[k]).sort((a, z) => z - a); return l[0] + .35 * (l[1] || 0) + .12 * (l[2] || 0); }, t = V.unseen.reduce((a, z) => a + z, 0) || 1, blind = V.unseen.reduce((a, z, k) => a + (z ? z * good([...hand, k]) : 0), 0) / t; let theirs = null;
  if (keen) { const bq = judge(C, V.b, -1, q)[q]; theirs = (yield* answers(C, V.b, q, ALL, (q + 1) % V.n)).map(o => o ? o.v - bq : -.05); }
  let best = null, bv = -1e9; for (const c of L) { const k = c === 'd3' ? -1 : V.show[+c[1]]; let v = k < 0 ? blind : good([...hand, k]); if (keen && k >= 0) v += .3 * Math.max(0, theirs[k]) / (V.n - 1); if (v > bv + 1e-9) { bv = v; best = c; } } return best;
}
const think = (V, level) => level <= 0 ? easy(V) : level === 1 ? middle(V) : hard(V), one = V => { if (!V || !V.ask || V.over) return []; const L = V.ask.k === 'place' ? null : E.legal(V); return L; };
function run(g, stop){ let r; do r = g.next(); while (!r.done && !(stop && stop())); return r.done ? r.value : null; }
const sound = (V, c) => c && E.isLegal(V, c) ? c : E.legal(V)[0] || null;
function move(V, level, ms){ const L = one(V); if (L && L.length < 2) return L[0] || null; return sound(V, run(think(V, level))); }
function moveAsync(V, level, done){
  let off = false; const L = one(V), say = c => setTimeout(() => { if (!off) done(c); }, 0); if (L && L.length < 2) { say(L[0] || null); return () => { off = true; }; }
  const g = think(V, level), go = () => { if (off) return; const t = Date.now(); let r; try { do r = g.next(); while (!r.done && Date.now() - t < 7); } catch (e) { console.warn('computer player', e); off = true; return done(E.legal(V)[0] || null); } if (r.done) done(sound(V, r.value)); else setTimeout(go, 0); };
  setTimeout(go, 0); return () => { off = true; };
}

// ---------- advice: a reason for a move, in a sentence. Everything said is read off what the engine does with it (E.apply). ----------
const many = (n, w) => n + ' ' + w + (n === 1 ? '' : 's'), NUM = ['no', 'one', 'two', 'three', 'four'], cap = s => s[0].toUpperCase() + s.slice(1);
function facts(V, code){
  const me = V.cur, T = E.apply(V, code), t = E.dec(code), b = V.b, B = T.b, m = E.MAPS[V.map], left = w => V.b.left[E.idx(w)], now = w => B.left[E.idx(w)];
  const f = {T, me, up: left(me) - now(me), started: [], great: [], joined: [], gave: [], took: [], lost: [], grew: [], win: T.over && T.over.win.includes(me) || T.fx.some(z => z.k === 'over' && z.more && z.win.includes(me)), done: T.fx.some(z => z.k === 'over')};
  f.back = E.seatsOf(V).filter(w => w !== me).map(w => [w, now(w) - left(w)]).filter(z => z[1] > 0); f.on = E.seatsOf(V).filter(w => w !== me).map(w => [w, left(w) - now(w)]).filter(z => z[1] > 0);
  const fresh = i => !b.pr[i] || b.pr[i][1] < 0;
  for (const z of T.fx) {
    if (z.k === 'join') { const lost = z.gone.map(i => b.pr[i]).filter(q => SEATS[q[1]] !== z.w); (z.w === me ? f.joined : f.gave).push({plant: z.plant, i: z.i, from: [...new Set(lost.map(q => SEATS[q[1]]))], n: lost.reduce((a, q) => a + q[2], 0), gone: z.gone.length, own: z.gone.length - lost.length}); }
    if (z.k === 'tower' && z.w === me && z.n === 1 && fresh(z.i)) f.started.push({plant: B.pr[z.i][0], i: z.i, great: B.pr[z.i][3] >= E.GREAT});
    if (z.k === 'tower' && z.w === me && z.n === 2 && !fresh(z.i) && !T.fx.some(j => j.k === 'join' && j.i === z.i)) f.great.push({plant: B.pr[z.i][0], i: z.i, size: B.pr[z.i][3]});
    if (z.k === 'grow' && !T.fx.some(j => j.k === 'join' && j.i === z.i)) f.grew.push({w: z.w, plant: B.pr[z.i][0], i: z.i, from: z.from, to: z.to});
    if (z.k === 'take') (z.w === me ? f.took : f.lost).push(z);
  }
  const near = i => v => m.vill[v].near.some(c => B.p[c] === i); f.beside = (i, v) => near(i)(v); return f;
}
function because(V, code){
  if (code === 'n') return 'Keep your other tiles: a second one would not help you now.'; if (code === 'e') return 'There is nothing left to draw. End your turn.'; if (code === 'w') return 'On to the next map.';
  if (code[0] === 'd') return code === 'd3' ? 'Draw an unknown tile from the pile.' : `Take the ${tile(V.show[+code[1]])} tile.`;
  const f = facts(V, code), two = V.n === 2, their = two ? 'their' : 'another player’s', L = []; if (f.win) return 'Your last tower: you win!';
  for (const j of f.joined) L.push(j.n ? `joins ${j.from.length > 1 ? 'rival' : their} ${PLANTS[j.plant]} garden${j.gone - j.own > 1 ? 's' : ''} into yours` : `joins your ${PLANTS[j.plant]} gardens into a great one`);
  for (const g of f.great) L.push(`makes your ${PLANTS[g.plant]} garden great, so nobody can take it`);
  if (f.started.length > 1) L.push(`starts two gardens, ${f.started.map(g => PLANTS[g.plant]).join(' and ')}`); else for (const g of f.started) L.push(`starts ${g.great ? 'a great' : 'a' + (g.plant === 3 && !g.great ? 'n' : '')} ${PLANTS[g.plant]} garden`);
  if (f.took.length) { const from = f.took.filter(z => z.from).length; L.push(f.took.length > 1 ? `takes ${NUM[f.took.length] || f.took.length} villages` : from ? `takes a village from ${two ? 'them' : 'another player'}` : 'takes a village'); }
  if (!L.length) for (const g of f.grew) if (g.w === f.me) { L.push(`grows your ${PLANTS[g.plant]} garden to ${g.to} spaces`); break; }
  if (!L.length) L.push(f.up || f.on.length || f.back.length ? 'the best place for a tile you can spare' : 'a quiet place that gives nobody a tower');
  let s = cap(L[0]) + (L[1] ? ' and ' + L[1] : ''); const back = f.back.reduce((a, z) => a + z[1], 0); if (f.up > 0) s += ': ' + many(f.up, 'tower'); if (back) s += (f.up > 0 ? ', and ' : ': ') + `${two ? 'they take' : f.back.length > 1 ? 'others take' : 'another player takes'} ${many(back, 'tower')} back`; return s + '.';
}
const tile = k => { const [a, b] = KINDS[k]; return a === b ? 'double ' + PLANTS[a] : PLANTS[a] + ' and ' + PLANTS[b]; };
function advice(V){
  const only = one(V); if (only && !only.length) return []; if (only && (only.length < 2 || V.ask.k === 'draw')) { const c = only.length < 2 ? only[0] : move(V, 1, null); return [{code: c, why: because(V, c)}]; }
  const C = context(V), w = E.idx(V.cur), hand = V.hand[V.cur], L = run(first(C, V, hand)).slice(0, 12); for (const m of L) m.v2 = run(replied(C, V, m, hand))[w];
  if (V.ask.k === 'more') { const m = {code: 'n', P: judge(C, V.b, -1, (w + 1) % V.n), B: V.b, last: -1}; m.v = m.P[w]; m.v2 = run(replied(C, V, m, hand))[w]; L.push(m); }
  L.sort((a, z) => z.v2 - a.v2); const out = [], at = []; for (const m of L) { if (out.length > 2 || m.v2 < L[0].v2 - .08) break; const why = because(V, m.code), t = m.code[0] === 'p' ? E.dec(m.code) : {a: -1, b: -2}; if (out.some(o => o.why === why) || at.includes(t.a) || at.includes(t.b)) continue; at.push(t.a, t.b); out.push({code: m.code, why}); } return out;
}
return {names, levels, view, move, moveAsync, advice, because, _: {scan, F, NF, FEATS, KNOTS, table, judge, context, prep, facts, first, replied, answers, shares, none, run, think, tile, put, WEIGH, setW: (n, J) => { WEIGH[n] = table(J); }}};
})();
