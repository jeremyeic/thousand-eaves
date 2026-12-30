// ===== LEARN: the guide, and lessons played in the real valley. The words point; the player makes every move. =====
const lessonOf = () => G && G.lesson ? LESSONS.find(l => l.id === G.lesson) : null, stepNow = () => { const l = lessonOf(); return l ? l.steps[G.step] || null : null; };
let lessonT = 0;
function startLesson(id){
  const L = LESSONS.find(l => l.id === id); if (!L || L.broken) return toast('This lesson is resting', 'It will be back soon.'); if (G && !ui.home) saveStore(); const bots = {}; E.SEATS.slice(1, L.n).forEach(s => { bots[s] = 1; });
  openGame(null, Object.assign(makeGame({n: L.n, x: L.x, map: L.map, names: Object.assign({A: 'You'}, L.names), bots}), {gid: 'les' + id, start: L.start(), lesson: id, step: 0, reply: '', nudge: 0, no: ''}));
}
const lessonWaits = () => !!stepNow() && !playing && !stepNow().by;
// Is this the move the step waits for? If not, it says why, and nothing is played
function lessonMay(code){ const t = stepNow(); if (!t || t.by || t.want == null) return false; if (LESSONS.ok(t, S, code)) return true; G.no = LESSONS.answer(t, S, code) || ''; G.nudge++; ui.pre = null; snd('no'); hap('light'); render(); return false; }
let lessonWas = null; function lessonMoved(code){ lessonWas = {t: stepNow(), s: S, code}; G.step++; G.no = ''; G.nudge = 0; }
function lessonAfter(){
  clearTimeout(lessonT); if (lessonWas) { const w = lessonWas; lessonWas = null; const r = LESSONS.reply(w.t, w.s, w.code, S); if (r || !w.t.by) G.reply = r || ''; }
  const t = stepNow(), g = G; if (!t) return lessonDone(); if (S.cur === 'A') ui.lastMe = 'A';
  if (t.by) { render(); lessonT = setTimeout(() => { if (G !== g || ui.home || playing || stepNow() !== t) return; const c = LESSONS.move(t, S); lessonWas = {t, s: S, code: c}; G.step++; commit(c); }, RM ? 200 : 900); return; }
  render();
}
function lessonDone(){ const L = lessonOf(); if (!L || G.finished) return; G.finished = true; prefs.seen['l-' + L.id] = 1; savePrefs(); lessonT = setTimeout(() => { if (lessonOf() === L) openSheet({k: 'ldone', l: L.id}); }, G.reply ? 2600 : 500); render(); }
function lessonHTML(){
  const L = lessonOf(); if (!L || playing) return ''; const t = stepNow(), n = L.steps.length, head = `<div class="lt"><b>${L.title}</b><i style="--p:${Math.round(100 * Math.min(n, G.step + (t ? 0 : 1)) / n)}%"></i></div>`; if (!t) return `<div class="less go">${head}${G.reply ? `<p class="re">${G.reply}</p>` : ''}${btn('ldone', 'Go on', '', 'main')}</div>`;
  const h = held(), look = h && h.s != null && t.want != null, no = h && h.code && t.want != null && LESSONS.ok(t, S, h.code) ? '' : G.no; const row = !h && t.want != null && !t.by && S.ask && S.ask.k !== 'place' ? askButtons() : ''; return `<div class="less ${no ? 'again' : ''} ${look ? 'slim' : ''} ${t.want == null && !t.by || /^<div class="yn"/.test(row) ? 'go' : ''}" data-n="${G.nudge}" role="status">${head}${G.reply && !look ? `<p class="re">${G.reply}</p>` : ''}${no ? `<p class="no">${no}</p>` : ''}${look && no ? '' : `<p>${t.say}</p>`}${t.want == null && !t.by ? btn('lnext', G.step + 1 < n ? 'Next' : 'Done', '', 'main') : ''}${row}</div>`;
}
const askButtons = () => { const L = legalNow().filter(c => c[0] !== 'p'); return L.length === 1 ? `<div class="yn">${btn('code', {d: 'Draw a tile', e: 'End your turn', n: 'No second tile', w: 'On to the next map'}[L[0][0]], '', 'main', `data-k="${L[0]}"`)}</div>` : S.ask.k === 'draw' && S.show ? openRow(true) + (ui.pre ? `<div class="yn">${btn('code', ui.pre === 'd3' ? 'Take an unknown one' : `Take ${tileN(S.show[+ui.pre[1]])}`, '', 'main', `data-k="${ui.pre}"`)}</div>` : '') : ''; };
// Where the hint points besides the map: the tile to pick up, as long as none is held
function pointOut(){ $$('.point').forEach(e => e.classList.remove('point')); const t = lessonWaits() ? stepNow() : null; if (!t || t.want == null || t.hint && t.hint.tries < t.hint.after || ui.k != null || !S.ask || S.ask.k !== 'place' && S.ask.k !== 'more') return; const h = S.hand.A, good = h.findIndex(k => E.places(S.map, S.b, [k]).some(c => LESSONS.ok(t, S, c))); const e = $$('.hb')[good]; if (e) e.classList.add('point'); }
const ARROW = '<svg viewBox="0 0 34 40" aria-hidden="true"><path d="M17 38L3 20h8V3h12v17h8z" fill="#ffd97a" stroke="#2c1c06" stroke-width="2.500" stroke-linejoin="round"/></svg>';

