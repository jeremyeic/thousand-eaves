// The rules engine (src/engine.js) and the naive second one (tests/second_engine.js) play the same games side by side and are compared after every move.
// Run by tests/run_second.py, which sets: GAMES (per map, seat count and table), SEED, MUTANT (null or one changed switch of TWO.RULES), PART ('games' | 'built' | 'scenes' | 'all'), SHOW.
const SEATS = 'ABCD', R = Object.assign(TWO.RULES(), typeof MUTANT === 'object' && MUTANT ? MUTANT : {});
let bad = 0, compared = 0, turns = 0, finished = 0, whySweeps = 0, whyAsked = 0; const EV = { natural: {}, fed: {}, built: {} }, FIRST = [];
function rng(seed) { let a = seed >>> 0; const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.int = n => Math.floor(f() * n); f.of = l => l[f.int(l.length)]; return f; }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), clone = o => JSON.parse(JSON.stringify(o));
const seat = i => i < 0 ? null : SEATS[i], ix = w => SEATS.indexOf(w);
class Differ extends Error {}
function must(ok, what) { if (!ok) throw new Differ(what); }

// ----- the maps, read twice -----
function maps() {
  for (const src of MAPS_SRC) {
    const L = src[0], a = TWO.map(L), b = E.MAPS[L];
    const say = t => { bad++; print('MAP ' + L + ': ' + t); };
    for (let q = 0; q < 168; q++) if (a.land[q] !== ('.'.includes(b.terrain[q]))) say('land differs at ' + q);
    if (!same(a.vill.map(v => v.join()).sort(), b.vill.map(v => [...v.cells].sort((x, y) => x - y).join()).sort())) say('villages differ');
    for (const v of b.vill) { const near = [...new Set(v.cells.flatMap(q => TWO.around(q)).filter(z => !v.cells.includes(z)))].sort((x, y) => x - y), got = [...new Set(v.near)].sort((x, y) => x - y), landOnly = near.filter(z => a.land[z]); if (!same(near, got) && !same(landOnly, got)) say('spaces beside a village differ'); }
    if (!same([...a.starts].sort(), [...b.starts].map(s => [...s]).sort())) say('starting patches differ');
    if (!same([...a.gates].sort(), [...b.gates].sort()) || a.gates.length !== 4) say('gates differ');
    for (const v of a.vill) if (v.length > 2 || v.length === 2 && !TWO.around(v[0]).includes(v[1])) say('a village with a wrong shape');
  }
}

// ----- one table: the engine's state S and our own picture of it -----
function table(cfg) {
  let S = E.newGame({ gid: cfg.gid, n: cfg.n, map: cfg.map, x: cfg.x });
  must(same(S, E.newGame({ gid: cfg.gid, n: cfg.n, map: cfg.map, x: cfg.x })), 'the same game id gives two different set-ups');
  const T = { cfg, S, n: cfg.n, x: cfg.x, fed: !!cfg.fed, maps: ((cfg.x >> 2) & 3) + 1, round: 0, sum: Array(cfg.n).fill(0), past: [], codes: [], ev: [] };
  if (cfg.towers) { T.S = clone(S); T.S.b.left = T.S.b.left.map(() => cfg.towers); }
  begin(T, cfg.map, ix(S.first)); check(T, 'set-up'); return T;
}
function begin(T, map, first) {
  T.B = TWO.fresh(map, T.n, T.cfg.towers && T.round === 0 ? T.cfg.towers : 0); T.map = map; T.first = first; T.on = first; T.phase = 'place'; T.need = 0; T.twice = false; T.over = null;
  if (T.x & 16 && !(T.cfg.towers && T.round === 0)) { const less = [0, 0, [0, 1], [0, 1, 2], [0, 0, 1, 1]][T.n]; T.B.start = Array(T.n).fill(0).map((_, s) => T.B.start - less[(s - first + T.n) % T.n]); T.B.left = T.B.start.slice(); }      // an even start: later players have fewer to build
  T.vix = E.MAPS[map].vill.map(v => T.B.m.vill.findIndex(u => u.join() === [...v.cells].sort((x, y) => x - y).join()));
  must(T.S.hand && SEATS.slice(0, T.n).split('').every(w => T.S.hand[w].length === 3), 'three tiles each at the start');
  tiles(T); must(TWO.can(T.B, R, first, T.S.hand[seat(first)]), 'the first player can begin');
}
// all 72 tiles are somewhere: twelve of each kind
function tiles(T) {
  if (T.fed) return; const S = T.S, k = Array(6).fill(0), used = {};
  for (const w in S.hand) for (const t of S.hand[w]) k[t]++; for (const t of S.deck) k[t]++; for (const t of S.show || []) if (t !== null) k[t]++; for (const t of T.laid || []) k[t]++;
  must(k.every(z => z === 12), 'tiles got lost or doubled: ' + k);
}
function fewestSum(T) { return TWO.fewest(T.sum); }

