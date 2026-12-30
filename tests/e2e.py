#!/usr/bin/env python3
"""Thousand Eaves end to end: real pages in Chrome, tests/mock_relay.py standing in for the relay. e2e.py [test names]
EA_SITE=<folder> tests another build. LIVE=1 plays on the published site through the real relay (alerts are caught, so no device buzzes): LIVE=1 e2e.py two table undo
LIVE=local does the same with this folder's build instead of the published one."""
import functools, http.server, json, os, sys, threading, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, 'tests'))
from mock_relay import RELAY, serve_relay
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
site = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.environ.get('EA_SITE') or ROOT)); threading.Thread(target=site.serve_forever, daemon=True).start()
rel = serve_relay(0); URL = f'http://127.0.0.1:{site.server_address[1]}/index.html'
LIVE = os.environ.get('LIVE') in ('1', 'local')
if os.environ.get('LIVE') == '1': URL = 'https://jeremyeic.github.io/thousand-eaves/index.html'
PACE = float(os.environ.get('PACE', '.7')); FAILS, ERRS = [], []
def check(n, ok, d=''):
    print(('ok   ' if ok else 'FAIL ') + n + ('' if ok else f'  {d}'), flush=True); ok or FAILS.append(n)
PLAIN = os.environ.get('EA_PLAIN', '1') == '1'       # the simple view: many pages at once, so no 3D
# Whatever is laid out as a hand is checked the moment it is drawn: only tiles this device may see, and never another seat's
SPY = """window.__spy=[];addEventListener('load',()=>{const X=window.__EA;if(!X)return;for(const B of new Set([X.board])){const f=B.hand;B.hand=l=>{try{if(l&&l.length&&X.G&&X.V&&!X.G.lesson){const G=X.G,V=X.V,w=G.table?null:G.role!=='local'?(G.oneSeat===G.mySeat?V.cur:G.mySeat):V.cur;const a=l.map(h=>h.kind).sort().join(),ok=w&&V.hand[w]&&l.every(h=>V.hand[w].includes(h.kind));if(!ok)__spy.push([w,a,JSON.stringify(V.hand)]);}}catch(e){__spy.push(String(e));}return f.call(B,l);};}});"""
# Pocket Table's bridges (games-ios/docs/LAYOUT.md, parts 3 to 5): what the page sends them is kept in window.__sent
APP = "(()=>{window.__sent=[];const keep=n=>({postMessage:m=>{try{window.__sent.push([n,JSON.parse(JSON.stringify(m))])}catch(_){}}});window.webkit={messageHandlers:{app:keep('app'),nearby:keep('nearby')}}})()"
class Dev:
    def __init__(s, b, name, prefs='{"fast":true}', size=(393, 852), app=False, audio=None, player=None):
        s.ctx = b.new_context(viewport={'width': size[0], 'height': size[1]}, has_touch=True, service_workers='block', reduced_motion='reduce'); s.name = name
        if LIVE: s.ctx.route('**/alert', lambda q: q.fulfill(status=200, body='{}', headers={'Access-Control-Allow-Origin': '*'}))
        s.ctx.add_init_script(('' if LIVE else f"self.__RELAY='http://127.0.0.1:{rel.server_address[1]}'; ") + f"if(!localStorage.getItem('eaves.prefs')) localStorage.setItem('eaves.prefs','{prefs}');" + SPY + ("HTMLCanvasElement.prototype.getContext=(f=>function(k,...a){ return /webgl/.test(k)?null:f.call(this,k,...a); })(HTMLCanvasElement.prototype.getContext);" if PLAIN else ''))
        if app: s.ctx.add_init_script(APP)
        if audio is not None: s.ctx.add_init_script('window.__appAudio=' + audio)
        if player is not None: s.ctx.add_init_script(f"window.__appPlayer={{name:{__import__('json').dumps(player)}}}")
        s.open()
    def sent(s, op=None, p=None): return [m for m in (p or s.p).evaluate('window.__sent||[]') if op is None or m[1].get('op') == op]
    def bare(s, q):
        """The app's hidden page (?applist=1, ?appdelete=<gid>): it stops on purpose, so that one error is expected"""
        p = s.ctx.new_page(); p.on('pageerror', lambda e: 'only the list was wanted' in str(e) or ERRS.append(f'{s.name} {q}: {e}')); p.goto(URL + q); p.wait_for_timeout(700); return p
    def store(s):
        """localStorage as it stands, read from a page of the same site that runs none of the game"""
        p = s.ctx.new_page(); p.goto(URL.replace('index.html', 'manifest.webmanifest')); v = p.evaluate('Object.assign({},localStorage)'); p.close(); return v
    def open(s, q=''):
        s.p = s.ctx.new_page(); s.p.on('pageerror', lambda e: ERRS.append(f'{s.name}: {e}'))
        s.p.on('console', lambda m: m.type == 'error' and '404' not in m.text and 'WebGL' not in m.text and 'ERR_EMPTY_RESPONSE' not in m.text and 'ERR_CONNECTION' not in m.text and ERRS.append(f'{s.name}: {m.text}')); s.p.goto(URL + q); s.p.wait_for_timeout(200)
    def ev(s, x): return s.p.evaluate('()=>{const X=window.__EA;return ' + x + '}')
    def wait(s, x, t=12):
        try: s.p.wait_for_function('()=>{const X=window.__EA;return !!(' + x + ')}', timeout=t * 1000); return True
        except Exception: return False
    def tap(s, q): s.p.locator(q).first.click(timeout=6000)
    def host(s, name, n=2, comp=(), x=0, road=1, m='a'):
        s.p.fill('#myname', name); s.tap('[data-act=via][data-v=internet]'); s.tap(f'[data-act=map][data-m="{m}"]')
        for b in (1, 2, 16):
            if x & b: s.tap(f'[data-act=xp][data-b="{b}"]')
        if road > 1: s.tap(f'[data-act=road][data-n="{road}"]')
        s.tap(f'[data-act=n][data-n="{n}"]')
        for j in comp: s.tap(f'[data-act=kind][data-j="{j}"]')          # somebody -> the easiest computer player
        s.tap('[data-act=start]'); s.wait('X.G'); s.tap('#lsheet .x'); return s.ev('X.G.gid')
    def join(s, name, code): s.p.fill('#myname', name); s.p.fill('#jcode', code); s.tap('[data-act=joingo]')
    def table(s, code): s.tap('[data-act=astable]'); s.p.fill('#jcode', code); s.tap('[data-act=joingo]')
    def text(s): return s.p.inner_text('body')
    def spied(s): return s.p.evaluate('window.__spy')
def same(*d): return len({x.ev('X.G.moves.length+X.P.stateHash(X.S)') for x in d}) == 1
def settle(*d, t=12):
    e = time.time() + t
    while time.time() < e:
        if all(x.ev('X.G&&X.S&&!X.playing') for x in d) and same(*d): return True
        time.sleep(.04)
    return False
