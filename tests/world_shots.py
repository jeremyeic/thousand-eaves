#!/usr/bin/env python3
"""Pictures of the valley into shots/. world_shots.py name:WxH[@dpr]:query[:js] ... ; no arguments: the usual set. JS runs once the land stands (it may be async); WAIT=ms waits before the picture.
Sizes know the part of the page the map gets (FRAME) and the strip for the hand."""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
FRAME = {'393x852': ('6,104,381,470', '6,640,381,118'), '360x640': ('4,92,352,344', '4,470,352,96'), '852x393': ('196,44,500,338', '706,60,140,270'), '466x678': ('6,96,454,372', '6,500,454,110'), '951x669': ('200,64,560,592', '770,120,176,430'), '834x1194': ('10,104,814,800', '10,950,814,160'), '1194x834': ('230,70,730,750', '980,140,206,520'), '1440x900': ('250,72,930,812', '1196,150,236,560')}
FILM = [int(x) for x in os.environ.get('FILM', '').split(',') if x]; CLIP = dict(zip(('x', 'y', 'width', 'height'), map(int, os.environ['CLIP'].split(',')))) if os.environ.get('CLIP') else None      # FILM=80,240,600 CLIP=x,y,w,h: several moments of what the JS started (it must call W._t.freeze() first)
USUAL = ['early:393x852:moves=4&day=.05', 'middle:393x852:moves=26&day=.4', 'full:393x852:moves=60&day=.75', 'night:393x852:moves=50&day=1'] + [f'map-{m}:393x852:map={m}&moves=22&day=.35' for m in 'bcdef'] + [f'size:{z}:moves=30&day=.4' for z in FRAME]
def serve():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start(); return f'http://127.0.0.1:{srv.server_address[1]}/tests/world.html'
def page(b, url, size, q, d=2):
    w, h = map(int, size.split('x')); c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=d); pg = c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text.replace('THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false','')[:900]) if m.type in ('error', 'warning') and '404' not in m.text and 'GPU stall' not in m.text else None)
    if 'frame=' not in q and size in FRAME: q += '&frame=' + FRAME[size][0]
    if 'strip=' not in q and size in FRAME: q += '&strip=' + FRAME[size][1]
    pg.goto(url + '?' + q)
    try: pg.wait_for_function('self.READY', timeout=20000)
    except Exception: sys.exit('the bench did not start: ' + ' | '.join(errs[:4]))
    if 'nowait' not in q: pg.evaluate('W._t.done()')
    return c, pg, errs
if __name__ == '__main__':
    url = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', headless=True, args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
        try:
            for a in sys.argv[1:] or USUAL:
                name, size, q, *js = a.split(':', 3); size, _, d = size.partition('@'); c, pg, errs = page(b, url, size, q, float(d or 2))
                try:
                    if js: print('  js:', pg.evaluate('async () => { ' + js[0] + ' }'))
                    if FILM:                                   # the clock stands still between pictures, so an effect can be looked at moment by moment
                        t = 0
                        for m in FILM: pg.evaluate('ms => W._t.pass(ms)', m - t); t = m; pg.screenshot(path=os.path.join(OUT, f'w-{name}-{m}.png'), clip=CLIP)
                        print(name, errs[:3], pg.evaluate('W._t.err')); c.close(); continue
                    pg.wait_for_timeout(int(os.environ.get('WAIT', 500))); f = os.path.join(OUT, f'w-{name}-{size}.png'); pg.screenshot(path=f); print(f, json.dumps(pg.evaluate('W._t.step(.016)')), errs[:2] or '')
                except Exception as e: print(name, 'failed', str(e)[:600], errs[:4])
                c.close()
        finally: b.close()
