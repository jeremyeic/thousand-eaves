// ===== START: wake everything up, then open whatever this page was opened for =====
document.addEventListener('input', e => { if (e.target.id === 'myname') readName(); if (e.target.id === 'jcode') ui.jcode = e.target.value; const w = e.target.maxLength === 8 && e.target.closest('.who'); if (w) w.classList.toggle('full', e.target.value.length >= 8); });
document.addEventListener('keydown', e => { if (e.key !== 'Enter') return; if (e.target.id === 'jcode') DO.joingo(); else if (e.target.id === 'jname') DO.invgo(); else if (e.target.dataset && e.target.dataset.name) DO.rename(); });
try { SX.init(); sounds(); } catch (_) {}
addEventListener('appaudio', () => { try { sounds(); } catch (_) {} if (ui.sheet && ui.sheet.k === 'settings') renderLayer(); });
FLAT.init($('#flat'), {onMove: onValleyMove});
if (WD) try { ui.w3 = WD.init($('#world'), {gfx: prefs.gfx, still: RM, onMove: () => { if (!ui.home) onValleyMove(); }}) !== false; if (ui.w3) { WD.home(0); if (prefs.simple) WD.pause(true); } } catch (e) { console.warn('no 3D valley here', e); ui.w3 = false; }
listenBoard();
const relay2 = () => { if (WD && ui.w3) try { WD.resize(); } catch (_) {} FLAT.resize(); fitK = ''; if (!ui.home && V) { last.hand = last.top = ''; render(); } else render(); };
addEventListener('resize', relay2); addEventListener('sbox', relay2);
// Safari on a phone held sideways lays out what is fixed to the screen between the phone's edges first and widens it a moment later. No 'resize' comes, and the page itself keeps its size: so an empty sheet, fixed like everything here, is watched
if (self.ResizeObserver) { const f = document.createElement('i'); f.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none'; f.setAttribute('aria-hidden', 'true'); document.body.appendChild(f); const k = () => f.offsetWidth + 'x' + f.offsetHeight; let was = k(); new ResizeObserver(() => { if (k() !== was) { was = k(); relay2(); } }).observe(f); }
document.addEventListener('visibilitychange', () => { if (WD && ui.w3) WD.pause(document.hidden || prefs.simple); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fitK = last.top = ''; if (!ui.home && V) render(); });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || window.EA_SW)) navigator.serviceWorker.register('sw.js').catch(NOP);
// The app opens a game from its own list of games in progress
window.__openSaved = id => { const g = games[id]; if (!g || !g.known && g.role === 'local') return false; if (G && !ui.home) { if (G.gid === id) { closeSheet(); return true; } goHome(); } openGame(id); return true; };
// and deletes one, having asked by itself: the open game goes home first, anything else on the screen stays. The new list goes to the app at once
window.__deleteSaved = id => { const g = games[id]; if (!g || g.lesson || !Object.prototype.hasOwnProperty.call(games, id)) return false; if (G && G.gid === id && !ui.home) goHome(); if (ui.sheet && ui.sheet.del === id) { ui.pending = null; closeSheet(); } delGame(id); clearTimeout(tellT); appList(games); return true; };
window.__EA = {lessons: LESSONS, redraw: () => { render(); }, get S(){ return S; }, get V(){ return V; }, get G(){ return G; }, get games(){ return games; }, get stack(){ return stack; }, get playing(){ return playing; }, ui, prefs, act, canAct, sees, tableMay, openGame, goHome, legal: legalNow, held, onText, NET, NEAR, SND, SYNC, P, E, DO, AI: typeof AI !== 'undefined' ? AI : null, get board(){ return BD(); }, whyNotBack, drawing, set drawMs(v){ DRAW_MS = v; }}; window.NET = NET; window.NEAR = NEAR;
{ const q = new URLSearchParams(location.search), code = v => /^[0-9a-z]{5}$/.test(v || ''), j = (q.get('j') || '').toLowerCase(), g = q.get('g') || '', s = q.get('s') || '', h = q.get('h') || '', n = +q.get('n'), m = q.get('m') || 'a', x = parseInt(q.get('x') || '0', 32), o = q.get('open') || ''; if (g || j || o) try { history.replaceState(null, '', location.pathname); } catch (_) {}
  tellApp(); if (window.__appPlayer && !window.__appPlayer.name) tellName();      // the app takes it only while it has no name
  if (code(o) && games[o]) openGame(o);
  else if (code(g) && /^[A-D]$/.test(s) && /^[A-D]$/.test(h) && n > 1 && n <= 4 && P.SETS.includes(q.get('v') || 'a') && E.MAPS[m] && x >= 0 && x < 32) { if (!games[g]) games[g] = makeGame({gid: g, n, map: m, x, role: s === h ? 'host' : 'join', hostSeat: h, mySeat: s, known: true, roster: {[h]: {nonce: HOST}, [s]: {nonce: HOST}}, net: {internet: true, sound: false}}); else if (games[g].role !== 'local') games[g].net.internet = true; openGame(g); }
  else if (code(j) || code(g)) { const c = code(j) ? j : g; if (games[c]) openGame(c); else { ui.jcode = c; render(); if (myName) joinCode(c); else { ui.sheet = {k: 'invited', c}; renderLayer(); } } }
  else { const c = LS.get('cur', null); if (c && games[c]) openGame(c); else { SX.music('home'); render(); } } }