where = lambda *d: [x.ev('[X.G.moves.length,X.P.stateHash(X.S),X.playing,X.S.cur,X.S.ask,X.G.mySeat]') for x in d]
# A plain player: the place that leaves the fewest towers, else whatever comes first
PICK = """(() => { const S=X.S, L=X.legal(); if(!L.length) return null; const p=L.filter(c=>c[0]==='p'); if(!p.length) return L.find(c=>c==='w')||L.find(c=>c==='n'||c==='e')||L[0]; let b=null,bv=1e9; for(let i=0;i<p.length;i+=Math.max(1,p.length>>5)){ const v=X.E.left(X.E.apply(S,p[i]),S.cur); if(v<bv){ bv=v; b=p[i]; } } return b; })()"""
GATES = []
def play(devs, stop='false', watch=(), limit=900, seen=None):
    for k in range(limit):
        if not settle(*devs, *watch): check('devices agree on the way', False, where(*devs, *watch)); return k
        if seen: seen()
        if devs[0].ev('!!X.S.over||' + stop): return k
        for d in devs:                                               # one device for several people: whoever is next takes it first
            if d.ev('!!document.querySelector("[data-act=mine]")'):
                if not GATES: check('no move counts, and no tile shows, before the device is handed over', d.ev('X.legal().length===0'))
                GATES.append(1); d.ev('X.DO.mine()')
        m = next((d for d in devs if d.ev('X.canAct()&&X.legal().length')), None)
        if not m:
            end = time.time() + 15                                   # a computer's turn: wait until it's somebody's here (or the game is over)
            while time.time() < end and not any(d.ev('!!X.S.over||(X.canAct()&&X.legal().length>0)') for d in devs): time.sleep(.05)
            if time.time() >= end: check('somebody can move', False, where(*devs, *watch)); return k
            continue
        m.ev(f'X.act({PICK})')
        if LIVE: time.sleep(PACE)                                      # the relay takes 120 messages a minute from one game
    return limit
def pair(b, **k):
    a, c = Dev(b, 'Ann'), Dev(b, 'Ben'); code = a.host('Ann', **k); c.join('Ben', code); return a, c, code, c.wait('X.G&&X.G.mySeat==="B"') and a.wait('X.G.roster.B')

def t_two(b):
    a, c, code, ok = pair(b); check('joins by code in the second seat', ok); check('names agree', settle(a, c) and a.ev('JSON.stringify(X.G.names)') == c.ev('JSON.stringify(X.G.names)'), (a.ev('X.G.names'), c.ev('X.G.names')))
    play([a, c]); check('a whole game ends the same on both', same(a, c) and a.ev('!!X.S.over') and c.ev('!!X.S.over'), where(a, c)); check('nobody ever saw another’s tiles', not a.spied() and not c.spied(), (a.spied()[:2], c.spied()[:2]))
    c.ev('X.board.hand([{kind: [0,1,2,3,4,5].find(k=>!X.V.hand.B.includes(k)), dir: 0}])'); check('(the check itself catches a planted leak)', len(c.spied()) == 1, c.spied()[:2])
    a.wait('X.ui.over'); c.wait('X.ui.over'); a.p.wait_for_timeout(300); check('both see how it ended', a.p.locator('[data-act=rematch]').count() == 1 and c.p.locator('[data-act=rematch]').count() == 1)
    a.tap('[data-act=rematch]'); check('the other gets an invite', c.wait('X.ui.invite')); c.tap('[data-act=invjoin]'); check('and joins the next game with the same name', c.wait('X.G.gid!=="' + code + '"&&X.G.mySeat==="B"') and a.wait('X.G.roster.B') and settle(a, c) and a.ev('X.G.names.B') == 'Ben', a.ev('X.G.names')); play([a, c], 'X.G.moves.length>12'); check('the next game goes on', same(a, c))
def t_four(b):
    d = [Dev(b, 'P%d' % i) for i in range(3)]; code = d[0].host('P0', 4, (3,), 3, m='b'); check('four seats, one of them the computer', d[0].ev('X.G.n===4&&Object.keys(X.G.bots).length===1&&X.G.x===3&&X.G.map==="b"'), d[0].ev('[X.G.n,X.G.bots,X.G.x,X.G.map]'))
    for i in (1, 2): d[i].join('P%d' % i, code)
    ok = all(x.wait('X.G&&X.G.mySeat') for x in d); check('the guests get different seats', ok and len({x.ev('X.G.mySeat') for x in d}) == 3, [x.ev('X.G&&X.G.mySeat') for x in d])
    late = Dev(b, 'Late'); late.join('Late', code); late.p.wait_for_timeout(1800); check('one too many can’t take a seat', late.ev('!X.G||!X.G.mySeat')); print('     late device sees:', late.p.inner_text('#layer')[:120].replace('\n', ' / ')); late.ctx.close()
    k = play(d); check('a whole game with open tiles and gates, all agree', settle(*d) and d[0].ev('!!X.S.over'), (k, where(*d))); check('nobody ever saw another’s tiles', not any(x.spied() for x in d), [x.spied()[:1] for x in d]); check('names agree everywhere', len({x.ev('JSON.stringify(X.G.names)') for x in d}) == 1, [x.ev('X.G.names') for x in d])
def t_road(b):
    a, c, code, ok = pair(b, road=2, m='c'); check('two maps in a row', ok and a.ev('X.E.rounds(X.S.x)') == 2); first = a.ev('X.S.map'); play([a, c], "X.S.ask&&X.S.ask.k==='next'"); check('after the first map everybody is asked to go on', a.ev("X.S.ask&&X.S.ask.k==='next'") and settle(a, c), where(a, c)); t = Dev(b, 'Table'); t.table(code); t.wait('X.G&&X.G.table&&X.G.known'); settle(a, c, t)
    check('the table may go on to the next map', t.wait("X.canAct()&&X.legal().includes('w')"), t.ev('[X.S.ask,X.legal()]')); t.ev("X.act('w')"); check('and everybody follows', settle(a, c, t) and a.ev('X.S.round===1') and a.ev('X.S.map') != first, where(a, c, t)); play([a, c], watch=[t]); check('the road ends the same everywhere', same(a, c, t) and a.ev('!!X.S.over') and a.ev("X.S.over.why==='sum'&&X.S.past.length===2"), (where(a, c, t), a.ev('X.S.over')))
def t_even(b):
    a, c, code, ok = pair(b, x=16, road=2, m='d'); L = lambda d: d.ev("X.E.seatsOf(X.S).map(w=>X.E.left(X.S,w)+(w===X.S.first?'*':'')).sort().join()"); check('an even start: 24 towers for whoever begins, 23 for the other, on both devices', ok and settle(a, c) and L(a) == L(c) == '23,24*', (L(a), L(c)))
    t = Dev(b, 'Table'); t.table(code); t.wait('X.G&&X.G.known'); check('a device that joins later knows it too', settle(a, c, t) and L(t) == '23,24*', L(t)); play([a, c], "X.S.round===1"); check('and it starts afresh on the next map', settle(a, c, t) and L(a) == L(c) == '23,24*', (L(a), L(c)))
def t_table(b):
    a, c, code, _ = pair(b); settle(a, c); t = Dev(b, 'Table', size=(1194, 834)); t.table(code); check('the table joins with no seat', t.wait('X.G&&X.G.table&&X.G.known&&!X.G.mySeat')); play([a, c], 'X.G.moves.length>14', watch=[t]); check('the table never shows a tile from a hand', not t.spied(), t.spied()[:3])
    for _ in range(60):
        settle(a, c, t)
        if t.ev("X.canAct()&&X.S.ask.k==='draw'"): break
        for d in (a, c, t): d.ev('X.drawMs=6e5')                       # the tile would be drawn by itself
        m = next((d for d in (a, c) if d.ev('X.canAct()')), a); m.ev(f'X.act({PICK})')
    n = t.ev('X.G.moves.length'); check('the table is offered only what needs no hand', t.ev("X.legal().length>0&&X.legal().every(m=>m[0]!=='p')"), t.ev('X.legal()')); t.ev("X.act('d3')"); check('a tile can be drawn on the table', settle(a, c, t) and a.ev('X.G.moves.length') == n + 1, where(a, c, t)); p = t.ev("X.E.legal(X.S).find(c=>c[0]==='p')"); t.ev(f"X.act('{p}')"); time.sleep(.4); check('but nothing can be built from it', a.ev('X.G.moves.length') == n + 1 and t.ev('X.G.moves.length') == n + 1)
