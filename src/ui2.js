// ===== UI 2: drawing the game: the bar, the players, the words and buttons under the map, the hand, and the labels that float over the valley =====
const last = {}; function put(id, h){ if (last[id] === h) return false; last[id] = h; const el = $('#' + id); if (el) el.innerHTML = h; return true; }
const ln = (d, w = 2) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const SYM = {menu: ln('M4 7h16M4 12h16M4 17h16'), x: ln('M6 6l12 12M18 6L6 18', 2.3), back: ln('M9 6L4 11l5 5M4 11h10a6 6 0 0 1 0 12h-2'), turn: ln('M20 12a8 8 0 1 1-2.500-5.800M20 3v5h-5', 2.3), trash: ln('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'), bulb: ln('M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.700.600 1 1.300 1 2.100h5c0-.800.300-1.500 1-2.100A6 6 0 0 0 12 3z'),
  gear: ln('M12 8.500a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100'), ok: ln('M5 13l4.500 4.500L19 7', 2.6), star: '<path d="M12 3l2.700 5.900l6.300.700l-4.700 4.300l1.300 6.300L12 17l-5.600 3.200l1.300-6.300L3 9.600l6.300-.700z" fill="currentColor"/>', share: ln('M12 15V4M8 7l4-4l4 4M6 12H5v8h14v-8h-1')};
