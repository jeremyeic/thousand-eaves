#!/usr/bin/env python3
"""The valley under real fingers and a mouse, and the promise that a touch only shows and a button does it.
touch.py [test names]   EA_SITE=<folder>  VIEW=plain|valley (default: both)"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
site = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.environ.get('EA_SITE') or ROOT)); threading.Thread(target=site.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{site.server_address[1]}/index.html'; FAILS = []
def check(n, ok, d=''): print(('ok   ' if ok else 'FAIL ') + n + ('' if ok else f'  {d}'), flush=True); ok or FAILS.append(n)
class Page:
    def __init__(s, b, plain, size=(402, 874), touch=True):
        s.ctx = b.new_context(viewport={'width': size[0], 'height': size[1]}, has_touch=touch, is_mobile=touch, service_workers='block'); s.ctx.add_init_script("if(!localStorage.getItem('eaves.prefs'))localStorage.setItem('eaves.prefs','{\"music\":false,\"fx\":false,\"simple\":%s,\"seats\":{\"1\":\"0\"}}')" % ('true' if plain else 'false'))
        s.p = s.ctx.new_page(); s.errs = []; s.p.on('pageerror', lambda e: s.errs.append(str(e))); s.p.goto(URL); s.p.wait_for_timeout(700); s.cdp = s.ctx.new_cdp_session(s.p); s.plain = plain
    def ev(s, x): return s.p.evaluate('()=>{const X=window.__EA;return ' + x + '}')
    def wait(s, x, t=25): s.p.wait_for_function('()=>{const X=window.__EA;return !!(' + x + ')}', timeout=t * 1000)
    def start(s): s.p.locator('[data-act=start]').click(); s.mine()
    def mine(s): s.wait("X.S&&!X.playing&&X.canAct()&&X.S.ask.k==='place'"); s.p.wait_for_timeout(1700 if not s.plain else 300)
    def at(s, i): q = s.ev(f'X.board.at({i})'); return q['x'], q['y']
    def hand(s, k): q = s.ev(f'X.board.handAt({k})'); return q['x'], q['y']
    def tap(s, x, y): s.p.touchscreen.tap(x, y); s.p.wait_for_timeout(260)
    def fingers(s, kind, pts): s.cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
    def drag(s, a, b, steps=14, up=True):
        s.fingers('touchStart', [a]); s.p.wait_for_timeout(40)
        for k in range(1, steps + 1): s.fingers('touchMove', [(a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps)]); s.p.wait_for_timeout(16)
        if up: s.fingers('touchEnd', []); s.p.wait_for_timeout(200)
    def moves(s): return s.ev('X.G.moves.length')
    def held(s): return s.ev('(()=>{const h=X.held();return h&&{k:X.ui.k,kind:h.kind,dir:h.dir,a:h.a,b:h.b,s:h.s,why:h.why,code:h.code}})()')
    def good(s, k=0): return s.ev(f"X.legal().filter(c=>c[0]==='p'&&+c[1]===X.S.hand[X.S.cur][{k}]).map(c=>X.E.dec(c))")
def t_taps(P):
    P.start(); n = P.moves(); P.tap(*P.hand(0)); h = P.held(); check('a touch on a tile picks it up', h and h['k'] == 0 and h['a'] is None, h); sp = P.good()[5]['a']; P.tap(*P.at(sp)); h = P.held(); check('a touch on a glowing space lays it there to look at', h and h['code'] and sp in (h['a'], h['b']), h)
    d = h['dir'], h['a']; P.tap(*P.at(sp)); h2 = P.held(); check('a touch on the tile turns it, always to a way that fits', h2 and h2['code'] and ((h2['dir'], h2['a']) != d or 'only this way' in P.p.inner_text('#panel')), (d, h2)); far = P.ev("[...Array(168).keys()].find(i=>X.E.MAPS[X.S.map].open[i]&&!X.legal().some(c=>c[0]==='p'&&(X.E.dec(c).a===i||X.E.dec(c).b===i)))")
    P.tap(*P.at(far)); h = P.held(); check('where it can’t go it says why, and offers no Build', h and h['why'] and P.p.locator('#panel [data-act=build]').count() == 0 and P.p.inner_text('#panel .pre').strip() != '', (h, P.p.inner_text('#panel'))); check('nothing has been played by all that touching', P.moves() == n)
    P.tap(*P.hand(1)); check('another tile can be taken instead', P.held()['k'] == 1, P.held()); P.p.locator('#panel [data-act=unpick]').tap(); P.p.wait_for_timeout(150); check('and put back', P.held() is None)
    v = P.ev('X.E.MAPS[X.S.map].vill[2].cells[0]'); P.tap(*P.at(v)); check('a touch on a village tells about it', P.ev("X.ui.info&&X.ui.info.k==='village'&&X.ui.info.v===2"), P.ev('X.ui.info')); P.tap(*P.at(v)); check('a second touch closes that', P.ev('!X.ui.info')); check('still nothing played', P.moves() == n)
def t_double(P):
    P.start(); P.ev('X.drawMs=60000'); n = P.moves(); P.tap(*P.hand(0)); P.tap(*P.at(P.good()[3]['a'])); P.p.wait_for_timeout(350); q = P.p.locator('#panel [data-act=build]').bounding_box(); x, y = q['x'] + q['width'] / 2, q['y'] + q['height'] / 2
    for _ in range(2): P.p.touchscreen.tap(x, y); P.p.wait_for_timeout(70)
    P.wait('!X.playing'); P.p.wait_for_timeout(500); check('a double tap on Build builds once and draws nothing', P.moves() == n + 1 and P.ev("X.S.ask.k==='draw'"), P.ev('X.G.moves')); check('then it can still be undone', P.ev("X.whyNotBack()") == '', P.ev('X.whyNotBack()'))
    P.p.locator('#top [data-act=undo]').tap(); P.p.wait_for_timeout(500); check('undo puts the tile back in the hand', P.ev("X.S.ask.k==='place'&&X.S.hand[X.S.cur].length===3"), P.ev('X.S.ask'))
def t_drag(P):
    P.start(); n = P.moves(); g = P.good(); t = g[len(g) // 2]; a, b = P.at(t['a']), P.at(t['b']); P.ev("X.DO.tile({k:0})"); P.p.wait_for_timeout(500)
    for _ in range(4):
        if P.ev('X.ui.dir') == t['dir']: break
        P.ev('X.DO.turn()'); P.p.wait_for_timeout(60)
    P.ev('X.DO.unpick()'); P.p.wait_for_timeout(500); d0 = P.ev('X.board.dirOnMap(0)'); t = next((z for z in g if z['dir'] == d0), None); check('there is a place for a tile lying flat', t is not None); a, b = P.at(t['a']), P.at(t['b']); mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 58)
    P.drag(P.hand(0), mid, up=False); h = P.held(); check('dragged out of the hand it lies above the finger', h and h['a'] == t['a'] and h['b'] == t['b'], (h, t)); P.fingers('touchEnd', []); P.p.wait_for_timeout(250); h = P.held(); check('let go, it stays there to look at', h and h['a'] == t['a'] and h['code'], h); check('and nothing is played yet', P.moves() == n)
    if P.ev('!!X.held()'):
        o = next((z for z in g if z['dir'] == d0 and z['a'] not in (t['a'], t['b']) and z['b'] not in (t['a'], t['b'])), None); a2, b2 = P.at(o['a']), P.at(o['b']); P.drag(P.at(t['a']), ((a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2 + 58)); h = P.held(); check('it can be dragged on to another place', h and h['a'] == o['a'], (h, o))
        P.drag(P.at(P.held()['a']), (P.hand(1)[0], P.p.viewport_size['height'] - 8)); check('dragged back to the hand it is put away', P.held() is None, P.held())
def t_view(P):
    if P.plain: return
    P.start(); q = P.at(80); P.drag(P.at(20), (P.at(20)[0] + 90, P.at(20)[1] + 60)); P.p.wait_for_timeout(100); r = P.at(80); check('a drag on the land moves the view', abs(q[0] - r[0]) + abs(q[1] - r[1]) > 4, (q, r)); P.p.wait_for_timeout(6500); r = P.at(80); check('and the view comes back by itself', abs(q[0] - r[0]) + abs(q[1] - r[1]) < 3, (q, r))
    c = P.at(80); P.fingers('touchStart', [(c[0] - 30, c[1]), (c[0] + 30, c[1])])
    for k in range(12): P.fingers('touchMove', [(c[0] - 30 - k * 6, c[1]), (c[0] + 30 + k * 6, c[1])]); P.p.wait_for_timeout(16)
    P.fingers('touchEnd', []); P.p.wait_for_timeout(300); w0 = abs(P.at(81)[0] - P.at(80)[0]) + abs(P.at(81)[1] - P.at(80)[1]); check('two fingers bring it closer', w0 > (abs(q[0] - P.at(80)[0]) * 0 + 36), w0); check('nothing was played or picked up', P.held() is None); P.p.wait_for_timeout(6500); r = P.at(80); check('and it comes back too', abs(q[0] - r[0]) + abs(q[1] - r[1]) < 3, (q, r))
def t_ideas(P):
    P.start(); n = P.moves(); P.p.locator('#hand [data-act=ideas]').tap(); P.wait('Array.isArray(X.ui.ideas)', 12); P.p.wait_for_timeout(200); k = P.p.locator('.idea').count(); check('ideas come up with a reason each', k > 0 and all(len(x) > 8 for x in P.p.locator('.idea span').all_inner_texts()), P.p.inner_text('#panel')); check('with as many numbers on the map', P.p.locator('.idp').count() == k); P.p.locator('.idea').first.tap(); P.p.wait_for_timeout(300); h = P.held(); check('touching one lays that tile there to look at', h and h['code'], h); check('it plays nothing', P.moves() == n); P.p.locator('#panel [data-act=idealist]').tap(); P.p.wait_for_timeout(150); check('and back to the list', P.p.locator('.idea').count() == k)
def t_mouse(P):
    P.start(); n = P.moves(); m = P.p.mouse; m.click(*P.hand(0)); P.p.wait_for_timeout(300); check('a click picks a tile up', P.held() and P.held()['k'] == 0, P.held()); d0 = P.ev('X.ui.dir'); t = next(z for z in P.good() if z['dir'] == d0); a, b = P.at(t['a']), P.at(t['b']); x, y = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2; m.move(x - 40, y - 40); m.move(x, y, steps=5); P.p.wait_for_timeout(250); check('hovering shows it on the land', P.ev('X.ui.hover') == t['a'] or P.held()['a'] == t['a'], (P.ev('X.ui.hover'), t)); m.click(x, y); P.p.wait_for_timeout(250); check('a click lays it there', P.held() and P.held()['code'], P.held()); d = P.held()['dir'], P.held()['a']; P.p.keyboard.press('r'); P.p.wait_for_timeout(150); check('R turns it', (P.held()['dir'], P.held()['a']) != d or 'only this way' in P.p.inner_text('#panel')); P.p.wait_for_timeout(300); P.p.keyboard.press('Enter'); P.wait('!X.playing'); check('Enter builds', P.moves() == n + 1, P.moves()); P.p.wait_for_timeout(400); P.p.keyboard.press('u'); P.p.wait_for_timeout(400); check('U takes it back', P.ev("X.G.moves.slice(-1)[0]==='u'")); P.p.keyboard.press('2'); P.p.keyboard.press('ArrowUp'); P.p.wait_for_timeout(200); check('2 and an arrow choose and move', P.held() and P.held()['k'] == 1 and P.held()['s'] is not None, P.held()); P.p.keyboard.press('Escape'); P.p.wait_for_timeout(100); check('Escape puts it back', P.held() is None)
if __name__ == '__main__':
    want = sys.argv[1:]; views = {'plain': [True], 'valley': [False]}.get(os.environ.get('VIEW'), [True, False])
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', args=['--use-angle=metal'])
        for plain in views:
            for n, f in [(k[2:], v) for k, v in list(globals().items()) if k.startswith('t_')]:
                for size, touch in ([((402, 874), True), ((1194, 834), True)] if n != 'mouse' else [((1194, 834), False)]):
                    if want and n not in want: continue
                    print('--', n, 'simple view' if plain else 'valley', 'x'.join(map(str, size)), flush=True); P = Page(b, plain, size, touch)
                    try: f(P)
                    except Exception as e: check(n + ' ran to the end', False, repr(e)[:400])
                    if P.errs: check('no errors', False, P.errs[:2])
                    P.ctx.close()
        b.close()
    print('ALL GOOD' if not FAILS else f'{len(FAILS)} FAILED'); sys.exit(1 if FAILS else 0)