def t_resume(b):
    a, c, code, _ = pair(b); play([a, c], "X.G.moves.length>12&&X.S.ask.k==='place'"); n = a.ev('X.G.moves.length'); h = Dev(b, 'Ben2'); h.join('Ben', code); check('a new device is asked who it is', h.wait("X.ui.sheet&&X.ui.sheet.k==='seat'")); h.tap('[data-act=seatpick][data-s=B]'); check('and carries on in that seat with every move', h.wait(f'X.G.mySeat==="B"&&X.G.moves.length==={n}') and settle(a, h))
    c.ctx.close(); play([a, h], f'X.G.moves.length>{n + 8}'); check('the game goes on from there', same(a, h)); a.p.close(); a.open(); check('a closed page comes back to its game', a.wait('X.G&&X.G.gid==="' + code + '"&&X.G.mySeat==="A"') and settle(a, h))
def t_crossed(b):
    a, c, _, _ = pair(b); play([a, c], "X.S.ask.k==='place'&&X.G.moves.length>3"); t = next(d for d in (a, c) if d.ev('X.canAct()')); o = c if t is a else a
    RELAY.lag = .4; h = o.ev('X.G.moves.length'); t.ev(f'X.act({PICK})'); time.sleep(1.6); RELAY.lag = 0; check('a slow line still gets there', settle(a, c) and o.ev('X.G.moves.length') >= h + 1, where(a, c))
    RELAY.go_down(); m = next((d for d in (a, c) if d.ev('X.canAct()')), t); m.ev(f'X.act({PICK})'); time.sleep(.5); RELAY.come_up(); check('moves made while offline arrive afterwards', settle(a, c, t=30), where(a, c)); play([a, c], 'X.G.moves.length>16'); check('and play goes on', same(a, c))
def t_undo(b):
    a, c, _, _ = pair(b); a.ev('X.drawMs=6e5'); c.ev('X.drawMs=6e5'); play([a, c], "X.S.ask.k==='place'&&X.G.moves.length>3"); t = next(d for d in (a, c) if d.ev('X.canAct()')); o = c if t is a else a; was = t.ev('X.P.stateHash(X.S)'); t.ev(f'X.act({PICK})'); settle(a, c); check('the other player can’t take it back', o.ev('X.whyNotBack()') != '')
    check('building can be taken back', t.p.locator('#top [data-act=undo]').count() == 1, t.ev('X.whyNotBack()')); t.tap('#top [data-act=undo]'); check('and it reaches the other device', settle(a, c) and a.ev('X.G.moves.slice(-1)[0]') == 'u' and o.ev('X.P.stateHash(X.S)') == was, where(a, c)); t.ev(f'X.act({PICK})'); settle(a, c); t.ev(f'X.act({PICK})'); settle(a, c)
    check('after drawing it says why not', t.ev('X.whyNotBack()') == 'Your new tile has been drawn, and that ended your turn. What you built stays.', t.ev('X.whyNotBack()')); play([a, c], 'X.G.moves.length>14'); check('and play goes on after it', same(a, c))
# Lays the best tile down and presses Build, as a player does
def build(d): d.ev(f"(()=>{{const m={PICK},q=X.E.dec(m);X.DO.tile({{k:X.S.hand[X.S.cur].indexOf(q.kind)}});X.ui.dir=q.dir;X.ui.s=q.a;X.ui.flip=false;X.redraw();return 1}})()"); time.sleep(.35); d.tap('#panel [data-act=build]')
def t_draw(b):
    MY = "X.canAct()&&X.S.ask.k==='place'"; a, c, code, _ = pair(b); play([a, c], "X.S.ask.k==='place'&&X.G.moves.length>3"); t, o = (a, c) if a.ev(MY) else (c, a); n = t.ev('X.G.moves.length')
    build(t); t.wait("!X.playing&&X.S.ask.k==='draw'"); check('after building nothing asks for the new tile, and Undo shows its time', t.ev('X.drawing()') and t.p.locator('#panel [data-act=code]').count() == 0 and t.p.locator('#top .un.soon[data-act=undo]').count() == 1, t.p.inner_text('#panel')); check('it comes by itself, and the next player is on', o.wait(MY, 8) and settle(a, c) and o.ev('X.G.moves.length') == n + 2 and o.ev('X.G.moves.slice(-1)[0]') == 'd3', where(a, c))
    was = o.ev('X.P.stateHash(X.S)'); build(o); o.wait('X.drawing()'); o.tap('#top [data-act=undo]'); time.sleep(3); check('Undo in that time puts the tile back, and nothing is drawn', settle(a, c) and o.ev('X.G.moves.slice(-1)[0]') == 'u' and o.ev(MY) and o.ev('X.P.stateHash(X.S)') == was, where(a, c))
    build(o); o.ev('(X.goHome(),0)'); check('whoever goes home right after building has finished the turn', t.wait(MY, 1.6 if not LIVE else 6), where(t)); o.ev(f"(X.openGame('{code}'),0)"); check('and finds the game as it is', settle(a, c), where(a, c))
    build(t); t.ev("(Object.defineProperty(document,'hidden',{value:true,configurable:true}),document.dispatchEvent(new Event('visibilitychange')),delete document.hidden,0)"); check('so has whoever puts the device away', o.wait(MY, 1.6 if not LIVE else 6) and settle(a, c), where(a, c))
    if LIVE: return
    e = Dev(b, 'Twin'); s = o.ev('X.G.mySeat'); e.join(o.name, code); e.wait("X.ui.sheet&&X.ui.sheet.k==='seat'"); e.tap(f'[data-act=seatpick][data-s={s}]'); check('(a second device has the same seat)', e.wait(f"X.G.mySeat==='{s}'") and settle(a, c, e)); n = o.ev('X.G.moves.length')
    build(o); time.sleep(5); check('two devices of one player draw one tile, not two', settle(a, c, e) and o.ev('X.G.moves.length') == n + 2 and t.ev(MY), where(a, c, e)); e.ctx.close()
    g = Dev(b, 'Table', size=(1194, 834)); g.table(code); g.wait('X.G&&X.G.known'); settle(a, c, g); g.ev('X.drawMs=700'); t.ev('X.drawMs=6e5'); build(t); g.wait('!X.playing&&X.S.ask.k==="draw"'); check('the table says that the turn is ending, and has no button for it', 'finishes the turn' in g.p.inner_text('#panel') and g.p.locator('#panel [data-act=code]').count() == 0, g.p.inner_text('#panel')); check('and ends it when the player’s device stays away', o.wait(MY, 8) and settle(a, c, g), where(a, c, g)); g.ctx.close()
    # a whole game with wind gates in which the players only ever build
    a, c, _, _ = pair(b, x=2); a.ev('X.drawMs=60'); c.ev('X.drawMs=60'); twice = "X.legal().find(m=>m[0]==='p'&&X.E.apply(X.S,m).ask?.k==='more')"
    for _ in range(400):
        end = time.time() + 12
        while time.time() < end and not any(d.ev('!!X.S.over||X.canAct()&&!X.playing&&/place|more/.test(X.S.ask.k)') for d in (a, c)): time.sleep(.02)
        if a.ev('!!X.S.over') or c.ev('!!X.S.over') or time.time() >= end: break
        m = next(d for d in (a, c) if d.ev('X.canAct()&&!X.playing&&/place|more/.test(X.S.ask.k)')); m.ev(f"X.act(X.S.ask.k==='more'&&X.legal().find(m=>m[0]==='p')||{twice}||{PICK})")
    M = a.ev('X.G.moves.slice()'); check('a whole game runs to its end when the players only build', settle(a, c) and a.ev('!!X.S.over'), (where(a, c), M[-6:])); check('two tiles come by themselves after a turn with two', any(M[i] == M[i + 1] == 'd3' for i in range(len(M) - 1)), M); check('nobody saw another’s tiles', not a.spied() and not c.spied())
    # one device passed around: drawn, then handed over; and a saved game left between the two goes on by itself
    s = Dev(b, 'Pass'); s.ev("(X.ui.via='here',X.ui.n=2,X.prefs.seats={1:'p'},X.DO.start(),0)"); s.wait('X.G&&X.S&&!X.playing'); s.ev('X.DO.mine()') if s.p.locator('[data-act=mine]').count() else None; s.wait(MY); w = s.ev('X.S.cur'); build(s); check('on one device the tile is drawn, then the next player takes it', s.wait(f"X.S.cur!=='{w}'&&document.querySelector('[data-act=mine]')", 8), where(s))
    s.ev('X.DO.mine()'); s.wait(MY); s.ev('X.drawMs=6e5'); s.ev(f'X.act({PICK})'); s.wait("X.S.ask.k==='draw'&&!X.playing"); st = s.ev("JSON.stringify(localStorage)"); s.p.close(); s.open(); q = "X.G&&document.querySelector('[data-act=mine]')"; n = s.ev('Object.values(X.games)[0].moves.length'); s.ev("X.G||(X.openGame(Object.keys(X.games)[0]),0)"); s.wait(q); s.ev("document.querySelector('[data-act=mine]')&&X.DO.mine()"); check('a game closed in between goes on', s.wait("X.S.ask.k==='place'", 8), where(s))
