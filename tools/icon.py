#!/usr/bin/env python3
"""The app icon, rendered from the game's own towers and plants: writes src/icon.png (1024 x 1024, no transparency).
Uses the bench page tests/models.html with one more scene. icon.py [out.png] [day] [pitch]"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
from PIL import Image
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(R, 'src', 'icon.png'); DAY = sys.argv[2] if len(sys.argv) > 2 else '.91'; PITCH = sys.argv[3] if len(sys.argv) > 3 else '19'
SCENE = """const SC = { icon() { const t = put(M.tower('A'), 0, 0, 0); t.stage(2, 1);
  garden(1, [[0, 0], [1, 0], [-1, 0], [0, 1], [-1, -1], [1, -1], [2, -1], [-2, -1]]); garden(2, [[-1, 1], [-2, 1], [-1, 2], [-2, 0], [-3, 0], [-2, 2]]); garden(3, [[1, 1], [2, 1], [1, 2], [2, 0], [3, 0], [0, 2], [2, 2]]); garden(1, [...Array(60).keys()].flatMap(k => { const x = k % 10 - 5, z = -2 - Math.floor(k / 10); return (x * 7 + z * 5) % 6 === 0 ? [] : [[x, z]]; }).filter(([x, z]) => !(z === -2 && Math.abs(x) > 4)));
  put(M.lantern('#ff9a5a'), -.6, .62, .5); put(M.lantern('#ffb066'), .62, .42, .55); put(M.lantern('#ff9a5a'), .72, 1.2, -.1); put(M.lantern('#ffb066'), -.74, 1.36, -.2);
  const sky = document.createElement('canvas'); sky.width = 8; sky.height = 256; const g = sky.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 256); [[0, '#2a3f6e'], [.32, '#7a6aa2'], [.52, '#f0a27a'], [.62, '#ffd59a'], [1, '#ffd59a']].forEach(([a, c]) => l.addColorStop(a, c)); g.fillStyle = l; g.fillRect(0, 0, 8, 256); const x = new T.CanvasTexture(sky); x.colorSpace = T.SRGBColorSpace; scene.background = x; scene.fog = new T.Fog('#e39a86', 6.5, 12.5);
  return {at: [0, .88, 0], w: 2.02, pitch: 19}; },"""
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=R)); threading.Thread(target=s.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=metal']); c = b.new_context(viewport={'width': 1024, 'height': 1024}, device_scale_factor=2); g = c.new_page(); g.on('pageerror', lambda e: print('ERR', e))
    page = open(os.path.join(R, 'tests', 'models.html'), encoding='utf-8').read(); assert 'const SC = {' in page; page = page.replace('const SC = {', SCENE, 1).replace('<div id="say"></div>', '<div id="say" hidden></div>', 1)
    g.route('**/tests/models.html*', lambda r: r.fulfill(body=page, content_type='text/html')); g.goto(f'http://127.0.0.1:{s.server_address[1]}/tests/models.html?s=icon&day={DAY}&pitch={PITCH}&night=1&yaw=14'); g.wait_for_timeout(2500); g.evaluate("document.querySelectorAll('div').forEach(d=>d.style.display='none')"); g.screenshot(path=OUT); b.close()
Image.open(OUT).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(OUT, optimize=True); print(OUT)