// ---------- the sheets ----------
const lessonRow = (L, i, x = '') => `<button class="btn lrow ${x}" data-act="lesson" data-l="${L.id}"><span><b>${i + 1}. ${L.title}</b><small>${L.line}</small></span>${prefs.seen['l-' + L.id] ? '<em>Done</em>' : ''}</button>`;
Object.assign(SHEET, {
  learn: () => `<h2>Learn to play</h2><p>Each lesson is a short piece of a real game. The words point, and you make every move.</p><div class="stack">${LESSONS.map((L, i) => L.broken ? '' : lessonRow(L, i)).join('')}</div><div class="stack">${btn('guide', 'The full guide')}</div>`,
  ldone: s => { const i = LESSONS.findIndex(l => l.id === s.l), nx = LESSONS[i + 1]; return `<h2>${nx ? 'Lesson finished' : 'You know the valley'}</h2><p>${nx ? 'Carry on, or start a game of your own.' : 'That was the last lesson. The guide has the rest whenever you want it.'}</p><div class="stack">${nx && !nx.broken ? lessonRow(nx, i + 1, 'main') : ''}${btn('lhome', 'Start a game', '', nx ? '' : 'main')}</div>`; },
  guide: () => `<h2>How to play</h2><nav class="toc" aria-label="Chapters">${GUIDE.toc.map(([id, t]) => `<button data-act="gto" data-g="g-${id}">${t}</button>`).join('')}</nav><div class="guide">${GUIDE.html(G && !G.lesson ? {x: G.x, n: G.n} : {n: ui.n})}</div>`
});
Object.assign(DO, {
  learn: () => { ui.over = false; openSheet({k: 'learn'}); }, guide: () => openSheet({k: 'guide'}), gto: d => { const e = document.getElementById(d.g); if (e) e.scrollIntoView({behavior: RM ? 'auto' : 'smooth', block: 'start'}); },
  lesson: d => { closeSheet(); startLesson(d.l); }, lagain: () => { const l = G.lesson; closeSheet(); startLesson(l); }, lhome: () => { closeSheet(); goHome(); },
  ldone: () => { const L = lessonOf(); clearTimeout(lessonT); if (L) openSheet({k: 'ldone', l: L.id}); },
  lnext: () => { const t = stepNow(); if (!t || t.want != null || t.by || playing) return; G.step++; G.reply = G.no = ''; G.nudge = 0; snd('tap'); lessonAfter(); }
});
