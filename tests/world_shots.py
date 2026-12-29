#!/usr/bin/env python3
"""Pictures of the valley into shots/. world_shots.py name:WxH[@dpr]:query[:js] ... ; no arguments: the usual set; `check`: the self-checks, no pictures; `perf`: draw calls, triangles, time. JS runs once the land stands (it may be async); WAIT=ms waits before the picture.
Sizes know the part of the page the map gets (FRAME) and the strip for the hand."""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
FRAME = {'393x852': ('4,96,385,470', '74,735,245,111'), '852x393': ('6,6,468,381', '554,305,224,80'), '466x678': ('4,92,458,360', '74,590,318,82'), '951x669': ('6,6,649,657', '735,547,142,114'), '834x1194': ('4,96,826,800', '111,1040,612,148'), '1194x834': ('6,6,812,822', '898,651,222,175'), '1440x900': ('6,6,982,888', '1068,703,298,189'), '1920x1080': ('6,6,1348,1068', '1434,845,412,227')}      # as the page gives them (28 December); broad pages: the map left, everything else in a column on the right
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
# ---------- what can be checked without looking: world_shots.py check
CHECKS = {
 'finger': r"""async () => { const bad = [], n = 168; for (const [k, dx, dy, z] of [['home', 0, 0, 1], ['tilted', 40, 30, 1], ['near', 0, 0, 2.4]]) { W.board(0); if (dx) W.drag(dx, dy); if (z > 1) W.zoom(z, innerWidth / 2, innerHeight / 3); for (let i = 0; i < n; i++) { const p = W.at(i); if (p.x < 2 || p.y < 2 || p.x > innerWidth - 2 || p.y > innerHeight - 2) { if (k === 'home') bad.push(k + ' off page ' + i); continue; } const q = W.pick(p.x, p.y); if (!q || q.kind !== 'space' || q.at !== i) bad.push(k + ' ' + i + ' -> ' + JSON.stringify(q)); } W.release(); } W.board(0); return bad.slice(0, 6); }""",
 'directions': r"""() => { const bad = [], S = [1, 12, -1, -12]; for (let d = 0; d < 4; d++) { const a = W.at(78), b = W.at(78 + S[d]), x = b.x - a.x, y = b.y - a.y, on = Math.abs(x) > Math.abs(y) ? (x > 0 ? 0 : 2) : (y > 0 ? 1 : 3); if (W.dirOnPage(d) !== on) bad.push('map ' + d + ' is page ' + on + ', said ' + W.dirOnPage(d)); if (W.dirOnMap(on) !== d) bad.push('back ' + on); } return bad; }""",
 'hand': r"""async () => { const bad = []; HAND([0, 3, 5], 1); await new Promise(r => setTimeout(r, 700)); for (let k = 0; k < 3; k++) { const p = W.handAt(k), q = p && W.pick(p.x, p.y); if (!q || q.kind !== 'hand' || q.k !== k) bad.push(k + JSON.stringify([p, q])); } W.hand(null); if (W.handAt(0)) bad.push('still there'); return bad; }""",
 'pause': r"""async () => { const bad = [], w = ms => new Promise(r => setTimeout(r, ms)), t = W._t; W.pause(true); await w(80); let a = t.drawn; await w(400); if (t.drawn !== a) bad.push('drew while paused'); const t0 = performance.now(); await W.play({k: 'draw', w: 'A', n: 1}); if (performance.now() - t0 > 60) bad.push('play waits while paused'); W.pause(false); await w(1500); a = t.drawn; await w(2000); const f = (t.drawn - a) / 2; if (f < 20 || f > 36) bad.push('idle pictures a second: ' + f); return bad; }""",
 'game': r"""async () => { const bad = [], t = W._t; let n = 0; const same = () => { const D = t.D(), want = new Map(); for (const g of D.g.values()) if (g.w && g.towers) want.set(g.at, g.w + g.towers); D.v.forEach((w, v) => { if (w) want.set(EN.MAPS[D.map].vill[v].cells[0], w + '1'); }); const got = new Map([...t.TW].map(([i, q]) => [i, q.w + q.n])); for (const [i, k] of want) if (got.get(i) !== k) bad.push('move ' + n + ': space ' + i + ' wants ' + k + ' has ' + got.get(i)); for (const i of got.keys()) if (!want.has(i)) bad.push('move ' + n + ': a tower too many at ' + i); };
    const pl = 2 + 'abcdef'.indexOf(t.D().map) % 3; S0 = PLAYED({map: t.D().map, moves: 0, n: pl, seed: 11}); W.sync(MODEL(S0, null), {quiet: true}); await t.done(); same();
    while (!S0.over && n < 400 && bad.length < 4) { const c = MOVE(S0, S0.r), r = S0.r, Z = EN.apply(S0, c); Z.r = r; for (const f of Z.fx) { const p = W.play(f); if (n % 9) W.rush(); await p; } const before = JSON.stringify([...t.TW].map(([i, q]) => [i, q.w, q.n]).sort((a, b) => a[0] - b[0])); S0 = Z; W.sync(MODEL(S0, null), {quiet: n % 5 === 0}); same(); const after = JSON.stringify([...t.TW].map(([i, q]) => [i, q.w, q.n]).sort((a, b) => a[0] - b[0])); if (before !== after && !Z.fx.some(f => f.k === 'next')) bad.push('move ' + n + ' ' + Z.fx.map(f => f.k) + ': acting out left ' + before.slice(0, 90) + ' the truth is ' + after.slice(0, 90)); n++; } if (!S0.over) bad.push('stopped after ' + n + ' moves'); console.log(pl + ' players, ' + n + ' moves'); window.GAME = pl + ' players, ' + n + ' moves to the end'; return bad; }""",
 'quality': r"""async () => { const bad = [], w = ms => new Promise(r => setTimeout(r, ms)), t = W._t; if (location.search.includes('still')) return []; W.gfx('auto'); await w(700); if (t.q !== 2) bad.push('auto does not start high'); W.ghost(null); const p = W.play({k: 'next'}); t.X.want = 0; let early = false, done = false; p.then(() => done = true); while (!done) { if (t.q !== 2) early = true; await w(20); } if (early) bad.push('dropped while an effect was playing'); W.ghost({kind: 1, dir: 0, a: 5, ok: true, w: 'A'}); t.X.want = 0; await w(1500); if (t.q !== 2) bad.push('dropped while a tile was held'); W.ghost(null); t.X.want = 0; for (let i = 0; i < 100 && t.q; i++) await w(50); if (t.q !== 0) bad.push('never dropped'); await w(200); const a = t.step(); W.gfx('low'); const n = [...t.TW.keys()].length; await w(200); W.gfx('auto'); await w(400); const b = t.step(); if (b.tris < a.tris * 1.15) bad.push('models do not follow: ' + a.tris + ' ' + b.tris); if ([...t.TW.keys()].length !== n) bad.push('towers lost'); if (t.err) bad.push(t.err); return bad; }""",
 'memory': r"""async () => { const w = ms => new Promise(r => setTimeout(r, ms)), t = W._t, go = async m => { S0 = PLAYED({map: m, moves: 24, seed: 3}); W.sync(MODEL(S0, .4), {quiet: true}); await t.done(); t.step(); }; const bad = [], woods = m => { for (const k of ['trees0', 'trees1', 'trees2']) { const I = t.X[k]; if (!I) continue; const a = I.instanceMatrix.array, at = new Set(); for (let i = 0; i < I.count; i++) at.add(a[i * 16 + 12].toFixed(2) + ',' + a[i * 16 + 14].toFixed(2)); if (!I.count || at.size < I.count * .95) bad.push('map ' + m + ': ' + k + ' stand on ' + at.size + ' spots, not ' + I.count); } if (t.X.grass.geometry.instanceCount < 800) bad.push('map ' + m + ': grass ' + t.X.grass.geometry.instanceCount); }; for (const m of 'abcdef') { await go(m); woods(m); } const a = t.step(); for (const m of 'abcdef') await go(m); const b = t.step(); return b.geos > a.geos + 3 || b.tex > a.tex + 1 || b.progs > a.progs ? [...bad, JSON.stringify([a, b])] : bad; }""",
 'lost': r"""async () => { const bad = [], w = ms => new Promise(r => setTimeout(r, ms)), t = W._t, x = t.gl.getContext().getExtension('WEBGL_lose_context'); if (!x) return ['no extension']; x.loseContext(); await w(200); const a = t.drawn; await W.play({k: 'place', w: 'A', kind: 0, a: 0, b: 1}); W.ghost({kind: 1, dir: 0, a: 5, ok: true, w: 'A'}); W.marks([{cells: [3], look: 'can'}]); W.hand([{kind: 2, dir: 0, sel: true, can: true}]); await w(200); if (t.drawn !== a) bad.push('drew while lost'); if (!W.at(5)) bad.push('at() fails'); x.restoreContext(); await w(900); if (t.drawn <= a) bad.push('does not draw again'); if (t.err) bad.push(t.err); W.ghost(null); return bad; }"""}