const ic = (k, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${SYM[k] || ''}</svg>`;
const btn = (act, t, s = '', c = '', x = '') => `<button class="btn ${c}" data-act="${act}" ${x}>${t}${s ? `<small>${s}</small>` : ''}</button>`;
const sw = (on, act, l, x = '') => `<button class="swt ${on ? 'on' : ''}" data-act="${act}" ${x} role="switch" aria-checked="${!!on}" aria-label="${l}"></button>`;
const wide = () => innerWidth > innerHeight * 1.08, corner = () => !!(window.__sbox && window.__sbox.h), tileN = k => PIC.label(k), Cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;

// ---------- the tile in the hand ----------
// The state a tile is tried on: the real one on your turn; while others play, the same land as if it were your turn, so you can plan
const mayBuild = () => mineNow() && !isTable() && (S.ask.k === 'place' || S.ask.k === 'more');
function planS(){ const w = me(); if (!w || !S || S.over || playing || V !== S || !sees(w)) return null; if (mayBuild()) return S; if (S.cur === w && S.ask.k !== 'place') return null; return Object.assign({}, S, {on: w, cur: w, ask: {k: 'place', w}}); }
const handNow = () => { const w = me(); return w && sees(w) && V.hand[w] ? V.hand[w] : null; };
const spotOf = (s, dir, flip) => { const a = flip ? E.step(s, (dir + 2) % 4) : s; return {a, b: a < 0 ? -1 : E.step(a, dir)}; };
function held(){ const st = planS(); if (!st || ui.k == null) return null; const kind = st.hand[st.cur][ui.k]; if (kind == null) return null; const o = {st, kind, dir: ui.dir, a: null}; const s = ui.s != null ? ui.s : ui.hover; if (s == null) return o;
  const {a, b} = spotOf(s, ui.dir, ui.s != null && ui.flip); o.s = s; o.why = a < 0 || b < 0 ? 'off' : E.why(st, kind, a, ui.dir); if (a >= 0 && b >= 0) { o.a = a; o.b = b; } o.code = o.why ? null : E.enc(kind, a, ui.dir); return o; }
// every way this tile can lie with one half on space s, in the order the turn button goes through them
function waysAt(st, kind, s){ const o = [], twin = E.KINDS[kind][0] === E.KINDS[kind][1]; for (const flip of twin ? [false] : [false, true]) for (let d = 0; d < 4; d++) { const {a, b} = spotOf(s, d, flip); if (a >= 0 && b >= 0 && !E.why(st, kind, a, d)) o.push({flip, dir: d}); } return o; }
const memo = (f) => { let k = null, v; return (...a) => { const n = a.join('|') + '|' + (S && S.v) + (G && G.gid) + (S && S.cur); if (n !== k) { k = n; v = f(...a); } return v; }; };
const canGo = memo((kind, w) => { const st = planS(); return st ? E.places(st.map, st.b, [kind]) : []; });
const aboutNow = memo((code) => { const h = held(); if (!h) return null; const st = h.st; try { return DEEP.about(st, code, nmy); } catch (e) { const n = E.apply(st, code), left = {}; for (const w of E.seatsOf(st)) if (E.left(st, w) !== E.left(n, w)) left[w] = [E.left(st, w), E.left(n, w)]; return {t: 'Plant it here', lines: n.fx.map(f => said(f, n)).filter(Boolean).slice(1, 4), left}; } });

// ---------- the bar and the players ----------
const watching = () => !!(G.oneSeat && !oneHere() && !isTable());      // somebody else plays every seat just now
function status(){ if (V.over) return 'The game is over'; const w = V.cur; if (!w) return ''; if (V.ask && V.ask.k === 'next') return 'This map is done'; if (isNet() && isOpen(G, w)) return 'Waiting for a player'; if (watching()) return `${whose(w)} turn`; if (nm(w) === 'You' || !shared() && w === me() && !isTable()) return 'Your turn'; return `${whose(w)} turn`; }
function topHTML(){ const r = E.rounds(V.x), n = V.deck.length;
  return `<div class="bar"><button class="ib" data-act="menu" aria-label="Menu">${ic('menu')}</button><div class="ttl"><b>${status()}</b><span>${watching() ? 'You’re watching' : (isTable() ? 'Table · ' : '') + E.MAPS[V.map].name + (r > 1 ? `, ${V.round + 1} of ${r}` : '')}</span></div><button class="pile ${ui.info && ui.info.k === 'pile' ? 'at' : ''}" data-act="pile" aria-label="${sN(n, 'tile')} in the pile"><i></i>${n}</button>${linkDot()}${undoB()}</div>
  <div class="pls n${V.n}">${seats().map(w => { const l = E.left(V, w), g = V.b.v.filter(o => o === E.idx(w)).length; return `<button class="pl ${w === V.on && !V.over ? 'on' : ''} ${ui.info && ui.info.k === 'seat' && ui.info.w === w ? 'at' : ''}" style="--h:${HUE[w]};--f:${FILL[w]}" data-act="seatinfo" data-s="${w}" aria-label="${nm(w)}, ${sN(l, 'tower')} left, ${sN(g, 'village')}">${PIC.emblem(w)}<b>${nm(w)}</b><span class="tw">${l}${PIC.towerPic(w, 1, 19)}</span>${E.rounds(V.x) > 1 && V.past.length ? `<small>+${V.over ? V.sum[w] - l : V.sum[w]}</small>` : ''}</button>`; }).join('')}</div>${netBar()}`; }

// A title or a name that is too long for its place is written smaller, never cut off
function putTop(){ if (!put('top', topHTML())) return; for (const e of $$('.ttl b, .ttl span, .pl b')) { let f = parseFloat(getComputedStyle(e).fontSize) || 16; while (e.scrollWidth > e.clientWidth && f > 10.5) e.style.fontSize = (f -= .5) + 'px'; } }

// ---------- words and buttons under the map ----------
const moves = left => Object.keys(left || {}).length ? `<span class="ch">${seats().filter(w => left[w]).map(w => { const [a, b] = left[w]; return `<span class="ba ${b < a ? 'dn' : 'up'}" style="--h:${HUE[w]}" aria-label="${nm(w)}: from ${a} to ${sN(b, 'tower')} left">${PIC.emblem(w)}${a}<i aria-hidden="true">→</i><b>${b}</b></span>`; }).join('')}</span>` : '';
const card = (t, lines, b, x = '', side = '') => `<div class="pre ${x}" role="status"><div class="pt">${side ? `<div class="th"><b>${t}</b>${side}</div>` : t ? `<b>${t}</b>` : ''}${lines}</div>${b ? `<div class="pb">${b}</div>` : ''}</div>`;
const small = L => L.filter(Boolean).map(t => `<small>${/[.!?] /.test(t) && !/[.!?]$/.test(t) ? t + '.' : t}</small>`).join('');
const turnBtn = (c = '') => `<button class="btn sq ${c}" data-act="turn" aria-label="Turn the tile">${ic('turn')}<small>Turn</small></button>`, noBtn = `<button class="btn sq no" data-act="unpick" aria-label="Put it back">${ic('x')}<small>Back</small></button>`;
const whyNot = h => { try { return DEEP.why(h.why, h.st, h.a == null ? null : 'p' + h.kind + h.a.toString(36).padStart(2, '0') + h.dir, nmy); } catch (_) { return {off: 'It would lie over the edge or on something that can’t be planted.', built: 'Something is planted there already.', alone: 'It has to touch something that is planted.', greats: 'It would join two great gardens, and those can never be joined.', tie: 'It would join gardens whose owners bring the same number of spaces, so nobody could own it.'}[h.why] || ''; } };
function placeHTML(h){
  const mine = mayBuild(), wait = !mine ? `<button class="btn" disabled>${watching() ? `${nm(G.oneSeat)} plays every seat` : 'Not your turn yet'}</button>` : '';
  if (h.s == null) return card(`${Cap(tileN(h.kind))}`, small([canGo(h.kind, me()).length ? 'Touch a glowing space, or drag the tile there.' : 'There’s no place for this tile now.']), noBtn, 'hold');
  if (h.why) { const other = waysAt(h.st, h.kind, h.s).length; return card('Not like this', small([whyNot(h), other ? 'It fits here another way round.' : '']), turnBtn(other ? 'main' : '') + noBtn, 'bad'); }
  const o = aboutNow(h.code) || {t: '', lines: [], left: {}}, L = o.lines || [];
  return card(o.t || 'Plant it here', small(prefs.explain ? L : L.slice(0, 1)) + (ui.note ? `<small class="nt">${ui.note}</small>` : ''), (mine ? btn('build', 'Build', '', 'main') : wait) + (ui.idea >= 0 ? `<button class="btn sq no" data-act="idealist" aria-label="All ideas">${ic('bulb')}<small>Ideas</small></button>` : noBtn), 'go', moves(o.left));
}
function infoHTML(){ const i = ui.info; if (!i) return ''; let o = null; try { if (i.k === 'garden') { const g = E.garden(V, i.at); if (!g) return ''; o = g.w ? DEEP.garden(V, g.i, nmy) : {t: `A ${PLANT[g.plant]} patch`, lines: ['Nobody owns a single planted space. Plant more of it alongside to start a garden.']}; } else if (i.k === 'village') o = DEEP.village(V, i.v, nmy); else if (i.k === 'pile') { const n = V.deck.length; o = {t: 'The pile', lines: [n ? `${sN(n, 'tile')} ${n === 1 ? 'lies' : 'lie'} in it, face down.` : 'It’s empty. Everybody plays on with the tiles they hold.', V.show && V.show.some(k => k != null) ? 'The tiles that lie face up aren’t counted.' : '', n ? 'When it’s empty, you play on with the tiles you hold.' : '']}; } else if (i.k === 'gate') o = {t: 'A wind gate', lines: [V.x & E.X.GATES ? 'Cover it with a tile and you may place a second one straight away, once a turn.' : '']}; else o = seatInfo(i.w); } catch (_) { return ''; }
  return card(o.t, small(o.lines), `<button class="btn sq no" data-act="uninfo" aria-label="Close">${ic('x')}</button>`, 'inf'); }
function seatInfo(w){ const g = gardensOf(V).filter(q => q.w === w), gr = g.filter(q => q.towers > 1).length, v = V.b.v.filter(o => o === E.idx(w)).length, past = V.past.length && !V.over ? `Left over from earlier maps: ${V.sum[w]}.` : ''; return {t: `${nm(w)}, house of ${HOUSE[w]}`, lines: [`${sN(E.left(V, w), 'tower')} left to build.`, `${g.length ? sN(g.length, 'garden') : 'No gardens yet'}${gr ? `, ${gr} of them great` : ''}. ${v ? sN(v, 'village') : 'No villages'}.`, past, bot(w) ? `Computer player, ${lv(G.bots[w])[0].toLowerCase()}.` : '']}; }
function openRow(act){ if (!V.show) return ''; const L = act ? legalNow() : []; return `<div class="open ${act ? 'ask' : ''}">${V.show.map((k, i) => k == null ? '<span class="ot none"></span>' : act ? `<button class="ot can ${ui.pre === 'd' + i ? 'picked' : ''}" data-act="pick" data-k="d${i}" ${L.includes('d' + i) ? '' : 'disabled'} aria-label="${Cap(tileN(k))}, face up">${PIC.tile(k, 0, 30)}</button>` : `<span class="ot">${PIC.tile(k, 0, 17)}</span>`).join('')}${act ? `<button class="ot deckb can ${ui.pre === 'd3' ? 'picked' : ''}" data-act="pick" data-k="d3" ${L.includes('d3') ? '' : 'disabled'} aria-label="The pile, ${sN(V.deck.length, 'tile')}"><b>${V.deck.length}</b><small>unknown</small></button>` : ''}</div>`; }
function nowText(){ const w = S.cur; try { return DEEP.now(S, w, nmy) || ''; } catch (_) { return ''; } }
const sayBox = (t, sub, b = '') => t || b ? `<div class="say">${t ? `<span>${t}${sub && sub !== t ? `<small>${sub}</small>` : ''}</span>` : ''}${b ? `<div class="yn">${b}</div>` : ''}</div>` : '';
function askHTML(){
  if (ui.cap) return sayBox(ui.cap); if (V.over) return sayBox('', '', btn('scores', 'See the result', '', 'main')); const w = V.cur, a = S.ask; if (!w || !a) return '';
  if (!live()) { if (isNet() && isOpen(G, w)) return sayBox('Waiting for a player', `The code is <b class="code">${G.gid}</b>`, btn('link', 'Invite')); if (playing || V !== S) return ''; if (isTable()) return sayBox(`${nm(w)} ${a.k === 'draw' || a.k === 'end' ? 'finishes the turn' : 'builds on their own device'}`); return sayBox(`${nm(w)} ${nm(w) === 'You' ? 'are' : 'is'} ${bot(w) ? 'thinking…' : 'choosing…'}`, handNow() && prefs.explain ? 'You can try out your tiles meanwhile.' : ''); }
  const who = isTable() || shared() ? nm(w) + ': ' : '', low = t => who && t ? who + (/^(You|I)\b/.test(t) ? t : t[0].toLowerCase() + t.slice(1)) : t, ex = prefs.explain ? nowText() : '';
  if (a.k === 'place') return sayBox(low('Pick up one of your tiles'), ex);
  if (a.k === 'more') return sayBox(low('The gate lets you build again'), ex, btn('code', 'No second tile', '', '', 'data-k="n"'));
  if (a.k === 'end') return sayBox('', '', btn('code', 'End your turn', 'No tiles are left to draw', 'main', 'data-k="e"'));
  if (a.k === 'next') return sayBox('', '', btn('code', `On to ${E.MAPS[nextMap()].name}`, `Map ${S.round + 2} of ${E.rounds(S.x)}`, 'main', 'data-k="w"') + btn('scores', 'So far'));
  if (a.k === 'draw') { if (!S.show) return sayBox('', '', btn('code', 'Draw a tile', S.need > 1 ? `${S.need} to draw` : 'This ends your turn', 'main', 'data-k="d3"')); const k = ui.pre && legalNow().includes(ui.pre) ? ui.pre : null;
    return `${sayBox(low(S.need > 1 ? `Take a tile, ${S.need} to go` : 'Take a tile'), ex && !k ? ex : '')}${openRow(true)}${k ? `<div class="yn">${btn('code', k === 'd3' ? 'Take an unknown one' : `Take ${tileN(S.show[+k[1]])}`, '', 'main', `data-k="${k}"`)}</div>` : ''}`; }
  return '';
}
const nextMap = () => { const L = Object.keys(E.MAPS); return L[(L.indexOf(S.map) + 1) % L.length]; };
function ideasHTML(){ const L = ui.ideas; if (L === 'wait') return card('Looking at the valley…', ''); return `<div class="ideas"><div class="ih"><b>${L.length ? 'Some ideas' : 'No ideas just now'}</b><small>They only point. You decide.</small><button class="btn sq no" data-act="noideas" aria-label="Close">${ic('x')}</button></div>${L.map((o, i) => `<button class="idea" data-act="idea" data-i="${i}"><i>${i + 1}</i>${PIC.tile(+o.code[1], 0, 19)}<span>${o.why.replace(/ It also .*$/, '<u>$&</u>')}</span></button>`).join('')}</div>`; }
function panelHTML(){
  if (gate()) return `<div class="gate" style="--h:${HUE[V.cur]}">${PIC.emblem(V.cur)}<p>Pass the device to <b>${nm(V.cur)}</b></p><button class="btn main" data-act="mine">I’m ${nm(V.cur)}</button></div>`;
  const les = G.lesson ? lessonHTML() : '', h = held(); if (ui.ideas && ui.idea < 0) return les + ideasHTML();
  if (h) return les + placeHTML(h); const inf = infoHTML(); if (inf) return les + inf; return les || (V.show && !(mineNow() && S.ask.k === 'draw') && !ui.cap ? askHTML() + openRow() : askHTML());
}
// A button that has only just come up under the finger doesn't count yet: the second tap of a double tap on "Build" would draw a tile
let panK = '', panT = 0; const early = () => performance.now() - panT < LOOK_MS;
function drawPanel(){ put('panel', panelHTML()); const m = $('#panel .btn.main'), k = m ? JSON.stringify(m.dataset) : ''; if (k !== panK) { panK = k; panT = performance.now(); } tight(); }
// Words never lie over the map, and beside it a card never pushes its own buttons out of view. What would is set smaller, then smaller still, and at last a card's sentences run on from one another; a lesson makes way for the card of the tile just laid down, unless it has something to say about it; and of three long ideas the last one goes
let mapEnd = 0; function tight(last){ const p = $('#panel'), side = wide(), B = [...p.children].filter(e => e.matches('.pre, .less, .ideas')), over = () => side ? p.scrollHeight > p.clientHeight + 1 : mapEnd && $('#hand').getBoundingClientRect().top - 1 - p.offsetHeight < mapEnd; for (const e of p.children) e.classList.remove('lng', 'brief', 'fold', 'flow'); if (!B.length || side && !p.querySelector('.pre')) return;
  for (const k of side && innerHeight <= 450 ? ['fold'] : B.length > 1 ? ['lng', 'brief', 'fold', 'flow'] : ['lng', 'brief', 'flow']) if (over()) for (const e of B) e.classList.add(k);
  if (last && Array.isArray(ui.ideas) && ui.idea < 0 && ui.ideas.length > 2 && over()) { ui.ideas = ui.ideas.slice(0, 2); put('panel', panelHTML()); tight(); } }

// ---------- the hand ----------
function handList(){ const w = me(), h = !gate() && handNow(); if (!h || !h.length || V.over) return null; const st = planS(); return h.map((kind, k) => ({kind, dir: ui.k === k ? ui.dir : BD().dirOnMap(0), sel: ui.k === k, can: !st || canAny(kind)})); }
const canAny = kind => { const c = canAny.c || (canAny.c = {}), k = S.v + G.gid + me(); if (c.k !== k) { canAny.c = {k}; return canAny(kind); } return c[kind] === undefined ? c[kind] = E.places(S.map, S.b, [kind]).length > 0 : c[kind]; };
function deckHTML(L){ if (isTable()) return ''; const id = mineNow() && (S.ask.k === 'place' || S.ask.k === 'more') && !(G.lesson);
  return `<button class="ib hd ${id ? '' : 'off'}" data-act="ideas" ${id ? '' : 'aria-disabled="true"'} aria-label="Ideas">${ic('bulb')}<small>Ideas</small></button><div id="slabs" class="${L ? '' : 'none'}"></div><button class="ib hd ${ui.k == null ? 'off' : ''}" data-act="turn" ${ui.k == null ? 'aria-disabled="true"' : ''} aria-label="Turn the tile">${ic('turn')}<small>Turn</small></button>`; }

// ---------- putting it all on the page ----------
let handL = [];
function render(){
  const b = document.body; b.className = (ui.home ? 'in-home' : 'in-game') + (isTable() ? ' table' : '') + (G && !G.known ? ' waiting' : '') + (NEAR.on ? ' app' : '') + (v3() ? ' v3' : ' plain') + (wide() ? ' side' : ' up') + (corner() ? ' corner' : '') + (G && G.lesson ? ' lesson' : '') + (G && V && !ui.home && gate() ? ' gated' : ''); if (ui.home) { put('home', homeHTML()); renderLayer(); return; }
  if (!V) return; const L = handList(); handL = L || []; b.classList.toggle('nohand', !L); putTop(); drawPanel(); put('hand', deckHTML(L)); fitBoard(); tight(true); syncBoard(); const B = BD(); try { B.hand(L); } catch (e) { console.warn('hand', e); } drawPlace(); drawTags(); renderLayer(); if (G.lesson) pointOut();
}
// the held tile over the map, and every space that matters to what is being looked at
function drawPlace(){ const B = BD(), h = held(), m = []; let g = null; if (playing) { B.marks([]); B.ghost(null); return; }
  if (h) { if (h.a != null) g = {kind: h.kind, dir: h.dir, a: h.a, ok: !h.why, w: me()}; else if (drag && drag.mode === 'tile') g = {kind: h.kind, dir: h.dir, x: drag.x, y: drag.gy, w: me()};
    if (h.code) { const n = E.apply(h.st, h.code), done = new Set(); for (const c of [h.a, h.b]) { const q = E.garden(n, c); if (q && q.size > 1 && !done.has(q.i)) { done.add(q.i); m.push({cells: q.cells, look: 'garden', w: q.w}); } } n.fx.forEach(f => { if (f.k === 'take') m.push({cells: E.MAPS[V.map].vill[f.v].cells, look: f.w === me() ? 'gain' : 'lose', w: f.w}); }); }
    else if (h.s == null || h.why) { const s = new Set(); for (const c of canGo(h.kind, me())) { const t = E.dec(c); s.add(t.a); s.add(t.b); } if (s.size) m.push({cells: [...s], look: 'can'}); } }
  else if (ui.info) { const i = ui.info; if (i.k === 'garden') { const q = E.garden(V, i.at); if (q) m.push({cells: q.cells, look: q.w ? 'garden' : 'pick', w: q.w}); } else if (i.k === 'village') { m.push({cells: E.MAPS[V.map].vill[i.v].cells, look: 'pick'}); const seen = new Set(); for (const c of E.MAPS[V.map].vill[i.v].near) { const q = E.garden(V, c); if (q && q.w && !seen.has(q.i)) { seen.add(q.i); m.push({cells: q.cells, look: 'garden', w: q.w}); } } } else if (i.k === 'seat') { for (const q of gardensOf(V)) if (q.w === i.w) m.push({cells: q.cells, look: 'garden', w: q.w}); V.b.v.forEach((o, v) => { if (o === E.idx(i.w)) m.push({cells: E.MAPS[V.map].vill[v].cells, look: 'garden', w: i.w}); }); } }
  else if (V.by) { const f = lastPlace(); if (f) m.push({cells: [f.a, f.b], look: 'last', w: f.w}); }
  const t = G.lesson && lessonWaits() ? stepNow() : null; if (t && t.mark && t.mark.length && !(h && h.code)) m.push({cells: t.mark, look: 'hint'});
  B.marks(m); B.ghost(g); }
// what was built last, while it is still news
function lastPlace(){ for (let i = stack.length - 1; i >= Math.max(0, stack.length - 4); i--) { const f = (stack[i].fx || []).find(q => q.k === 'place'); if (f) return stack[i].round === V.round ? f : null; if ((stack[i].fx || []).some(q => q.k === 'undo' || q.k === 'next')) return null; } return null; }

// How much of the page the valley may use. Only sizes that don't change with the words count, so the view holds still.
let fitK = ''; function fitBoard(){ const top = $('#top').getBoundingClientRect(), hand = $('#hand').getBoundingClientRect(), W = innerWidth, H = innerHeight, side = wide(), pan = $('#probe').offsetHeight || 130, c = window.__sbox || {}, cr = c.h ? c.r || 0 : 0, cl = c.h ? c.l || 0 : 0; let F;
  if (side) { const col = $('#g').getBoundingClientRect(), sl = parseFloat(getComputedStyle($('#g')).getPropertyValue('--sl')) || 0; F = {x: 6 + sl, y: 6, w: Math.max(120, col.left - 12 - sl), h: H - 12}; } else { const y = Math.round(top.bottom) + 2, by = y < c.h, x = 4 + (by ? cl : 0), w = W - 4 - x - (by ? cr : 0), h = Math.max(140, Math.round((isTable() ? H - 96 : hand.top - pan) - top.bottom) - 4); F = {x, y, w, h: isTable() ? h : Math.min(h, Math.round(w * E.H / E.W) + 8)}; }      // room to spare stays below the map, for the words
  mapEnd = side ? 0 : F.y + F.h; const sb = $('#slabs'), r = sb && handL.length ? sb.getBoundingClientRect() : null, F2 = r && r.width > 20 ? {x: r.left, y: r.top, w: r.width, h: r.height} : null, k = JSON.stringify([F, F2, v3()]); if (k === fitK) return; fitK = k; const was = BD().turned; BD().frame(F); BD().frame2(F2); if (was !== BD().turned) { if (ui.k != null && ui.s == null) ui.dir = BD().dirOnMap(0); } }

// ---------- labels that stay on their places while the view moves ----------
let tagL = [];
function drawTags(){ const L = [], h = held(); if (!playing && V && !V.over) {
    if (h && h.a != null && !(drag && drag.mode)) L.push({at: h.a, b: h.b, k: 'turn', h: `<button class="pin rot" data-act="turn" aria-label="Turn the tile">${ic('turn')}</button>`});
    if (h && prefs.nums) { const ps = new Set(E.KINDS[h.kind]); for (const g of gardensOf(V)) if (g.w && ps.has(g.plant)) L.push({at: farCell(g, h), k: 'num', h: `<span class="pin num ${g.size >= E.GREAT ? 'gr' : ''}" style="--h:${HUE[g.w]}">${g.size}</span>`}); }
    if (Array.isArray(ui.ideas) && ui.idea < 0) ui.ideas.forEach((o, i) => { const t = E.dec(o.code); L.push({at: t.a, k: 'idea', h: `<button class="pin idp" data-act="idea" data-i="${i}" aria-label="Idea ${i + 1}">${i + 1}</button>`}); });
    const v = ui.info && ui.info.k === 'village' ? ui.info.v : null; if (v != null) { const t = E.tally(V, v); L.push({at: E.MAPS[V.map].vill[v].cells[0], k: 'tal', h: `<span class="pin tal">${seats().filter(w => t[w]).map(w => `<i style="color:${HUE[w]}">${PIC.emblem(w)}${t[w]}</i>`).join('') || 'Nobody yet'}</span>`}); } }
  { const t = G.lesson && lessonWaits() ? stepNow() : null; if (t && t.mark && t.mark.length && !(h && h.a != null)) L.push({at: t.mark[0], k: 'arrow', h: `<span class="arrow">${ARROW}</span>`}); }
  tagL = L; put('tags', L.map(o => o.h).join('')); placeTags(); }
// a garden's size stands on the planted space farthest from the tile in the hand, and never on the tower
function farCell(g, h){ const L = g.cells.filter(c => c !== g.at); if (h.a == null) return L.pop(); const d = (c, s) => Math.abs(c % E.W - s % E.W) + Math.abs((c / E.W | 0) - (s / E.W | 0)), f = c => Math.min(d(c, h.a), d(c, h.b)); return L.sort((p, q) => f(q) - f(p))[0]; }
// The turn button stands beside the tile, on the side where it hides the fewest gardens and villages: to the right if it can
function turnAt(o, p, r){
  const B = BD(), q = B.at(o.b) || p, by = f => f(q) > f(p) + 2 ? q : p, R = by(z => z.x), L = by(z => -z.x), D = by(z => z.y), U = by(z => -z.y), g = r + 26, card = $('.pre'), low = card ? card.getBoundingClientRect() : null, m = E.MAPS[V.map], near = [];
  for (let c = 0; c < m.terrain.length; c++) if ((V.b.c[c] || m.terrain[c] === 'v') && [o.at, o.b].some(s => Math.abs(c % E.W - s % E.W) < 4 && Math.abs((c / E.W | 0) - (s / E.W | 0)) < 4)) { const z = B.at(c); if (z) near.push(z); }
  const hides = ([x, y]) => (x < 24 || x > innerWidth - 24 || y < 24 || y > innerHeight - 24 || low && y + 23 > low.top && y - 23 < low.bottom && x + 23 > low.left && x - 23 < low.right ? 100 : 0) + near.filter(z => Math.hypot(z.x - x, z.y - y) < 23 + r * .9).length;
  return [[R.x + g, R.y], [L.x - g, L.y], [D.x, D.y + g], [U.x, U.y - g]].map(c => [hides(c), c]).reduce((a, b) => b[0] < a[0] ? b : a)[1];
}
function placeTags(){ const el = $('#tags'), B = BD(); if (!el || ui.home || !V) return; [...el.children].forEach((e, i) => { const o = tagL[i]; if (!o || o.at == null) { e.style.display = 'none'; return; } const p = o.k === 'arrow' || o.k === 'tal' ? B.top(o.at) : B.at(o.at); if (!p) { e.style.display = 'none'; return; } let x = p.x, y = p.y; const r = p.r || 16; if (o.k === 'turn') [x, y] = turnAt(o, p, r); if (o.k === 'arrow') y -= 30; if (o.k === 'tal') y -= 18; if (o.k === 'num') y += r * .35; x = Math.max(24, Math.min(innerWidth - 24, x)); y = Math.max(24, Math.min(innerHeight - 24, y)); e.style.display = ''; e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-50%)`; });
  const sb = $('#slabs'); if (sb && handL.length) { const r = sb.getBoundingClientRect(), h = handL.map((o, k) => { const p = B.handAt(k); return p ? `<button class="hb ${o.sel ? 'sel' : ''}" data-act="tile" data-k="${k}" style="left:${Math.round(p.x - r.left)}px;top:${Math.round(p.y - r.top)}px" aria-label="${Cap(tileN(o.kind))}${o.sel ? ', in your hand' : ''}" aria-pressed="${o.sel}"></button>` : ''; }).join(''); if (sb.dataset.h !== h) { sb.dataset.h = h; sb.innerHTML = h; } } }
let tagT = 0; const onValleyMove = () => { if (!tagT) tagT = requestAnimationFrame(() => { tagT = 0; placeTags(); }); };
