// ===== UI 4: fingers, mouse and keys on the valley. A touch shows, a button does. Every drag also works as touches. =====
// WORLD (or FLAT) says what is under a finger; it knows no rules. A tile only reaches the land through act(code).
const fingers = new Map(), LIFT = 58; let drag = null, pinch = 0, backT = 0, strayedNow = false, ate = 0;
const pickAt = (x, y) => { try { return BD().pick(x, y); } catch (_) { return null; } };
const canHold = () => !!planS() && !gate() && !ui.home;

// ---------- picking up, putting down, turning ----------
function takeTile(k){ const st = planS(); if (!st && mineNow() && S.ask.k !== 'next') { snd('no'); ui.toastQ.length = 0; toast(S.ask.k === 'end' ? 'End your turn first' : 'Draw first', 'You have built already. This tile is for your next turn.'); return; } if (!st || st.hand[st.cur][k] == null) return snd('no'); if (ui.k === k) return ui.s == null ? turnTile() : (ui.s = null, ui.note = '', snd('lift'), render()); const keep = ui.s; clearPick(); ui.k = k; ui.dir = BD().dirOnMap(0); snd('lift'); hap('light'); if (keep != null && !waysAt(st, st.hand[st.cur][k], keep).length) ui.s = null; else if (keep != null) putAt(keep, true); render(); }
function putAt(s, quiet){
  const h = held(); if (!h) return; const L = waysAt(h.st, h.kind, s), order = [0, 1, 3, 2]; let w = null; for (const t of order) { const d = (ui.dir + t) % 4; w = L.find(q => q.dir === d && !q.flip) || L.find(q => q.dir === d); if (w) break; }
  if (!w) { const rank = {tie: 0, greats: 0, alone: 1, built: 2, off: 3}; let b = 9; for (const flip of [false, true]) for (const t of order) { const d = (ui.dir + t) % 4, {a, b: c} = spotOf(s, d, flip); if (a < 0 || c < 0) continue; const r = rank[E.why(h.st, h.kind, a, d)] + (flip ? .1 : 0); if (r < b) { b = r; w = {dir: d, flip}; } } if (!w) w = {dir: ui.dir, flip: false}; }
  ui.s = s; ui.dir = w.dir; ui.flip = w.flip; ui.hover = null; ui.note = ''; ui.info = null; if (!quiet) { snd(L.length ? 'snap' : 'no'); hap('light'); render(); }
}
// Round to the next way it fits here. With only one way, it says so.
function turnTile(){
  const h = held(); if (!h) return; ui.note = ''; if (h.s == null || ui.s == null) { ui.dir = BD().dirOnMap((BD().dirOnPage(ui.dir) + 1) % 4); snd('turn'); return render(); }
  const L = waysAt(h.st, h.kind, ui.s), at = L.findIndex(q => q.dir === ui.dir && q.flip === ui.flip), all = [false, true].flatMap(f => [0, 1, 2, 3].map(d => ({dir: d, flip: f}))), me0 = all.findIndex(q => q.dir === ui.dir && q.flip === ui.flip);
  if (at >= 0 && L.length === 1) { ui.note = 'It fits only this way round here.'; snd('no'); return render(); }
  for (let k = 1; k <= 8; k++) { const q = all[(me0 + k) % 8]; if (L.length ? L.some(z => z.dir === q.dir && z.flip === q.flip) : !q.flip && spotOf(ui.s, q.dir, false).b >= 0) { ui.dir = q.dir; ui.flip = q.flip; break; } } snd('turn'); hap('light'); render();
}
function tapSpace(t){
  const i = t.at, h = held(); if (h) { if (h.a != null && ui.s != null && (i === h.a || i === h.b)) return turnTile(); const c = V.b.c[i], v = E.villAt(V, i); if (!(c || v >= 0) || ui.s != null || waysAt(h.st, h.kind, i).length) return putAt(i); return putAt(i); }
  const g = E.garden(V, i), v = E.villAt(V, i), was = JSON.stringify(ui.info); let n = null; if (g) { n = {k: 'garden', at: g.w ? g.at : i}; if (g.w && g.at === i) snd('bell', {n: g.towers, pan: panOf(i)}); } else if (v >= 0) n = {k: 'village', v}; else if (V.x & E.X.GATES && E.MAPS[V.map].gates.includes(i)) n = {k: 'gate'};
  clearPick(); if (n && JSON.stringify(n) !== was) { ui.info = n; snd('tap'); } render();
}
function tapAt(t, x, y){ if (!t) { if (ui.info || ui.k != null && ui.s == null) { clearPick(); render(); } return; } if (t.kind === 'hand') return takeTile(t.k); if (t.kind === 'space') tapSpace(t); }