def t_upgrade(b):
    a = Dev(b, 'Solo'); a.p.fill('#myname', 'Solo'); a.tap('[data-act=kind][data-j="1"]'); a.tap('[data-act=kind][data-j="1"]')
    if a.ev('X.prefs.seats[1]') != 'p': a.tap('[data-act=kind][data-j="1"]')
    a.tap('[data-act=start]'); a.wait('X.S&&!X.playing'); play([a], "X.G.moves.length>8&&X.S.ask.k==='place'"); n = a.ev('X.G.moves.length'); a.ev('X.DO.link()'); a.tap('[data-act=upgo]'); check('a game begun on one device gets a code', a.ev('X.G.role') == 'host' and a.p.locator('#lsheet .code.big').count() == 1); code = a.ev('X.G.gid'); a.tap('#lsheet .x')
    c = Dev(b, 'Two'); c.join('Two', code); c.wait("X.G&&(X.G.mySeat||X.ui.sheet)"); 
    if c.ev("X.ui.sheet&&X.ui.sheet.k==='seat'"): c.tap('[data-act=seatpick][data-s=B]')
    check('the second device takes the other seat with every move', c.wait(f'X.G.mySeat==="B"&&X.G.moves.length==={n}') and settle(a, c), where(a, c)); play([a, c], f'X.G.moves.length>{n + 6}'); check('and the game goes on on both', same(a, c)); check('nobody ever saw another’s tiles', not c.spied() and not a.spied(), (a.spied()[:2], c.spied()[:2]))
def t_onedev(b):
    a, c, _, _ = pair(b); play([a, c], 'X.G.moves.length>6'); a.ev('X.DO.onedev()'); check('one device can play every seat', c.wait('X.G.oneSeat==="A"')); play([a], 'X.G.moves.length>16'); check('the other follows along and can’t play', settle(a, c) and not c.ev('X.canAct()'), where(a, c)); a.ev('X.DO.manydev()'); check('and gets its seat back', c.wait('!X.G.oneSeat')); play([a, c], 'X.G.moves.length>24'); check('the game goes on on both', same(a, c), where(a, c))
def t_fill(b):
    a = Dev(b, 'Ann'); a.host('Ann', 3); check('two seats wait', a.ev('X.G.n===3&&!X.G.roster.B&&!X.G.roster.C')); a.ev('X.DO.link()'); a.tap('[data-act=fill]'); check('the computer takes them', a.ev('Object.keys(X.G.bots).length') == 2); a.tap('#lsheet .x'); play([a], 'X.G.moves.length>16'); check('and plays', a.ev('X.G.moves.length') > 16)
def t_alerts(b):
    a, c = Dev(b, 'Ann', '{"fast":true,"alerts":true}'), Dev(b, 'Ben', '{"fast":true,"alerts":true}'); code = a.host('Ann', m='d', x=1); c.join('Ben', code); c.wait('X.G&&X.G.mySeat==="B"'); settle(a, c); play([a, c], 'X.G.moves.length>5&&X.S.cur==="B"&&X.S.ask.k==="place"'); c.wait('X.G.alertIds&&X.G.alertIds.A'); a.p.close(); time.sleep(1.2); k = len(RELAY.alerts)
    for _ in range(8):
        if not c.ev('X.canAct()'): break
        c.ev(f'X.act({PICK})'); c.wait('!X.playing')
    time.sleep(1.2); new = RELAY.alerts[k:]; check('a player who has put the game away gets an alert', len(new) == 1, new); link = new[0]['click'] if new else ''; print('     alert:', new[0]['title'] + ' | ' + new[0]['message'] if new else '-'); print('     link:', link)
    e = Dev(b, 'Ann3'); e.p.close(); e.open('?' + link.split('?')[-1]); check('its link opens that seat on the right map', bool(link) and e.wait('X.G&&X.G.mySeat==="A"') and settle(e, c), link)
def t_link(b):
    a = Dev(b, 'Ann'); code = a.host('Ann', m='e', x=2); c = Dev(b, 'Ben'); c.p.fill('#myname', 'Ben'); c.p.close(); c.open('?j=' + code); check('an invitation link takes a seat by itself', c.wait('X.G&&X.G.mySeat==="B"') and settle(a, c), c.ev('X.G&&X.G.mySeat')); check('with the same map and options', c.ev('X.S.map==="e"&&X.S.x===2'), c.ev('[X.S&&X.S.map]'))
def t_names(b):
    a = Dev(b, 'Host'); code = a.host('', 3); c = Dev(b, 'Guest'); c.p.close(); c.open('?j=' + code); check('an invitation asks a newcomer for a name', c.p.locator('#jname').is_visible() and c.ev("X.ui.sheet.k==='invited'")); c.tap('[data-act=invgo]'); check('and joins without one too', c.wait('X.G&&X.G.mySeat==="B"') and settle(a, c))
    d = Dev(b, 'Guest2'); d.p.close(); d.open('?j=' + code); d.p.fill('#jname', 'Guest'); d.p.press('#jname', 'Enter'); check('whoever has the name of somebody in the game is asked who they are', d.wait("X.ui.sheet&&X.ui.sheet.k==='seat'")); d.tap('[data-act=seatpick]'); d.wait('X.G&&X.G.mySeat==="C"'); settle(a, c, d); N = [x.ev('JSON.stringify(X.G.names)') for x in (a, c, d)]; check('nobody shows under the same name as another', len(set(N)) == 1 and a.ev('X.G.names.B') == 'Guest' and a.ev('X.G.names.C') == 'Guest 2', N)
    c.ev('X.DO.menu()'); c.tap('#lsheet [data-act=names]'); c.p.fill('[data-name=B]', 'Cleo'); c.tap('[data-act=rename]'); check('a name can be changed during an online game', a.wait('X.G.names.B==="Cleo"') and d.wait('X.G.names.B==="Cleo"') and c.ev('X.G.names.B') == 'Cleo')
    a.ev('X.DO.menu()'); a.tap('#lsheet [data-act=names]'); a.p.fill('[data-name=A]', 'Cleo'); a.tap('[data-act=rename]'); check('also by the host, and never twice the same', c.wait('X.G.names.A==="Cleo 2"') and a.ev('X.G.names.A') == 'Cleo 2', a.ev('X.G.names'))
    t = Dev(b, 'Late'); t.table(code); check('a device that comes later gets the new names', t.wait('X.G&&X.G.known&&X.G.names.B==="Cleo"&&X.G.names.A==="Cleo 2"'), t.ev('X.G&&X.G.names'))
    s = Dev(b, 'Pass'); s.p.fill('#myname', 'Bo'); s.ev("(X.prefs.seats={1:'p'},X.redraw(),1)"); s.tap('[data-act=start]'); s.wait('X.S&&!X.playing'); s.ev('X.DO.names()'); s.p.fill('[data-name=B]', 'Cy'); s.tap('[data-act=rename]'); s.ev('X.DO.link()'); s.tap('[data-act=upgo]'); k = s.ev('X.G.gid'); s.tap('#lsheet .x')
    e = Dev(b, 'Phone'); e.p.fill('#jcode', k); e.tap('[data-act=joingo]'); e.wait("X.ui.sheet&&X.ui.sheet.k==='seat'"); e.tap('[data-act=seatpick][data-s=B]'); check('a seat keeps the name it was given at the table', e.wait('X.G.mySeat==="B"') and settle(s, e) and s.ev('X.G.names.B') == 'Cy' and e.ev('X.G.names.B') == 'Cy', (s.ev('X.G.names'), e.ev('X.G.names')))