PERF = r"""async () => { const t = W._t, g = t.gl.getContext(), px = new Uint8Array(4), wait = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px), med = a => a.sort((x, y) => x - y)[a.length >> 1].toFixed(1), out = {}; t.freeze();
  for (const q of [2, 1, 0]) { t.setQ(q); for (let i = 0; i < 8; i++) t.step(); wait(); const run = shade => { const cpu = [], all = []; for (let i = 0; i < 40; i++) { t.X.clock += 16; if (shade) t.X.shadeOn = true; const a = performance.now(); t.step(); const b = performance.now(); wait(); cpu.push(b - a); all.push(performance.now() - a); } return [med(cpu), med(all)]; }; const s = t.step(), [c, a] = run(false), [c2, a2] = run(true); out['q' + q] = {calls: s.calls, triangles: s.tris, 'cpu ms': c, 'whole ms': a, 'with new shadows': a2}; } t.setQ(2); t.thaw(); return JSON.stringify(out); }"""
def perf(b, url, only=None):
    for size, q in [('393x852', 'moves=0&day=.4'), ('393x852', 'moves=30&day=.4'), ('393x852', 'moves=64&day=1&n=4&map=b'), ('1440x900', 'moves=64&day=1&n=4&map=b')][slice(only, None if only is None else only + 1)]:
        c, pg, errs = page(b, url, size, q, 2); print(size, q, pg.evaluate(PERF), 'first build', pg.evaluate('Math.round(W._t.X.took)'), 'ms', errs[:2] or ''); c.close()