function check(T, when) {
  const S = T.S, B = T.B, n = T.n, at = t => when + ': ' + t; compared++;
  must(same(S.b.c, B.c), at('plants on the map'));
  const own = S.b.p.map((g, q) => g < 0 ? -1 : S.b.pr[g] ? S.b.pr[g][1] : -9);
  must(same(own, B.own), at('owner of a space; differs at ' + own.map((o, q) => o !== B.own[q] ? q : -1).filter(q => q >= 0)));
  const seen = {};
  for (let q = 0; q < 168; q++) if (B.c[q]) {                                  // the engine's own notes about gardens
    const g = S.b.p[q], pr = S.b.pr[g]; must(pr, at('a planted space without a garden record at ' + q)); if (seen[g]) { must(seen[g].includes(q), at('one record for two gardens')); continue; }
    const cells = TWO.flood(B.c, q); seen[g] = cells; must(cells.every(z => S.b.p[z] === g), at('a garden with two records at ' + q));
    must(pr[0] === B.c[q] && pr[3] === cells.length && cells.includes(pr[4]), at('garden record wrong at ' + q + ' ' + pr));
    const want = B.own[q] < 0 ? 0 : TWO.storeys({ cells }, R); if (!T.cut) must(pr[2] === want, at('towers standing on the garden at ' + q + ': ' + pr[2] + ', not ' + want));
    const G = E.garden(S, q); if (G) must(same([...G.cells].sort((x, y) => x - y), cells) && G.size === cells.length && (G.w === null || G.w === -1 ? -1 : ix(G.w)) === B.own[q], at('E.garden at ' + q));
  } else must(S.b.p[q] === -1, at('a record on an empty space'));
  S.b.pr.forEach((p, g) => must(!p || seen[g], at('a garden record left behind')));
  must(same(S.b.v.map((w, i) => w), T.vix.map(i => B.vo[i])), at('holder of a village: ' + S.b.v + ' / ' + T.vix.map(i => B.vo[i])));
  must(same(S.b.left, B.left), at('towers left: ' + S.b.left + ' / ' + B.left));
  for (let s = 0; s < n; s++) must(E.left(S, seat(s)) === B.left[s], at('E.left'));
  T.vix.forEach((i, v) => { const t = E.tally(S, v), u = TWO.tally(B, B.c, B.own, R, i); if (!T.cut) for (let s = 0; s < n; s++) must((t[seat(s)] || 0) === u[s], at('E.tally at village ' + v)); });
  must(S.round === T.round && S.map === T.map, at('which map'));
  const ask = S.over ? 'over' : S.ask.k; must(ask === T.phase, at('what comes next: ' + ask + ', not ' + T.phase));
  if (T.phase === 'over') must(same([...S.over.win].sort(), T.over.win.map(seat).sort()) && S.over.why === T.over.why && S.cur === null, at('the end: ' + JSON.stringify(S.over) + ' / ' + JSON.stringify(T.over)));
  else if (T.phase !== 'next') must(S.cur === seat(T.on) && S.on === seat(T.on) && S.ask.w === seat(T.on), at('whose turn: ' + S.cur + ' ' + S.on + ', not ' + seat(T.on)));
  if (T.maps > 1) { for (let s = 0; s < n; s++) must(S.sum[seat(s)] === T.sum[s], at('towers left over so far')); must(S.past.length === T.past.length && S.past.every((p, i) => p.map === T.past[i].map && T.past[i].left.every((k, s) => p.left[seat(s)] === k) && same([...p.win].sort(), T.past[i].win.map(seat).sort())), at('the maps before')); }
  tiles(T);
}

// what may be done now, by our own rules
function allowed(T) {
  const S = T.S, h = S.hand[seat(T.on)], o = {};
  if (T.phase === 'place' || T.phase === 'more') { for (const k of new Set(h)) for (const z in (T.can = T.can || {})[k] || (T.can[k] = TWO.places(T.B, R, T.on, k))) o[k + ':' + z] = T.can[k][z]; if (T.phase === 'more') o.n = 1; }
  else if (T.phase === 'draw') { if (S.show) S.show.forEach((t, i) => { if (t !== null) o['d' + i] = 1; }); if (S.deck.length) o.d3 = 1; }
  else if (T.phase === 'end') o.e = 1; else if (T.phase === 'next') o.w = 1;
  return o;
}
function legal(T) {
  const mine = allowed(T), code = {}, L = T.S.over ? [] : E.legal(T.S);
  for (const c of L) {
    let k = c; if (c[0] === 'p') { const d = E.dec(c); k = d.kind + ':' + TWO.key(d.a, d.ca, d.b, d.cb); must(same([d.ca, d.cb], TWO.KINDS[d.kind]) && TWO.beside(d.a, d.dir) === d.b && E.enc(d.kind, d.a, d.dir) === c, 'E.dec and E.enc of ' + c); }
    must(!(k in code), 'the same place listed twice: ' + c); code[k] = c; must(k in mine, 'the engine allows what the rules don\'t: ' + c + ' = ' + k + (c[0] === 'p' ? ' (' + (() => { const d = E.dec(c); return TWO.look(T.B, R, T.on, d.a, d.ca, d.b, d.cb).why; })() + ')' : ''));
  }
  for (const k in mine) must(k in code, 'the rules allow what the engine doesn\'t: ' + k + (mine[k].length ? ' (engine says ' + [0, 1, 2, 3].map(d => TWO.beside(mine[k][0], d) === mine[k][2] ? E.why(T.S, +k[0], mine[k][0], d) : '').join('') + ')' : ''));
  return code;
}
// every kind, space and direction, not only the hand's
function sweep(T) {
  whySweeps++; const said = {};
  for (let k = 0; k < 6; k++) for (let a = 0; a < 168; a++) for (let d = 0; d < 4; d++) {
    const b = TWO.beside(a, d), [p, q] = TWO.KINDS[k], L = TWO.look(T.B, R, T.on, a, p, b, q), w = E.why(T.S, k, a, d); whyAsked++;
    must(L.why.length ? L.why.includes(w) : w === '', 'E.why kind ' + k + ' at ' + a + ' direction ' + d + ': "' + w + '", not "' + L.why + '"');
    for (const e of reasons(L)) said[e] = 1;
  }
  return Object.keys(said);
}
function reasons(L) {
  const said = {};
  if (L.why.includes('greats') || L.why.includes('tie')) for (const ar of L.areas) if (ar.how === 'join') {
      if (ar.greats.length > 1) said['not allowed: two great gardens, ' + (new Set(ar.greats.map(g => g.w)).size > 1 ? 'two owners' : 'one owner')] = 1;
      else if (!ar.greats.length) { const v = Object.values(ar.plain), top = Math.max(...v), m = v.filter(z => z === top).length; if (m > 1) { said['not allowed: a tie between ' + (m > 2 ? 'three or more' : 'two')] = 1; if (ar.old.length > m) said['not allowed: a tie of totals over several gardens'] = 1; } }
  }
  return Object.keys(said);
}