def t_words(b):
    a, c, _, _ = pair(b); a.ev('X.drawMs=6e5'); c.ev('X.drawMs=6e5'); play([a, c], "X.S.ask.k==='place'&&X.G.moves.length>5"); t = next(d for d in (a, c) if d.ev('X.canAct()')); o = c if t is a else a; T = lambda d, q: ' '.join(x.strip() for x in d.p.locator(q).all_inner_texts()).replace('\n', ' ')
    t.ev(f'(()=>{{const m={PICK},q=X.E.dec(m);X.DO.tile({{k:X.S.hand[X.S.cur].indexOf(q.kind)}});X.ui.dir=q.dir;X.ui.s=q.a;X.ui.flip=false;X.redraw();return 1}})()'); own = t.ev('X.G.names[X.G.mySeat]'); check('a card speaks to its own player', own not in T(t, '#panel') and T(t, '.ttl b') == 'Your turn', T(t, '#panel')); t.ev('X.DO.unpick()')
    t.ev(f'X.act({PICK})'); settle(a, c); t.tap('#top [data-act=undo]'); settle(a, c); t.ev('X.DO.log()'); hue = t.p.locator('.lg').first.get_attribute('style'); check('the list says who took it back, in their colour', T(t, '.lg >> nth=0') == 'You take it back' and hue == t.ev("(e=>e)(document.querySelector('.pl.on').getAttribute('style').split(';')[0])"), (T(t, '.lg >> nth=0'), hue)); t.ev('X.DO.close()')
    t.ev(f'X.act({PICK})'); settle(a, c); t.ev('X.DO.tile({k:0})'); check('a tile touched after building says why it has to wait', 'You have built already' in T(t, '#ltoast'), T(t, '#ltoast')); t.ev(f'X.act({PICK})'); settle(a, c); check('Undo explains itself after drawing', 'Your new tile has been drawn' in t.ev('X.whyNotBack()'), t.ev('X.whyNotBack()')); o.ev(f'X.act({PICK})'); settle(a, c); check('also while the next player builds', 'Your new tile has been drawn' in t.ev('X.whyNotBack()'), t.ev('X.whyNotBack()'))
    check('a player who has built nothing yet hears that', o.ev('X.whyNotBack()') == '' and True); n = a.ev('X.S.deck.length'); a.tap('[data-act=pile]'); check('the pile says how many lie in it', f'{n} tiles' in T(a, '#panel'), T(a, '#panel')); a.tap('[data-act=pile]')
    a.ev('X.DO.onedev()'); c.wait('X.G.oneSeat==="A"'); settle(a, c); check('a watching device never says it’s its turn', T(c, '.ttl b') in ('Ann’s turn', 'Ben’s turn'), T(c, '.ttl b')); a.ev('X.DO.manydev()'); c.wait('!X.G.oneSeat'); play([a, c]); a.wait('X.ui.over'); a.p.close(); a.open(); a.wait('X.G&&X.S.over'); a.tap('[data-act=scores]'); check('Play again is there after a reload too', a.p.locator('[data-act=rematch]').count() == 1)
def t_saved(b):
    a = Dev(b, 'Solo'); a.p.fill('#myname', 'Solo'); a.tap('[data-act=start]'); a.wait('X.S&&!X.playing'); play([a], "X.G.moves.length>6&&X.canAct()&&X.S.ask.k==='place'"); g = a.ev('X.G.gid'); a.p.wait_for_timeout(400); h = a.ev('X.P.stateHash(X.S)'); a.ev('X.goHome()'); check('it is in the list of games', a.p.locator(f'[data-act=gopen][data-g="{g}"]').count() >= 1); print('     it says:', a.p.locator('.gl').first.inner_text().replace('\n', ' / '))
    a.p.close(); a.open('?open=' + g); check('the app can open it by its number', a.wait(f'X.G&&X.G.gid==="{g}"') and a.ev('X.P.stateHash(X.S)') == h); a.ev('X.goHome()'); check('and from outside the page', a.p.evaluate(f'window.__openSaved("{g}")') is True and a.ev(f'X.G.gid==="{g}"')); check('an unknown number is refused', a.p.evaluate('window.__openSaved("zzzzz")') is False)