// ---------- a tile under the finger ----------
// Where the tile would lie when its middle is at this point of the page: only on two free spaces, else it follows the finger
function under(x, y){ const h = held(); if (!h) return null; const t = pickAt(x, y); if (!t || t.kind !== 'space') return null; const dx = [1, 0, -1, 0][ui.dir], dy = [0, 1, 0, -1][ui.dir], px = t.at % E.W + t.fx - dx / 2, py = (t.at / E.W | 0) + t.fy - dy / 2; if (px < 0 || py < 0 || px >= E.W || py >= E.H) return null; const a = Math.floor(py) * E.W + Math.floor(px), w = E.why(h.st, h.kind, a, ui.dir); return w === 'off' || w === 'built' ? null : {a, w}; }
function carry(x, y){ const m = drag; m.x = x; m.y = y; m.gy = y - (m.mouse ? 0 : LIFT); const u = under(x, m.gy), a = u ? u.a : null; if (a !== ui.s) { ui.s = a; ui.flip = false; ui.note = ''; if (a != null) { snd('snap'); hap('light'); } drawPanel(); drawTags(); drawPlace(); } else if (a == null) BD().ghost({kind: held().kind, dir: ui.dir, x, y: m.gy, w: me()}); }
function startCarry(k, x, y){ if (k != null && ui.k !== k) { clearPick(); ui.k = k; ui.dir = BD().dirOnMap(0); } ui.s = null; ui.info = null; ui.ideas = null; ui.idea = -1; drag.mode = 'tile'; snd('lift'); hap('light'); render(); carry(x, y); }
function dropCarry(x, y){ const t = pickAt(x, y); drag = null; if (ui.s == null && (y > innerHeight - 40 || t && t.kind === 'hand')) clearPick(); else if (ui.s == null) snd('no'); else snd('snap'); render(); }

