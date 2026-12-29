#!/usr/bin/env python3
"""The website without internet, a saved game across an update, and how the page starts for the app: offline.py. Works on a copy, so the real build isn't touched."""
import functools, http.server, json, os, shutil, sys, tempfile, threading, time
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); T = tempfile.mkdtemp(prefix='ea-offline-'); fails = []
for f in os.listdir(R):
    if f.endswith(('.png', '.html', '.js', '.webmanifest')): shutil.copy(os.path.join(R, f), T)
def check(n, ok, d=''): print(('ok   ' if ok else 'FAIL ') + n + ('' if ok else f'  {d}'), flush=True); ok or fails.append(n)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=T)); threading.Thread(target=srv.serve_forever, daemon=True).start(); port = srv.server_address[1]; U = f'http://127.0.0.1:{port}/index.html'
PLAY = "() => { const X=__EA, L=X.legal(), p=L.filter(c=>c[0]==='p'); X.act(p.length?p[(X.S.v*7)%p.length]:L[0]); }"; READY = "__EA.S&&(__EA.S.over||(__EA.V===__EA.S&&!__EA.playing&&__EA.legal().length))"
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=metal']); c = b.new_context(viewport={'width': 393, 'height': 852}, has_touch=True, reduced_motion='reduce'); c.add_init_script("window.EA_SW=1;if(!localStorage.getItem('eaves.prefs'))localStorage.setItem('eaves.prefs','{\"fast\":true,\"seats\":{\"1\":\"0\"}}')"); errs, asked = [], []
    c.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else (asked.append(r.request.url), r.abort())); pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(U); pg.wait_for_function("navigator.serviceWorker&&navigator.serviceWorker.controller", timeout=20000); pg.reload(); pg.wait_for_timeout(800); srv.shutdown(); srv.server_close(); pg.reload(); pg.wait_for_timeout(1500); check('the page opens with the server gone', pg.locator('[data-act=start]').count() == 1)
    pg.locator('[data-act=start]').tap()
    for _ in range(12): pg.wait_for_function(READY, timeout=30000); pg.evaluate(PLAY)
    pg.wait_for_function(READY, timeout=30000); check('a game goes on without internet', pg.evaluate("__EA.G.moves.length") > 12); other = [u for u in asked if not u.startswith(('https://cdn.jsdelivr.net/npm/ggwave@', 'https://fonts.googleapis.com/', 'https://fonts.gstatic.com/'))]; check('besides its fonts and the sound library it asks nobody for anything', not other, other[:3]); pg.evaluate('__EA.goHome()'); g = pg.evaluate("Object.keys(__EA.games)[0]"); n = pg.evaluate(f"__EA.games['{g}'].moves.length")
    # an update: a page with another version, and its own store
    s = open(os.path.join(T, 'index.html'), encoding='utf-8').read().replace('name="build" content="', 'name="build" content="next-', 1); open(os.path.join(T, 'index.html'), 'w', encoding='utf-8').write(s); w = open(os.path.join(T, 'sw.js')).read().replace("eaves-", "eaves-next-", 1); open(os.path.join(T, 'sw.js'), 'w').write(w)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=T)); threading.Thread(target=srv.serve_forever, daemon=True).start(); pg.reload(); pg.wait_for_timeout(2500); pg.reload(); pg.wait_for_timeout(1500)
    check('the update arrives', pg.evaluate("document.querySelector('meta[name=build]').content").startswith('next-')); check('the old page’s store is gone', all('next' in q for q in pg.evaluate("caches.keys()")), pg.evaluate("caches.keys()")); pg.evaluate(f"__EA.openGame('{g}')"); check('the saved game is still there', pg.evaluate("__EA.G.moves.length") == n)
    check('no page errors', not errs, errs[:4]); c.close()
    # the app asks each game for its list of games in progress, on a page that must do nothing else
    c = b.new_context(viewport={'width': 393, 'height': 852}); pg = c.new_page(); pg.goto(U); pg.evaluate("localStorage.setItem('eaves.prefs','{\"fast\":true,\"seats\":{\"1\":\"0\"},\"simple\":true}')"); pg.reload(); pg.wait_for_timeout(500); pg.locator('[data-act=start]').click(); pg.wait_for_function(READY, timeout=30000); pg.evaluate(PLAY); pg.wait_for_timeout(1500); store = pg.evaluate("localStorage.getItem('eaves.games')")
    q = c.new_page(); q.add_init_script("window.__sent=[];window.webkit={messageHandlers:{app:{postMessage:m=>__sent.push(JSON.parse(JSON.stringify(m)))},nearby:{postMessage:m=>__sent.push(m)}}}"); q.goto(U + '?applist=1'); q.wait_for_timeout(900); sent = q.evaluate('__sent'); on = [m for m in sent if m.get('op') == 'ongoing']; check('with ?applist=1 it sends its games in progress', len(on) == 1 and len(on[0]['list']) == 1, sent); print('     ', json.dumps(on[:1], ensure_ascii=False)[:300]); check('and nothing else, and it starts nothing', len(sent) == 1 and q.evaluate("typeof window.__EA") == 'undefined', sent); check('the saved games are untouched', q.evaluate("localStorage.getItem('eaves.games')") == store); b.close()
shutil.rmtree(T); print('all passed' if not fails else f'{len(fails)} failed'); sys.exit(bool(fails))