def t_report(b):
    """Report a problem (games-ios docs/LAYOUT.md 7): from home and from the menus, with a picture, kept while offline, and in the app"""
    if LIVE: return
    RELAY.reports.clear(); BOX = 'document.querySelector("#report-sheet").shadowRoot'; d = Dev(b, 'Rita'); sheet = lambda x=d: x.p.locator('#report-sheet'); Q = "JSON.parse(localStorage.getItem('report.queue.v1')||'[]')"; SHOTS = os.environ.get('SHOTS')
    def got(n, t=8):
        e = time.time() + t
        while time.time() < e and len(RELAY.reports) < n: time.sleep(.05)
        return len(RELAY.reports) >= n
    def menu(x=d): x.tap('#top [data-act=menu]'); x.tap('#lsheet [data-act=report]')
    def send(text, x=d): x.p.locator('#report-sheet textarea').fill(text); x.p.locator('#report-sheet .go').click()
    said = lambda w, x=d: x.wait(f'/{w}/.test({BOX}.querySelector(".say").textContent)', 8)
    gone = lambda x=d: x.wait('!document.querySelector("#report-sheet")', 6)
    def shot(n):
        if SHOTS: os.makedirs(SHOTS, exist_ok=True); d.p.wait_for_timeout(300); d.p.screenshot(path=f'{SHOTS}/{n}.png')
    d.tap('#home [data-act=report]'); check('the home page opens it', sheet().count() == 1 and d.p.locator('#report-sheet h2').inner_text() == 'Report a problem' and d.p.locator('#report-sheet .go').is_disabled()); shot('eaves-home')
    d.p.locator('#report-sheet input[type=file]').set_input_files(os.path.join(ROOT, 'icon-512.png')); d.wait(f'(i=>i&&!i.hidden)({BOX}.querySelector(".pic img"))'); send('The home page looks odd'); ok = got(1); r = RELAY.reports[0] if ok else {}
    check('it reaches the relay with the game, the build, the screen and the picture', ok and r.get('game') == 'eaves' and r.get('where') == 'web' and r.get('text') == 'The home page looks odd' and r.get('build') == d.p.locator('meta[name=build]').get_attribute('content') and r['device']['w'] == 393 and (r.get('shot') or '').startswith('data:image/jpeg'), {k: str(r.get(k))[:80] for k in r}); st = r.get('state') or {}; check('at home there is no game in it', st.get('home') is True and st.get('game') is None, st); check('it closes after “Sent”', gone())
    a, c, code, _ = pair(b); play([a, c], 'X.G.moves.length>7'); settle(a, c); k = len(RELAY.reports); menu(a); check('from the menu: that closes, and this opens', sheet(a).count() == 1 and a.ev('!X.ui.sheet')); a.p.keyboard.press('Escape'); check('Escape closes it', sheet(a).count() == 0); menu(a); a.p.locator('#report-sheet .no').click(); check('so does Cancel', sheet(a).count() == 0)
    menu(a); send('A move went wrong', a); ok = got(k + 1); st = (RELAY.reports[-1].get('state') or {}) if ok else {}; g = st.get('game') or {}; check('the game goes with it: every move, and what they lead to', ok and g.get('gid') == code and g.get('moves') == a.ev('X.G.moves') and st.get('check') == a.ev('X.P.stateHash(X.S)') and st.get('home') is False, st)
    a.ev("(X.G.alertIds={B:'zz9alert'},X.G.sentA='mine3333',0)"); secret = a.ev("[X.G.nonce,...Object.values(X.G.roster).map(r=>r.nonce)].filter(n=>n&&n!=='---')") + ['zz9alert', 'mine3333']; gone(a); menu(a); send('Again', a); got(k + 2); flat = json.dumps(RELAY.reports[-1]); check('but nothing that lets a device into a seat, or sends alerts to one', len(secret) > 1 and not [x for x in secret if x in flat] and '"seated"' in flat, secret); check('only that this device has alerts on', ((RELAY.reports[-1].get('state') or {}).get('game') or {}).get('sentA') == 'set'); a.ev("(X.G.sentA=null,0)"); gone(a)
    t = Dev(b, 'Table', size=(1194, 834)); t.table(code); t.wait('X.G&&X.G.known'); menu(t); check('a table device has it too', sheet(t).count() == 1); t.ctx.close()
    d.ev("X.DO.lesson({l:'first'})"); d.wait('!X.playing'); menu(); n = len(RELAY.reports); send('In a lesson'); ok = got(n + 1); g = ((RELAY.reports[-1].get('state') or {}).get('game') or {}) if ok else {}; check('a lesson has it too, and says which', g.get('lesson') == 'first', list(g)); gone(); d.ev('(X.goHome(),0)')
    d.ev("(X.ui.via='here',X.ui.n=2,X.prefs.seats={1:'p'},X.DO.start(),0)"); d.wait('X.G&&X.S&&!X.playing'); d.ev("document.querySelector('[data-act=mine]')&&X.DO.mine()"); d.wait('X.canAct()'); play([d], 'X.G.moves.length>5&&X.S.ask.k==="place"')
    d.ev("(X.G.held=[['A'+X.G.gid+'Bzz9held','internet',0],['H'+X.G.gid+'zz9seat','internet',0]],0)"); menu(); n = len(RELAY.reports); send('Stuck while joining'); ok = got(n + 1); flat = json.dumps(RELAY.reports[-1]); check('of what others sent before the game is known, only how much', ok and 'zz9' not in flat and RELAY.reports[-1]['state']['game'].get('waiting') == 2, flat[:300]); d.ev('(delete X.G.held,0)'); gone()
    menu(); shot('eaves-menu'); d.p.locator('#report-sheet input.st').uncheck(); n = len(RELAY.reports); send('No game please'); check('unticked, no game goes', got(n + 1) and RELAY.reports[-1].get('state') is None and RELAY.reports[-1]['text'] == 'No game please'); gone()
    d.ev("(document.querySelector('[data-act=mine]')&&X.DO.mine(),X.DO.tile({k:1}),0)"); was = "JSON.stringify([X.G.moves.length,X.ui.k,X.ui.dir,X.ui.s,X.ui.ideas,X.ui.sheet])"; menu(); v = d.ev(was); d.p.locator('#report-sheet textarea').click()
    for q in ('i', 'r', 'u', 'Space', '1', 'Enter', 'x', 'Backspace', 'ArrowLeft', 'r'): d.p.keyboard.press(q)
    w = d.p.locator('#report-sheet textarea').input_value(); check('typing in it stays in it', w == 'iru r1\n' or w == 'iru 1r\n', repr(w)); q = d.p.locator('#report-sheet textarea').bounding_box(); d.p.touchscreen.tap(q['x'] + 60, q['y'] + 40); check('and the game is as it was', d.ev(was) == v, (v, d.ev(was))); d.p.keyboard.press('Escape'); check('Escape closes only this', d.ev(was) == v, (v, d.ev(was)))
    e0 = len(ERRS); d.ev("(setTimeout(()=>{throw new Error('boom in a test')}),0)"); time.sleep(.3); menu(); n = len(RELAY.reports); send('After an error'); check('recent errors go with it', got(n + 1) and any('boom in a test' in x for x in RELAY.reports[-1].get('errors', [])), RELAY.reports[-1].get('errors')); ERRS[e0:] = [x for x in ERRS[e0:] if 'boom in a test' not in x]; gone()
    e0 = len(ERRS); RELAY.report_status = 404; menu(); send('An older relay'); check('a relay that doesn’t know reports yet: kept, not “Sent”', said('Kept on this device') and len(d.ev(Q)) == 1, d.ev(Q)); gone(); RELAY.report_status = 0; d.p.reload(); d.wait('X.games'); n = len(RELAY.reports); check('and sent when it does', got(n + 1, 12) and RELAY.reports[-1]['text'] == 'An older relay' and d.wait("!localStorage.getItem('report.queue.v1')"))
    d.wait('!X.playing'); RELAY.report_status = 400; menu(); send('Not a report'); check('refused as not a report: dropped, and it says so', said('refused') and not d.ev(Q)); RELAY.report_status = 0; gone(); n = len(RELAY.reports)
    RELAY.go_down(); menu(); send('Sent while offline'); check('with no internet it is kept', said('Kept on this device') and len(d.ev(Q)) == 1); RELAY.come_up(); d.p.reload(); d.wait('X.games'); check('and goes by itself afterwards', got(n + 1, 12) and RELAY.reports[-1]['text'] == 'Sent while offline' and d.wait("!localStorage.getItem('report.queue.v1')")); ERRS[e0:] = [x for x in ERRS[e0:] if 'Failed to load resource' not in x]
    n = len(RELAY.reports); m = Dev(b, 'App', app=True); m.tap('#home [data-act=report]'); check('in the app, the app takes the picture', m.wait("window.__sent.some(x=>x[1].op==='snap')")); m.ev("(window.__reportSnapped('data:image/jpeg;base64,/9j/4AAQ'),0)"); m.p.wait_for_selector('#report-sheet input.sh', timeout=4000); check('so there is no box for a file', m.p.locator('#report-sheet input[type=file]').count() == 0)
    send('From the app', m); m.wait("window.__sent.some(x=>x[1].op==='report')"); r = m.sent('report')[0][1]; check('the app is handed the report', r['report']['game'] == 'eaves' and r['report']['text'] == 'From the app' and r['report']['where'] == 'app' and r['shot'] is True, r); check('and the page sends nothing itself', len(RELAY.reports) == n); m.ev('(window.__reportDone({sent:true}),0)'); check('“Sent” once the app says so', said('Sent', m))