def check(b, url, only=None, names=None):
    bad = 0
    for size, q in [('393x852', 'moves=26&day=.4'), ('852x393', 'moves=26&day=.4&map=b'), ('393x852', 'moves=6&day=.4&still&map=c')][slice(only, None if only is None else only + 1)]:
        c, pg, errs = page(b, url, size, q, 1); print(size, q, '| graphics:', pg.evaluate("(() => { const g = W._t.gl.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?' })()"))
        for k, f in CHECKS.items():
            if names and k not in names: continue
            if 'still' in q and k == 'pause': f = r"async () => { const w = ms => new Promise(r => setTimeout(r, ms)), t = W._t; await w(1200); const a = t.drawn; await w(1500); return t.drawn - a > 4 ? ['still, yet drew ' + (t.drawn - a) + ' times'] : []; }"
            r = pg.evaluate(f); bad += len(r); print('  ok ' if not r else '  !! ', k, r or '', pg.evaluate('window.GAME || ""') if k == 'game' else '')
        e = [x for x in errs if 'context' not in x.lower()]; bad += len(e); print('  errors:', e[:3] or 'none'); c.close()
    print('ALL GOOD' if not bad else f'{bad} PROBLEMS'); return bad
if __name__ == '__main__':
    url = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', headless=True, args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
        try:
            if sys.argv[1:2] == ['check']: sys.exit(1 if check(b, url, int(sys.argv[2]) if sys.argv[2:] else None, sys.argv[3:]) else 0)
            if sys.argv[1:2] == ['perf']: perf(b, url, int(sys.argv[2]) if sys.argv[2:] else None); sys.exit(0)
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