function play(T, code) {
  const S = T.S, B0 = T.B, was = JSON.stringify(S), w = T.on, h = [...(S.hand[seat(w)] || [])]; T.codes.push(code); const ev = [];
  const N = E.apply(S, code); must(JSON.stringify(S) === was, 'the engine changed the state it was given'); must(N !== S, 'the engine gave the same object back');
  T.S = N; T.can = null; T.cut = false;
  if (code[0] === 'p') {
    const d = E.dec(code), r = TWO.lay(T.B, R, w, d.a, d.ca, d.b, d.cb); must(!r.why.length, 'an illegal tile was laid');
    T.B = r.B; T.cut = r.cut; ev.push(...r.ev); h.splice(h.indexOf(d.kind), 1); (T.laid = T.laid || []).push(d.kind);
    must(same([...N.hand[seat(w)]].sort(), h.sort()), 'the hand after laying'); T.need++;
    order(T, r, N.fx || [], w);
    const gate = (T.x & 2) && (T.B.m.gates.includes(d.a) || T.B.m.gates.includes(d.b));
    if (gate) ev.push(T.twice ? 'gate: the second tile covers one too' : 'gate: covered');
    if (T.twice && r.last >= 0) ev.push('gate: last tower with the second tile');
    if (r.last >= 0) finish(T, [r.last], 'last', ev);
    else if (gate && !T.twice && TWO.can(T.B, R, w, h)) T.phase = 'more';
    else { if (gate && !T.twice) ev.push('gate: no second tile fits'); draw(T, ev); }
    if (T.phase === 'more') T.twice = true;
  } else if (code === 'n') { ev.push('gate: no second tile wanted'); draw(T, ev); }
  else if (code[0] === 'd') {
    const g = [...N.hand[seat(w)]], i = +code[1], had = i < 3 ? S.show[i] : null; T.need--; ev.push(i < 3 ? 'draw: an open tile' : 'draw: from the pile');
    must(g.length === h.length + 1, 'one tile drawn'); const plus = g.slice(); for (const t of h) plus.splice(plus.indexOf(t), 1); must(plus.length === 1, 'the rest of the hand stays');
    if (i < 3) { must(plus[0] === had, 'the open tile taken'); must(N.deck.length === Math.max(0, S.deck.length - 1), 'the gap is filled from the pile'); must(N.show.every((t, j) => j === i ? (S.deck.length ? t !== null : t === null) : t === S.show[j]), 'the other open tiles stay'); if (!S.deck.length) ev.push('draw: an open tile with the pile empty'); }
    else must(N.deck.length === S.deck.length - 1 && same(N.show, S.show), 'one tile less in the pile');
    draw(T, ev);
  } else if (code === 'e') turn(T, ev);
  else if (code === 'w') { T.round++; let order = [], most = Math.max(...T.sum); for (let i = 1; i <= T.n; i++) order.push((T.first + i) % T.n); T.laid = []; if (T.sum.filter(k => k === most).length > 1) ev.push('road: a tie for who begins the next map'); ev.push('road: on to the next map'); must(!T.past.some(p => p.map === N.map) && E.MAPS[N.map], 'the next map is a new one'); begin(T, N.map, order.find(s => T.sum[s] === most)); }
  check(T, code); T.ev.push(...ev); for (const e of ev) { if (e.startsWith('OPEN') && !EX[e]) EX[e] = example(T, code, S, B0); const c = EV[T.built ? 'built' : T.fed ? 'fed' : 'natural']; c[e] = (c[e] || 0) + 1; }
}
// the first position seen for each case the published rules leave open: spaces as plant (. empty) and owner (- nobody), before the move
const EX = {};
function example(T, code, S, B) { const rows = []; for (let y = 0; y < 14; y++) rows.push([...Array(12)].map((_, x) => { const q = y * 12 + x; return B.c[q] ? ' mgi'[B.c[q]] + (B.own[q] < 0 ? '-' : seat(B.own[q])) : B.m.land[q] ? '..' : E.MAPS[T.map].terrain[q] === 'v' ? '##' : '~~'; }).join(' ')); return { map: T.map, n: T.n, turn: S.on, move: code, hands: S.hand, pile: S.deck.length, left: B.left, villages: B.vo.map((w, i) => B.m.names[i] + (w < 0 ? '-' : seat(w))).join(' '), then: T.S.over ? { win: T.S.over.win, why: T.S.over.why, left: T.B.left } : { turn: T.S.on }, rows }; }
const nothing = S => !S.deck.length && !(S.show || []).some(t => t !== null);
function draw(T, ev) { if (T.need > 0 && !nothing(T.S)) { T.phase = 'draw'; return; } if (T.need > 0) { ev.push('draw: nothing left to draw'); if (T.S.ask && T.S.ask.k === 'end') { T.phase = 'end'; return; } } turn(T, ev); }
function turn(T, ev) {
  T.need = 0; T.twice = false; const S = T.S, skipped = [];
  for (let i = 1; i <= T.n; i++) { const s = (T.on + i) % T.n, h = S.hand[seat(s)]; if (h.length && TWO.can(T.B, R, s, h)) { for (const [, k] of skipped) ev.push(k ? 'pass: nothing in hand' : TWO.room(T.B) ? 'OPEN pass: tiles in hand and room, but none fits' : 'pass: no room'); if (i === T.n) ev.push('pass: the same player again, nobody else can'); T.on = s; T.phase = 'place'; return; } skipped.push([s, !h.length]); }
  const all = SEATS.slice(0, T.n).split('').every(w => !S.hand[w].length), room = TWO.room(T.B);
  ev.push(all ? 'end: all hands empty' : !room ? 'end: no room for any tile' : 'OPEN end: there is room, but no tile in any hand fits'); if (!all && room && S.deck.length) ev.push('OPEN end: the same, with tiles still in the pile');
  finish(T, TWO.fewest(T.B.left), 'full', ev);
}
function finish(T, win, why, ev) {
  T.need = 0; T.twice = false;
  ev.push(why === 'last' ? 'end: a last tower' : win.length > 1 ? 'end: a shared win' : 'end: fewest left wins');
  T.sum = T.sum.map((k, s) => k + T.B.left[s]);
  if (T.maps > 1) T.past.push({ map: T.map, left: T.B.left.slice(), win });
  if (T.round + 1 < T.maps) { T.phase = 'next'; return; }
  T.phase = 'over'; T.over = { win, why }; if (T.maps > 1) { T.over = { win: fewestSum(T), why: 'sum' }; ev.push(T.over.win.length > 1 ? 'road: a shared win' : 'road: lowest sum wins'); if (!T.over.win.includes(win[0])) ev.push('road: the last map\'s winner does not win the road'); }
}
// the order in which towers were placed, and how many went back, as the engine tells it
function order(T, r, fx, w) {
  const line = l => l.filter((x, i) => i === 0 || x !== l[i - 1]).join(' ');
  const his = fx.filter(f => f.k === 'tower' || f.k === 'take' && f.w).map(f => f.k === 'take' ? f.w + 'v' + T.vix[f.v] : f.w), mine = r.moves.filter(m => m.d > 0).map(m => m.vil ? seat(m.w) + 'v' + m.vil.i : seat(m.w));
  must(line(his) === line(mine), 'order of towers: ' + line(his) + ', not ' + line(mine));
  const b = {}; for (const f of fx) if (f.k === 'back') b[f.w] = (b[f.w] || 0) + f.n; for (const m of r.moves) if (m.d < 0 && b[seat(m.w)] !== undefined) b[seat(m.w)] += m.d; else if (m.d < 0) b[seat(m.w)] = m.d;
  T.backOdd = Object.keys(b).filter(k => b[k]); if (T.backOdd.length) { const c = EV[T.built ? 'built' : T.fed ? 'fed' : 'natural']; c['(told) towers back told differently from the count'] = (c['(told) towers back told differently from the count'] || 0) + 1; }
}

