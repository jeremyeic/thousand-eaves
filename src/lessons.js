// ===== LESSONS: six short lessons in the valley. The words point, the player makes every move. Needs maps.js, engine.js and deep.js. =====
// LESSONS = [{id, title, line, n, x, map, names, start() -> S, steps: [{say, want, mark, reply, no, by}], broken}]; the learner is always seat A.
// How the page runs them (LESSONS.ok, .answer, .reply, .move) is in notes/words.md.
// Nothing is pinned to spaces of a map, but for the late valley of the lesson "last": every scene is grown on the map tile by tile with the engine's own
// E.places and E.settle, taking the first arrangement that has what the lesson needs. So towers, villages and tiles always add up, and a changed map only moves the scene.
// A lesson that finds no place on the map says so in `broken` and is left out. The late valley is a list of moves; tests/run_words.py find looks for a new one.
const LESSONS = (() => {
/*LATE*/const LATE = {moves: 'p02l1p0161p0220p22y1p21x1p32d0p01y1p21s1p4383p01f0p02p1p23d1p0321p1120p20e1p0111p2330p01j1p20s1p01k0p11p0p1011p43k2p03u0p1251p2001p13b1p50f3p2190p40x0', hand: [1, 2, 4], b: [0, 1, 2]};/*END*/
const {NEAR, GREAT, KINDS, N, W} = E, MAP = 'a', NM = {A: 'You', B: 'Wren'}, nm = w => NM[w], {PL, n_, tileName} = DEEP, [MM, GG, II, MG, MI, GI] = [0, 1, 2, 3, 4, 5], [M, G, I] = [1, 2, 3];
const must = (v, what) => { if (v == null || v === false || Array.isArray(v) && !v.length) throw new Error('no place on this map for ' + what); return v; }, uniq = a => [...new Set(a)];
const far = (a, b) => Math.abs(a % W - b % W) + Math.abs((a / W | 0) - (b / W | 0)), gap = (A, B) => { let d = 99; for (const a of A) for (const b of B) d = Math.min(d, far(a, b)); return d; };
const patch = (S, p) => E.MAPS[S.map].starts.find(z => z[1] === p)[0], open = (S, i) => E.MAPS[S.map].open[i] && !S.b.c[i], round = (S, cells) => uniq(cells.flatMap(c => NEAR[c])).filter(i => open(S, i)), at = (S, i) => E.garden(S, i);
const vill = S => E.MAPS[S.map].vill, owner = (S, v) => S.b.v[v] < 0 ? null : E.SEATS[S.b.v[v]], put = (S, T, w = 'A') => E.left(S, w) - E.left(T, w), halves = (codes, p) => uniq(codes.flatMap(c => { const t = E.dec(c); return [...(t.ca === p ? [t.a] : []), ...(t.cb === p ? [t.b] : [])]; }));
const plus = (S, T) => { const k = T.fx.filter(f => f.k === 'take' && f.w === 'A').length; return k ? ` ${k === 1 ? 'The village' : k + ' villages'} beside it ${k === 1 ? 'comes' : 'come'} to you as well, with another tower${k > 1 ? ' each' : ''}.` : ''; };       // a village won along the way
const joined = (T, p, w = 'A') => T.fx.some(f => f.k === 'join' && f.w === w && f.plant === p), kindOf = c => +c[1], mid = i => far(i, 6 * W + 5);

// ---------- growing a scene ----------
function bare(x = 0){ const S = E.newGame({gid: 'lesson', n: 2, map: MAP, x}); S.on = S.cur = S.first = 'A'; S.ask = {k: 'place', w: 'A'}; S.fx = []; S.pool = Array(6).fill(E.EACH); return S; }
// The land with one more tile on it, or null when that would end the game
function with1(S, w, code){ const t = E.dec(code), T = Object.assign({}, S, {b: E.copyB(S.b), fx: [], pool: S.pool.slice(), v: S.v + 2}); T.pool[t.kind]--; return E.settle(S.map, T.b, E.idx(w), t.kind, t.a, t.b, T.fx) >= 0 || T.pool[t.kind] < 0 ? null : T; }
// Tiles laid one after another: [seat, kind, good(T, t, S), rank(T, t)]. Tries the best few for each, and goes back when a later one finds no place.
function grow(S, ops, ok, wide = 10, i = 0){ if (i === ops.length) return !ok || ok(S) ? S : null; const [w, kind, good, rank] = ops[i], L = [];
  for (const c of E.places(S.map, S.b, [kind])) { const T = with1(S, w, c), t = E.dec(c); if (T && good(T, t, S)) L.push([rank ? rank(T, t) : mid(t.a), T]); } L.sort((a, b) => a[0] - b[0]);
  for (const [, T] of L.slice(0, wide)) { const Z = grow(T, ops, ok, wide, i + 1); if (Z) return Z; } return null; }
// Hands, the next tiles to be drawn (in that order), the open ones; the rest is shuffled the same way every time
function deal(S, A, B, next, show){ S.pool = S.pool.slice(); const take = k => { must(S.pool[k]-- > 0, 'the tiles'); return k; }; S.hand = {A: A.map(take).sort(), B: B.map(take).sort()}; S.show = show ? show.map(take) : null; const top = next.map(take), rest = S.pool.flatMap((n, k) => Array(n).fill(k)); let r = 7;
  for (let i = rest.length - 1; i > 0; i--) { r = (r * 1103515245 + 12345) & 0x7fffffff; const j = (r >>> 8) % (i + 1); [rest[i], rest[j]] = [rest[j], rest[i]]; } S.deck = [...rest, ...top.reverse()]; delete S.pool; S.fx = []; S.by = null; return S; }

// ---------- turning a plan into steps ----------
// A plan's step: test(S, T, code) says whether a move is wanted; rank picks the nicest of them for the marks and for walking through; mark(S, codes, best) or a list of spaces.
// The walk goes on with the nicest move each time. A step of the other player that must not depend on what the learner did picks its own place when it comes to it.
const DRAW = {want: 'd3', mark: []}, say = (a, ...x) => typeof a === 'function' ? a(...x) : a || '';
const wanted = (S, t) => E.legal(S).filter(c => (!t.kinds || c[0] !== 'p' || t.kinds.includes(kindOf(c))) && t.test(S, E.apply(S, c), c)), best = (S, t, L) => t.rank ? L.map(c => [t.rank(S, E.apply(S, c), c), c]).sort((a, b) => a[0] - b[0])[0][1] : L[0];
// The words and the marks of a step for the valley as it is now. Of the marked open spaces only those stay that lead to what is wanted, the nicest first
function aim(step, S, L, c){ const t = step.plan; step.say = say(t.say, S); if (t.want === null) { step.mark = say(t.mark, S) || []; return step; } if (t.by || typeof t.want === 'string') { step.mark = []; return step; }
  L = L || wanted(S, t); if (!L.length) return step; c = c || best(S, t, L); const m = t.mark ? say(t.mark, S, L, c) : []; if (c[0] !== 'p') { step.mark = m; return step; } const d = E.dec(c), cells = new Set(L.flatMap(z => { const q = E.dec(z); return z[0] === 'p' ? [q.a, q.b] : []; }));
  step.mark = [...m.filter(k => !open(S, k)), ...m.filter(k => open(S, k) && cells.has(k)).sort((x, y) => (y === d.a || y === d.b) - (x === d.a || x === d.b))]; return step; }
function build(o){
  const S0 = o.scene(), steps = []; let S = S0; for (const t of o.plan(S0)) { if (t.by === 'B' && S.cur !== 'B' || !t.by && t.want !== null && S.cur !== 'A') throw new Error('out of turn at “' + say(t.say, S) + '”');
    if (t.want === null) { steps.push(aim({plan: t, want: null, reply: ''}, S)); continue; }
    if (typeof t.want === 'string') { steps.push({say: say(t.say, S), want: t.want, mark: [], reply: t.reply || '', by: t.by}); S = E.apply(S, t.want); continue; }
    const L = must(wanted(S, t), 'the step “' + say(t.say, S) + '”'), c = best(S, t, L), step = {plan: t, want: (Z, code) => (!t.kinds || code[0] !== 'p' || t.kinds.includes(kindOf(code))) && !!t.test(Z, E.apply(Z, code), code), reply: t.reply, no: t.no, by: t.by};
    if (t.hint) step.hint = {after: t.hint, tries: 0, mark: [E.dec(c).a, E.dec(c).b]};
    aim(step, S, L, c); if (t.by) step.move = Z => { const l = wanted(Z, t); return l.length ? best(Z, t, l) : E.legal(Z)[0]; }; steps.push(step); S = E.apply(S, c); }
  for (const z of steps) z.first = [z.say, z.mark]; return {S0, steps, end: S};
}
const L = []; function lesson(o){ let made = null; const make = () => { if (!made) try { made = build(o); } catch (e) { made = {broken: e.message, steps: []}; } return made; };
  L.push({id: o.id, title: o.title, line: o.line, n: 2, x: o.x || 0, map: MAP, names: NM, start: () => { const m = make(); if (m.broken) throw new Error(m.broken); for (const t of m.steps) { [t.say, t.mark] = t.first; if (t.hint) t.hint.tries = 0; } return JSON.parse(JSON.stringify(m.S0)); }, get steps(){ return make().steps; }, get made(){ return made && made.steps; }, get broken(){ return make().broken || ''; }}); }
// The other player builds something of their own a good way off, and leaves alone what the lesson still needs
const aside = (keep, more) => ({by: 'B', say: 'Wren’s turn.', test: (S, T) => put(S, T, 'A') === 0 && put(S, T, 'B') >= 0 && T.b.v.join() === S.b.v.join() && !T.fx.some(f => f.k === 'join') && (!more || more(S, T)), rank: (S, T, c) => { const t = E.dec(c); return -Math.min(5, gap([t.a, t.b], keep(S))) * 10 - put(S, T, 'B') * 6 + mid(t.a); }}), wren = {by: 'B', say: 'Wren draws.', want: 'd3'};

// ---------- 1: a tile, a garden, turning ----------
lesson({id: 'first', title: 'Your first gardens', line: 'Place a tile, turn it, raise a tower',
  scene: () => { const S = bare(); return deal(S, [MM, GG, GI], [GG, MG, MI], [MG, II, MI, GG, II]); },
  plan: S0 => { const m = patch(S0, M), i = patch(S0, I), g = patch(S0, G), U = uniq([m, ...NEAR[m], ...NEAR[m].flatMap(k => NEAR[k]), i, ...NEAR[i], ...NEAR[i].flatMap(k => NEAR[k])]), calm = c => { const t = E.dec(c); return ![t.a, t.b].some(k => U.includes(k) || NEAR[k].some(z => U.includes(z))); };
    const twin = (S, T) => T.fx.filter(f => f.k === 'tower' && f.w === 'A' && f.n === 1).length > 1, spots = Z => E.places(Z.map, Z.b, [MG]).filter(c => { const T = with1(Object.assign({pool: Array(6).fill(9)}, Z), 'A', c); return T && calm(c) && twin(Z, T); });
    return [
    {want: null, say: `The valley is empty but for three patches: one maple, one grain, one iris. You and Wren have ${E.TOWERS[2]} towers each. Whoever places their last tower first wins.`, mark: [m, g, i]},
    {say: 'Pick up your tile with maple on both halves. Lay it beside the maple patch, then press Build.', kinds: [MM], test: (S, T) => { const q = at(T, m); return q.w === 'A'; }, rank: (S, T, c) => mid(E.dec(c).a) + mid(E.dec(c).b) + put(S, T) * 50, mark: S => round(S, [m]),
      reply: (S, c, T) => `${at(T, m).size} maple spaces side by side: that is a garden, and it is yours. Your tower stands on it.${plus(S, T)} You have ${E.left(T, 'A')} left.`,
      no: (S, c, T) => kindOf(c) === MM ? 'That would make a garden too, but it leaves the patch alone. Lay it right beside the maple patch.' : 'You could do that in a game. Here, take the tile with maple on both halves.'},
    {...DRAW, say: `A turn ends with a draw, so that you hold ${E.HAND} tiles again. Draw one.`},
    {by: 'B', say: 'Wren’s turn.', kinds: [GG], test: (S, T, c) => at(T, g).w === 'B' && calm(c) && put(S, T, 'B') === 1, rank: (S, T, c) => -gap([E.dec(c).a, E.dec(c).b], U)}, wren,
    {say: 'Now your grain and iris tile. Turn it until the iris half touches the iris patch.', kinds: [GI], test: (S, T) => at(T, i).w === 'A', rank: (S, T, c) => { const t = E.dec(c); return -gap([t.a], [g]) + mid(t.b) / 9 + put(S, T) * 50; }, mark: S => round(S, [i]),
      reply: (S, c, T) => `A second garden is yours. ${T.fx.some(f => f.k === 'grow' && f.w === 'B') ? 'The grain half made Wren’s garden bigger: grain joins grain, whoever owns it.' : 'The grain half stands alone: one space is only a patch, and nobody owns it.'}${plus(S, T)}`,
      no: (S, c, T) => kindOf(c) !== GI ? 'This step is for the tile with one grain and one iris half.' : S.b.c[E.dec(c).a] || !NEAR[E.dec(c).b].includes(i) && NEAR[E.dec(c).a].includes(i) ? 'The grain half touches the iris patch. Different plants don’t join, so turn the tile round.' : 'The iris half must touch the iris patch with a side. Then the two make a garden.'},
    {...DRAW, say: 'Draw a tile.'},
    {by: 'B', say: 'Wren’s turn.', kinds: [MG], test: (S, T, c) => { const t = E.dec(c); return calm(c) && at(T, t.a).size === 1 && at(T, t.b).size === 1 && spots(T).length > 0 && T.b.v.join() === S.b.v.join(); }, rank: (S, T, c) => mid(E.dec(c).a) - spots(T).length}, wren,
    {say: 'Wren left two patches side by side, maple and grain. Lay your maple and grain tile along them the same way round.', kinds: [MG], test: twin, mark: (S, l, c) => [E.dec(c).a, E.dec(c).b], rank: (S, T, c) => calm(c) ? mid(E.dec(c).a) : 99,
      reply: (S, c, T) => `Two gardens with one tile, and a tower on each.${plus(S, T)} You have ${E.left(T, 'A')} left.`,
      no: (S, c, T) => kindOf(c) !== MG ? 'This step is for your maple and grain tile.' : put(S, T) > 0 ? 'That starts one garden. Lay it so that maple touches maple and grain touches grain, and you get two.' : 'No new garden there. Maple has to touch the lone maple, and grain the lone grain.'},
    {want: null, say: 'That is all a turn is: place one tile, see what it does, draw one. A tile may lie anywhere as long as one half touches something planted.'}]; }});

// ---------- 2: growing, great gardens ----------
lesson({id: 'great', title: 'Great gardens', line: 'Five spaces, two towers, and safe for good',
  scene: () => { const quiet = T => T.b.v.every(o => o < 0), S = bare(), m = patch(S, M), g = patch(S, G), i = patch(S, I); return deal(must(grow(S, [
    ['A', MM, T => quiet(T) && at(T, m).w === 'A'], ['B', GG, T => quiet(T) && at(T, g).w === 'B', (T, t) => -gap([t.a, t.b], [m, i])], ['A', II, T => quiet(T) && at(T, i).w === 'A', (T, t) => -gap([t.a, t.b], [m])],
    ['B', MG, (T, t) => quiet(T) && at(T, g).size === 4 && at(T, t.a).size === 1]], Z => gap(at(Z, m).cells, at(Z, i).cells) > 1 && gap(at(Z, g).cells, at(Z, i).cells) > 1, 6), 'four gardens'), [MM, GI, GI], [GG, MG, MM], [MI, II, GI, MG]); },
  plan: S0 => { const m = patch(S0, M), g = patch(S0, G), i = patch(S0, I), keep = S => [...at(S, m).cells, ...at(S, i).cells], big = (S, T) => at(T, i).w === 'A' && at(T, i).size >= GREAT, grain = (S, T) => at(T, g).size === at(S, g).size;
    return [
    {want: null, say: S => `The wall round a garden shows whose it is: green for you, purple for Wren. Your maple garden has ${at(S, m).size} spaces, and one tower.`, mark: S => at(S, m).cells},
    {say: S => `At ${GREAT} spaces a garden is great and gets a second tower. Lay your maple tile against your maple garden.`, kinds: [MM], test: (S, T) => at(T, m).w === 'A' && at(T, m).size >= GREAT, mark: S => round(S, at(S, m).cells), rank: (S, T, c) => mid(E.dec(c).a),
      reply: (S, c, T) => `${at(T, m).size} spaces: a great garden. The second tower stands on the first, and there is never a third. Nobody can take it from you now.${plus(S, T)}`,
      no: (S, c) => kindOf(c) === MM ? 'That starts another garden. Good for a tower, but here let your first one grow: touch it with the tile.' : 'That would do something else. Take the tile with maple on both halves.'},
    {...DRAW, say: 'Draw a tile.'}, aside(keep, (S, T) => at(T, g).size === 4), wren,
    {say: S => `Wren’s grain garden has ${at(S, g).size} spaces. A garden keeps its owner, whoever makes it bigger. Make your iris garden grow, and keep the grain half away from Wren’s.`, kinds: [GI], test: (S, T) => at(T, i).w === 'A' && at(T, i).size > at(S, i).size && grain(S, T), mark: S => round(S, at(S, i).cells), rank: (S, T, c) => { const t = E.dec(c); return mid(t.b) - gap([t.a], at(S, g).cells) * 2; },
      reply: (S, c, T) => `Your iris garden has ${at(T, i).size} spaces.${put(S, T) ? '' : ' No tower this time.'} One more space makes it great.${plus(S, T)}`,
      no: (S, c, T) => kindOf(c) !== GI ? 'That would do something else. Take the grain and iris tile.' : !grain(S, T) ? `The grain half would make Wren’s garden great, and Wren would place a tower. Turn it away from there.` : 'The iris half must touch your iris garden with a side.'},
    {...DRAW, say: 'Draw a tile.'}, aside(keep), wren,
    {say: 'Make your iris garden great.', test: big, mark: S => round(S, at(S, i).cells), rank: (S, T, c) => mid(E.dec(c).a), reply: (S, c, T) => `Great, with ${at(T, i).size} spaces and two towers.${plus(S, T)} You have ${E.left(T, 'A')} left.`, no: S => `It has ${at(S, i).size} spaces and needs ${GREAT}. Any tile with iris will do, if the iris half touches the garden.`},
    {want: null, say: 'A great garden never gets a third tower, however big it grows. So once one is great, begin the next.'}]; }});

// ---------- 3: villages ----------
lesson({id: 'village', title: 'Villages', line: 'Win one, keep it, win one over',
  scene: () => { const S = bare(), V = vill(S); let Z = null, w = -1, free = -1; const near = (T, v) => V[v].near, mine = (T, v, o) => near(T, v).map(k => at(T, k)).find(q => q && q.w === o), order = V.map((z, v) => v).sort((a, b) => gap(V[a].cells, E.MAPS[MAP].starts.map(z => z[0])) - gap(V[b].cells, E.MAPS[MAP].starts.map(z => z[0])));
    const only = (T, v, o) => T.b.v.every((k, z) => k === (z === v ? E.idx(o) : -1));
    for (const v of order.slice(0, 6)) { for (const [p, q, half] of [[II, MM, MG], [GG, MM, MI], [II, GG, GI], [MM, GG, GI], [GG, II, MI], [MM, II, GI]]) { const P = KINDS[q][0];
        Z = grow(S, [['B', p, T => only(T, v, 'B') && E.tally(T, v).B === 1], ['A', q, T => only(T, v, 'B') && E.tally(T, v).A === 1, (T, t) => gap([t.a, t.b], V[v].cells)], ['B', (KINDS.findIndex(([x, y]) => x !== y && !(x === P || y === P))), T => only(T, v, 'B') && E.tally(T, v).A === 1 && E.tally(T, v).B === 1, (T, t) => -gap([t.a, t.b], V[v].cells)],
          ['A', half, (T, t) => { const z = mine(T, v, 'A'); return only(T, v, 'B') && z && z.plant === P && z.size === 3 && E.tally(T, v).A === 1 && E.tally(T, v).B === 1; }]], T => { const z = mine(T, v, 'A'); return z && E.places(MAP, T.b, [q]).some(c => { const Y = with1(T, 'A', c); return Y && owner(Y, v) === 'A' && at(Y, z.at).size >= GREAT; }) && order.some(u => u !== v && gap(V[u].cells, V[v].cells) > 3 && spots(T, u).length > 3); }, 5);
        if (Z) { w = v; Z.lesson = [v, q]; break; } } if (Z) break; } must(Z, 'two players beside one village'); const [v, q] = Z.lesson; delete Z.lesson; free = order.find(u => u !== v && gap(V[u].cells, V[v].cells) > 3 && spots(Z, u).length > 3);
    const o = [MM, GG, II].filter(k => k !== q), S1 = deal(Z, [q, ...o], [MM, GG, II], [MG, MI, GI, MI]); S1.aim = [v, free, q]; return S1; },
  plan: S0 => { const [v, u, q] = S0.aim, V = vill(S0), P = KINDS[q][0], own = S => V[v].near.map(k => at(S, k)).find(z => z && z.w === 'A' && z.plant === P); delete S0.aim;
    return [
    {want: null, say: 'A village belongs to whoever has the most towers in the gardens beside it. It holds one tower of its owner. This one has no owner yet.', mark: V[u].cells},
    {say: 'Start a garden that touches this village. A tile with the same plant on both halves is a garden all by itself.', test: (S, T) => owner(T, u) === 'A' && (own(T) || {}).size === 3 && T.hand.A.includes(q), mark: S => V[u].near.filter(k => open(S, k)), rank: (S, T, c) => mid(E.dec(c).a),
      reply: (S, c, T) => `${put(S, T) === 2 ? 'Two towers' : n_(put(S, T), 'tower')} with one tile: one for the garden, one for the village.`,
      no: (S, c, T) => owner(T, u) === 'A' ? `That works, but keep your two ${PL[P]} halves: you need them in a moment. Take another tile.` : 'That doesn’t reach the village. A garden has to share a side with it.'},
    {...DRAW, say: 'Draw a tile.'},
    {by: 'B', say: 'Wren’s turn.', test: (S, T) => E.tally(T, u).A === 1 && E.tally(T, u).B === 1 && owner(T, u) === 'A' && owner(T, v) === 'B' && (own(T) || {}).size === 3 && E.tally(T, v).B === 1 && T.b.left[0] === S.b.left[0], rank: (S, T, c) => -gap([E.dec(c).a, E.dec(c).b], V[v].cells)}, wren,
    {want: null, say: 'Now Wren has a tower beside it too. One against one is a tie, and on a tie nothing changes. The village stays yours.', mark: V[u].cells},
    {say: S => `This village is Wren’s, and it is one against one here as well. A great garden counts 2, so make your ${PL[P]} garden great.`, test: (S, T) => owner(T, v) === 'A', mark: S => [...V[v].cells, ...round(S, own(S).cells)], rank: (S, T, c) => mid(E.dec(c).a),
      reply: (S, c, T) => `Two against one: the village is yours. Wren takes a tower back and has ${E.left(T, 'B')} left, and you are down to ${E.left(T, 'A')}.`,
      no: (S, c, T) => `That leaves it at ${E.tally(T, v).A} against ${E.tally(T, v).B}. Your ${PL[P]} garden needs ${GREAT} spaces: lay the tile with ${PL[P]} on both halves against it.`},
    {want: null, say: 'Only gardens beside a village count, not the tower on the village itself. Touch a village at any time to see how it stands.', mark: V[v].cells}]; }});
// Places where a double tile starts a garden for A beside an empty village
function spots(S, u){ const near = vill(S)[u].near; return near.some(k => S.b.c[k]) ? [] : uniq([MM, GG, II].flatMap(k => E.places(S.map, S.b, [k]).filter(c => { const t = E.dec(c); return near.includes(t.a) || near.includes(t.b); }).filter(c => { const T = with1(S, 'A', c); return T && owner(T, u) === 'A'; }))); }

// ---------- 4: joining ----------
lesson({id: 'join', title: 'Joining gardens', line: 'Swallow a smaller one, and when you may not',
  scene: () => { const S = bare(), m = patch(S, M), quiet = T => T.b.v.every(o => o < 0), both = (T, p, w, n) => uniq(T.b.p.filter((i, c) => i >= 0 && T.b.c[c] === p)).map(i => at(T, T.b.pr[i][4])).filter(q => q.w === w && q.size === n);
    const Z = grow(S, [['A', MM, T => quiet(T) && at(T, m).w === 'A'], ['B', MM, T => quiet(T) && both(T, M, 'B', 2).length === 1 && bridges(T, M).length > 0], ['A', GG, T => quiet(T) && both(T, G, 'A', 2).length === 1, (T, t) => -gap([t.a, t.b], [m])],
      ['B', GG, T => quiet(T) && both(T, G, 'B', 2).length === 1 && bridges(T, G).length > 0]], T => gap(both(T, M, 'B', 2)[0].cells, both(T, G, 'A', 2)[0].cells) > 1 && plays(T, G, GI).length > 0 && plays(T, M, MI).length > 0, 8);
    return deal(must(Z, 'two pairs of gardens'), [MI, GI, GI], [II, MI, II], [MG, II, GI, MI, II]); },
  plan: S0 => { const A = p => S0.b.pr.find(q => q && q[0] === p && q[1] === 0)[4], B = p => S0.b.pr.find(q => q && q[0] === p && q[1] === 1)[4], a1 = A(M), b1 = B(M), a2 = A(G), b2 = B(G), still = S => at(S, a2).w === 'A' && at(S, b2).w === 'B' && at(S, a2).i !== at(S, b2).i, all = S => uniq([a1, b1, a2, b2].flatMap(k => at(S, k).cells));
    return [
    {want: null, say: S => `Two maple gardens: yours has ${at(S, a1).size} spaces, Wren’s has ${at(S, b1).size}. They almost touch.`, mark: S => bridges(S, M)},
    {say: 'Put maple between them, and the two become one garden.', kinds: [MI], test: (S, T) => joined(T, M), mark: S => bridges(S, M), rank: (S, T, c) => -gap([E.dec(c).b], [a2, b2]),
      reply: (S, c, T) => `Whoever brought the most spaces owns it all: ${at(S, a1).size} against ${at(S, b1).size}, so it is yours. It is great, with two towers, and Wren takes 1 back.${plus(S, T)}`,
      no: () => 'That leaves a gap. The maple half has to touch both maple gardens with a side.'},
    {...DRAW, say: 'Draw a tile.'}, aside(all, still), wren,
    {want: null, say: S => `The two grain gardens have ${at(S, a2).size} spaces each. Joined, nobody would have brought more, so that is not allowed. First make yours bigger.`, mark: S => bridges(S, G)},
    {say: 'Let your grain garden grow by one, and leave the gap open.', kinds: [GI, MG], test: (S, T) => still(T) && at(T, a2).size > at(T, b2).size && plays(T, G, GI).length > 0, mark: S => { const x = bridges(S, G); return round(S, at(S, a2).cells).filter(k => !x.includes(k)); }, rank: (S, T, c) => -plays(T, G, GI).length,
      reply: (S, c, T) => `${at(T, a2).size} against ${at(T, b2).size}. Now you may join them, if Wren doesn’t spoil it.`,
      no: (S, c, T) => at(T, b2).size > at(S, b2).size ? 'That makes Wren’s garden bigger, not yours.' : at(T, a2).size > at(S, a2).size ? 'That would block the gap between the gardens. Leave it open: you need it next turn.' : 'Your grain garden doesn’t grow there. A grain half has to touch it.'},
    {...DRAW, say: 'Draw a tile.'}, aside(all, (S, T) => still(T) && at(T, b2).size === at(S, b2).size && plays(T, G, GI).length > 0), wren,
    {say: 'Now join the two grain gardens.', test: (S, T) => joined(T, G), mark: S => bridges(S, G), rank: (S, T, c) => mid(E.dec(c).a), reply: (S, c, T) => `All ${at(T, a2).size} spaces are yours.${plus(S, T)} You have ${E.left(T, 'A')} towers left, and Wren has ${E.left(T, 'B')}.`, no: () => 'The two gardens don’t meet there. A grain half has to touch both.'},
    {want: null, say: 'A great garden always swallows the others, whatever their size, so it is safe. Two great gardens can never be joined, not even two of your own.', mark: S => [...at(S, a1).cells, ...at(S, a2).cells]}]; }});
// Spaces that touch gardens of both players, and the ways to join there with this tile
function bridges(S, p){ const o = []; for (let i = 0; i < N; i++) if (open(S, i)) { const w = uniq(NEAR[i].filter(k => S.b.c[k] === p).map(k => S.b.pr[S.b.p[k]][1]).filter(k => k >= 0)); if (w.length > 1) o.push(i); } return o; }
function plays(S, p, kind){ const b = bridges(S, p), Z = {map: S.map, b: E.copyB(S.b)}; const L = []; for (const i of b) for (let d = 0; d < 4; d++) { const j = E.step(i, d), [x] = KINDS[kind], f = x === p ? E.enc(kind, i, d) : j < 0 ? null : E.enc(kind, j, (d + 2) % 4); if (j >= 0 && f && open(S, j)) L.push(E.dec(f)); } return L.filter(t => { const y = E.why(Z, kind, t.a, t.dir); return !y || y === 'tie'; }); }

// ---------- 5: the end ----------
lesson({id: 'last', title: 'The last tower', line: 'How it ends, and a small puzzle',
  scene: () => { let S = bare(), w = LATE.moves.length % 2 ? 'B' : 'A'; for (const c of must(LATE.moves.match(/.{5}/g), 'a late valley')) { if (E.why(S, +c[1], parseInt(c.slice(2, 4), 36), +c[4])) throw new Error('the late valley doesn’t fit the map any more: run tests/run_words.py find'); S = must(with1(S, w, c), 'a late valley'); w = w === 'A' ? 'B' : 'A'; } return deal(S, LATE.hand, LATE.b, []); },
  plan: S0 => [
    {want: null, say: S => `Late in a game: you have ${n_(E.left(S, 'A'), 'tower')} left, Wren has ${E.left(S, 'B')}. The game is over the moment anybody places their last one, even on somebody else’s turn.`},
    {want: null, say: 'There is one other end. When nobody can place a tile any more, whoever has the fewest towers left wins.'},
    {say: S => `A puzzle: place ${['', 'your last tower', 'both towers'][E.left(S, 'A')] || `all ${E.left(S, 'A')} towers`} with one tile. Gardens, great gardens and villages all count. Try your tiles and read what each place would do.`, test: (S, T) => !!T.over && T.over.win.includes('A'), mark: () => [], hint: 4,
      reply: (S, c, T) => { const v = T.fx.filter(f => f.k === 'take' && f.w === 'A').length, g = T.fx.filter(f => f.k === 'tower' && f.w === 'A').length; return `${n_(put(S, T), 'tower')} with one tile: ${[g ? `${g} on ${g > 1 ? 'gardens' : 'a garden'}` : '', v ? `${v} on ${v > 1 ? 'villages' : 'a village'}` : ''].filter(Boolean).join(', ')}. None are left, so you win.`; },
      no: (S, c, T) => { const k = put(S, T), l = E.left(T, 'A'); return k > 0 ? `That places ${k === 1 ? 'only 1' : k}, and leaves you ${l}. Look for a place where one tile does more at once.` : k < 0 ? 'That would even give you towers back. Look near villages.' : 'No tower for you there. Look near villages that are empty, or close to a tie.'; }}]});

// ---------- 6: the options ----------
lesson({id: 'more', title: 'Open tiles and wind gates', line: 'Two options you can switch on', x: 3,
  scene: () => { const S = bare(3), gates = E.MAPS[MAP].gates, m = patch(S, M), quiet = T => T.b.v.every(o => o < 0) && gates.every(k => !T.b.c[k]), near = gates.slice().sort((x, y) => mid(x) - mid(y))[0]; const cover = T => [MM, II].some(k => E.places(MAP, T.b, [k]).some(c => { const t = E.dec(c); return t.a === near || t.b === near; }));
    return deal(must(grow(S, [['A', MM, T => quiet(T) && at(T, m).w === 'A', (T, t) => gap([t.a, t.b], [near])], ['B', GG, T => quiet(T) && at(T, patch(S, G)).w === 'B', (T, t) => gap([t.a, t.b], [near])]], cover, 20), 'a gate within reach'), [II, MM, GI], [GG, MG, MI], [MG, GI, MI, MG], [II, MG, GG]); },
  plan: S0 => { const gates = E.MAPS[MAP].gates, near = gates.slice().sort((x, y) => mid(x) - mid(y))[0];
    return [
    {want: null, say: S => `Two options are on here. ${gates.length} spaces hold wind gates, and ${S.show.length} tiles lie face up for everybody.`, mark: gates.slice()},
    {say: 'Cover the wind gate with a tile.', test: (S, T) => T.ask.k === 'more', mark: [near], rank: (S, T) => -put(S, T), reply: 'The gate opens: you may place a second tile straight away, once a turn.', no: () => 'That tile doesn’t cover a gate. One half has to lie on it.'},
    {say: 'Place your second tile, wherever you like.', test: (S, T, c) => c[0] === 'p' && !T.over, mark: [], rank: (S, T) => -put(S, T), reply: (S, c, T) => put(S, T) > 0 ? `The second tile brought ${n_(put(S, T), 'tower')} more.` : 'No tower from that one, but it may help you later.', no: () => 'In a game you may leave it at one. Here, place the second.'},
    {say: 'You used two tiles, so you draw two. Take the open tile with iris on both halves.', test: (S, T, c) => c[0] === 'd' && c !== 'd3' && S.show[+c[1]] === II, reply: 'Everybody saw what you took, and the next tile from the pile lies in its place.', no: (S, c) => c === 'd3' ? 'That one is from the pile, and nobody knows what it is. Take the open one with two iris halves.' : 'That is another tile. Take the one with iris on both halves.'},
    {say: 'Now the second: an open one again, or an unknown one from the pile.', test: (S, T, c) => c[0] === 'd', rank: (S, T, c) => -c[1]},
    {want: null, say: 'There is a third option, the long road: two to four maps in a row. Towers left over add up, and the lowest total wins.'}]; }});

// ---------- what the page asks ----------
const ok = (t, S, c) => { try { return !!t && t.want != null && E.isLegal(S, c) && (typeof t.want === 'function' ? !!t.want(S, c) : Array.isArray(t.want) ? t.want.includes(c) : t.want === c); } catch (e) { return false; } };
function answer(t, S, c){ if (c[0] === 'p' && !E.isLegal(S, c)) { const d = E.dec(c), y = E.why(S, d.kind, d.a, d.dir); return y ? DEEP.why(y, S, c, nm) : 'That isn’t possible now.'; } if (!E.isLegal(S, c)) return 'That isn’t possible now.'; const T = E.apply(S, c), h = t.hint; let x = say(t.no, S, c, T) || 'You could do that in a game. ' + t.say; if (h && ++h.tries >= h.after) { t.mark = h.mark; x += h.tries === h.after ? ' A hint: look at the marked spaces.' : ''; } return x; }
// Called after every move of a lesson, so this is also where the next steps' words and marks are fitted to what the learner really built
function reply(t, S, c, T){ if (!t) return ''; T = T || E.apply(S, c); const l = L.find(z => z.made && z.made.includes(t)); if (l && !T.over) for (let i = l.made.indexOf(t) + 1; i < l.made.length; i++) { const z = l.made[i]; if (z.plan && T.cur === (z.by || 'A')) aim(z, T); if (z.want !== null) break; } return t.reply ? say(t.reply, S, c, T) : ''; }
const move = (t, S) => t.move ? t.move(S) : typeof t.want === 'string' ? t.want : Array.isArray(t.want) ? t.want[0] : E.legal(S).find(c => ok(t, S, c));
return Object.assign(L, {ok, answer, reply, move, names: NM});
})();
