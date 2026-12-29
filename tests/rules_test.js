// Every rule in DESIGN.md, one scene each. scene(drawing, {seat: [[x, y] of its gardens]}, options); lay(state, plant, x, y, plant, x, y)
let S, T, U;
// ---- placing
S = scene(['', '.gmi', '', '.....', '...W']);
eq('a tile may touch any plant with a side', [no(S, 'g', 2, 2, 'g', 2, 3), no(S, 'm', 0, 1, 'm', 0, 2)], ['', '']);
eq('corners are not enough', no(S, 'g', 4, 2, 'i', 4, 3), 'alone');
eq('a village is no neighbour', no(S, 'g', 2, 4, 'g', 1, 4), 'alone');
eq('not on a planted space', no(S, 'g', 1, 1, 'g', 1, 2), 'built');
eq('not on a village', no(S, 'g', 3, 4, 'g', 3, 3), 'off');
eq('not over the edge', E.why(S, 0, 11, 0), 'off');
S = scene(['m~']); eq('not on a lake', no(S, 'g', 1, 0, 'g', 1, 1), 'off');
// ---- new gardens
S = scene(['ig.', 'gm.'], {}, {on: 'B'}); T = lay(S, 'g', 2, 0, 'm', 2, 1); eq('one tile starts two gardens', [owns(T, 2, 0), owns(T, 2, 1), T.b.left], [['B', 1, 2], ['B', 1, 2], [24, 22]]);
S = scene(['...', 'g.i']); T = lay(S, 'g', 1, 1, 'g', 1, 0); eq('a garden of three from a patch and a double tile', [owns(T, 0, 1), T.b.left[0]], [['A', 1, 3], 23]);
S = scene(['m']); T = lay(S, 'g', 1, 0, 'i', 2, 0); eq('two patches make no garden', [owns(T, 1, 0), owns(T, 2, 0), T.b.left], [[null, 0, 1], [null, 0, 1], [24, 24]]);
S = scene(['g.g', '...']); T = lay(S, 'g', 1, 0, 'm', 1, 1); eq('several patches become one garden', [owns(T, 0, 0), T.b.left[0]], [['A', 1, 3], 23]);
S = scene(['.g..', 'g...', '.g..']); T = lay(S, 'g', 1, 1, 'g', 2, 1); eq('three patches and a double tile: great at once, two towers', [owns(T, 1, 1), T.b.left[0]], [['A', 2, 5], 22]);
// ---- growing
S = scene(['..mm', 'gg..'], {A: [[0, 1]], B: [[2, 0]]}); T = lay(S, 'g', 2, 1, 'm', 3, 1); eq('one tile makes two gardens bigger, owners stay', [owns(T, 0, 1), owns(T, 2, 0), T.b.left], [['A', 1, 3], ['B', 1, 3], [23, 23]]);
S = scene(['..mm', 'gg..'], {A: [[0, 1]], B: [[2, 0]]}); T = lay(S, 'g', 3, 1, 'm', 2, 1); eq('turned the other way it does something else', [owns(T, 3, 1), owns(T, 2, 1)], [[null, 0, 1], ['B', 1, 3]]);
S = scene(['gg'], {B: [[0, 0]]}); T = lay(S, 'g', 2, 0, 'g', 3, 0); eq('no new garden beside one of the same plant', [owns(T, 3, 0), T.b.left], [['B', 1, 4], [24, 23]]);
S = scene(['g..', 'mm.'], {B: [[0, 1]]}); T = lay(S, 'g', 1, 0, 'm', 2, 0); eq('gardens of different plants just lie side by side', [owns(T, 0, 0), owns(T, 2, 0), owns(T, 0, 1)], [['A', 1, 2], [null, 0, 1], ['B', 1, 2]]);
// ---- great gardens
S = scene(['ggg'], {A: [[0, 0]]}); T = lay(S, 'g', 3, 0, 'g', 4, 0); eq('five spaces: a second tower', [owns(T, 0, 0), T.b.left[0], T.fx.find(f => f.k === 'tower').n], [['A', 2, 5], 22, 2]);
S = scene(['ggggg'], {A: [[0, 0]]}); T = lay(S, 'g', 5, 0, 'g', 6, 0); eq('never a third', [owns(T, 0, 0), T.b.left[0]], [['A', 2, 7], 22]);
S = scene(['gggg'], {B: [[0, 0]]}); T = lay(S, 'g', 4, 0, 'm', 5, 0); eq('its owner builds, also on another turn', [owns(T, 0, 0), T.b.left], [['B', 2, 5], [24, 22]]);
// ---- villages
S = scene(['V..mg']); T = lay(S, 'i', 1, 0, 'i', 2, 0); eq('a new garden beside an empty village takes it', [vil(T), T.b.left[0]], ['A', 22]);
S = scene(['V.', '.gg'], {B: [[1, 1]]}); T = lay(S, 'g', 1, 0, 'm', 2, 0); eq('a village goes to the garden’s owner, whoever placed', [vil(T), T.b.left], ['B', [24, 22]]);
S = scene(['.i..', '.iV.', '.gg..', '...m'], {B: [[1, 0]], A: [[1, 2]]}, {vill: {V: 'B'}}); eq('to begin with one each', E.tally(S, 0), {A: 1, B: 1}); T = lay(S, 'm', 3, 1, 'm', 3, 2); eq('2 against 1 wins a village over', [vil(T), T.b.left], ['A', [21, 23]]); eq('the owner before takes the tower back', T.fx.filter(f => f.v === 0), [{k: 'back', w: 'B', at: at(2, 1), n: 1, v: 0}, {k: 'take', w: 'A', v: 0, from: 'B'}]);
S = scene(['.i..', '.iV.', '.ggg.'], {B: [[1, 0]], A: [[1, 2]]}, {vill: {V: 'B'}}); eq('a tie leaves it', vil(lay(S, 'm', 4, 2, 'i', 5, 2)), 'B');
S = scene(['.i..', '.iV.', '.ggg.'], {B: [[1, 0]], A: [[1, 2]]}, {vill: {V: 'B'}}); T = lay(S, 'g', 4, 2, 'g', 5, 2); eq('a great garden counts two', [vil(T), T.b.left], ['A', [21, 23]]);
S = scene(['.V.', 'i.g', 'i.g'], {A: [[0, 1]], B: [[2, 1]]}); eq('nobody beside it: it stays empty', vil(lay(S, 'm', 1, 2, 'm', 1, 3)), null);
S = scene(['.VV.', 'gg..', '....'], {A: [[0, 1]]}); T = lay(S, 'g', 2, 1, 'm', 2, 2); eq('several sides of one garden count once', [E.tally(T, 0), vil(T)], [{A: 1, B: 0}, 'A']);
S = scene(['ii.V.gg', '.......'], {A: [[0, 0]], B: [[5, 0]]}); S.b.c[at(2, 1)] = 0; T = lay(S, 'i', 2, 0, 'm', 2, 1); eq('the first one there takes it', vil(T), 'A');
S = scene(['mmVii', '..g..', '..g..'], {A: [[0, 0]], B: [[3, 0]], C: [[2, 1]]}, {n: 3, vill: {V: 'C'}}); eq('one each for three: the owner keeps it', vil(lay(S, 'i', 0, 1, 'g', 0, 2)), 'C');
S = scene(['mmViiii', '..g....', '..g....'], {A: [[0, 0]], B: [[3, 0]], C: [[2, 1]]}, {n: 3, vill: {V: 'A'}}); T = lay(S, 'i', 7, 0, 'm', 8, 0); eq('two against one and one', [vil(T), E.tally(T, 0)], ['B', {A: 1, B: 2, C: 1}]);
S = scene(['mmV.i', '....i'], {B: [[0, 0]], C: [[4, 0]]}, {n: 3, vill: {V: 'A'}}); S.b.v[0] = 0; T = lay(S, 'i', 3, 0, 'g', 3, 1); eq('a tie between two others: an owner who no longer touches it keeps it', [E.tally(T, 0), vil(T)], [{A: 0, B: 1, C: 1}, 'A']);
S = scene(['gg.', '.V.'], {B: [[0, 0]]}, {}); S.b.v[0] = 1; S.b.left[1]--; T = lay(S, 'i', 2, 1, 'i', 2, 0); eq('one each: B keeps', vil(T), 'B');
// ---- joins
S = scene(['mm..', 'V..i', '.mmm'], {B: [[0, 0]], A: [[1, 2]]}, {vill: {V: 'B'}}); T = lay(S, 'm', 1, 1, 'g', 2, 1); eq('the bigger garden takes the smaller, two towers', [owns(T, 0, 0), T.b.left], [['A', 2, 6], [21, 24]]); eq('and the village beside it', vil(T), 'A'); eq('both towers of the other go back', T.fx.filter(f => f.k === 'back').map(f => [f.w, f.n]), [['B', 1], ['B', 1]]);
S = scene(['mm.mm', 'ig.gi', 'mmmmm'], {B: [[0, 0]], A: [[3, 0], [0, 2]]}); eq('a great garden and two others may be joined', no(S, 'm', 2, 0, 'm', 2, 1), ''); T = lay(S, 'm', 2, 0, 'm', 2, 1); eq('two towers in the end, spare ones go back', [owns(T, 0, 0), T.b.left], [['A', 2, 11], [22, 24]]); eq('his own spare tower too', T.fx.filter(f => f.k === 'back').map(f => f.w).sort(), ['A', 'B']);
S = scene(['gg.gg', '.....'], {B: [[0, 0]], A: [[3, 0]]}, {hand: [5]}); eq('two against two may not be joined', [no(S, 'g', 2, 0, 'i', 2, 1), no(S, 'i', 2, 0, 'g', 2, 1)], ['tie', '']); ok('and is not offered', !E.legal(S).includes(code(S, 'g', 2, 0, 'i', 2, 1)) && E.legal(S).includes(code(S, 'i', 2, 0, 'g', 2, 1)));
S = scene(['ggggg.ggggg', '...........'], {A: [[0, 0], [6, 0]]}); eq('two great gardens never, not even your own', no(S, 'g', 5, 0, 'i', 5, 1), 'greats');
S = scene(['ggggg.ggggg', '...........'], {A: [[0, 0]], B: [[6, 0]]}); eq('nor somebody else’s', no(S, 'g', 5, 0, 'g', 5, 1), 'greats');
S = scene(['gg.gg', '.....'], {A: [[0, 0], [3, 0]]}); T = lay(S, 'g', 2, 0, 'i', 2, 1); eq('two of your own: two towers before and after', [owns(T, 0, 0), T.b.left[0]], [['A', 2, 5], 22]);
S = scene(['gg.gg', '.....'], {B: [[0, 0], [3, 0]]}); T = lay(S, 'g', 2, 0, 'i', 2, 1); eq('two of one other player’s', [owns(T, 0, 0), T.b.left], [['B', 2, 5], [24, 22]]);
S = scene(['ggggg.gggg', '..........'], {A: [[0, 0]], B: [[6, 0]]}); T = lay(S, 'g', 5, 0, 'i', 5, 1); eq('a great garden swallows', [owns(T, 9, 0), T.b.left], [['A', 2, 10], [22, 24]]);
S = scene(['ggggg.gggg', '..........', '.....gggg.'], {A: [[0, 0]], B: [[6, 0], [5, 2]]}); T = lay(S, 'g', 5, 0, 'g', 5, 1); eq('it is safe also against more spaces in two gardens', [owns(T, 9, 0), T.b.left], [['A', 2, 15], [22, 24]]);
S = scene(['gg.ggg', '......', '..gg..'], {A: [[0, 0]], B: [[3, 0]], C: [[2, 2]]}, {n: 3}); T = lay(S, 'g', 2, 0, 'g', 2, 1); eq('a tie below a clear leader is allowed', [owns(T, 0, 0), T.b.left], [['B', 2, 9], [24, 22, 24]]);
S = scene(['gg.ggg', '......', '..gg..'], {A: [[0, 0], [2, 2]], B: [[3, 0]]}); T = lay(S, 'g', 2, 0, 'g', 2, 1); eq('two small ones together beat a bigger one', [owns(T, 0, 0), T.b.left], [['A', 2, 9], [22, 24]]);
S = scene(['gg.gg', '.....', '..gg.'], {A: [[0, 0]], B: [[3, 0]], C: [[2, 2]]}, {n: 3}); eq('three equal: not allowed', no(S, 'g', 2, 0, 'g', 2, 1), 'tie');
S = scene(['.....', 'gg.gg', '..g..'], {A: [[0, 1]], B: [[3, 1]]}); eq('a lone patch doesn’t break a tie', no(S, 'g', 2, 1, 'i', 2, 0), 'tie');
S = scene(['.....', 'gg.ggg', '..g..'], {A: [[0, 1]], B: [[3, 1]]}); T = lay(S, 'g', 2, 1, 'i', 2, 0); eq('but it joins in', owns(T, 2, 2), ['B', 2, 7]);
S = scene(['gg..mm', 'i....i', 'gg..mm'], {A: [[0, 0], [4, 2]], B: [[0, 2], [4, 0]]}); eq('one half tied is enough to forbid the tile', [no(S, 'g', 1, 1, 'm', 2, 1), no(S, 'm', 1, 1, 'g', 2, 1)], ['tie', '']);
// ---- the end
S = scene(['ggg'], {A: [[0, 0]]}, {left: {A: 1}}); T = lay(S, 'g', 3, 0, 'g', 4, 0); eq('the last tower wins at once', [T.over, T.cur, E.legal(T)], [{win: ['A'], why: 'last'}, null, []]);
S = scene(['gggg'], {B: [[0, 0]]}, {left: {B: 1}}); T = lay(S, 'g', 4, 0, 'm', 5, 0); eq('also on another player’s turn', T.over, {win: ['B'], why: 'last'});
S = scene(['gggg..mmmm'], {B: [[0, 0]], A: [[6, 0]]}, {left: {A: 1, B: 1}}); T = lay(S, 'g', 4, 0, 'm', 5, 0); eq('both at once: whose turn it is goes first', [T.over.win, T.b.left], [['A'], [0, 1]]);
S = scene(['ig.', 'gm.'], {}, {left: {A: 1}}); T = lay(S, 'g', 2, 0, 'm', 2, 1); eq('one left and two gardens: over after the first', [T.over.win, T.b.left[0]], [['A'], 0]);
// ---- drawing and the options
S = E.newGame({gid: 'aaaaa', n: 2}); T = E.apply(S, E.legal(S)[0]); eq('after placing, a draw', [T.ask.k, T.cur, E.legal(T)], ['draw', S.cur, ['d3']]); U = E.apply(T, 'd3'); eq('then the other player is on', [U.cur !== S.cur, U.ask.k, U.hand[S.cur].length, U.deck.length], [true, 'place', 3, 65]);
eq('the draw doesn’t say what it was', U.fx.find(f => f.k === 'draw'), {k: 'draw', w: S.cur, from: 3}); eq('placing brings nothing hidden to light, drawing does', [P.news(S, T), P.news(T, U)], ['', 'tile']);
// an even start: by turn order, whoever starts later has fewer towers; without it everybody has the same
for (const n of [2, 3, 4]) for (let g = 0; g < 12; g++) { const a = E.newGame({gid: 'even' + g, n, x: 16}), b = E.newGame({gid: 'even' + g, n}), f = E.idx(a.first), by = E.seatsOf(a).map((_, i) => a.b.left[(f + i) % n]); eq('even start, ' + n + ' players', by, {2: [24, 23], 3: [19, 19, 18], 4: [15, 15, 14, 14]}[n]); eq('and otherwise the same for all', b.b.left, Array(n).fill({2: 24, 3: 19, 4: 15}[n])); eq('nothing else is different', [a.hand, a.deck, a.first], [b.hand, b.deck, b.first]); }
eq('the options don’t get in each other’s way', [E.rounds(16), E.rounds(16 | 3 | 12), E.newGame({gid: 'even', x: 31}).show.length], [1, 4, 3]);
S = E.newGame({gid: 'aaaab', n: 3, x: 1}); eq('three open tiles', [S.show.length, S.deck.length], [3, 72 - 9 - 3]); T = E.apply(S, E.legal(S)[0]); eq('any open tile or the pile', E.legal(T), ['d0', 'd1', 'd2', 'd3']); U = E.apply(T, 'd1'); eq('an open tile is replaced', [U.show[1], U.deck.length], [T.deck[T.deck.length - 1], T.deck.length - 1]);
S = scene(['gg'], {A: [[0, 0]]}, {x: 2, gates: [at(2, 0)], hand: [0, 1, 1]}); T = E.apply(S, code(S, 'g', 2, 0, 'g', 3, 0)); eq('a gate gives a second tile', [T.ask.k, T.cur, E.legal(T).includes('n')], ['more', 'A', true]); U = E.apply(T, code(T, 'g', 4, 0, 'g', 5, 0)); eq('only one', [U.ask.k, U.need], ['draw', 2]); U = E.apply(E.apply(U, 'd3'), 'd3'); eq('then two are drawn', [U.cur, U.hand.A.length], ['B', 3]);
U = E.apply(T, 'n'); eq('or leave it', [U.ask.k, U.need], ['draw', 1]); S = scene(['gg'], {A: [[0, 0]]}, {x: 0, gates: [at(2, 0)], hand: [0, 1, 1]}); eq('no gates without the option', E.apply(S, code(S, 'g', 2, 0, 'g', 3, 0)).ask.k, 'draw');
S = scene(['ggg'], {A: [[0, 0]]}, {hand: [1]}); S.deck = []; T = E.apply(S, E.enc(1, at(3, 0), 0)); eq('nothing left to draw: end the turn', [T.ask.k, E.legal(T)], ['end', ['e']]); U = E.apply(T, 'e'); eq('the other goes on', U.cur, 'B'); { let Z = U, k = 0; while (!Z.over && k++ < 12) Z = E.apply(Z, E.legal(Z)[0]); eq('an empty hand is passed over, and the fewest left wins', [Z.over && Z.over.why, k], ['full', 6]); }
S = scene(['m.', '..'].concat(Array(12).fill('')).map((r, y) => y ? '~'.repeat(12) : 'm...' + '~'.repeat(8)), {}, {hand: [0, 1, 2]}); T = lay(S, 'g', 1, 0, 'g', 2, 0); U = E.apply(T, 'd3'); eq('no room for anybody: the fewest left wins', [U.over, U.b.left], [{win: ['A'], why: 'full'}, [23, 24]]);
// ---- codes that make no sense are refused, never a crash
S = E.newGame({gid: 'junk1', n: 2, map: 'a', x: 0}); for (const c of ['p6000', 'p9zz3', 'p0zz9', 'p0', 'p', 'p00000', 'pX4b1', 'p0-11', 'd9', 'z', '', '  ', 'p1 4b']) { let r; try { r = E.isLegal(S, c); } catch (e) { r = String(e); } eq('refused: ' + JSON.stringify(c), r, false); }
// ---- the long road
S = E.newGame({gid: 'road1', n: 2, map: 'f', x: 4}); eq('two maps in a row', E.rounds(S.x), 2); { let Z = S, k = 0; while (!Z.over && k++ < 900) { const L = E.legal(Z); Z = E.apply(Z, L[(k * 7919) % L.length]); if (Z.ask && Z.ask.k === 'next') { eq('after the first map the one with most left begins the next', Z.sum[Z.cur], Math.max(Z.sum.A, Z.sum.B)); eq('it goes on', E.legal(Z), ['w']); Z = E.apply(Z, 'w'); eq('the next letter, all towers back', [Z.map, Z.b.left, Z.round], ['a', [24, 24], 1]); } } const low = Math.min(Z.sum.A, Z.sum.B); eq('the lowest total wins', [Z.over.why, Z.over.win, Z.past.length], ['sum', ['A', 'B'].filter(w => Z.sum[w] === low), 2]); }
print(failed ? `${failed} failed, ${passed} passed` : `rules: all passed (${passed})`);