// ----- who plays how -----
const total = l => l.reduce((x, y) => x + y, 0);
const WAYS = {
  random: () => 0,
  greedy: (r, B, w) => { const g = B.left.map((k, s) => k - r.B.left[s]); return 3 * g[w] - total(g); },
  giver: (r, B, w) => { const g = B.left.map((k, s) => k - r.B.left[s]); return total(g) - 2 * g[w]; },
  miser: (r, B) => r.B.left.reduce((x, y) => x + y, 0),
  small: (r, B) => { let s = 0; for (const g of TWO.gardens(r.B.c, r.B.own)) s += g.cells.length < 5 ? 2 + (g.cells.length === 4 ? 1 : 0) : -4; return s; },
  mine: (r, B, w) => r.areas.reduce((s, a) => s + (a.how === 'new' ? 2 : a.how === 'grow' && a.w === w ? 1 : -1), 0)
};
const want = {};   // how often each kind of event has been steered to
function choose(T, code, r, way, hunt) {
  const keys = Object.keys(code); if (T.phase !== 'place' && T.phase !== 'more') return code[r.of(keys)];
  if (T.phase === 'more' && r() < 0.25) return 'n';
  let ks = keys.filter(k => k !== 'n'); if (way === 'random' && !hunt) return code[r.of(ks)];
  for (let i = ks.length - 1; i > 0; i--) { const j = r.int(i + 1); [ks[i], ks[j]] = [ks[j], ks[i]]; } ks = ks.slice(0, hunt ? 60 : 24);
  let best = null, top = -1e9; const rare = [];
  for (const k of ks) {
    const [a, p, b, q] = T.can ? T.can[k[0]][k.slice(2)] : 0, l = TWO.lay(T.B, R, T.on, a, p, b, q), s = WAYS[way](l, T.B, T.on) + r() * 0.5;
    if (hunt) rare.push([Math.min(9e9, ...l.ev.map(e => want[e] || 0)), r(), k, l.ev]);
    if (s > top) { top = s; best = k; }
  }
  if (hunt && r() < hunt) { rare.sort((x, y) => x[0] - y[0] || x[1] - y[1]); if (rare[0][0] < 60) { best = rare[0][2]; for (const e of new Set(rare[0][3])) want[e] = (want[e] || 0) + 1; } }
  return code[best];
}

function game(cfg) {
  const r = rng(cfg.seed); let T = null;
  try {
    T = table(cfg); let steps = 0;
    while (T.phase !== 'over') {
      if (++steps > 700) throw new Differ('the game does not end');
      if (T.fed && T.phase === 'place') {                                         // fed games: any kinds may turn up in the hand
        const h = T.S.hand[seat(T.on)], S = clone(T.S); for (let t = 0; t < 20; t++) { S.hand[seat(T.on)] = h.map(() => r.int(6)); if (TWO.can(T.B, R, T.on, S.hand[seat(T.on)])) { T.S = S; break; } } T.can = null;
      }
      const code = legal(T); must(Object.keys(code).length, 'nothing may be done');
      if (T.phase === 'place' && r() < cfg.sweep) for (const e of sweep(T)) { const c = EV[T.built ? 'built' : T.fed ? 'fed' : 'natural']; c[e] = (c[e] || 0) + 1; }
      if (T.phase === 'place') turns++;
      play(T, choose(T, code, r, cfg.way, cfg.hunt));
    }
    must(E.legal(T.S).length === 0, 'moves after the end'); finished++;
  } catch (e) {
    if (!(e instanceof Differ) && typeof SHOW !== 'undefined' && SHOW) print(e.stack);
    bad++; if (FIRST.length < 8) FIRST.push({ what: e.message, cfg, codes: T && T.codes, B: T && T.B && { c: T.B.c.join(''), left: T.B.left } });
  }
  return T;
}

