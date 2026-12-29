// Whole games between equal computer players, counted. PART {map, n, x, level, games, seed, towers}
if (PART.towers) E.TOWERS[PART.n] = PART.towers; const n = PART.n, m = E.MAPS[PART.map], sum = () => Array(E.N).fill(0);
const o = {games: 0, last: 0, full: 0, turns: [], left: [], near: [], lead: 0, close: 0, vill: 0, villFirst: 0, joins: 0, own: 0, swing: 0, great: 0, gardens: 0, pass: 0, gates: 0, second: 0, taken: 0, drawn: 0, win: Array(n).fill(0), used: sum(), tower: sum(), open: {}, vown: m.vill.map(() => 0), vturn: m.vill.map(() => 0), tiles: 0, tooMany: 0, margin: [0, 0, 0]};
for (let g = 0; g < PART.games; g++) {
  let S = E.newGame({gid: 'b' + PART.seed + '.' + g + PART.map, n, map: PART.map, x: PART.x}), places = 0, lead = -1, first = E.idx(S.first), maps = 0, open = null, back = 0; const c = {vill: 0, joins: 0};
  while (!S.over) { const w = S.cur, k = S.ask.k, code = AI.move(AI.view(S, w), PART.level, null), was = S; S = E.apply(S, code);
    if (k === 'place') { places++; if (!open) { const t = E.dec(code); open = [t.a, t.b]; } } if (k === 'more') { o.gates++; if (code !== 'n') o.second++; } if (k === 'draw') { o.drawn++; if (code !== 'd3') o.taken++; }
    for (const f of S.fx) { if (f.k === 'take') { if (f.from) { o.vill++; c.vill++; o.vturn[f.v]++; } else o.villFirst++; } if (f.k === 'join') { const other = f.gone.some(i => E.SEATS[was.b.pr[i][1]] !== f.w); if (other) { o.joins++; c.joins++; } else o.own++; } if (f.k === 'tower') { if (f.n === 1) o.gardens++; else o.great++; } if (f.k === 'pass') o.pass++; }
    if (k === 'place' && S.b === S.b && !S.over) { const low = Math.min(...S.b.left), l = S.b.left.map((z, i) => i).filter(i => S.b.left[i] === low); if (l.length === 1 && l[0] !== lead) { if (lead >= 0) o.lead++; lead = l[0]; } }
    if (S.fx.some(f => f.k === 'over')) { maps++; const past = S.past[S.past.length - 1]; if (S.fx.find(f => f.k === 'over').why === 'last' || Object.values(past.left).includes(0)) o.last++; else o.full++; } }
  o.games++; o.turns.push(+(places / n / maps).toFixed(1)); const L = S.b.left.slice().sort((a, z) => a - z); o.near.push(L[1] - L[0]); o.left.push(L.slice(1).reduce((a, z) => a + z, 0) / (n - 1)); if (L[1] - L[0] <= 2) o.close++; if (!c.vill) o.margin[0]++; if (!c.joins) o.margin[1]++; o.tiles += S.deck.length;
  for (const w of S.over.win) { const s = (E.idx(w) - first + n) % n, p = 1 / S.over.win.length; o.win[s] += p; } const key = m.vill.map((v, i) => [Math.min(...v.cells.map(z => Math.min(...open.map(q => Math.abs(z % 12 - q % 12) + Math.abs((z / 12 | 0) - (q / 12 | 0)))))), i]).sort((a, z) => a[0] - z[0])[0][1], q = o.open[key] || (o.open[key] = [0, 0]); q[0]++; q[1] += S.over.win.includes(E.SEATS[first]) ? 1 / S.over.win.length : 0;
  S.b.c.forEach((z, i) => { if (z) o.used[i]++; }); for (const z of S.b.pr) if (z && z[1] >= 0) o.tower[z[4]]++; S.b.v.forEach((w, v) => { if (w >= 0) o.vown[v]++; });
}
print('RESULT ' + JSON.stringify(o));