def t_app(b):
    """Pocket Table: every kind of saved game is told with canDelete, and deleted as Delete in the list of games does (LAYOUT.md, part 4)"""
    last = lambda d, p=None: (d.sent('ongoing', p) or [[0, {}]])[-1][1]
    h = Dev(b, 'Hal'); code = h.host('Hal'); a = Dev(b, 'Ann', app=True); a.p.fill('#myname', 'Ann')       # somebody else's online game, for the table
    def new(via, seats='{}'): a.ev(f"(X.ui.via='{via}',X.ui.n=2,X.ui.x=0,X.prefs.seats={seats},X.prefs.nseats={{}},X.DO.start(),0)"); a.wait('X.G&&!X.ui.home'); g = a.ev('X.G.gid'); a.ev('(X.goHome(),0)'); return g
    one, bot, net, near = new('here', "{1:'p'}"), new('here', "{1:'0'}"), new('internet'), new('nearby'); a.table(code); a.wait('X.G&&X.G.table&&X.G.known'); tab = a.ev('X.G.gid'); a.ev('(X.goHome(),0)'); time.sleep(.6)
    kinds = {e['mode']: e['id'] for e in last(a)['list']}; o = a.sent('ongoing'); check('app: every kind of game is listed', kinds == {'One device': one, 'Vs computer': bot, 'Online': net, 'Nearby': near, 'Table': code}, last(a))
    check('app: every list says that games can be deleted', bool(o) and all(m[1].get('canDelete') is True for m in o), o[-2:]); check('app: an unknown game can’t be', a.ev("window.__deleteSaved('zzzzz')") is False and a.ev("window.__deleteSaved('constructor')") is False and a.ev('Object.keys(X.games).length') == 5)
    ids = lambda: {e['id'] for e in last(a)['list']}; gone = lambda g: a.ev(f"!X.games['{g}']&&!JSON.parse(localStorage.getItem('eaves.games'))['{g}']") and g not in ids()
    check('app: one against the computer, on home', a.ev(f"window.__deleteSaved('{bot}')") is True and gone(bot) and a.ev('X.ui.home') and a.p.locator(f'[data-act=gopen][data-g="{bot}"]').count() == 0)
    a.ev(f"(X.openGame('{net}'),0)"); a.wait('!X.ui.home'); a.p.wait_for_timeout(400); n = len(a.sent('ongoing')); check('app: an online one while it is open: home first', a.ev(f"window.__deleteSaved('{net}')") is True and a.ev('X.ui.home&&!X.G') and gone(net)); time.sleep(.6); check('app: the new list is told once', len(a.sent('ongoing')) == n + 1, a.sent('ongoing')[n:])
    a.ev(f"(X.openGame('{tab}'),0)"); a.wait('!X.ui.home&&X.G.table'); r = a.ev(f"(()=>{{const t=X.G.updated,r=window.__deleteSaved('{one}');return [r,X.G.updated===t,!X.ui.home,X.G.gid]}})()"); check('app: another one while a game is open: that one stays, its time too', r == [True, True, True, tab] and gone(one), r)
    a.ev('(X.goHome(),0)'); marks = lambda: a.ev(f"[X.NEAR.has('{near}'),...['near.gids','near.hosts'].map(k=>JSON.parse(localStorage.getItem(k)||'[]').includes('{near}'))]"); check('app: a nearby game is marked so', marks() == [True, True, True], marks())
    check('app: a nearby one, with its marks', a.ev(f"window.__deleteSaved('{near}')") is True and gone(near) and marks() == [False, False, False], marks()); check('app: the table', a.ev(f"window.__deleteSaved('{tab}')") is True and gone(tab) and last(a)['list'] == [])
    g = new('here', "{1:'p'}"); a.tap(f'[data-act=gdel][data-g="{g}"]'); a.tap('[data-act=confirmok]'); time.sleep(.6); check('app: Delete in the game’s own list still deletes, and the app is told', gone(g) and last(a)['list'] == [])
    g = new('here', "{1:'p'}"); a.tap(f'[data-act=gdel][data-g="{g}"]'); check('app: its question shows', a.ev("X.ui.sheet&&X.ui.sheet.k==='confirm'")); check('app: the app’s Delete answers it', a.ev(f"window.__deleteSaved('{g}')") is True and gone(g) and a.ev('!X.ui.sheet'))
    keep, near = new('here', "{1:'p'}"), new('nearby'); a.p.close(); s0 = a.store()                # now the app's hidden page, when the game isn't open
    p = a.bare('?applist=1'); m = a.sent(None, p); check('?applist=1: one message, the list', len(m) == 1 and m[0][1]['op'] == 'ongoing' and m[0][1]['canDelete'] is True and {e['id'] for e in m[0][1]['list']} == {keep, near}, m); p.close(); check('?applist=1 writes nothing', a.store() == s0)
    for x in ('zzzzz', 'constructor', ''): p = a.bare('?appdelete=' + x); m = a.sent(None, p); check(f'?appdelete={x}: the list once, nothing deleted or written', len(m) == 1 and {e['id'] for e in m[0][1]['list']} == {keep, near} and a.store() == s0, m); p.close()
    p = a.bare('?appdelete=' + near); p.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); p.wait_for_timeout(300); m = a.sent(None, p); check('?appdelete: the list once, without it', len(m) == 1 and m[0][1]['canDelete'] is True and [e['id'] for e in m[0][1]['list']] == [keep], m); check('?appdelete: nothing else started', p.evaluate('!window.__EA')); p.close()
    s1 = a.store(); J = __import__('json').loads; g0, g1 = J(s0['eaves.games']), J(s1['eaves.games']); mine = ('eaves.games', 'near.gids', 'near.hosts'); rest = lambda s: {k: v for k, v in s.items() if k not in mine}
    check('?appdelete: only that game goes, and its nearby marks', g1 == {k: v for k, v in g0.items() if k != near} and near in J(s0['near.gids']) and near not in J(s1['near.gids']) and near not in J(s1['near.hosts']) and rest(s1) == rest(s0), [k for k in set(s0) | set(s1) if s0.get(k) != s1.get(k)])
    a.open(); check('?appdelete: the page then opens without it', a.wait(f"X.games['{keep}']&&!X.games['{near}']&&!X.NEAR.has('{near}')"))
    w = Dev(b, 'Web'); w.p.fill('#myname', 'Web'); w.ev("(X.ui.via='here',X.ui.n=2,X.prefs.seats={1:'p'},X.DO.start(),0)"); w.wait('X.G'); g = w.ev('X.G.gid'); w.ev('(X.goHome(),0)'); w.p.close(); w.open('?appdelete=' + g); check('website: ?appdelete is ignored', w.wait(f"X.games['{g}']") and w.ev('!window.__sent'))