// ----- positions put on the map at random: any gardens, owners, villages and few towers left, then single moves from each. For what games hardly ever reach -----
function set(T) {                                                               // our picture -> the engine's state, in the shape DESIGN.md gives
  const S = clone(T.S), B = T.B, b = S.b; b.c = B.c.slice(); b.p = Array(168).fill(-1); b.pr = [];
  for (let q = 0; q < 168; q++) if (B.c[q] && b.p[q] < 0) { const cells = TWO.flood(B.c, q); for (const z of cells) b.p[z] = b.pr.length; b.pr.push([B.c[q], B.own[q], cells.length < 2 ? 0 : cells.length < 5 ? 1 : 2, cells.length, cells[0]]); }
  b.v = T.vix.map(i => B.vo[i]); b.left = B.left.slice(); S.on = S.cur = S.ask.w = seat(T.on); T.S = S;
}
function built(cfg) {
  const r = rng(cfg.seed); let T = null;
  try {
    T = table(cfg); T.built = true; T.on = r.int(cfg.n); const B = T.B, fill = 0.3 + r() * 0.5, stick = r() * 0.6, small = r() < 0.7, main = r() < 0.5 ? 1 + r.int(3) : 0;
    for (let q = 0; q < 168; q++) if (B.m.land[q] && !B.c[q] && r() < fill) { const by = TWO.around(q).filter(z => B.c[z]); B.c[q] = by.length && r() < stick ? B.c[r.of(by)] : main && r() < 0.5 ? main : 1 + r.int(3); if (small && TWO.flood(B.c, q).length > 4 && r() < 0.95) B.c[q] = 0; }
    const lean = r() < 0.5 ? r.int(cfg.n) : -1;
    for (let q = 0; q < 168; q++) if (B.c[q] && B.own[q] < 0) { const cells = TWO.flood(B.c, q); if (cells.length > 1) { const w = lean >= 0 && r() < 0.4 ? lean : r.int(cfg.n); for (const z of cells) B.own[z] = w; } }
    B.vo = B.vo.map(() => r() < 0.6 ? r.int(cfg.n) : -1);
    if (r() < 0.8) B.vo = B.vo.map((w, i) => { const t = TWO.tally(B, B.c, B.own, R, i), top = Math.max(...t), who = t.map((k, s) => k === top ? s : -1).filter(s => s >= 0); return !top ? -1 : who.length === 1 ? who[0] : w; });   // mostly as they would stand
    const few = r() < 0.6 ? 2 : 12; B.left = B.left.map(() => 1 + r.int(few)); B.start = Array(cfg.n).fill(0); B.start = TWO.count(B, B.c, B.own, B.vo, R).map((k, s) => B.left[s] - k);
    for (let s = 0; s < cfg.n; s++) T.S.hand[seat(s)] = [r.int(6), r.int(6), r.int(6)];
    set(T); if (!TWO.can(B, R, T.on, T.S.hand[seat(T.on)])) return;
    check(T, 'built'); if (r() < 0.25) for (const e of sweep(T)) EV.built[e] = (EV.built[e] || 0) + 1;
    const from = { S: T.S, B: T.B, on: T.on };
    for (let i = 0; i < 6; i++) {
      Object.assign(T, { S: from.S, B: from.B, on: from.on, phase: 'place', need: 0, twice: false, over: null, can: null, cut: false, sum: Array(cfg.n).fill(0), past: [], codes: [] });
      const code = legal(T); turns++; play(T, choose(T, code, r, 'random', 1)); positions++; if (T.phase === 'more') play(T, choose(T, legal(T), r, 'random', 1));
    }
  } catch (e) { if (!(e instanceof Differ) && SHOW) print(e.stack); bad++; if (FIRST.length < 8) FIRST.push({ what: 'built: ' + e.message, cfg, codes: T && T.codes, B: T && T.B && { c: T.B.c.join(''), own: T.B.own.join(), vo: T.B.vo, left: T.B.left } }); }
}
// the villages as they would stand, a tie falling to one of the players in it
const stand = (T, r) => T.B.vo.map((w, i) => { const t = TWO.tally(T.B, T.B.c, T.B.own, R, i), top = Math.max(...t), who = t.map((k, s) => k === top ? s : -1).filter(s => s >= 0); return !top ? -1 : r.of(who); });
function owners(T, r) { const B = T.B; for (let q = 0; q < 168; q++) if (B.c[q] && B.own[q] < 0) { const cells = TWO.flood(B.c, q); if (cells.length > 1) { const w = r.int(T.n); for (const z of cells) B.own[z] = w; } } }
function supply(T, r, few) { const B = T.B; B.left = B.left.map(() => 1 + r.int(few)); B.start = Array(T.n).fill(0); B.start = TWO.count(B, B.c, B.own, B.vo, R).map((k, s) => B.left[s] - k); }
// a nearly full map with the last few tiles, played to its end: players who can't place, empty hands, maps where nothing fits
function late(cfg) {
  const r = rng(cfg.seed); let T = null;
  try {
    T = table(cfg); T.built = true; T.on = r.int(cfg.n); const B = T.B, jam = r() < 0.6, stuck = jam && r() < 0.6 ? 1 + r.int(3) : 0, fill = jam ? 1 : 0.8 + r() * 0.18, stick = r() * 0.8, gap = {};
    if (jam) for (let i = 1 + r.int(4); i > 0; i--) { const a = r.int(168), b = TWO.beside(a, r.int(4)); if (b >= 0) gap[a] = gap[b] = 1; }
    for (let q = 0; q < 168; q++) if (B.m.land[q] && !B.c[q] && !gap[q] && r() < fill) { const by = TWO.around(q).filter(z => B.c[z]); B.c[q] = stuck && r() < 0.5 ? stuck : by.length && r() < stick ? B.c[r.of(by)] : 1 + r.int(3); }
    owners(T, r); B.vo = stand(T, r); supply(T, r, 10);
    const S = T.S, pile = r() < 0.4; if (pile) S.deck = S.deck.slice(0, 1 + r.int(5)); else { S.deck = []; if (S.show) S.show = [null, null, null]; }
    for (let s = 0; s < cfg.n; s++) S.hand[seat(s)] = Array(pile ? 3 : r.int(4)).fill(0).map(() => stuck ? r.of([0, 1, 2, 3, 4, 5].filter(k => TWO.KINDS[k].includes(stuck))) : r.int(6));
    set(T); if (!TWO.can(B, R, T.on, T.S.hand[seat(T.on)])) return;
    check(T, 'late'); let steps = 0;
    while (T.phase !== 'over') { if (++steps > 200) throw new Differ('the game does not end'); if (T.phase === 'place') turns++; play(T, choose(T, legal(T), r, 'random', 0.5)); }
    lates++;
  } catch (e) { fell(e, 'late', cfg, T); }
}
// one gap with gardens of one plant all around it, and the tile that fills it. Four is the most one tile can join: the spaces above its halves are neighbours, and so are those below
function cross(cfg) {
  const r = rng(cfg.seed); let T = null;
  try {
    T = table(cfg); T.built = true; T.on = r.int(cfg.n); const B = T.B, main = 1 + r.int(3); B.c.fill(0);
    let a, b; do { a = r.int(168); b = TWO.beside(a, r.int(4)); } while (b < 0 || !B.m.land[a] || !B.m.land[b] || r() < 0.6 && [...TWO.around(a), ...TWO.around(b)].filter(z => B.m.land[z]).length < 8);
    const arms = [], free = (q, i) => B.m.land[q] && !B.c[q] && q !== a && q !== b && !TWO.around(q).some(z => B.c[z] && !(i >= 0 && arms[i].includes(z)));
    for (const z of [...TWO.around(a), ...TWO.around(b)]) if (free(z, -1) && r() < 0.85) { B.c[z] = main; arms.push([z]); }
    for (let k = 0; k < 40 && arms.length; k++) { const i = r.int(arms.length), q = r.of(TWO.around(r.of(arms[i]))); if (arms[i].length < (i % 3 ? 4 : 6) && free(q, i)) { B.c[q] = main; arms[i].push(q); } }
    const few = r() < 0.4 ? cfg.n : 1 + r.int(cfg.n); for (const m of arms) if (m.length > 1) { const w = (T.on + r.int(few)) % cfg.n; for (const z of m) B.own[z] = w; }
    for (let q = 0; q < 168; q++) if (B.m.land[q] && !B.c[q] && q !== a && q !== b && r() < 0.15) B.c[q] = 1 + (main + r.int(2)) % 3;
    owners(T, r); B.vo = stand(T, r); supply(T, r, r() < 0.3 ? 2 : 12);
    T.S.hand[seat(T.on)] = [main - 1, r.int(6), r.int(6)]; set(T); check(T, 'crossroads'); if (r() < 0.1) for (const e of sweep(T)) EV.built[e] = (EV.built[e] || 0) + 1;
    const L = TWO.look(B, R, T.on, a, main, b, main), code = legal(T), k = (main - 1) + ':' + TWO.key(a, main, b, main); crosses++;
    if (L.why.length) { for (const e of reasons(L)) EV.built[e] = (EV.built[e] || 0) + 1; return; }
    turns++; play(T, code[k]);
  } catch (e) { fell(e, 'crossroads', cfg, T); }
}
function fell(e, where, cfg, T) { if (!(e instanceof Differ) && SHOW) print(e.stack); bad++; if (FIRST.length < 8) FIRST.push({ what: where + ': ' + e.message, cfg, codes: T && T.codes, B: T && T.B && { c: T.B.c.join(''), own: T.B.own.join(), vo: T.B.vo, left: T.B.left } }); }
let positions = 0, scenes = 0, lates = 0, crosses = 0;

