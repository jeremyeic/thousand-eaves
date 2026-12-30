#!/usr/bin/env python3
"""The page grows from 750 to 874 wide while it starts, as on an iPhone held sideways: the valley's picture must always have the page's size, and the hand must lie in its strip.
Three ways: the page hears of it; it doesn't; and, as Safari really does it, only what is fixed to the screen grows, while a saved game is already being opened.
grow.py   EA_SITE=<folder>"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
site = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.environ.get('EA_SITE') or ROOT)); threading.Thread(target=site.serve_forever, daemon=True).start(); bad = n = 0
URL = f'http://127.0.0.1:{site.server_address[1]}/index.html'; START = "()=>{const X=__EA;X.prefs.seats={1:'0'};X.ui.n=2;X.ui.map='a';X.ui.via='here';X.DO.start()}"; READY = '()=>window.__EA&&!__EA.ui.home&&__EA.canAct()&&__EA.board.handAt(2)'
LOOK = """()=>{const c=document.querySelector(__EA.prefs.simple?'#flat':'#world'),r=document.querySelector('#slabs').getBoundingClientRect(),h=[0,2].map(k=>__EA.board.handAt(k).x),g=document.querySelector('#g').getBoundingClientRect(),m=[0,11,156,167].map(i=>__EA.board.at(i).x);
return {pic:__EA.prefs.simple?[1,1]:[c.width/c.clientWidth,c.height/c.clientHeight],hand:Math.abs((h[0]+h[1])/2-(r.left+r.right)/2)<3,map:Math.min(...m)>0&&Math.max(...m)<g.left&&Math.min(...m)+Math.max(...m)>g.left*.7}}"""
WAYS = [('told', m) for m in (0, 60, 130, 250, 500, 1200)] + [('not told', m) for m in (0, 60, 130, 250, 700, 1600)] + [('fixed parts only', m) for m in (0, 60, 130, 250, 500, 900, 1600, 3000)] + [('fixed parts only, simple view', m) for m in (60, 500, 1600)]
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=metal'])
    for way, ms in WAYS:
        fixed = way.startswith('fixed'); ctx = b.new_context(viewport={'width': 874 if fixed else 750, 'height': 292}, device_scale_factor=2); pg = ctx.new_page()
        if 'simple' in way: pg.add_init_script("""if(!localStorage.getItem('eaves.prefs'))localStorage.setItem('eaves.prefs','{"simple":true}')""")
        if way == 'not told': pg.add_init_script("addEventListener('resize',e=>e.stopImmediatePropagation(),true)")
        if fixed:
            pg.goto(URL); pg.wait_for_timeout(700); pg.evaluate(START); pg.wait_for_function(READY, timeout=30000)
            pg.add_init_script("new MutationObserver((_,o)=>{if(document.body){o.disconnect();document.body.style.cssText='width:750px;transform:translateZ(0)'}}).observe(document,{childList:true,subtree:true})")      # what is fixed then keeps to the body
            pg.goto(URL + '?again', wait_until='commit'); pg.wait_for_function('()=>window.__EA', timeout=30000); pg.wait_for_timeout(ms); pg.evaluate("()=>{document.body.style.cssText=''}")
        else: pg.goto(URL, wait_until='commit'); pg.wait_for_timeout(ms); pg.set_viewport_size({'width': 874, 'height': 292}); pg.wait_for_function('()=>window.__EA', timeout=30000); pg.wait_for_timeout(300); pg.evaluate(START)
        pg.wait_for_function(READY, timeout=30000); pg.wait_for_timeout(900); o = pg.evaluate(LOOK); ok = abs(o['pic'][0] - o['pic'][1]) < .02 and o['hand'] and o['map']; n += 1; bad += not ok
        print('ok  ' if ok else 'FAIL', f"{way}, after {ms} ms: picture {o['pic'][0]:.2f} by {o['pic'][1]:.2f} of the page, hand in its strip {o['hand']}, map in its place {o['map']}", flush=True); ctx.close()
    # A long card is open while the phone is turned: the small upright words don't stay sideways, and come back upright
    ctx = b.new_context(viewport={'width': 375, 'height': 667}, device_scale_factor=2); pg = ctx.new_page(); pg.add_init_script("""if(!localStorage.getItem('eaves.prefs'))localStorage.setItem('eaves.prefs','{"simple":true}')"""); pg.goto(URL); pg.wait_for_function('()=>window.__EA', timeout=30000); pg.wait_for_timeout(300); pg.evaluate(START); pg.wait_for_function(READY, timeout=30000); pg.wait_for_function('()=>__EA.legal().length', timeout=30000)      # the computer may go first
    pg.evaluate("""()=>{const X=__EA,t=X.E.dec(X.legal().find(c=>c[0]==='p'));X.DO.tile({k:X.S.hand[X.S.cur].indexOf(t.kind)});X.ui.dir=t.dir;X.ui.s=t.a;X.ui.note='One more sentence, long enough to need two whole lines here</small><small>And another one, just as long, so that nothing fits any more</small><small>And a last one, to be sure';X.redraw()}"""); got = []
    for w, h in ((375, 667), (667, 375), (375, 667)): pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(700); got.append('flow' in pg.evaluate("()=>document.querySelector('.pre').className"))
    ok = got == [True, False, True]; n += 1; bad += not ok; print('ok  ' if ok else 'FAIL', f'turned with a long card open: small words upright, sideways, upright again: {got}', flush=True); ctx.close(); b.close()
print('ALL GOOD' if not bad else f'{bad} OF {n} WRONG'); sys.exit(1 if bad else 0)
