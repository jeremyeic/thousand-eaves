// ===== DEEP: what a move would do, why something can't be done, how things stand, and what just happened, in plain words. Needs maps.js and engine.js. =====
// It only explains. Every number comes from the engine: E.apply for a move, E.tally, E.owner and the state itself for the rest, so the words can't disagree with the rules.
// nm(seat) gives a name; "You" is spoken to. Without nm the seat whose turn it is becomes "You" and the others go by their house.
// Only what everybody at the table can see is used, but for now(S, w), which reads w's own hand. tests/words_test.js shuffles the rest and checks that no word changes.
const DEEP = (() => {
const PL = ['', 'maple', 'grain', 'iris'], HOUSE = {A: 'Jade', B: 'Plum', C: 'Ivory', D: 'Ink'}, {GREAT, HAND} = E;
const n_ = (n, w, ws) => n + ' ' + (n === 1 ? w : ws || w + 's'), list = (a, and = 'and') => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' ' + and + ' ' + a[a.length - 1], sum = a => a.reduce((x, y) => x + y, 0);
const tileName = k => { const [a, b] = E.KINDS[k]; return a === b ? 'double ' + PL[a] : PL[a] + ' and ' + PL[b]; }, seat = o => o < 0 ? null : E.SEATS[o], mapOf = S => E.MAPS[S.map];
// People in a sentence: N at its start, n inside it, p "your" or "Ben’s", v the verb that fits, us a list with "you" first
function who(S, nm){
  nm = nm || (w => w === S.cur ? 'You' : HOUSE[w]); const N = w => String(nm(w) || HOUSE[w]), you = w => N(w) === 'You', p = w => you(w) ? 'your' : N(w) + (/s$/i.test(N(w)) ? '’' : '’s');
  const first = L => [...L.filter(you), ...L.filter(w => !you(w))], us = (L, big) => { L = first(L); return list(L.map((w, i) => big && !i ? N(w) : you(w) ? 'you' : N(w))); };
  return {N, you, p, first, us, n: w => you(w) ? 'you' : N(w), P: w => you(w) ? 'Your' : p(w), own: w => you(w) ? 'yours' : p(w), stay: w => you(w) ? 'yours' : 'with ' + N(w), v: (w, a, b) => you(w) ? a : b || a + 's'};
}
const score = (P, L, num) => P.first(L).map(w => P.n(w) + ' ' + num(w)).join(', ');              // you 2, Ben 1

// ---------- what a tile would do ----------
// The two halves one by one, read off the land before and after; towers only from what the engine says it did
function parts(S, T, t){
  const b = S.b, c = T.b; return (t.ca === t.cb ? [[t.ca, [t.a, t.b]]] : [[t.ca, [t.a]], [t.cb, [t.b]]]).map(([plant, cells]) => {
    const old = E.touched(b, plant, cells).filter(i => i >= 0 && b.pr[i][1] >= 0).map(i => ({i, w: seat(b.pr[i][1]), size: b.pr[i][3], at: b.pr[i][4]})), i = c.p[cells[0]], q = c.pr[i], w = seat(q[1]), mine = old.filter(g => g.w === w);
    return {plant, i, w, size: q[3], k: w == null ? 'patch' : !old.length ? 'new' : old.length < 2 ? 'grow' : 'join', old, mine, others: old.filter(g => g.w !== w), was: old.length ? Math.max(...mine.map(g => g.size)) : 0, put: T.fx.filter(f => f.k === 'tower' && f.i === i).length}; });
}
function partLine(o, P){
  const p = PL[o.plant], G = P.P(o.w); switch (o.k) {
    case 'patch': return [10, `The ${p} half is only a patch: no tower`];
    case 'new': return o.put ? [78, `A new ${o.size >= GREAT ? 'great ' : ''}${p} garden${o.size > 2 ? ' of ' + o.size : ''}: ${n_(o.put, 'tower')}`] : null;
    case 'grow': if (o.put) return [P.you(o.w) ? 77 : 72, `${G} ${p} garden grows to ${o.size} and becomes great: ${P.n(o.w)} ${P.v(o.w, 'place')} ${n_(o.put, 'tower')}`];
      return [P.you(o.w) ? 45 : 40, `${G} ${o.was >= GREAT ? 'great ' : ''}${p} garden grows to ${o.size}${P.you(o.w) || o.was >= GREAT ? '' : ` and stays ${P.stay(o.w)}`}`];
    case 'join': { const m = o.mine.length, all = `${o.size} spaces, all ${P.own(o.w)}`; if (!o.others.length) return [80, `${G} ${m === 2 ? 'two' : m} ${p} gardens become one great garden of ${o.size}`];
      const them = o.others.length < 2 ? P.own(o.others[0].w) : n_(o.others.length, 'other'); return [80, m > 1 ? `${G} ${m === 2 ? 'two' : m} ${p} gardens join and swallow ${them}: ${all}` : `${G} ${p} garden swallows ${them}: ${all}`]; } }
}
// Towers that go back and come out because gardens were joined: what is left of it for each player
function joinLine(T, L, P, inside){
  const js = L.filter(o => o.k === 'join'), net = {}; if (!js.length) return null; for (const f of T.fx) { if (f.k === 'back' && f.v == null) net[f.w] = (net[f.w] || 0) + f.n; if (f.k === 'tower' && js.some(o => o.i === f.i)) net[f.w] = (net[f.w] || 0) - 1; }
  const back = P.first(Object.keys(net).filter(w => net[w] > 0)), add = P.first(Object.keys(net).filter(w => net[w] < 0)), first = back.concat(add)[0]; if (!first) return inside ? null : [79, js.length > 1 ? 'Every tower that is needed there stands already' : 'It needs 2 towers, and 2 stand there already'];
  const N = w => w === first && !inside ? P.N(w) : P.n(w), adds = add.map(w => `${N(w)} ${P.v(w, 'add')} ${back.length ? -net[w] : n_(-net[w], 'tower')}`);
  if (back.length > 2) return [79, `${inside ? 't' : 'T'}owers back: ${back.map(w => P.n(w) + ' ' + net[w]).join(', ')}${adds.length ? '. ' + adds.map(t => t[0].toUpperCase() + t.slice(1)).join(', ') : ''}`];
  return [79, list([...back.map((w, i) => `${N(w)} ${P.v(w, 'take')} ${i ? net[w] : n_(net[w], 'tower')} back`), ...adds])];
}
function villLines(T, P, short){
  const L = T.fx.filter(f => f.k === 'take'); if (!L.length) return []; const to = {}, lost = {}; for (const f of L) { (to[f.w] = to[f.w] || []).push(f); if (f.from) lost[f.from] = (lost[f.from] || 0) + 1; } const W = P.first(Object.keys(to));
  if (short && W.length > 1) { const l = P.first(Object.keys(lost)); return [[75, `Villages: ${W.map(w => `${to[w].length} to ${P.n(w)}`).join(', ')}${l.length ? `. Towers back: ${l.map(w => P.n(w) + ' ' + lost[w]).join(', ')}` : ''}`]]; }
  return W.map(w => { const a = to[w], from = P.first([...new Set(a.map(f => f.from).filter(Boolean))]), k = a.length, y = P.you(w), lost1 = z => a.filter(f => f.from === z).length, back = from.map(z => `${P.n(z)} ${P.v(z, 'take')} ${lost1(z)} back`);
    if (k === 1 && from.length) return [y ? 75 : 60, `${P.N(w)} ${P.v(w, 'win')} a village from ${P.n(from[0])}: ${P.n(w)} ${P.v(w, 'place')} 1 tower, ${back[0]}`];
    const head = k === 1 ? `The village ${y ? 'comes' : 'goes'} to ${P.n(w)}` : `${k} villages ${y ? 'come' : 'go'} to ${P.n(w)}`; return [y ? 75 : 60, `${head}: ${n_(k, 'tower')}${from.length > 1 ? `. Towers back: ${from.map(z => P.n(z) + ' ' + lost1(z)).join(', ')}` : from.length ? ', and ' + back[0] : ''}`]; });
}
// The map is over with this tile
function endLines(S, T, P){
  const f = T.fx.find(z => z.k === 'over'); if (!f) return null; const w = S.b.left.map((_, i) => seat(i)).find(z => E.left(T, z) <= 0), mine = w ? `That is ${P.p(w)} last tower` : 'Nobody can place another tile';
  if (T.over && T.over.why !== 'sum') return {t: wins(T.over.win, P), L: [[100, `${mine}: ${P.us(T.over.win)} ${T.over.win.length > 1 || P.you(T.over.win[0]) ? 'win' : 'wins'}`]]};
  const sums = score(P, E.seatsOf(T), z => T.sum[z]); return T.over ? {t: wins(T.over.win, P), L: [[100, `${mine}, and the last map is over`], [99, `Left over in all: ${sums}`]]} : {t: w ? `${P.N(w)} ${P.v(w, 'finish', 'finishes')} this map` : 'This map is over', L: [[100, `${mine}: this map is over`], [99, `Left over so far: ${sums}`]]};
}
const wins = (L, P) => L.length > 1 ? `${P.us(L, true)} share the win` : `${P.N(L[0])} ${P.v(L[0], 'win')}`;
function title(S, left, moved, P){
  const w = S.cur, k = Object.keys(left), say = z => { const d = left[z][0] - left[z][1]; return d > 0 ? `${P.N(z)} ${P.v(z, 'place')} ${n_(d, 'tower')}` : `${P.N(z)} ${P.v(z, 'take')} ${n_(-d, 'tower')} back`; };
  if (left[w]) return say(w); if (moved) return `${P.N(w)} ${P.v(w, 'stay')} at ${n_(E.left(S, w), 'tower')}`; return k.length === 1 ? say(k[0]) : k.length ? `No tower for ${P.n(w)}` : 'No towers this time';
}
function about(S, code, nm){
  const P = who(S, nm); if (code[0] !== 'p') return aboutOther(S, code, P); const t = E.dec(code); if (!E.isLegal(S, code)) return {t: 'Not possible', lines: [why(E.why(S, t.kind, t.a, t.dir), S, code, nm) || 'That tile can’t be placed now.'], left: {}};
  const T = E.apply(S, code), left = {}; for (const w of E.seatsOf(S)) if (E.left(S, w) !== E.left(T, w)) left[w] = [E.left(S, w), E.left(T, w)];
  const L = parts(S, T, t), end = endLines(S, T, P), all = short => { const news = L.filter(o => o.k === 'new' && o.put), joins = L.filter(o => o.k === 'join'), o = [];
    if (end) o.push(...end.L);
    if (L.every(z => z.k === 'patch')) o.push([10, `Two patches, ${PL[L[0].plant]} and ${PL[L[1].plant]}. No garden yet, so no tower`]); else if (short && news.length > 1) o.push([78, `2 new gardens, ${PL[news[0].plant]} and ${PL[news[1].plant]}: ${n_(news[0].put + news[1].put, 'tower')}`]);
    else if (short && joins.length > 1) o.push([80, `Two joins: the ${joins.map(z => `${PL[z.plant]} goes to ${P.n(z.w)}`).join(', the ')}`]); else for (const z of L) o.push(partLine(z, P));
    // too much for three lines: what a join costs moves into the line about it
    const j = short && joins.length === 1 ? joinLine(T, L, P, true) : null, at = j ? o.findIndex(z => z && z[0] === 80) : -1; if (at >= 0) o[at] = [80, o[at][1].replace(/(: \d+ spaces, all .*| of \d+)$/, '') + ': ' + j[1]]; else o.push(short && joins.length === 1 ? null : joinLine(T, L, P));
    o.push(...villLines(T, P, short)); if (T.fx.some(f => f.k === 'gate')) o.push([50, 'It covers a wind gate: a second tile may follow, if one fits']); return o.filter(Boolean).sort((a, b) => b[0] - a[0]); };
  let o = all(false); if (o.length > 3 && o[3][0] > 10) o = all(true); return {t: end ? end.t : title(S, left, T.fx.some(f => (f.k === 'back' || f.k === 'tower' || f.k === 'take') && f.w === S.cur), P), lines: o.slice(0, 3).map(z => z[1]), left};
}
const nextMap = S => { const L = Object.keys(E.MAPS); return E.MAPS[L[(L.indexOf(S.map) + 1) % L.length]]; };
function aboutOther(S, c, P){
  const o = (t, ...l) => ({t, lines: l.filter(Boolean), left: {}}); if (c === 'd3') return o('An unknown tile', `The next one from the pile. ${S.deck.length === 1 ? 'It is the last one' : `${S.deck.length} lie there`}`);
  if (c[0] === 'd') { const k = S.show && S.show[+c[1]]; return k == null ? o('Nothing lies there') : o(`The ${tileName(k)} tile`, `Everybody sees which one ${P.n(S.cur)} ${P.v(S.cur, 'take')}`, S.deck.length ? 'The next tile from the pile takes its place' : 'No tile is left to take its place'); }
  if (c === 'n') return o('No second tile', 'The gate stays covered. Next comes the drawing'); if (c === 'e') return o('End the turn', 'No tile is left to draw'); if (c === 'w') return o(`On to ${nextMap(S).name}`, `Everybody starts there with ${E.TOWERS[S.n]} towers again`); return o('');
}

// ---------- why a tile can't go there ----------
const LAND = {v: 'A village stands there, and nothing can be built on it.', '~': 'That is a lake. Tiles only go on empty meadow.', '^': 'That is a crag. Tiles only go on empty meadow.'};
function why(reason, S, code, nm){
  if (!reason) return ''; const P = who(S, nm), m = mapOf(S), t = code && code[0] === 'p' ? E.dec(code) : null, there = i => i >= 0 && i < E.N, cells = t ? [t.a, t.b] : [];
  if (reason === 'off') { const c = !t || !cells.every(there) ? null : cells.map(i => m.terrain[i]).find(z => z !== '.'); return c ? LAND[c] : 'Half of the tile would hang over the edge of the map.'; }
  if (reason === 'built') return t && cells.every(i => S.b.c[i]) ? 'Something grows on both spaces already.' : 'Something grows there already. Both halves need an empty space.';
  if (reason === 'alone') { const by = t && cells.some(i => E.NEAR[i].some(k => m.terrain[k] === 'v')), corner = t && cells.some(i => [[0, 1], [1, 2], [2, 3], [3, 0]].some(([p, q]) => { const k = E.step(i, p), z = k < 0 ? -1 : E.step(k, q); return z >= 0 && S.b.c[z]; }));
    return (corner ? 'It only meets something planted at a corner.' : by ? 'A village doesn’t count as something planted.' : 'Nothing is planted beside it.') + ' One half must share a side with a planted space.'; }
  if (reason !== 'tie' && reason !== 'greats') return '';
  const halves = !t ? [] : t.ca === t.cb ? [[t.ca, cells]] : [[t.ca, [t.a]], [t.cb, [t.b]]], hit = halves.map(([p, c]) => [p, E.touched(S.b, p, c)]).find(([, l]) => E.owner(S.b, l) === reason);
  if (!hit) return reason === 'tie' ? 'The most spaces would be a tie, so nobody could own the new garden.' : 'It would join two great gardens, and that is never allowed.'; const gs = hit[1].map(i => S.b.pr[i]).filter(q => q && q[1] >= 0), p = PL[hit[0]];
  if (reason === 'greats') { const g = gs.filter(q => q[3] >= GREAT), o = [...new Set(g.map(q => seat(q[1])))]; return `${o.length < 2 ? `${P.P(o[0])} ${g.length === 2 ? 'two' : g.length} great ${p} gardens` : g.length > 2 ? `${g.length} great ${p} gardens` : `${P.P(P.first(o)[0])} great ${p} garden and ${P.p(P.first(o)[1])}`} would touch. Two great gardens can’t be joined.`; }
  const each = {}; for (const q of gs) each[seat(q[1])] = (each[seat(q[1])] || 0) + q[3]; const top = Math.max(...Object.values(each)), L = Object.keys(each).filter(w => each[w] === top);
  return `${P.us(L, true)} would ${L.length === 2 ? 'both' : 'each'} bring ${top} ${p} spaces, so nobody could own the garden.`;
}

// ---------- a garden ----------
// What one tile could do to a garden: who could swallow it, and what it could swallow. Any of the six tiles, wherever it may lie.
function reach(S, i){
  const b = S.b, m = mapOf(S), q = b.pr[i], p = q[0], lose = new Map(), gain = new Map(), done = new Set();
  for (let c = 0; c < E.N; c++) { if (!m.open[c] || b.c[c] || !E.NEAR[c].some(k => b.p[k] === i)) continue;
    for (let d = 0; d < 4; d++) { const t = E.step(c, d); if (t < 0 || !m.open[t] || b.c[t]) continue;
      for (const z of [1, 2, 3]) { const cells = z === p ? [c, t] : [c], gs = E.touched(b, p, cells).filter(k => b.pr[k][1] >= 0), key = gs.slice().sort((x, y) => x - y).join(); if (gs.length < 2 || done.has(key) || (p <= z ? E.whyB(b, p, z, c, t) : E.whyB(b, z, p, t, c))) continue; done.add(key);
        const o = E.owner(b, gs); if (o !== q[1]) { const l = gs.filter(k => b.pr[k][1] === o).sort((x, y) => x - y); lose.set(l.join(), l); } else for (const k of gs) if (b.pr[k][1] !== o) gain.set(k, [k]); } } }
  const small = [...lose.values()].filter(l => ![...lose.values()].some(z => z !== l && z.length < l.length && z.every(k => l.includes(k)))); return {lose: small, gain: [...gain.values()]};
}
const gname = (S, l, P, i) => { const q = l.map(k => S.b.pr[k]), w = seat(q[0][1]); return l.length > 1 ? `${P.p(w)} gardens of ${list(q.map(z => z[3]))} together` : i ? `${P.own(w)} of ${q[0][3]}` : `${P.p(w)} garden of ${q[0][3]}`; };
const names = (S, L, P) => { const own = new Set(L.map(l => S.b.pr[l[0]][1])); if (L.length > 1 && own.size < 2 && L.every(l => l.length < 2)) { const w = P.p(seat([...own][0])), z = [...new Set(L.map(l => S.b.pr[l[0]][3]))].sort((a, b) => b - a); return z.length < 2 ? `one of ${w} gardens of ${z[0]}` : `${w} garden of ${list(z, 'or')}`; } const o = L.slice(0, 2).map((l, i) => gname(S, l, P, i && L[0].length < 2)); const rest = k => k > 1 ? ` or ${k} others` : ' or another', s = L.length > 2 ? o.join(', ') + rest(L.length - 2) : list(o, 'or'); return s.length > 52 && L.length > 1 ? o[0] + rest(L.length - 1) : s; };
const fresh = S => !S.over && !(S.ask && S.ask.k === 'next');
function garden(S, i, nm){
  const P = who(S, nm), q = S.b.pr[i]; if (!q) return {t: '', lines: []}; const [plant, o, tw, size] = q, p = PL[plant], w = seat(o), cells = []; S.b.p.forEach((k, c) => { if (k === i) cells.push(c); }); const m = mapOf(S), free = [...new Set(cells.flatMap(c => E.NEAR[c]))].filter(c => m.open[c] && !S.b.c[c]);
  if (w == null) return {t: `A ${p} patch`, lines: [`One ${p} space on its own. It has no owner and no tower.`, !fresh(S) ? '' : free.length ? `Plant ${p} beside it, and a garden begins there.` : 'Nothing around it is free any more, so it stays a patch.'].filter(Boolean)};
  const great = size >= GREAT, L = [`${n_(size, 'space')}, ${n_(tw, 'tower')}.${great || !fresh(S) ? '' : ` ${GREAT - size === 1 ? 'One more space makes' : `${GREAT - size} more spaces make`} it great: then ${P.n(w)} ${P.v(w, 'place')} 1 more.`}`];
  if (fresh(S)) { const r = reach(S, i); L.push(great ? 'Safe: nobody can take a great garden over.' : r.lose.length ? `Not safe: with one tile ${names(S, r.lose, P)} could swallow it.` : `No garden can swallow it with one tile now.${free.length ? ' It is safe for good once it is great.' : ''}`); if (r.gain.length) L.push(`It could swallow ${names(S, r.gain, P)} with one tile.`); }
  const v = m.vill.filter(z => z.near.some(c => S.b.p[c] === i)).length; if (v) L.push(`It counts ${tw} for ${v === 1 ? 'the village' : `each of the ${v} villages`} beside it.`); return {t: `${P.P(w)} ${great ? 'great ' : ''}${p} garden`, lines: L};
}

// ---------- a village ----------
function village(S, v, nm){
  const P = who(S, nm), V = mapOf(S).vill[v]; if (!V) return {t: '', lines: []}; const c = E.tally(S, v), w = seat(S.b.v[v]), L = E.seatsOf(S), there = L.filter(z => c[z] > 0 || z === w), free = V.near.filter(i => !S.b.c[i]).length, any = L.some(z => c[z] > 0);
  const need = z => Math.max(...L.filter(y => y !== z).map(y => c[y])) + 1 - c[z], out = [any ? `Towers beside it: ${score(P, there, z => c[z])}.` : 'No tower stands beside it yet.'];
  if (fresh(S)) { if (!any && w == null) out.push('Whoever gets the first tower beside it takes it.'); else { const T = P.first(L.filter(z => z !== w)); out.push(`To win it, ${T.map((z, i) => i ? `${P.n(z)} ${need(z)}` : `${P.n(z)} ${P.v(z, 'need')} ${need(z)} more ${need(z) === 1 ? 'tower' : 'towers'} beside it`).join(', ')}.`); out.push(w == null ? 'On a tie it stays empty.' : `On a tie it stays ${P.stay(w)}.`); }
    out.push(free ? `${n_(free, 'space')} beside it ${free === 1 ? 'is' : 'are'} still free.` : 'No space beside it is free: only what grows there already can change it.'); }
  return {t: w == null ? 'A village without an owner' : `${P.P(w)} village`, lines: out};
}

// ---------- any space ----------
function space(S, at, nm){
  const m = mapOf(S), c = m.terrain[at], v = E.villAt(S, at); if (v >= 0) return village(S, v, nm); if (S.b.p[at] >= 0) return garden(S, S.b.p[at], nm); if (c === '~') return {t: 'A lake', lines: ['Nothing can be built on it, and it doesn’t count as planted.']}; if (c === '^') return {t: 'A crag', lines: ['Nothing can be built on it, and it doesn’t count as planted.']};
  const near = E.NEAR[at].some(k => S.b.c[k]), free = E.NEAR[at].filter(k => m.open[k] && !S.b.c[k]), gate = S.x & E.X.GATES && m.gates.includes(at), vs = m.vill.filter(z => z.near.includes(at)).length, L = [];
  if (gate) L.push('Cover it with a tile, and you may place a second one straight away, once a turn.'); L.push(!free.length ? 'A tile needs two free spaces side by side, so nothing fits here any more.' : near ? 'Free to build on. It lies beside something planted.' : free.some(k => E.NEAR[k].some(z => S.b.c[z])) ? 'Free to build on, if the other half touches something planted.' : 'Nothing grows near enough yet to build here.');
  if (vs) L.push(`It lies beside ${vs === 1 ? 'a village' : vs + ' villages'}.`); return {t: gate ? 'A wind gate' : 'Meadow', lines: L};
}

// ---------- what to do now ----------
function now(S, w, nm){
  const P = who(S, nm || (z => z === w ? 'You' : HOUSE[z])), a = S.ask, c = S.cur;
  if (S.over) return S.over.why === 'last' ? `The last tower stands. ${wins(S.over.win, P)}.` : S.over.why === 'sum' ? `The road is at its end. ${wins(S.over.win, P)} with the fewest towers left over.` : `Nobody can place another tile. ${wins(S.over.win, P)} with the fewest towers left.`;
  if (!a || !c) return ''; const me = c === w, N = P.N(c), v = (x, y) => P.v(c, x, y);
  if (!me) switch (a.k) { case 'place': return `${N} ${v('choose')} a tile and a place for it.`; case 'more': return `${N} covered a wind gate and may place a second tile.`; case 'draw': return `${N} ${v('draw')} ${S.need > 1 ? n_(S.need, 'tile') : 'a tile'}. That ends the turn.`; case 'end': return `No tile is left to draw. ${N} ${v('end')} the turn.`; default: return `This map is over. ${N} ${v('begin')} the next one.`; }
  const left = E.left(S, w), low = P.first(E.seatsOf(S).filter(z => z !== w && E.left(S, z) <= 2)).sort((x, y) => E.left(S, x) - E.left(S, y))[0], road = E.rounds(S.x) > 1;
  switch (a.k) {
    case 'place': { const h = (S.hand[w] || []).length, first = left <= 2 ? `${N} ${v('have', 'has')} ${n_(left, 'tower')} left: place ${left === 1 ? 'it' : 'both'} and ${road ? 'this map is over' : `${P.n(w)} ${v('win')}`}.` : h < HAND ? `No tiles are left to draw. ${N} ${v('play')} on with the ${h === 1 ? 'last one' : 'last ' + h}.` : 'Choose a tile and a place for it. One half must touch something planted.';
      return first + (low ? ` Careful: ${P.n(low)} ${P.v(low, 'have', 'has')} only ${E.left(S, low)} left.` : ''); }
    case 'more': return `The gate is covered, so ${P.n(w)} may place a second tile now. ${N} can also leave it.`;
    case 'draw': { const k = S.need, open = S.show && S.show.some(k => k != null), row = k > 1 ? ', one after the other' : ''; return `${!open ? `Draw ${k > 1 ? k + ' tiles' : 'a tile'} from the pile${row}` : S.deck.length ? k > 1 ? `Draw ${k} tiles${row}. Each may be an open one or an unknown one from the pile` : 'Draw a tile: an open one or an unknown one from the pile' : `Draw ${k > 1 ? k : 'one'} of the open tiles${row}`}. ${S.need > 1 ? 'Then the turn ends.' : 'That ends the turn.'}`; }
    case 'end': return 'No tile is left to draw. The turn ends here.';
    case 'next': return `This map is over. ${N} ${v('have', 'has')} the most towers left over so far, so ${P.n(w)} ${v('begin')} the next one.`;
  }
  return '';
}

// ---------- what just happened ----------
function said(f, S, nm){
  const P = who(S, nm), w = f.w, N = w ? P.N(w) : '', v = (a, b) => P.v(w, a, b), plant = i => { const q = S.b && S.b.pr[i]; return q ? PL[q[0]] + ' ' : ''; };
  switch (f.k) {
    case 'place': return `${N} ${v('place')} a ${tileName(f.kind)} tile.`;
    case 'join': return `${f.gone.length === 1 ? 'Two' : f.gone.length + 1} ${PL[f.plant]} gardens become one. It ${P.you(w) ? 'is yours' : 'belongs to ' + P.n(w)}.`;
    case 'grow': return `${P.P(w)} ${plant(f.i)}garden grows from ${f.from} to ${f.to}.`;
    case 'back': return f.v != null ? `${N} ${v('take')} the tower on the village back.` : `${N} ${v('take')} ${n_(f.n, 'tower')} back.`;
    case 'tower': return f.n > 1 ? `${P.P(w)} ${plant(f.i)}garden is great now: ${P.n(w)} ${v('place')} a second tower.` : `A new ${plant(f.i)}garden: ${P.n(w)} ${v('place')} a tower.`;
    case 'take': return f.from ? `${N} ${v('win')} a village from ${P.n(f.from)} and ${v('place')} a tower.` : `A village comes to ${P.n(w)}: ${P.n(w)} ${v('place')} a tower.`;
    case 'gate': return S.ask && S.ask.k === 'more' ? `The wind gate opens: ${P.n(w)} may place a second tile.` : `${N} ${v('cover')} a wind gate.`;
    case 'draw': return f.from < 3 ? `${N} ${v('take')} an open tile.` : `${N} ${v('draw')} a tile from the pile.`;
    case 'pass': return `${N} can’t place a tile and ${v('are', 'is')} passed over.`;
    case 'next': return `The next map: ${E.MAPS[f.map].name}. Everybody ${S.x & E.X.EVEN ? 'starts afresh, and whoever plays last has one tower fewer' : `has ${E.TOWERS[S.n]} towers again`}.`;
    case 'undo': return w ? `${N} ${v('take')} that back.` : 'That was taken back.';
    case 'over': { const last = f.why === 'last' || f.why === 'sum' && S.b && S.b.left.includes(0) ? E.seatsOf(S).find(z => E.left(S, z) <= 0) : null, head = last ? `${P.N(last)} ${P.v(last, 'place')} the last tower` : 'Nobody can place another tile';
      return f.more ? `${head}. This map is over.` : f.why === 'sum' ? `${head}. In all, ${wins(f.win, P).replace(/^You/, 'you')} with the fewest left over.` : f.why === 'last' ? `${head} and ${P.v(f.win[0], 'win')}.` : `${head}. ${wins(f.win, P)} with the fewest towers left.`; }
  }
  return '';
}
return {about, why, garden, village, space, now, said, tileName, HOUSE, PL, who, n_, list};
})();