// ----- scenes with the outcome written down by hand: the examples of the published sheet, in our own places, and the cases it leaves open -----
const M = 1, G = 2, I = 3;
function scene(name, o) {
  scenes++; const T = table({ gid: 'scene', map: 'z', n: o.n || 2, x: 0, fed: 1 }); T.on = o.by || 0; const B = T.B, wrong = t => { bad++; print('SCENE ' + name + ': ' + t); };
  B.c.fill(0);                                                                  // scenes begin with an empty valley, without the first patches
  for (const [p, w, cells] of o.put) for (const q of cells) { B.c[q] = p; B.own[q] = w; }
  for (const k in o.vo || {}) B.vo[B.m.names.indexOf(k)] = o.vo[k];
  B.start = 24; B.left = TWO.count(B, B.c, B.own, B.vo, TWO.RULES()); if (o.left) { B.start = B.left.map((k, s) => 24 - k + o.left[s]); B.left = o.left.slice(); }
  const [a, ca, b, cb] = o.tile, kind = TWO.KINDS.findIndex(k => k.join() === [Math.min(ca, cb), Math.max(ca, cb)].join()); T.S.hand[seat(T.on)] = [kind, kind, kind]; set(T);
  try {
    check(T, 'before'); const code = legal(T), k = kind + ':' + TWO.key(a, ca, b, cb);
    if (o.no) { const d = [0, 1, 2, 3].find(d => TWO.beside(ca <= cb ? a : b, d) === (ca <= cb ? b : a)), y = E.why(T.S, kind, ca <= cb ? a : b, d); if (k in code || y !== o.no) wrong('should not be allowed (' + o.no + '), the engine says "' + y + '"'); return; }
    if (!(k in code)) { wrong('should be allowed'); return; }
    const was = B.left.slice(); play(T, code[k]); const N = T.S;
    if (o.own) for (const [q, w] of o.own) { const g = E.garden(N, q); if (ix(g.w) !== w) wrong('space ' + q + ' belongs to ' + g.w); }
    if (o.gain) o.gain.forEach((d, s) => { if (was[s] - N.b.left[s] !== d) wrong(seat(s) + ' placed ' + (was[s] - N.b.left[s]) + ' in all, not ' + d); });
    if (o.vil) for (const v in o.vil) { const i = B.m.names.indexOf(v), e = N.b.v[T.vix.indexOf(i)]; if (e !== o.vil[v]) wrong('village ' + v + ' is held by ' + e); }
    if (o.win !== undefined && (!N.over || N.over.win.join('') !== o.win)) wrong('winner ' + JSON.stringify(N.over));
    if (o.win === undefined && N.over) wrong('is over');
  } catch (e) { wrong(e.message); }
}
function SCENES() {
  // Map a: village C lies on 29 and 30, H on 108, J on 135, K on 151, I on 130 and 131. Seats 0 to 3. gain = towers placed less towers taken back.
  // From the sheet's own examples:
  scene('a garden and a lone patch', { put: [[G, -1, [97]], [M, -1, [110]]], tile: [98, G, 99, M], own: [[98, 0]], gain: [1, 0] });
  scene('a tile makes two gardens, one of each plant', { put: [[G, -1, [97]], [M, -1, [100]]], tile: [98, G, 99, M], own: [[98, 0], [99, 0]], gain: [2, 0] });
  scene('a tile makes one garden of three', { put: [[G, -1, [101]]], tile: [102, G, 103, G], own: [[101, 0]], gain: [1, 0] });
  scene('mine to four, his to three', { put: [[G, 0, [97, 98, 99]], [M, 1, [102, 103]]], tile: [100, G, 101, M], gain: [0, 0], own: [[100, 0], [101, 1]] });
  scene('turned round, nothing grows', { put: [[G, 0, [97, 98, 99]], [M, 1, [102, 103]]], tile: [100, M, 101, G], gain: [0, 0], own: [[99, 0], [102, 1]] });
  scene('mine becomes great', { put: [[G, 0, [97, 98, 99]]], tile: [100, G, 101, G], gain: [1, 0], own: [[101, 0]] });
  scene('his becomes great by my tile: he builds', { put: [[M, 1, [100, 101, 102, 103]]], tile: [104, M, 105, G], gain: [0, 1], own: [[104, 1]] });
  scene('great at once', { put: [[M, -1, [101]], [M, -1, [112]], [M, -1, [115]]], tile: [113, M, 114, M], gain: [2, 0], own: [[112, 0]] });
  scene('a garden beside an empty village', { put: [[M, -1, [5]]], tile: [17, G, 18, G], gain: [2, 0], vil: { C: 0 } });
  scene('an empty village goes to the owner beside it, though I laid the tile', { put: [[M, 1, [15, 16]]], tile: [17, M, 18, G], gain: [0, 1], vil: { C: 1 } });
  scene('a village taken by founding a second garden', { put: [[I, 1, [40, 28]], [G, 0, [41, 42]], [G, -1, [5]]], vo: { C: 1 }, tile: [17, M, 18, M], gain: [2, -1], vil: { C: 0 } });
  scene('a village taken by becoming great', { put: [[I, 1, [40, 28]], [G, 0, [41, 42, 43]]], vo: { C: 1 }, tile: [44, G, 45, G], gain: [2, -1], vil: { C: 0 } });
  scene('level at a village: he keeps it', { put: [[I, 1, [40, 28]], [G, -1, [5]]], vo: { C: 1 }, tile: [17, M, 18, M], gain: [1, 0], vil: { C: 1 } });
  scene('3 against 2: the bigger takes it, and the village with it', { put: [[M, 1, [109, 110]], [M, 0, [112, 113, 114]]], vo: { H: 1 }, tile: [111, M, 99, G], gain: [2, -2], own: [[109, 0]], vil: { H: 0 } });
  scene('5 and 2 of mine against 2: his goes, one of mine goes', { put: [[M, 0, [97, 98, 99, 100, 88]], [M, 1, [102, 103]], [M, 0, [125, 126]]], tile: [101, M, 113, M], gain: [-1, -1], own: [[102, 0], [125, 0]] });
  scene('2 against 2', { put: [[M, 1, [109, 110]], [M, 0, [112, 113]]], tile: [111, M, 99, G], no: 'tie' });
  // From its text:
  scene('two of mine, 2 and 2: allowed, one pair', { put: [[M, 0, [109, 110]], [M, 0, [112, 113]]], vo: { H: 0 }, tile: [111, M, 99, G], gain: [0, 0], own: [[109, 0]] });
  scene('2 and 2 of mine beat his 3', { put: [[M, 0, [97, 98]], [M, 1, [100, 101, 102]], [M, 0, [122, 123]]], vo: { J: 0 }, tile: [99, M, 111, M], gain: [0, -1], own: [[100, 0]] });
  scene('2 and 2 of his beat my 3, though it is my tile', { put: [[M, 1, [97, 98]], [M, 0, [100, 101, 102]], [M, 1, [122, 123]]], vo: { J: 1 }, tile: [99, M, 111, M], gain: [-1, 0], own: [[100, 1]] });
  scene('lone patches and my tile don\'t help me', { put: [[M, 0, [97, 98]], [M, 1, [100, 101, 102]], [M, -1, [123]]], tile: [99, M, 111, M], gain: [-1, 2], own: [[97, 1]], vil: { J: 1 } });
  scene('two great ones, two owners', { put: [[M, 0, [97, 98, 99, 100, 88]], [M, 1, [102, 103, 104, 105, 106]]], tile: [101, M, 113, G], no: 'greats' });
  scene('two great ones, both mine', { put: [[M, 0, [97, 98, 99, 100, 88]], [M, 0, [102, 103, 104, 105, 106]]], tile: [101, M, 113, G], no: 'greats' });
  scene('only a corner touches', { put: [[M, 0, [97, 98]]], tile: [111, M, 123, M], no: 'alone' });
  scene('only a village touches', { put: [], tile: [17, M, 18, M], no: 'alone' });
  scene('two challengers level above the holder', { n: 3, put: [[I, 0, [28, 40]], [G, 1, [41, 42, 43, 44, 45]], [M, 2, [17, 5]], [I, 2, [18, 6]]], vo: { C: 0 }, tile: [27, G, 15, G], gain: [1, 0, 0], vil: { C: 0 } });
  scene('his last tower by my tile', { put: [[M, 1, [100, 101, 102, 103]]], left: [9, 1], tile: [104, M, 105, G], win: 'B' });
  // What the sheet leaves open, as DESIGN.md decided it:
  scene('OPEN a tie below the leader doesn\'t block', { n: 3, put: [[M, 0, [96, 97, 98]], [M, 1, [100, 101]], [M, 2, [122, 123]]], vo: { H: 0, J: 0 }, tile: [99, M, 111, M], own: [[100, 0], [122, 0]], gain: [1, -1, -1] });
  scene('OPEN a great 5 against 3 and 3 of another', { put: [[M, 0, [97, 98, 99, 100, 88]], [M, 1, [102, 103, 104]], [M, 1, [125, 126, 127]]], by: 1, tile: [101, M, 113, M], own: [[102, 0], [125, 0]], gain: [0, -2] });
  scene('OPEN a great 5 against 3 and 2 of another', { put: [[M, 0, [97, 98, 99, 100, 88]], [M, 1, [102, 103, 104]], [M, 1, [125, 126]]], by: 1, tile: [101, M, 113, M], own: [[102, 0], [125, 0]], gain: [0, -2] });
  scene('OPEN both would place their last on gardens: whose turn it is wins', { put: [[M, 1, [100, 101, 102, 103]], [G, -1, [106]]], left: [1, 1], tile: [104, M, 105, G], win: 'A' });
  scene('OPEN his on a garden comes before mine on a village', { put: [[M, 1, [3, 4, 5, 15]], [G, 0, [19, 20]]], vo: { A: 1 }, left: [1, 1], tile: [6, M, 18, G], win: 'B' });
  scene('OPEN needs two, has one: that is the last', { put: [[M, -1, [101]], [M, -1, [112]], [M, -1, [115]]], left: [1, 5], tile: [113, M, 114, M], win: 'A' });
}