def t_audio(b):
    """Pocket Table's Settings: window.__appAudio and the appaudio event on top of the game's own switches (LAYOUT.md, part 5)"""
    up = lambda d: (d.p.locator('.hero h1').click(), d.wait("SFX.stats().state==='running'", 8))[1]; tune = lambda d: d.p.evaluate('SFX.stats().playing'); note = lambda d: d.p.locator('#lsheet').inner_text().count('Off in Pocket Table’s settings')
    fx = lambda d: d.p.evaluate("(async()=>{let m=0;SFX.play('build');SFX.play(SFX.names[0]);for(let i=0;i<30;i++){await new Promise(r=>setTimeout(r,25));m=Math.max(m,SFX.stats().fx)}return m})()")          # the most heard at once in the next moments
    say = lambda d, o: d.p.evaluate(f"(window.__appAudio={o},dispatchEvent(new Event('appaudio')),0)")
    d = Dev(b, 'Ann', app=True, audio='{fx:false,music:true}'); check('audio: the sound starts', up(d), d.p.evaluate('SFX.stats()')); d.wait("SFX.stats().playing", 9); check('audio: effects off in the app: none, and the music plays', fx(d) == 0 and tune(d) == 'home', [fx(d), tune(d)])
    d.ev('(X.DO.settings(),0)'); check('audio: the Sounds switch says why, and stays on', note(d) == 1 and d.ev("X.prefs.fx===true&&document.querySelector('[data-act=pref][data-p=fx]').getAttribute('aria-checked')==='true'"), d.p.locator('#lsheet').inner_text()[:200])
    say(d, '{fx:true,music:true}'); check('audio: switched on in the app, the words go', note(d) == 0); d.ev('(X.DO.close(),0)'); check('audio: and effects play at once', fx(d) > 0, d.p.evaluate('SFX.stats()'))
    say(d, '{fx:false,music:true}'); check('audio: off again, they stop at once', d.wait('SFX.stats().fx===0', 1) and fx(d) == 0 and tune(d) == 'home', d.p.evaluate('SFX.stats()'))
    say(d, '{fx:true,music:false}'); check('audio: music off in the app: it stops at once, effects play', tune(d) is None and fx(d) > 0, d.p.evaluate('SFX.stats()')); say(d, '{fx:true,music:true}'); check('audio: music on again: it starts again', d.wait("SFX.stats().playing==='home'", 4), d.p.evaluate('SFX.stats()'))
    say(d, '{fx:false,music:false}'); check('audio: both off: silent, and the sound engine rests', d.wait("SFX.stats().state==='suspended'", 5) and fx(d) == 0 and tune(d) is None, d.p.evaluate('SFX.stats()')); say(d, '{fx:true,music:true}'); check('audio: both on: back', d.wait("SFX.stats().state==='running'&&SFX.stats().playing==='home'", 6) and fx(d) > 0, d.p.evaluate('SFX.stats()')); check('audio: the game’s own switches kept their values', d.ev('X.prefs.fx&&X.prefs.music')); d.ctx.close()
    d = Dev(b, 'Ann', app=True, audio='{fx:true,music:false}'); up(d); d.p.wait_for_timeout(1500); check('audio: app music off from the start: no music, effects play', tune(d) is None and d.p.evaluate('SFX.stats().music') == 0 and fx(d) > 0, d.p.evaluate('SFX.stats()')); d.ev('(X.DO.settings(),0)'); check('audio: the Music switch says why, Sounds doesn’t', note(d) == 1 and 'Off in' in d.p.locator('[data-p=music]').locator('xpath=..').inner_text(), d.p.locator('#lsheet').inner_text()[:200]); d.ctx.close()
    d = Dev(b, 'Ann', prefs='{"fast":true,"fx":false,"music":false}', app=True, audio='{fx:true,music:true}'); d.p.locator('.hero h1').click(); d.p.wait_for_timeout(600); say(d, '{fx:true,music:true}'); check('audio: the game’s own switches off: the app doesn’t switch them on', fx(d) == 0 and tune(d) is None, d.p.evaluate('SFX.stats()')); d.ctx.close()
    d = Dev(b, 'Web'); up(d); check('website: effects and music as before', d.wait("SFX.stats().playing==='home'", 9) and fx(d) > 0, d.p.evaluate('SFX.stats()')); d.ev('(X.DO.settings(),0)'); check('website: no word of Pocket Table', 'Pocket Table' not in d.p.locator('#lsheet').inner_text())

def t_player(b):
    """Pocket Table: one name for every game, window.__appPlayer, the appplayer event and {op: 'name'} (LAYOUT.md, part 6)"""
    told = lambda d: [m[1]['name'] for m in d.sent('name')]; box = lambda d: d.p.input_value('#myname'); mine = lambda d: d.p.evaluate("JSON.parse(localStorage.getItem('eaves.name'))"); say = lambda d, n: d.p.evaluate("n=>{window.__appPlayer={name:n};dispatchEvent(new Event('appplayer'))}", n); rest = lambda d: d.p.wait_for_timeout(900)
    d = Dev(b, 'Ann', app=True, player='Jeremiah-Long!'); check('name: the app’s name is in the box, shortened as the box does', box(d) == 'Jeremiah' and mine(d) == 'Jeremiah', [box(d), mine(d)]); rest(d); check('name: and isn’t sent back shortened', told(d) == [], told(d))
    d.ev("(X.ui.via='here',X.ui.n=2,X.prefs.seats={1:'0'},X.DO.start(),0)"); d.wait('X.G'); check('name: a new game uses it', d.ev('X.G.names.A') == 'Jeremiah', d.ev('X.G.names')); say(d, 'Mo'); check('name: a new name from the app leaves the game that has started alone', d.ev('X.G.names.A') == 'Jeremiah' and mine(d) == 'Mo'); d.ev('(X.goHome(),0)'); check('name: and is in the box at home', box(d) == 'Mo', box(d))
    say(d, 'Mia'); check('name: changed in the app, the box follows at once', box(d) == 'Mia' and mine(d) == 'Mia', box(d)); rest(d); check('name: nothing is echoed', told(d) == [], told(d))
    d.p.click('#myname'); d.p.fill('#myname', ''); d.p.keyboard.type('Zo', delay=40); say(d, 'Mia'); d.p.keyboard.type('e', delay=40); check('name: an older name from the app doesn’t disturb the typing', box(d) == 'Zoe', box(d)); rest(d); check('name: what was typed is told once', told(d) == ['Zoe'], told(d)); say(d, 'Zoe'); rest(d); check('name: and the app’s answer changes nothing', told(d) == ['Zoe'] and box(d) == 'Zoe')
    d.p.fill('#myname', ''); rest(d); check('name: an empty box isn’t told', told(d) == ['Zoe'], told(d)); say(d, ''); check('name: no name in the app: the game keeps its own way', mine(d) == '' and box(d) == ''); say(d, '\u0416\u0435\u043d\u044f'); check('name: a name with no letter this game can write is left alone', box(d) == '' and told(d) == ['Zoe'])
    d.p.fill('#myname', 'Kit'); d.p.evaluate("dispatchEvent(new Event('pagehide'))"); check('name: leaving at once still tells it', told(d) == ['Zoe', 'Kit'], told(d)); d.p.close(); d.open(); check('name: the app’s name counts again at the next start', box(d) == 'Jeremiah'); d.ctx.close()
    d = Dev(b, 'Ann', app=True, player=''); rest(d); check('name: none anywhere: nothing told', told(d) == []); d.p.fill('#myname', 'Ann'); rest(d); d.p.close(); d.open(); rest(d); check('name: the game’s own name is told once at the start', told(d) == ['Ann'] and box(d) == 'Ann', told(d)); d.p.fill('#myname', 'Ann'); d.p.close()
    for q in ('?applist=1', '?appdelete=zzzzz'): p = d.bare(q); check(f'name: not with {q}', d.sent('name', p) == [], d.sent('name', p)); p.close()
    d.ctx.close(); h = Dev(b, 'Hal'); code = h.host('Hal'); j = Dev(b, 'Joi', app=True, player='Joi'); j.p.close(); j.open('?j=' + code); check('name: an invitation joins under it without asking', j.wait('X.G&&X.G.mySeat==="B"') and h.wait('X.G.names.B==="Joi"'), h.ev('X.G.names'))
    j.ev('(X.DO.names(),0)'); j.p.fill('[data-name=B]', 'Jo'); j.tap('[data-act=rename]'); rest(j); check('name: changed in an online game, the app hears', told(j) == ['Jo'] and h.wait('X.G.names.B==="Jo"'), told(j)); w = Dev(b, 'Web'); w.p.fill('#myname', 'Web'); rest(w); check('website: as before', mine(w) == 'Web' and not w.sent())

if __name__ == '__main__':
    want = sys.argv[1:]
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome')
        for n, f in [(k[2:], v) for k, v in list(globals().items()) if k.startswith('t_')]:
            if want and n not in want: continue
            print('--', n, flush=True); t0 = time.time()
            try: f(b)
            except Exception as e: check(n + ' ran to the end', False, repr(e)[:500])
            RELAY.lag = 0; RELAY.come_up() if RELAY.down else None
            for c in list(b.contexts): c.close()
            print(f'     {time.time() - t0:.0f} s', flush=True)
        b.close()
    check('no errors on any page', not ERRS, ERRS[:5]); print(f"{'ALL GOOD' if not FAILS else str(len(FAILS)) + ' FAILED: ' + '; '.join(FAILS)}"); sys.exit(1 if FAILS else 0)
