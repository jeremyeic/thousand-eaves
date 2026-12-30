#!/usr/bin/env python3
"""Every lesson played through on the page as a learner would, by touching what the page shows, with a wrong try wherever there is one.
learn.py [lesson ids]   EA_SITE=<folder>  VIEW=valley  SHOTS=<folder>  SIZE=402x874"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
site = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.environ.get('EA_SITE') or ROOT)); threading.Thread(target=site.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{site.server_address[1]}/index.html'; FAILS = []; SHOTS = os.environ.get('SHOTS'); PLAIN = os.environ.get('VIEW') != 'valley'; W, H = map(int, os.environ.get('SIZE', '402x874').split('x'))
def check(n, ok, d=''): print(('ok   ' if ok else 'FAIL ') + n + ('' if ok else f'  {d}'), flush=True); ok or FAILS.append(n)
STEP = "(()=>{const G=X.G;if(!G||!G.lesson)return null;const L=X.lessons.find(l=>l.id===G.lesson),t=L.steps[G.step];return {i:G.step,n:L.steps.length,want:!!t&&t.want!=null,by:t&&t.by,say:t&&t.say,done:!t,playing:X.playing,k:X.S.ask&&X.S.ask.k}})()"
COVER = "(()=>{const c=[...document.querySelectorAll('#panel>*')].find(e=>e.offsetHeight);if(!c||document.body.classList.contains('side'))return [0,0];const r=c.getBoundingClientRect(),b=Math.max(...[0,11,156,167].map(i=>{const q=X.board.at(i);return q.y+q.r})),h=document.querySelector('#hand').getBoundingClientRect();return [Math.round(b-r.top),Math.round(r.bottom-h.top)]})()"
WORST = [0, '', 0]
# Beside the map: is the card's button in view and off its words, and how small was the card set?
SIDE = "(()=>{const c=document.querySelector('#panel .pre');if(!c||!document.body.classList.contains('side'))return null;const q=c.querySelector('.main').getBoundingClientRect(),p=document.querySelector('#panel').getBoundingClientRect();const w=c.querySelector('.pt').getBoundingClientRect(),b=c.querySelector('.pb').getBoundingClientRect();return [Math.max(Math.round(q.bottom-p.bottom),b.top<w.bottom-3&&b.left<w.right-3?Math.round(w.bottom-b.top):0),(c.className.match(/lng|brief|flow/g)||['as it is']).pop(),document.querySelector('#panel').children.length]})()"
OUT = [0, '', {}]
# Beside the map: is every button of the lesson in view, and can a finger scroll what scrolls? iOS scrolls nothing whose touches go through to the map
ROW = "(()=>{const P=document.querySelector('#panel'),p=P.getBoundingClientRect();if(!document.body.classList.contains('side'))return null;return [Math.round(Math.max(0,...[...P.querySelectorAll('.btn, .open.ask .ot')].filter(e=>e.offsetHeight).map(e=>{const r=e.getBoundingClientRect();return Math.max(r.bottom-p.bottom,p.top-r.top)}))),[...document.querySelectorAll('#g *')].filter(e=>/auto|scroll/.test(getComputedStyle(e).overflowY)&&getComputedStyle(e).pointerEvents==='none').map(e=>e.id||e.className).join()]})()"
HID = [0, '', '']
def cover(ev, what):
    r = ev(ROW)
    if r: HID[:2] = [r[0], what] if r[0] > HID[0] else HID[:2]; HID[2] = HID[2] or r[1]
    s = ev(SIDE)
    if s: k = f'{s[1]}, {s[2]} boxes'; OUT[2][k] = OUT[2].get(k, 0) + 1; OUT[:2] = [s[0], what] if s[0] > OUT[0] else OUT[:2]
    c = ev(COVER)[0]; WORST[2] += 1
    if c > WORST[0]: WORST[:2] = [c, what]
def lesson(p, ev, id, shot):
    ev(f"X.DO.lesson({{l:'{id}'}})"); p.wait_for_timeout(500); wrong = 0
    for turn in range(80):
        for _ in range(200):
            s = ev(STEP)
            if s and not s['playing'] and not s['by']: break
            p.wait_for_timeout(100)
        else: check(f'{id}: the other player moves on', False, s); return
        if s['done']: break
        p.wait_for_timeout(320); shot(f'{id}-{s["i"]:02d}'); cover(ev, f'{id} {s["i"] + 1}'); txt = p.inner_text('#panel'); check(f'{id} {s["i"] + 1}/{s["n"]}: the words are on the page', s['say'].replace('’', "'")[:24] in txt.replace('’', "'"), (s['say'], txt)) if s['say'].replace('’', "'")[:24] not in txt.replace('’', "'") else None
        if not s['want']: p.locator('#panel [data-act=lnext]').click(); continue
        codes = ev(f"(()=>{{const L=X.lessons.find(l=>l.id==='{id}'),t=L.steps[X.G.step];return [X.legal().filter(c=>X.lessons.ok(t,X.S,c)),X.legal().filter(c=>!X.lessons.ok(t,X.S,c))]}})()"); check(f'{id} {s["i"] + 1}: there is a move that fits', bool(codes[0]), s) if not codes[0] else None
        def do(c):
            if c[0] == 'p':
                t = ev(f"X.E.dec('{c}')"); ev(f"(X.DO.unpick(),X.DO.tile({{k:X.S.hand.A.indexOf({t['kind']})}}))"); p.wait_for_timeout(120); q = ev(f"X.board.at({t['a']})"); p.touchscreen.tap(q['x'], q['y']); p.wait_for_timeout(150)
                for _ in range(9):
                    h = ev("X.held()&&X.held().code")
                    if h == c: break
                    p.locator('#hand [data-act=turn]').click(); p.wait_for_timeout(60)
                if h != c: ev(f"(()=>{{const t=X.E.dec('{c}');X.ui.dir=t.dir;X.ui.s=t.a;X.ui.flip=false;X.redraw()}})()")
                p.wait_for_timeout(300); cover(ev, f'{id} {s["i"] + 1} with {c} on its place'); shot(f'{id}-{s["i"]:02d}-{c}'); p.locator('#panel [data-act=build]').click()
            else:
                b = p.locator(f'#panel [data-act=code][data-k="{c}"]')
                if not b.count(): p.locator(f'#panel [data-act=pick][data-k="{c}"]').first.click(); p.wait_for_timeout(320); cover(ev, f'{id} {s["i"] + 1} with an open tile picked')
                p.locator(f'#panel [data-act=code][data-k="{c}"]').first.click()
            p.wait_for_timeout(120)
        if codes[1]:
            n = ev('X.G.step'); do(codes[1][len(codes[1]) // 2]); p.wait_for_timeout(150); wrong += 1; HID[2] = HID[2] or (ev(ROW) or [0, ''])[1]; no = p.locator('#panel .less .no'); ok = ev('X.G.step') == n and no.count() == 1 and len(no.inner_text()) > 8; shot(f'{id}-{s["i"]:02d}-wrong')
            if not ok: check(f'{id} {s["i"] + 1}: a wrong try is answered and plays nothing', False, (ev('X.G.step'), n, codes[1][len(codes[1]) // 2], p.inner_text('#panel')))
        do(codes[0][0])
    try: p.wait_for_function("()=>window.__EA.ui.sheet&&window.__EA.ui.sheet.k==='ldone'", timeout=9000); end = True
    except Exception: end = False
    shot(f'{id}-end'); check(f'{id}: played to its end ({turn} steps, {wrong} wrong tries answered)', end, ev(STEP)); check(f'{id}: remembered as done', ev(f"X.prefs.seen['l-{id}']") == 1)
if __name__ == '__main__':
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', args=['--use-angle=metal']); c = b.new_context(viewport={'width': W, 'height': H}, has_touch=True, service_workers='block', reduced_motion='reduce'); c.add_init_script("if(!localStorage.getItem('eaves.prefs'))localStorage.setItem('eaves.prefs','{\"music\":false,\"fx\":false,\"fast\":true,\"simple\":%s}')" % ('true' if PLAIN else 'false'))
        import layout as LA; LA.edges(c, {(402, 874): 'iphone', (874, 402): 'iphone-wide', (874, 292): 'iphone-tabs', (951, 669): 'duo-open'}.get((W, H), ''))
        if (W, H) == (951, 669): c.add_init_script(LA.SC.corner_script('duo-open'))
        p = c.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e))); p.goto(URL); p.wait_for_timeout(600); ev = lambda x: p.evaluate('()=>{const X=window.__EA;return ' + x + '}')
        def shot(n):
            if SHOTS: os.makedirs(SHOTS, exist_ok=True); p.screenshot(path=f'{SHOTS}/{n}.png')
        L = ev('X.lessons.map(l=>[l.id,l.broken||""])'); check('no lesson is missing', all(not x[1] for x in L), L)
        for id, _ in L:
            if sys.argv[1:] and id not in sys.argv[1:]: continue
            try: lesson(p, ev, id, shot)
            except Exception as e: check(id + ' ran to the end', False, repr(e)[:500])
        check(f'the words leave the map free in all {WORST[2]} looks', WORST[0] <= 5, WORST); OUT[2] and check(f'beside the map the card’s words and its button are in view: {OUT[2]}', OUT[0] <= 2, OUT[:2]); check('no button of a lesson is hidden, and a finger can scroll what scrolls', HID[0] <= 2 and not HID[2], HID); check('no errors', not errs, errs[:3]); check('a lesson never lands among the saved games', ev('Object.keys(X.games).length') == 0); b.close()
    print('ALL GOOD' if not FAILS else f'{len(FAILS)} FAILED'); sys.exit(1 if FAILS else 0)
