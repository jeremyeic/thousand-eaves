#!/usr/bin/env python3
"""Pictures of the models into shots/m-<name>.png. models_shots.py name:WxH[@dpr]:query ... or no arguments for the usual sheet.
Query: s=<scene>&day=0..1&q=0|1 and more, see tests/models.html. Prints draw calls and triangles. --stats prints the triangles of every kind."""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_address[1]}/tests/models.html'
USUAL = [f'board-{n}:393x560@3:s=board&day={d}' for n, d in (('day', .28), ('dusk', .82), ('night', 1))] + [f'{s}-{n}:900x460@2:s={s}&day={d}' for s in ('towers1', 'towers2') for n, d in (('day', .28), ('night', 1))] + [f'{s}:900x420@2:s={s}' for s in ('plants', 'maple', 'grain', 'iris', 'village', 'crag', 'bits', 'rise', 'grow', 'smalls')] + ['village-night:900x420@2:s=village&day=1', 'bits-night:900x420@2:s=bits&day=1']
USUAL += [f'{s}:900x420@2:s={s}' for s in ('states', 'slab', 'gates', 'life', 'reeds', 'hut', 'smalls') if not any(a.startswith(s + ':') for a in USUAL)] + ['full:393x640@3:s=full&day=.28']      # every scene once
if '--low' in sys.argv: USUAL = [a.replace(':', '-low:', 1) + '&q=0' for a in USUAL]
args = sys.argv[1:]; stats = '--stats' in args; args = [a for a in args if a not in ('--stats', '--low')]
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True, args=['--use-angle=metal', '--enable-gpu']); bad = 0
    for a in args or USUAL:
        name, size, q = a.split(':', 2); size, _, d = size.partition('@'); w, h = map(int, size.split('x')); c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=float(d or 2)); pg = c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text[:1800]) if m.type in ('error', 'warning') and 'GPU stall' not in m.text else None)
        pg.goto(URL + '?' + q)
        try: pg.wait_for_function('self.READY', timeout=30000)
        except Exception: print(name, 'did not start', errs[:4]); bad = 1; c.close(); continue
        if 'eval=' in q: pass
        info = pg.evaluate('INFO()'); f = os.path.join(OUT, f'm-{name}.png'); pg.screenshot(path=f); print(name, json.dumps(info), errs[:3] or ''); bad |= bool(errs)
        if stats: print(json.dumps(pg.evaluate('M.stats()'))); stats = False
        c.close()
    b.close()
sys.exit(bad)
