// ===== UI 1: state on this device, who may see and do what, and playing moves out one by one =====
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches, NOP = () => {};
const LS = {get(k, d){ try { const v = localStorage.getItem('eaves.' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } }, set(k, v){ try { localStorage.setItem('eaves.' + k, JSON.stringify(v)); } catch (_) {} if (k === 'games') tellApp(); }};
let tellT = 0; const tellApp = () => { clearTimeout(tellT); tellT = setTimeout(() => appList(games), 250); };
const prefs = Object.assign({simple: false, hide: true, explain: true, nums: true, alerts: null, via: 'here', seen: {}, fx: true, music: true, haptic: true, gfx: 'auto', fast: false, lvl: 1, n: 2, map: 'a', x: 0, seats: {}, nseats: {}}, LS.get('prefs', {}) || {});
const savePrefs = () => LS.set('prefs', prefs);
const WD = typeof WORLD !== 'undefined' ? WORLD : null, SX = typeof SFX !== 'undefined' ? SFX : {init: NOP, unlock: NOP, play: NOP, music: NOP, on: NOP, musicOn: NOP, hold: NOP};
// Pocket Table's own Settings (games-ios/docs/LAYOUT.md, part 5): window.__appAudio = {fx, music} counts on top of the switches here. A website has none
const appSays = k => (window.__appAudio || {})[k] !== false, sounds = () => { SX.on(prefs.fx && appSays('fx')); SX.musicOn(prefs.music && appSays('music')); };
const snd = (n, o) => { try { SX.play(n, o); } catch (_) {} };
function hap(kind){ if (!prefs.haptic) return; try { if (NEAR.on) { window.webkit.messageHandlers.app.postMessage({op: 'haptic', kind}); return; } } catch (_) {} try { if (navigator.userActivation && navigator.userActivation.hasBeenActive && navigator.vibrate) navigator.vibrate({light: 8, medium: 18, ok: [12, 40, 18]}[kind] || 10); } catch (_) {} }

// S is the real state, always up to date. V is what the screen shows: it follows S as each move is played out.
let games = LS.get('games', {}) || {}, G = null, S = null, V = null, stack = [], applied = 0, myName = LS.get('name', '');
// One name for every game in Pocket Table (games-ios/docs/LAYOUT.md, part 6): window.__appPlayer = {name} is this player's own name here, cleaned like the name box, and an appplayer event says it changed.
// What the player types here goes to the app once they pause, never an empty name, and never a name the app has just sent. What the app sends while they type is older than what they type. A website has none of this
let nameT = 0, told = null;
const appName = () => P.cleanName((window.__appPlayer || {}).name || ''), tellName = () => { clearTimeout(nameT); nameT = 0; if (!APPH || !window.__appPlayer || !myName || myName === told) return; told = myName; try { APPH.postMessage({op: 'name', name: myName}); } catch (_) {} };
const setName = v => { v = P.cleanName(v); if (v === myName) return; myName = v; LS.set('name', v); clearTimeout(nameT); nameT = setTimeout(tellName, 700); };
const takeName = () => { const v = appName(); if (!v) { told = null; return; } if (nameT) return; told = v; if (v !== myName) { myName = v; LS.set('name', v); for (const e of $$('#myname, #jname')) { e.value = v; const w = e.closest('.who'); if (w) w.classList.toggle('full', v.length >= 8); } } };
takeName(); addEventListener('appplayer', takeName); addEventListener('pagehide', () => { if (nameT) tellName(); });
// The tile in the hand: ui.k which one, ui.dir which way it points, ui.s the space it was put on, ui.flip whether its second half is on that space
const ui = {home: true, sheet: null, w3: false, open: -1, toastQ: [], over: false, overSeen: null, cap: '', lastMe: null, joining: null, invite: null, jcode: '', nearBox: false, asTable: false, quietUntil: 0, quietCap: 0,
  k: null, dir: 0, s: null, flip: false, pre: null, info: null, ideas: null, idea: -1, n: prefs.n, x: prefs.x, map: prefs.map, via: prefs.via === 'sound' ? 'here' : prefs.via, seenPast: 0};
if (!E.MAPS[ui.map] && ui.map !== '?') ui.map = 'a';
// "Report a problem": what somebody needs to see it happen again. The moves lead to exactly this valley. What only lets a device into a seat, or sends alerts to a device (this one's too: sentA; and what others sent before the game is known: held), stays here
REPORT.setup({game: 'eaves', name: () => myName, state: () => { let game = null; if (G) { const {alertIds, nonce, roster, sentA, held, ...g} = G; game = {...g, waiting: held ? held.length : 0, sentA: sentA && sentA !== '-' ? 'set' : sentA, seated: Object.keys(roster || {})}; }
  return {home: !!ui.home, sheet: ui.sheet && ui.sheet.k || null, over: !!ui.over, held: ui.home ? null : {k: ui.k, dir: ui.dir, at: ui.s, pre: ui.pre, info: ui.info}, playing, ask: S && S.ask, check: S ? P.stateHash(S) : null, view: v3() ? '3D' : 'simple', prefs, game, count: Object.keys(games).length}; }});

// ---------- who is who ----------
const HUE = {A: '#2fb894', B: '#b765d6', C: '#f2ead6', D: '#e9b95a'}, FILL = {A: '#2fb894', B: '#b765d6', C: '#f2ead6', D: '#33323f'}, HOUSE = {A: 'Jade', B: 'Plum', C: 'Ivory', D: 'Ink'}, PLANT = ['', 'maple', 'grain', 'iris'];
const seats = () => E.seatsOf(V || S), bot = s => !!(G && G.bots && G.bots[s] != null), isNet = () => !!(G && G.role !== 'local'), isTable = () => !!(G && G.table);
const people = () => seats().filter(s => !bot(s)), oneHere = () => !!(G && G.oneSeat && G.oneSeat === G.mySeat), shared = () => !!(G && (G.role === 'local' || oneHere()) && people().length > 1);        // several people on this device
const me = () => !G ? null : isNet() && !oneHere() ? G.mySeat : shared() ? (V.cur && !bot(V.cur) ? V.cur : ui.lastMe || people()[0]) : people()[0];
// The table device plays only what everybody may see: never a tile out of somebody's hand.
const tableMay = c => c[0] !== 'p';
const canAct = () => !S || !G || S.over || !S.cur || bot(S.cur) ? false : G.role === 'local' || oneHere() ? true : isTable() ? !isOpen(G, S.cur) && S.ask.k !== 'place' : !G.oneSeat && S.cur === G.mySeat;
const live = () => !playing && V === S && canAct();
// May this screen show w's tiles? On a shared device only on that player's turn, after they have said they're holding it.
const sees = w => !!V && !!w && !isTable() && (!!V.over || (shared() ? w === V.cur && (!prefs.hide || ui.open === w) : w === me()));
const gate = () => !!V && shared() && prefs.hide && !V.over && !!V.cur && !bot(V.cur) && ui.open !== V.cur && !playing && V.ask.k !== 'next' && !(G.lesson);
const nm = w => esc(G && G.names[w] || w), whose = w => nm(w) === 'You' ? 'Your' : nm(w) + (/s$/i.test(nm(w)) ? '’' : '’s'), vb = (w, v) => nm(w) === 'You' ? v : v + 's', sN = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
// On a player's own screen the words speak to them, whatever name they gave
const mine1 = w => !!w && !!G && !!V && !shared() && !isTable() && w === me(), nmy = w => mine1(w) ? 'You' : nm(w);
const legalNow = () => live() && !gate() ? E.legal(S).filter(c => !isTable() || tableMay(c)) : [];
const mineNow = () => live() && !!S.ask && !gate(), v3 = () => !!(WD && ui.w3 && !prefs.simple), BD = () => v3() ? WD : FLAT;

// ---------- what the board is told to show ----------
const dayOf = st => { return Math.max(0, Math.min(1, Math.max(...E.seatsOf(st).map(w => 1 - E.left(st, w) / E.start(st, w))))); };
const gardensOf = st => { const o = new Map(); st.b.p.forEach((i, c) => { if (i < 0) return; let g = o.get(i); if (!g) { const q = st.b.pr[i]; o.set(i, g = {i, plant: q[0], w: q[1] < 0 ? null : E.SEATS[q[1]], towers: q[2], size: q[3], at: q[4], cells: []}); } g.cells.push(c); }); return [...o.values()]; };
const model = st => ({map: st.map, gates: !!(st.x & E.X.GATES), c: st.b.c, gardens: gardensOf(st), v: st.b.v.map(o => o < 0 ? null : E.SEATS[o]), on: st.on, day: st.over ? 1 : dayOf(st), over: st.over ? st.over.win : null});
const moodOf = st => { if (st.over) return 'night'; const d = dayOf(st); return d < .3 ? 'dawn' : d < .6 ? 'day' : d < .82 ? 'dusk' : 'night'; };

// ---------- playing moves out ----------
const Q = []; let playing = false, tok = 0, hurryF = NOP;
const wait = ms => new Promise(r => { const t = setTimeout(r, ms * (prefs.fast ? .45 : 1)); hurryF = () => { clearTimeout(t); r(); }; });
const hurry = () => { if (!playing) return; try { BD().rush(); } catch (_) {} hurryF(); };              // a finger on the valley hurries what is being shown, one thing at a time
const said = (f, st, who = nmy) => { try { return DEEP.said(f, st || V, who) || ''; } catch (_) { return ''; } };
const CUE = {place: f => ['place', {plant: E.KINDS[f.kind][0]}], grow: f => ['grow', {n: f.to}], join: () => ['join'], back: () => ['back'], tower: f => ['tower', {n: f.n}], take: () => ['take'], gate: () => ['gate'], draw: () => ['draw'], pass: () => ['pass'], next: () => ['next'], over: f => ['over', {n: f.win.includes(me()) || isTable() || shared() ? 1 : 0}]};
const panOf = at => { try { const p = at == null ? null : BD().at(at); return p ? Math.max(-.7, Math.min(.7, (p.x / innerWidth * 2 - 1) * .7)) : 0; } catch (_) { return 0; } };      // a sound comes from where it happens
const DUR = {place: 560, grow: 60, join: 640, back: 420, tower: 560, take: 620, gate: 640, draw: 240, pass: 700, next: 1500, over: 2600};
async function pump(){
  if (playing) return; playing = true; const t = tok;
  while (Q.length && t === tok) {
    const N = Q.shift(), was = V; V = N; render();
    for (const f of N.fx) {
      if (t !== tok) return; const c = CUE[f.k]; if (c) { const [k, o] = c(f), pan = panOf(f.at != null ? f.at : f.k === 'take' ? E.MAPS[N.map].vill[f.v].cells[0] : f.a), two = f.k === 'place' && E.KINDS[f.kind]; snd(k, {...o, pan}); if (two && two[0] !== two[1]) snd(k, {...o, plant: two[1], v: .6, pan}); } if (f.k === 'place' || f.k === 'over') hap('medium');
      const cap = said(f, N); if (cap && f.k !== 'draw') { ui.cap = cap; drawPanel(); }
      const ms = RM ? Math.min(160, DUR[f.k] || 0) : DUR[f.k] || 0; if (f.k === 'draw' && Q.length) { await wait(ms / 2); continue; }
      const shown = Promise.resolve().then(() => BD().play(Object.assign({st: N, was}, f))).catch(NOP); await (prefs.fast || RM ? wait(ms).then(() => { try { BD().rush(); } catch (_) {} }) : Promise.race([Promise.all([shown, wait(ms)]), sleep(5000)]));
    }
    if (t === tok) { modK = ''; syncBoard(false, true); }
  }
  if (t !== tok) return; playing = false; ui.cap = ''; render(); after();
}
function jump(){ tok++; Q.length = 0; playing = false; ui.cap = ''; S = V = stack[stack.length - 1]; clearPick(); try { BD().rush(); } catch (_) {} modK = ''; syncBoard(true); saveStore(); render(); after(); }
let modK = ''; function syncBoard(quiet, force){ if (!V || playing && !force) return; const m = model(V), k = JSON.stringify([m.map, m.gates, m.c, V.b.p, V.b.pr, m.v, m.on, m.day, m.over]); if (k === modK) return; modK = k; try { BD().sync(m, {quiet: !!quiet}); } catch (e) { console.warn('board', e); } }

function clearPick(){ ui.k = ui.s = ui.pre = ui.info = ui.ideas = null; ui.idea = -1; ui.flip = false; ui.hover = null; ui.at = 0; }
// ---------- the end of a turn ----------
// With nothing to choose the new tile is drawn by itself, and a turn without a tile left to draw ends by itself. Until then the building can be taken back, so this is how long Undo is there.
// The table only steps in when the device that built has gone away. render() starts the clock, so it runs however this moment is reached
let DRAW_MS = 2000, drawT = 0, drawS = null; const oneDraw = () => !!S && !!S.ask && (S.ask.k === 'draw' || S.ask.k === 'end') && E.legal(S).length === 1, drawing = () => !!drawT && drawS === S;
function drawSoon(){ const on = !ui.home && live() && !G.lesson && !gate() && oneDraw(); if (on && drawS === S) return; clearTimeout(drawT); drawT = 0; drawS = null; if (!on) return; drawS = S; drawT = setTimeout(drawNow, isTable() ? DRAW_MS * 4 : canUndo() ? DRAW_MS : 350); }
function drawNow(){ const s = drawS; clearTimeout(drawT); drawT = 0; if (!s || s !== S || ui.home || !live()) { drawS = null; return; } if (quiet()) { drawT = setTimeout(drawNow, 900); return; } act(E.legal(S)[0]); }
// Whoever builds and puts the device away at once has finished the turn: the others don't wait for the clock
function endTurn(){ for (let i = 0; i < 4 && S && G && !G.lesson && !ui.home && !isTable() && canAct() && oneDraw(); i++) { if (playing || V !== S) jump(); if (!drawing() || quiet()) return; const s = S; drawNow(); if (S === s) return; } }
document.addEventListener('visibilitychange', () => { if (document.hidden) endTurn(); }); addEventListener('pagehide', endTurn);

let botT = 0, botOff = null, turnSeen = '';
function after(){                                               // things that wait until the valley is still
  if (!S || ui.home || playing || V !== S) return; try { SX.music(moodOf(S)); } catch (_) {} if (G.lesson) return lessonAfter();
  if (S.over) { if (ui.overSeen !== G.gid) { ui.overSeen = G.gid; ui.over = true; renderLayer(); } return; }
  if (!bot(S.cur)) {
    if (!shared() || ui.open === S.cur) ui.lastMe = S.cur; const k = S.cur + ':' + S.round + ':' + S.deck.length + S.ask.k;
    if (canAct() && S.ask.k === 'place' && k !== turnSeen) { turnSeen = k; if (S.v) { snd('your'); hap('light'); } }
    return; }
  clearTimeout(botT); if (botOff) { botOff(); botOff = null; } if (quiet()) { botT = setTimeout(after, 900); return; }
  // the host's device plays the computer players; if it stays silent another one does (the same move: they count steps, not time)
  const lead = G.role === 'local' || (G.oneSeat ? oneHere() : G.role === 'host'), wait0 = lead ? 0 : isTable() ? 9000 : 5000 + 1500 * Math.max(0, seats().indexOf(G.mySeat)), g = G, s = S, w = S.cur;
  botT = setTimeout(() => { if (G !== g || S !== s || ui.home) return; const done = c => { botOff = null; if (G !== g || S !== s || ui.home) return; const L = E.legal(s); commit(L.includes(c) ? c : plain(s, L)); };
    try { botOff = AI.moveAsync(AI.view(s, w), g.bots[w], done); } catch (e) { console.warn('computer player', e); done(); } }, (S.ask.k === 'place' ? RM ? 200 : 520 : S.ask.k === 'next' ? 2600 : 160) * (prefs.fast ? .4 : 1) + wait0);
}
// a plain stand-in for when the computer player can't answer: the place that leaves it with the fewest towers
function plain(s, L){ if (L[0][0] !== 'p') return L[(s.v * 7) % L.length]; const w = s.cur; let best = L[0], n = 1e9; for (let i = 0; i < L.length; i += Math.max(1, L.length >> 6)) { if (L[i] === 'n') continue; const k = E.left(E.apply(s, L[i]), w); if (k < n) { n = k; best = L[i]; } } return best; }
function commit(code){ const before = S; stack = P.step(stack, code); G.moves.push(code); applied = G.moves.length; S = stack[stack.length - 1]; clearPick(); Q.push(S); sendMove(before); saveStore(); pump(); }
function act(code){ if (!live() || !legalNow().includes(code)) { snd('no'); return false; } if (G.lesson && !lessonMay(code)) return false; hap('light'); if (G.lesson) lessonMoved(code); commit(code); return true; }
let toastT = 0; function toast(t, p){ ui.toastQ.push({t, p: p || ''}); if (ui.toastQ.length > 3) ui.toastQ.shift(); nextToast(); }
function nextToast(){ clearTimeout(toastT); renderLayer(); if (ui.toastQ.length) toastT = setTimeout(() => { ui.toastQ.shift(); nextToast(); }, ui.toastQ[0].p ? 4600 : 2400); }
