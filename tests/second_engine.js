// ===== A second, deliberately naive rules engine, written from the published rules (notes/review-rules.md) without reading src/engine.js. =====
// Only for tests/second_test.js. It keeps the bare board (plant and owner of every space, holder of every village) and works everything else out again
// from scratch with flood fills. It reads MAPS_SRC, never E. Every rule that could be misread is a switch, so a test can also show that a wrong one is noticed.
const TWO = (() => {
  const W = 12, H = 14, STEP = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const KINDS = ['mm', 'gg', 'ii', 'mg', 'mi', 'gi'].map(t => [...t].map(ch => ' mgi'.indexOf(ch)));
  const TOWERS = { 2: 24, 3: 19, 4: 15 };                                        // the published numbers
  const RULES = () => ({
    great: 'always',        // one great garden against small ones with as many spaces or more: 'always' it swallows them | 'atleast' not allowed when they have as many or more | 'tie' not allowed when level
    tieBelow: false,        // true: a tie below a clear leader blocks a join too
    loneFor: false,         // true: lone patches drawn in count for the player who laid the tile
    tileFor: false,         // true: the tile's own spaces count for the player who laid it
    single: false,          // true: the biggest single garden wins a join, not the biggest total
    twoGreats: false,       // true: two great gardens may be joined
    size: 5,                // spaces a great garden needs
    bornTwo: true,          // false: a garden that begins with five spaces gets only one tower at first
    surplus: true,          // false: the winner's own towers beyond two stay out (are not given back)
    ownTower: false,        // true: the tower on a village counts for its holder
    greatCounts: 2,         // what a great garden counts at a village
    touches: false,         // true: a garden counts once for every side that touches the village
    tieFrees: false,        // true: a tie for the most empties a held village
    tieTakes: false,        // true: a tie between challengers above the holder: the first of them in turn order takes it
    absent: true,           // false: a holder who no longer touches the village loses it
    vilOrder: 'turn',       // villages settle in turn order of who takes them, then by number | 'number' only by number
    backFirst: true         // the tower that leaves a village is back with its owner before the new one is placed
  });

  const rc = q => [Math.floor(q / W), q % W];
  function around(q) { const [r, k] = rc(q), o = []; for (const [dr, dk] of STEP) { const y = r + dr, x = k + dk; if (y >= 0 && y < H && x >= 0 && x < W) o.push(y * W + x); } return o; }
  function beside(a, dir) { const [r, k] = rc(a), y = r + STEP[dir][0], x = k + STEP[dir][1]; return y >= 0 && y < H && x >= 0 && x < W ? y * W + x : -1; }

  function map(letter) {
    const src = MAPS_SRC.find(m => m[0] === letter), rows = src[3].trim().split('\n');
    if (rows.length !== H || rows.some(r => r.length !== W)) throw Error('map ' + letter + ' has a wrong shape');
    const land = [], vill = {}, starts = [], gates = [];
    rows.join('').split('').forEach((ch, q) => {
      land.push('.*mgi'.includes(ch));
      if (ch >= 'A' && ch <= 'Z') (vill[ch] = vill[ch] || []).push(q);
      else if ('mgi'.includes(ch)) starts.push([q, ' mgi'.indexOf(ch)]);
      else if (ch === '*') gates.push(q);
      else if (!'.~^'.includes(ch)) throw Error('map ' + letter + ': what is ' + ch);
    });
    return { land, starts, gates, names: Object.keys(vill).sort(), vill: Object.keys(vill).sort().map(k => vill[k]) };
  }

  function fresh(letter, n, towers) {
    const m = map(letter), c = Array(W * H).fill(0);
    for (const [q, p] of m.starts) c[q] = p;
    return { m, n, letter, c, own: Array(W * H).fill(-1), vo: m.vill.map(() => -1), left: Array(n).fill(towers || TOWERS[n]), start: towers || TOWERS[n] };
  }

  // the connected patch of one plant around q
  function flood(c, q) { const all = [q]; for (let i = 0; i < all.length; i++) for (const z of around(all[i])) if (c[z] === c[q] && !all.includes(z)) all.push(z); return all.sort((x, y) => x - y); }
  // every garden on the board: [{plant, cells, w}]; lone patches are left out
  function gardens(c, own) {
    const seen = {}, out = [];
    for (let q = 0; q < W * H; q++) if (c[q] && !seen[q]) {
      const cells = flood(c, q); for (const z of cells) seen[z] = 1;
      if (cells.length > 1) {
        const w = own[cells[0]]; if (w < 0 || cells.some(z => own[z] !== w)) throw Error('second engine: a garden without one owner at ' + q);
        out.push({ plant: c[q], cells, w });
      } else if (own[q] >= 0) throw Error('second engine: a lone patch with an owner at ' + q);
    }
    return out;
  }
  const storeys = (g, R) => g.cells.length >= R.size ? 2 : 1;
  function most(tot) { const v = Object.values(tot), top = Math.max(...v), who = Object.keys(tot).filter(w => tot[w] === top).map(Number); return { top, who }; }

  // What the tile would make: '' or the reasons it can't go there, and what every plant area it touches becomes.
  function look(B, R, w, a, ca, b, cb) {
    const why = [];
    if (a < 0 || b < 0) return { why: ['off'] };
    if (!B.m.land[a] || !B.m.land[b]) why.push('off'); if (B.c[a] || B.c[b]) why.push('built'); if (why.length) return { why };
    if (![...around(a), ...around(b)].some(z => B.c[z])) return { why: ['alone'] };
    const c = B.c.slice(); c[a] = ca; c[b] = cb;
    const areas = [];
    for (const q of [a, b]) {
      const cells = flood(c, q); if (areas.some(x => x.cells.includes(q))) continue;
      const old = [], lone = []; let laid = 0;
      for (const z of cells) if (z === a || z === b) laid++; else if (B.own[z] < 0) lone.push(z); else if (!old.some(o => o.cells.includes(z))) old.push({ cells: flood(B.c, z), w: B.own[z] });
      const ar = { cells, plant: c[q], old, lone, laid, w: -1, how: 'patch' };
      if (old.length === 0) { if (cells.length > 1) { ar.w = w; ar.how = 'new'; } }
      else if (old.length === 1) { ar.w = old[0].w; ar.how = 'grow'; }
      else {
        ar.how = 'join';
        const greats = old.filter(o => o.cells.length >= R.size), tot = {};
        for (const o of old) tot[o.w] = R.single ? Math.max(tot[o.w] || 0, o.cells.length) : (tot[o.w] || 0) + o.cells.length;
        const plain = {}; for (const o of old) plain[o.w] = (plain[o.w] || 0) + o.cells.length;
        if (R.loneFor && lone.length) tot[w] = (tot[w] || 0) + lone.length;
        if (R.tileFor) tot[w] = (tot[w] || 0) + laid;
        const M = most(tot); ar.tot = tot; ar.greats = greats;
        ar.plain = plain;
        if (greats.length > 1 && !R.twoGreats) why.push('greats');
        else if (greats.length === 1) {
          const g = greats[0].w, rest = Math.max(0, ...Object.keys(plain).filter(k => +k !== g).map(k => plain[k]));
          ar.rest = rest; ar.w = g;
          if (R.great === 'atleast' && rest >= plain[g] || R.great === 'tie' && rest === plain[g]) why.push('tie');
        } else if (M.who.length > 1) why.push('tie');
        else {
          ar.w = M.who[0];
          if (R.tieBelow) { const v = Object.values(tot).sort((x, y) => x - y); if (v.some((x, i) => i && x === v[i - 1])) why.push('tie'); }
        }
      }
      areas.push(ar);
    }
    return { why, areas, c };
  }

  function tally(B, c, own, R, i, opt, gs) {
    opt = opt || {}; gs = gs || gardens(c, own);
    const cells = B.m.vill[i], next = []; for (const q of cells) for (const z of around(q)) if (!cells.includes(z)) next.push(z);
    const t = Array(B.n).fill(0);
    for (const g of gs) {
      const sides = next.filter(z => g.cells.includes(z)).length; if (!sides) continue;
      const k = g.cells.length >= R.size ? (opt.greatOne ? 1 : R.greatCounts) : 1;
      t[g.w] += (R.touches || opt.touches) ? k * sides : opt.spaces ? g.cells.length : k;
    }
    if ((R.ownTower || opt.ownTower) && B.vo[i] >= 0) t[B.vo[i]]++;
    return t;
  }
  function holder(t, now, R, w) {
    const top = Math.max(...t), who = t.map((k, s) => k === top ? s : -1).filter(s => s >= 0);
    if (top > 0 && who.length === 1) return who[0];
    if (top > 0 && R.tieFrees && now >= 0) return -1;
    if (top > 0 && R.tieTakes && now >= 0 && t[now] < top) return who.sort((x, y) => (x - w + t.length) % t.length - (y - w + t.length) % t.length)[0];
    if (!R.absent && now >= 0 && t[now] === 0) return -1;
    return now;
  }

  // Lay the tile. Gives the reasons against it, or the new board, the towers moved in order, who placed a last tower, and what kind of things happened.
  function lay(B, R, w, a, ca, b, cb) {
    const L = look(B, R, w, a, ca, b, cb); if (L.why.length) return { why: L.why, areas: L.areas };
    const own = B.own.slice(), c = L.c, n = B.n, ev = [], back = [], up = [];
    const rank = s => (s - w + n) % n;
    for (const ar of L.areas) {
      if (ar.how === 'patch') { ev.push('patch: a half that joins nothing'); continue; }
      for (const z of ar.cells) own[z] = ar.w;
      const had = Array(n).fill(0); for (const o of ar.old) had[o.w] += storeys(o, R);
      let want = storeys(ar, R); if (ar.how === 'new' && !R.bornTwo) want = 1;
      // as with hands on a table: the winner's tallest tower stays, all others in the area go back, and then he builds up to what the area needs
      const keep = Math.max(0, ...ar.old.filter(o => o.w === ar.w).map(o => storeys(o, R)));
      for (let s = 0; s < n; s++) { const d = had[s] - (s === ar.w ? keep : 0); if (d > 0 && (s !== ar.w || R.surplus)) back.push({ w: s, d: -d }); }
      for (let i = keep; i < want; i++) up.push({ w: ar.w, d: 1, garden: ar.cells[0] });
      note(ar, w, had, want, ev, n);
    }
    if (L.areas.filter(x => x.how === 'new').length === 2) ev.push('new: two gardens with one tile');
    if (L.areas.filter(x => x.how === 'join').length === 2) ev.push('join: both halves join, two plants');
    up.sort((x, y) => rank(x.w) - rank(y.w));
    const vil = [], after = { m: B.m, n, vo: B.vo }, gs = gardens(c, own);
    for (let i = 0; i < B.vo.length; i++) {
      const t = tally(after, c, own, R, i, null, gs), now = B.vo[i], to = holder(t, now, R, w);
      if (to !== now) vil.push({ i, from: now, to, t });
      noteVillage(after, c, own, R, i, t, now, to, w, ev, gs);
    }
    if (vil.length > 1) ev.push('village: two or more change with one tile');
    if (vil.length > 2) ev.push('village: three or more change with one tile');
    if (R.vilOrder === 'turn') vil.sort((x, y) => (x.to < 0 ? 9 : rank(x.to)) - (y.to < 0 ? 9 : rank(y.to)) || x.i - y.i);
    // now one tower at a time, until somebody has none left
    const left = B.left.slice(), vo = B.vo.slice(), moves = []; let last = -1, cut = false;
    const all = [...back, ...up]; for (const v of vil) { const bk = v.from >= 0 ? [{ w: v.from, d: -1, v: v.i }] : [], pl = v.to >= 0 ? [{ w: v.to, d: 1, v: v.i, vil: v }] : [{ w: v.from, d: 0, vil: v }]; all.push(...(R.backFirst ? [...bk, ...pl] : [...pl, ...bk])); }
    for (const m of all) {
      if (last >= 0) { cut = true; break; }
      left[m.w] -= m.d; moves.push(m); if (m.vil) vo[m.vil.i] = m.vil.to;
      if (m.d > 0 && left[m.w] === 0) last = m.w;
    }
    // nobody ever has fewer than none, and the count agrees with a fresh count of the board unless the move was cut short
    if (left.some(k => k < 0)) throw Error('second engine: below none');
    if (!cut && R.surplus && R.bornTwo) { const fresh = count(B, c, own, vo, R); if (fresh.some((k, s) => k !== left[s])) throw Error('second engine: towers do not add up ' + fresh + ' / ' + left); }
    if (last >= 0) {
      ev.push(last === w ? 'last: by the player whose turn it is' : 'last: on somebody else\'s turn');
      ev.push(moves[moves.length - 1].vil ? 'last: on a village' : 'last: on a garden');
      if (moves[moves.length - 1].vil && moves[moves.length - 1].vil.from >= 0) ev.push('last: on a village taken from somebody');
      if (cut) {
        ev.push('last: the move is cut short, more was to come');
        const rest = all.slice(moves.length), k = B.left.slice(), hit = new Set(); for (const m of all) { k[m.w] -= m.d; if (m.d > 0 && k[m.w] <= 0) hit.add(m.w); }
        if (hit.size > 1) ev.push('last: two players would both have placed their last with this tile');
        if (rest.some(m => m.w === last && m.d < 0)) ev.push('last: the winner would have got one back afterwards');
        if (rest.some(m => m.w === last && m.d > 0)) ev.push('last: the winner needed more towers than were left');
      }
    }
    return { why: [], B: { m: B.m, n, letter: B.letter, c, own, vo, left, start: B.start }, moves, last, cut, ev, areas: L.areas, vil };
  }

  function count(B, c, own, vo, R) { const k = Array.isArray(B.start) ? B.start.slice() : Array(B.n).fill(B.start); for (const g of gardens(c, own)) k[g.w] -= storeys(g, R); for (const s of vo) if (s >= 0) k[s]--; return k; }

  function note(ar, w, had, want, ev, n) {
    const size = ar.cells.length;
    if (ar.how === 'new') { ev.push('new: a garden'); if (ar.lone.length > 1) ev.push('new: from two or more lone patches'); if (size >= 5) ev.push('new: already great, two towers at once'); return; }
    if (ar.how === 'grow') {
      ev.push(ar.w === w ? 'grow: my own' : 'grow: somebody else\'s'); const was = ar.old[0].cells.length;
      if (was < 5 && size >= 5) ev.push(ar.w === w ? 'grow: my own becomes great' : 'grow: somebody else\'s becomes great');
      if (ar.lone.length) ev.push('grow: draws in a lone patch'); return;
    }
    const k = ar.old.length, owners = Object.keys(ar.plain).length, p = ar.plain, top = Math.max(...Object.values(p));
    ev.push('join: ' + (k > 3 ? 'four' : k > 2 ? 'three' : 'two') + ' gardens'); if (k > 4) throw Error('second engine: more than four gardens around one tile');
    ev.push('join: ' + ['', 'one owner', 'two owners', 'three owners', 'four owners'][owners]);
    if (size >= 12) ev.push('join: twelve spaces or more');
    if (ar.w !== w) ev.push(p[w] ? 'join: I lose my own by my own tile' : 'join: goes to somebody else, none of mine in it');
    if (had[ar.w] > 2) ev.push('join: the winner takes towers back too');
    if (had[ar.w] === 1) ev.push('join: the winner adds a tower');
    if (ar.lone.length) ev.push('join: draws in a lone patch');
    if (ar.greats.length === 1) {
      ev.push('join: a great one swallows small ones');
      if (owners > 1) ev.push('join: a great one swallows somebody else\'s');
      if (ar.rest === p[ar.w]) ev.push('OPEN join: a great one, level with small ones of another');
      if (ar.rest > p[ar.w]) ev.push('OPEN join: a great one, small ones of another have more');
      if (ar.w !== w && owners > 1 && had[w]) ev.push('join: my small one is swallowed by a great one');
    } else {
      const v = Object.values(p).sort((x, y) => x - y); if (v.some((x, i) => i && x === v[i - 1])) ev.push('join: a tie below the leader');
      const one = Math.max(...ar.old.map(o => o.cells.length)), who = [...new Set(ar.old.filter(o => o.cells.length === one).map(o => o.w))];
      if (who.length > 1 || who[0] !== ar.w) ev.push('join: the biggest garden is not the winner\'s, his total is');
      if (ar.lone.length) { const q = { ...p }; q[w] = (q[w] || 0) + ar.lone.length; const M = most(q); if (M.who.length > 1 || M.who[0] !== ar.w) ev.push('join: lone patches would have changed it, had they counted'); }
      const q = { ...p }; q[w] = (q[w] || 0) + ar.laid; const M = most(q); if (M.who.length > 1 || M.who[0] !== ar.w) ev.push('join: the tile would have changed it, had it counted');
    }
  }
  function noteVillage(B, c, own, R, i, t, now, to, w, ev, gs) {
    const top = Math.max(...t), who = t.filter(k => k === top).length, there = t.filter(k => k).length;
    if (!top) return;
    if (to !== now) {
      ev.push(now < 0 ? 'village: an empty one is settled' : 'village: one changes hands');
      if (to !== w) ev.push(now < 0 ? 'village: an empty one goes to somebody else than who laid the tile' : 'village: taken by somebody else than who laid the tile');
      if (now === w) ev.push('village: I lose one by my own tile');
      if (there > 2) ev.push('village: changes with three or four players around it');
      if (there > 3) ev.push('village: changes with all four around it');
      const v = t.filter(k => k && k < top).sort((x, y) => x - y); if (v.some((x, j) => j && x === v[j - 1])) ev.push('village: changes with a tie below the leader');
      if (B.m.vill[i].length > 1) ev.push('village: a two-space one changes');
      if (now >= 0 && t[now] === 0) ev.push('village: taken from a holder with nothing beside it any more');
    } else if (who > 1) {
      if (now < 0) ev.push('village: stays empty by a tie');
      else if (t[now] === top) ev.push('village: the holder keeps it in a tie');
      else ev.push('village: two challengers tie above the holder, who keeps it');
      if (now >= 0 && t[now] === 0) ev.push('village: a holder with nothing beside it keeps it in a tie');
      if (there > 2) ev.push('village: a tie with three or four players around it');
    }
    for (const [o, say] of [['ownTower', 'if its own tower counted'], ['greatOne', 'if a great one counted 1'], ['touches', 'if every side counted'], ['spaces', 'if spaces counted, not towers']])
      if (holder(tally(B, c, own, R, i, { [o]: 1 }, gs), now, R, w) !== to) ev.push('village: would end differently ' + say);
  }

  // every place for a kind, as text: smaller space, its plant, bigger space, its plant
  const key = (a, ca, b, cb) => a < b ? a + '.' + ca + '-' + b + '.' + cb : b + '.' + cb + '-' + a + '.' + ca;
  function places(B, R, w, kind) {
    const [p, q] = KINDS[kind], out = {};
    for (let a = 0; a < W * H; a++) for (let d = 0; d < 4; d++) { const b = beside(a, d); if (b < 0) continue; const k = key(a, p, b, q); if (k in out) continue; if (!look(B, R, w, a, p, b, q).why.length) out[k] = [a, p, b, q]; }
    return out;
  }
  function room(B) { for (let a = 0; a < W * H; a++) for (const d of [0, 1]) { const b = beside(a, d); if (b >= 0 && B.m.land[a] && B.m.land[b] && !B.c[a] && !B.c[b] && [...around(a), ...around(b)].some(z => B.c[z])) return true; } return false; }
  const can = (B, R, w, hand) => [...new Set(hand)].some(k => Object.keys(places(B, R, w, k)).length > 0);
  function fewest(left) { const m = Math.min(...left); return left.map((k, s) => k === m ? s : -1).filter(s => s >= 0); }

  return { W, H, KINDS, TOWERS, RULES, map, fresh, look, lay, places, room, can, fewest, tally, gardens, flood, around, beside, key, storeys, count };
})();