const TABLES = [];
const ALL_WAYS = Object.keys(WAYS);
for (let i = 0; i < 4; i++) for (const fed of [0, 1]) for (const x of [0, [1, 2, 16, 20, 8, 12, 23, 31][i * 2 + fed]]) TABLES.push({ fed, x });
function GO() {
  let g = 0; maps();
  for (let k = 0; k < GAMES * 40; k++) for (const m of MAPS_SRC) for (const n of [2, 3, 4]) { g++; built({ gid: 'two-b' + g, seed: SEED * 7919 + g, map: m[0], n, x: k % 5 ? 0 : 2, fed: 1, built: 1 }); if (bad && !SHOW) return; }
  for (let k = 0; k < GAMES * 25; k++) for (const m of MAPS_SRC) for (const n of [2, 3, 4]) { g++; const o = { gid: 'two-c' + g, seed: SEED * 7919 + g, map: m[0], n, fed: 1 }; late({ ...o, x: k % 4 }); for (let i = 0; i < 4; i++) cross({ ...o, seed: o.seed * 31 + i, x: 0 }); if (bad && !SHOW) return; }
  if (PART === 'built') return; g = 0;
  for (let k = 0; k < GAMES; k++) for (const m of MAPS_SRC) for (const n of [2, 3, 4]) for (const t of TABLES) {
    const s = SEED * 1000003 + g++, r = rng(s ^ 0x5bd1e995);
    game({ gid: 'two-' + SEED + '-' + g, seed: s, map: m[0], n, x: t.x, fed: t.fed, way: r.of(ALL_WAYS), hunt: r() < 0.6 ? 0.8 : 0, sweep: 0.05, towers: t.fed && r() < 0.35 ? 4 + r.int(8) : 0 });
    if (bad && !SHOW) return;
  }
}
if (PART !== 'scenes') GO();
if (PART === 'scenes' || PART === 'all') SCENES();
for (const f of FIRST) print('DIFFERS ' + JSON.stringify(f));
print('games ' + finished + ', turns ' + turns + ', states compared ' + compared + ', sweeps of every kind and place ' + whySweeps + ' (' + whyAsked + ' questions), moves from built positions ' + positions + ', nearly full maps played out ' + lates + ', crossroads ' + crosses + ', scenes ' + scenes);
const names = [...new Set([...Object.keys(EV.natural), ...Object.keys(EV.fed), ...Object.keys(EV.built)])].sort();
if (SHOW) print(' natural     fed   built'); if (SHOW) for (const e of names) print(String(EV.natural[e] || 0).padStart(8) + String(EV.fed[e] || 0).padStart(8) + String(EV.built[e] || 0).padStart(8) + '  ' + e);
if (SHOW) for (const e in EX) { const { rows, ...o } = EX[e]; print('EXAMPLE ' + e + '\n  ' + JSON.stringify(o) + '\n  ' + rows.join('\n  ')); }
print(bad ? bad + ' DIFFERENCES' : 'all passed');