function down(e){
  if (ui.home || !V) return; try { SX.unlock(); } catch (_) {} if (e.button > 0) return; const x = e.clientX, y = e.clientY; fingers.set(e.pointerId, {x, y}); if (playing) hurry();
  if (fingers.size === 2) { if (drag && drag.mode === 'tile') { ui.s = null; } drag = null; const [a, b] = [...fingers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); render(); return; } if (fingers.size > 2) return;
  const hb = e.target.closest && e.target.closest('.hb'), t = hb ? {kind: 'hand', k: +hb.dataset.k} : pickAt(x, y), h = held(); if (!hb && !(h && ui.s != null)) try { BD().touch(x, y); } catch (_) {}
  drag = {id: e.pointerId, x, y, x0: x, y0: y, gy: y, t, mode: '', was: playing, hb: !!hb, mouse: e.pointerType === 'mouse', ghost: !!(h && ui.s != null && t && t.kind === 'space' && (t.at === h.a || t.at === h.b))};
}
function moveF(e){
  const f = fingers.get(e.pointerId), x = e.clientX, y = e.clientY; if (!f) { if (e.pointerType === 'mouse' && !e.buttons) hoverAt(e, x, y); return; } const ox = f.x, oy = f.y; f.x = x; f.y = y;
  if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch > 0 && d > 0) { BD().zoom(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); strayed(); } pinch = d; return; }
  const m = drag; if (!m || m.id !== e.pointerId) return;
  if (!m.mode && Math.hypot(x - m.x0, y - m.y0) > 9) { ate = m.hb ? performance.now() : 0; if (m.was) m.mode = 'none'; else if (m.t && m.t.kind === 'hand') { const st = planS(); if (st && st.hand[st.cur][m.t.k] != null) startCarry(m.t.k, x, y); else m.mode = 'none'; } else if (m.ghost) startCarry(null, x, y); else m.mode = 'map'; }
  if (m.mode === 'tile') { if (held()) carry(x, y); else { drag = null; render(); } } else if (m.mode === 'map') { BD().drag(x - ox, y - oy); strayed(); }
}
function up(e){
  if (!fingers.delete(e.pointerId)) return; if (strayedNow) strayed(); const m = drag; if (!m || m.id !== e.pointerId) { if (!fingers.size) BD().release(); return; }
  if (m.mode === 'tile') { if (m.hb) ate = performance.now(); if (e.type === 'pointercancel') { drag = null; ui.s = null; return render(); } return dropCarry(e.clientX, e.clientY); }
  drag = null; if (m.mode === 'map') return BD().release(); if (!m.mode && !m.was && !m.hb && e.type === 'pointerup') tapAt(m.t, m.x0, m.y0);
}
let hovT = 0; function hoverAt(e, x, y){ if (ui.home || !V || playing || ui.k == null || ui.s != null || drag) return; if (hovT) return; hovT = requestAnimationFrame(() => { hovT = 0; if (ui.k == null || ui.s != null || !held()) return; const over = document.elementFromPoint(x, y), u = over && (over.id === 'world' || over.closest && over.closest('#flat')) ? under(x, y) : null, a = u && !u.w ? u.a : null; if (a === ui.hover) return; ui.hover = a; drawPanel(); drawTags(); drawPlace(); }); }
// Turned or enlarged by hand, the view goes back to the middle by itself a little later. Not while a finger is down or something is being looked at.
const BACK_MS = 3800; const strayed = () => { strayedNow = true; clearTimeout(backT); backT = setTimeout(goBack, BACK_MS); };
function goBack(){ clearTimeout(backT); if (!strayedNow || ui.home || !V || !v3()) return; if (fingers.size || drag || playing || ui.k != null || ui.info || ui.sheet || ui.over) { backT = setTimeout(goBack, 1200); return; } strayedNow = false; try { WD.board(RM ? 0 : 1000); } catch (_) {} }
const wheel = e => { if (ui.home || !v3() || !V) return; e.preventDefault(); WD.zoom(Math.exp(-e.deltaY * .0022), e.clientX, e.clientY); WD.release(); strayed(); };
function listenBoard(){
  for (const c of [$('#world'), $('#flat')]) { c.addEventListener('pointerdown', down); c.addEventListener('wheel', wheel, {passive: false}); c.addEventListener('contextmenu', e => { e.preventDefault(); if (ui.k != null) turnTile(); }); } $('#deck').addEventListener('pointerdown', e => { if (e.target.closest('.hb')) down(e); });
  addEventListener('pointermove', moveF); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', () => { if (drag) { drag = null; fingers.clear(); if (!ui.home && V) render(); } });
}
Object.assign(DO, {
  tile: d => { if (performance.now() - ate < 350) return; takeTile(+d.k); }, turn: () => { if (ui.k == null) return snd('no'); turnTile(); }, unpick: () => { clearPick(); snd('tap'); render(); }, uninfo: () => { clearPick(); snd('tap'); render(); },
  build: (d, t) => { if (t && early()) return; const h = held(); if (h && h.code && mayBuild()) act(h.code); else snd('no'); },
  ideas: () => { if (ui.ideas) { ui.ideas = null; ui.idea = -1; return render(); } if (!mayBuild()) return snd('no'); clearPick(); ui.ideas = 'wait'; snd('tap'); render(); const s = S; setTimeout(() => { if (S !== s || ui.ideas !== 'wait') return; let L = []; try { L = AI.advice(AI.view(s, s.cur)).filter(o => o.code[0] === 'p' && E.isLegal(s, o.code)).slice(0, 3); } catch (e) { console.warn('ideas', e); } ui.ideas = L; render(); }, 60); },
  idea: d => { const o = Array.isArray(ui.ideas) && ui.ideas[+d.i]; if (!o) return; const t = E.dec(o.code), L = ui.ideas; clearPick(); ui.ideas = L; ui.idea = +d.i; ui.k = S.hand[S.cur].indexOf(t.kind); ui.dir = t.dir; ui.s = t.a; snd('lift'); render(); }, idealist: () => { const L = ui.ideas; clearPick(); ui.ideas = L; snd('tap'); render(); }, noideas: () => { clearPick(); snd('tap'); render(); }
});
// Keys: 1 2 3 a tile, R or space turns it, arrows move it, Enter does what the main button says, Escape goes back, U takes back
addEventListener('keydown', e => {
  if (ui.home || !V || /input|textarea|select/i.test(e.target.tagName) || e.metaKey || e.ctrlKey && e.key !== 'z' || e.altKey) return; const k = e.key;
  if (k === 'Escape') { if (ui.sheet && ui.sheet.k !== 'seat' || ui.over) closeSheet(); else if (ui.k != null || ui.info || ui.ideas || ui.pre) DO.unpick(); return; } if (ui.sheet || ui.over || gate() && k !== 'Enter') return; const main = () => { const b = $('#panel .btn.main:not(:disabled)'); if (b) b.click(); };
  if (/^[1-3]$/.test(k) && canHold()) { if (handNow() && handNow()[k - 1] != null) takeTile(k - 1); } else if (/^(r|R| )$/.test(k)) { if (ui.k != null) { e.preventDefault(); turnTile(); } } else if (k === 'u' || k === 'z') DO[canUndo() ? 'undo' : 'noundo'](); else if (k === 'i') DO.ideas();
  else if (k === 'Enter') { if (e.target === document.body || !e.target.closest('button')) { e.preventDefault(); main(); } }
  else if (/^Arrow/.test(k) && ui.k != null) { e.preventDefault(); const d = BD().dirOnMap({ArrowRight: 0, ArrowDown: 1, ArrowLeft: 2, ArrowUp: 3}[k]), s = ui.s == null ? (() => { const t = canGo(held().kind, me()); return t.length ? E.dec(t[t.length >> 1]).a : null; })() : E.step(ui.s, d); if (s != null && s >= 0) putAt(s); }
});
