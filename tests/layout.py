#!/usr/bin/env python3
"""Every screen of the game at every device size: nothing under the clock corner, nothing outside the page, no word cut off, every button big enough,
the whole map clear of the bar and the hand. layout.py [sizes...]   EA_SITE=<folder>  SHOTS=<folder> keeps pictures  ENGINE=webkit|chrome  VIEW=plain|valley"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, '..', 'games-ios', 'tests', 'desktop'))
import screens as SC
SC.SCREENS.update({'iphone-wide': (874, 402, 0, 0, 0), 'iphone-old': (375, 667, 0, 0, 0), 'iphone-tabs': (874, 292, 0, 0, 0), 'iphone-safari': (402, 714, 0, 0, 0), 'iphone-old-wide': (667, 375, 0, 0, 0), 'desktop': (1512, 860, 0, 0, 0)})
# What the phone keeps for itself at the edges (left, right, top, bottom): the Dynamic Island and the bar at the bottom. In Safari the bars take the top and bottom
EDGES = {'iphone': (0, 0, 62, 34), 'iphone-wide': (62, 62, 0, 21), 'iphone-tabs': (62, 62, 0, 21), 'duo-shut': (0, 0, 0, 21), 'duo-open': (0, 0, 0, 21)}
def edges(ctx, size):
    if size in EDGES: ctx.add_init_script("(()=>{const f=()=>{const s=document.documentElement.style;%s};if(document.documentElement)f();else new MutationObserver((_,o)=>{if(document.documentElement){o.disconnect();f()}}).observe(document,{childList:true})})()" % ''.join(f"s.setProperty('--sa{k}','{v}px');" for k, v in zip('lrtb', EDGES[size])))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
site = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.environ.get('EA_SITE') or ROOT)); threading.Thread(target=site.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{site.server_address[1]}/index.html'; SHOTS = os.environ.get('SHOTS'); PLAIN = os.environ.get('VIEW', 'plain') == 'plain'; BAD = []; N = [0]
LOOK = r"""() => { const X = window.__EA, W = innerWidth, H = innerHeight, out = [], vis = e => { for (let q = e; q && q.nodeType === 1; q = q.parentElement) { const c = getComputedStyle(q); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false; } return true; }, name = e => (e.getAttribute('aria-label') || e.innerText || e.className || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 44), sheet = document.querySelector('#layer .sheet'), scrolls = e => { for (let q = e.parentElement; q; q = q.parentElement) { const c = getComputedStyle(q); if (/auto|scroll/.test(c.overflowY + c.overflowX)) return true; } return false; };
  for (const e of document.querySelectorAll('button, input, [data-act]')) { if (!vis(e) || e.classList.contains('scrim')) continue; const r = e.getBoundingClientRect(); if (!r.width) continue; if (!scrolls(e) && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) out.push(['outside the page', name(e), [r.left, r.top, r.right, r.bottom].map(Math.round)]); if (!e.classList.contains('swt') && (r.height < 33.5 || r.width < 33.5)) out.push(['too small to touch', name(e), [r.width, r.height].map(Math.round)]); }
  for (const e of document.querySelectorAll('b, small, span, p, h1, h2, h3, td, th')) { if (!vis(e) || !e.textContent.trim()) continue; const c = getComputedStyle(e); if (c.overflow === 'hidden' && e.scrollWidth > e.clientWidth + 1) out.push(['cut off', name(e), [e.scrollWidth, e.clientWidth]]); const r = e.getBoundingClientRect(); if (!scrolls(e) && r.width && (r.right > W + 1 || r.left < -1)) out.push(['text outside the page', name(e), [r.left, r.right].map(Math.round)]); }
  for (const q of ['#panel', '.pre', '.less', '.ideas', '.pls', '.bar']) for (const e of document.querySelectorAll(q)) if (vis(e) && e.scrollWidth > e.clientWidth + 1) out.push(['wider than its box', q, [e.scrollWidth, e.clientWidth]]); const wide = document.querySelector('#home'); if (vis(wide) && wide.scrollWidth > wide.clientWidth + 1) out.push(['home scrolls sideways', '', [wide.scrollWidth, wide.clientWidth]]); if (sheet && sheet.scrollWidth > sheet.clientWidth + 1) out.push(['sheet scrolls sideways', '', [sheet.scrollWidth, sheet.clientWidth]]);
  if (document.body.classList.contains('in-game') && !sheet && X.V) { const ends = [0, 11, 156, 167].map(i => X.board.at(i)), R = {l: Math.min(...ends.map(p => p.x - p.r)), r: Math.max(...ends.map(p => p.x + p.r)), t: Math.min(...ends.map(p => p.y - p.r)), b: Math.max(...ends.map(p => p.y + p.r))};
    if (R.l < -3 || R.r > W + 3 || R.t < -3 || R.b > H + 3) out.push(['map outside the page', '', Object.values(R).map(Math.round)]); const b = window.__sbox || {}, cx = b.r && R.r > W - b.r + 2 && R.t < b.h - 2; if (cx) out.push(['map under the clock', '', [Math.round(R.r), Math.round(R.t)]]);
    for (const q of ['.bar', '.pls', '.pre', '.say', '.ideas', '.less', '#hand']) for (const e of document.querySelectorAll(q)) { if (!vis(e)) continue; const r = e.getBoundingClientRect(), w = Math.min(r.right, R.r) - Math.max(r.left, R.l), h = Math.min(r.bottom, R.b) - Math.max(r.top, R.t); if (r.height && w > 6 && h > 5) out.push(['covers the map', q, [Math.round(w), Math.round(h)]]); }
    out.push(['=', 'space on the map', Math.round(ends[0].r * 20) / 10]); }
  return out; }"""
def look(pg, size, what):
    N[0] += 1; pg.wait_for_timeout(120); L = pg.evaluate(LOOK); info = [x for x in L if x[0] == '=']; L = [x for x in L if x[0] != '='] + [['under the clock', h.get('text'), h['rect']] for h in SC.corner_hits(pg, size)]
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=f'{SHOTS}/{size}-{what}.png')
    seen = set(); L = [x for x in L if not (x[0] + str(x[1]) in seen or seen.add(x[0] + str(x[1])))]
    for x in L: BAD.append((size, what, x)); print(f'  !! {size} {what}: {x[0]}: {x[1]} {x[2]}', flush=True)
    return info[0][2] if info else None
def tour(ctx, size):
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); X = lambda s: pg.evaluate('()=>{const X=window.__EA;return ' + s + '}'); pg.goto(URL); pg.wait_for_timeout(500)
    def go(n, m, x, seed): X(f"(X.goHome&&X.G&&X.goHome(),X.prefs.seats={{1:'0',2:'0',3:'0'}},X.ui.n={n},X.ui.map='{m}',X.ui.x={x},X.ui.via='here',X.DO.start(),X.ui.sheet=null,1)"); pg.wait_for_timeout(300)
    def until(c, t=40000):
        try: pg.wait_for_function('()=>{const X=window.__EA;return !X.playing&&(' + c + ')}', timeout=t)
        except Exception: raise RuntimeError('waited for ' + c + ' at ' + str(X("JSON.stringify([X.playing,X.S.cur,X.S.ask,X.S.on,X.G.bots,X.G.moves.slice(-6),X.ui.open,X.ui.home,!!X.S.over,X.canAct()])")))
    look(pg, size, '01-home'); go(2, 'a', 0, 1); until("X.canAct()&&/place|more/.test(X.S.ask.k)"); sp = look(pg, size, '02-turn'); print(f'  {size}: a space is {sp} px', flush=True)
    X('X.DO.tile({k:0})'); look(pg, size, '03-held')
    best = "(()=>{const S=X.S;return X.legal().filter(c=>c[0]==='p').sort((a,b)=>X.E.left(X.E.apply(S,a),S.cur)-X.E.left(X.E.apply(S,b),S.cur))[0]})()"
    def show(c): X(f"(()=>{{const t=X.E.dec({c}),d=t;X.DO.unpick();X.DO.tile({{k:X.S.hand[X.S.cur].indexOf(t.kind)}});X.ui.dir=t.dir;X.ui.s=t.a;X.ui.flip=false;X.redraw();return 1}})()")
    show(best); look(pg, size, '04-placed'); X('X.DO.unpick()'); X('X.DO.ideas()'); pg.wait_for_function('()=>Array.isArray(window.__EA.ui.ideas)', timeout=9000); look(pg, size, '05-ideas'); X('X.DO.noideas()')
    X("X.DO.seatinfo({s:'B'})"); look(pg, size, '06-player'); X('X.DO.uninfo()'); X(f'X.act({best})'); until("X.S.ask.k==='draw'||X.S.ask.k==='place'"); look(pg, size, '07-draw')
    for k in ('menu', 'settings', 'scores', 'log', 'link', 'guide', 'learn'): X(f'X.DO.{k}()'); pg.wait_for_timeout(250); look(pg, size, '08-' + k); X('X.DO.close()')
    go(4, 'b', 3 | 4, 2); X("X.G.names=Object.assign(X.G.names,{A:'Wilhelmi',B:'Maximili',C:'Annmarie',D:'Bartholo'})"); until("X.canAct()&&/place|more/.test(X.S.ask.k)"); X('X.redraw()'); look(pg, size, '09-four')
    for _ in range(12):
        X(f"X.canAct()&&/place|more/.test(X.S.ask.k)&&X.act({best})"); until("X.canAct()"); 
        if X("X.S.ask.k==='draw'&&X.S.show"): break
    look(pg, size, '10-open'); X("X.DO.pick({k:'d0'})"); look(pg, size, '11-open-picked'); X("X.act('d0')"); until("X.canAct()"); X("X.S.ask.k==='draw'&&X.act('d3')"); until("X.canAct()&&/place|more/.test(X.S.ask.k)"); show(best); look(pg, size, '12-four-placed')
    go(3, 'c', 3 | 8, 5); LONG = "X.G.names=Object.assign(X.G.names,{A:'Wilhelmi',B:'Maximili',C:'Annmarie'})"; X(LONG); until("X.canAct()&&/place|more/.test(X.S.ask.k)"); X("(X.V.past=[{map:'a',win:['A'],left:{A:0,B:11,C:4}}],X.V.sum={A:0,B:11,C:14},X.redraw(),1)"); look(pg, size, '14-three-road'); show(best); look(pg, size, '15-three-placed'); X('X.DO.unpick()')
    X("(X.G.role='host',X.G.hostSeat=X.G.mySeat='A',X.G.roster={A:{nonce:'---'}},X.G.named=true,X.redraw(),1)"); look(pg, size, '16-online'); X("(X.G.oneSeat='B',X.redraw(),1)"); look(pg, size, '17-watching'); X("(X.G.oneSeat=null,X.G.role='local',X.redraw(),1)"); X("X.DO.pile()"); look(pg, size, '18-pile'); X('X.DO.uninfo()')
    if X("typeof X.lessons==='object'&&X.lessons.length>1"):
        X("X.DO.lesson({l:X.lessons[0].id})"); pg.wait_for_timeout(500); look(pg, size, '13-lesson')
    if errs: BAD.append((size, 'errors', errs)); print('  !! ', errs[:3])
    pg.close()
if __name__ == '__main__':
    want = sys.argv[1:]; eng = os.environ.get('ENGINE', 'webkit')
    with sync_playwright() as p:
        b = SC.webkit(p) if eng == 'webkit' else p.chromium.launch(channel='chrome', args=['--use-angle=metal'])
        for size in SC.SCREENS:
            if want and size not in want: continue
            ctx = SC.context(b, size, scale=2 if SHOTS and SC.SCREENS[size][0] < 700 else 1); edges(ctx, size); ctx.add_init_script("if(!localStorage.getItem('eaves.prefs'))localStorage.setItem('eaves.prefs','%s')" % ('{"fast":true,"simple":true,"music":false,"fx":false}' if PLAIN else '{"fast":true,"music":false,"fx":false}'))
            try: tour(ctx, size)
            except Exception as e: BAD.append((size, 'stopped', str(e)[:300])); print('  !! stopped', size, str(e)[:600], flush=True)
            ctx.close()
        b.close()
    print(f'{N[0]} screens looked at, {len(BAD)} things to fix'); sys.exit(1 if BAD else 0)
