// ===== LIST: the games in progress, for the Pocket Table app's own home page (games-ios/docs/LAYOUT.md, parts 3 and 4) =====
// Works from what is saved alone, before anything else on the page has run. With ?applist=1 the page says its list and stops here.
// ?appdelete=<gid> (the app's Delete, when the game isn't open) first deletes that game and its nearby marks, writes nothing else, says the list once and stops. A website ignores it.
const ongoing = games => { let near = []; try { near = JSON.parse(localStorage.getItem('near.gids') || '[]'); } catch (_) {}
  const text = g => String(g || '').slice(0, 60);
  return Object.values(games || {}).filter(g => g && g.gid && g.known && !g.done && !g.lesson).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 20).map(g => {
    const L = ['A', 'B', 'C', 'D'].slice(0, g.n), bots = g.bots || {}, who = L.map(s => bots[s] != null && L.filter(z => bots[z] != null).length === g.n - 1 && g.n === 2 ? 'computer' : g.names[s] || s), people = L.filter(s => bots[s] == null);
    const o = {id: g.gid, title: text(g.n === 2 ? who.join(' vs ') : g.n === 3 ? who.join(', ') : who.slice(0, 3).join(', ') + ' and 1 more'), detail: text(g.sum),
      mode: g.table ? 'Table' : g.role !== 'local' ? near.includes(g.gid) ? 'Nearby' : 'Online' : people.length > 1 ? 'One device' : 'Vs computer', at: g.updated || 0};
    if (g.role !== 'local' && !g.table && g.cur) o.turn = g.oneSeat ? g.oneSeat === g.mySeat : g.cur === g.mySeat; else if (g.role === 'local' && people.length === 1 && g.cur) o.turn = g.cur === people[0];
    return o; }); };
const APPH = (() => { try { return window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.app || null; } catch (_) { return null; } })();
const appList = games => { try { if (APPH) APPH.postMessage({op: 'ongoing', list: ongoing(games), canDelete: true}); } catch (_) {} };
{ const del = APPH ? new URLSearchParams(location.search).get('appdelete') : null; if (/[?&]applist=1/.test(location.search) || del !== null) {
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (_) { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }, saved = read('eaves.games', {});
  if (del && Object.prototype.hasOwnProperty.call(saved, del)) { delete saved[del]; write('eaves.games', saved); for (const k of ['near.gids', 'near.hosts']) { const l = read(k, []); if (l.includes(del)) write(k, l.filter(g => g !== del)); } }
  appList(saved); throw new Error('only the list was wanted'); } }
