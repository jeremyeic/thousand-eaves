#!/usr/bin/env python3
"""The explaining of Thousand Eaves held against the engine, in macOS's jsc (no Node needed).
  run_words.py [rounds]   every test; rounds = random games for each map, number of players and mix of options (default 1). Exits 1 on any failure
  run_words.py quick      the same with a fifth of the games
  run_words.py read       the lessons, the guide and samples of everything else as plain text
  run_words.py find       a new late valley for the lesson "last", written into src/lessons.js. Needed when map a, the number of towers or a rule has changed
  run_words.py shots [guide|lesson|deep|…]   pictures of tests/words.html in shots/ (needs Playwright: ../games-ios/.venv/bin/python)"""
import functools, http.server, json, os, re, subprocess, sys, tempfile, threading
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'
SRC = [f for f in ('src/maps.js', 'src/engine.js', 'src/proto.js', 'src/deep.js', 'src/guide.js', 'src/lessons.js') if os.path.exists(os.path.join(R, f))]
read = lambda f: open(os.path.join(R, f), encoding='utf-8').read()
def run(tail, head='', quiet=False):
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as t: t.write(head + '\n'.join(map(read, SRC)) + '\n' + tail)
    p = subprocess.run([JSC, t.name], capture_output=True, text=True); os.unlink(t.name)
    if not quiet: print(p.stdout + p.stderr, end='')
    return p

# Two players who each take the best of some places they see, until the one whose turn it is has three (or two) towers left and exactly one kind of tile can place them all
FIND = r'''
let r = 99; const rnd = n => ((r = (r * 1103515245 + 12345) & 0x7fffffff) >>> 8) % n , T0 = Date.now(); let bestP = null, games = 0;
const lay = (b, w, c) => { const t = E.dec(c), z = E.copyB(b), fx = []; const last = E.settle('a', z, w, t.kind, t.a, t.b, fx); return {b: z, fx, last}; };
while (Date.now() - T0 < SECONDS * 1000) { games++; const S = E.newGame({gid: 'find' + games, n: 2, map: 'a'}), pool = Array(6).fill(E.EACH), moves = []; let b = S.b, w = 0; const first = games % 2; w = first;
  for (let k = 0; k < 60; k++) {
    const need = b.left[w]; if ((need === 3 || need === 2) && b.left[1 - w] >= 2 && b.left[1 - w] <= 8) { const win = {}, near = {}; for (const c of E.places('a', b, [0, 1, 2, 3, 4, 5].filter(k => pool[k]))) { const z = lay(b, w, c); if (z.last === w) (win[c[1]] = win[c[1]] || []).push([c, z.fx]); else if (need - z.b.left[w] === need - 1) near[c[1]] = (near[c[1]] || 0) + 1; }
      for (const k in win) { const W = win[k], t = W[0][1], v = t.filter(f => f.k === 'take').length, g = t.filter(f => f.k === 'tower').length, others = [0, 1, 2, 3, 4, 5].filter(z => !win[z] && pool[z] > 1).sort((x, y) => (near[y] || 0) - (near[x] || 0)).slice(0, 2); if (W.length > 3 || others.length < 2 || v < 1 || g < 1) continue;
        const score = (need === 3 ? 0 : 9) + (W.length === 1 ? 0 : W.length) * 2 + moves.length / 8 - (g > 1 ? 1 : 0) - (new Set(t.filter(f => f.k === 'tower').map(f => f.n)).size > 1 ? 2 : 0) - Math.min(3, others.reduce((s, z) => s + (near[z] || 0), near[k] || 0) / 4); if (!bestP || score < bestP.score) { const p = pool.slice(); [+k, ...others].forEach(z => p[z]--); const bh = []; for (let z = 0; z < 6 && bh.length < 3; z++) if (p[z] > 0) { p[z]--; bh.push(z); } if (bh.length === 3) bestP = {score, moves: moves.join(''), hand: [+k, ...others].sort(), b: bh, win: W.map(z => z[0]), left: b.left.slice(), n: moves.length}; } } }
    const hand = []; while (hand.length < 3) { const z = rnd(6); if (pool[z] > 0) hand.push(z); else if (!pool.some(Boolean)) break; } const L = E.places('a', b, hand); if (!L.length) break; let best = null; for (const c of L) { if (rnd(3)) continue; const z = lay(b, w, c); if (z.last >= 0) continue; const mine = b.left[w] - z.b.left[w], their = b.left[1 - w] - z.b.left[1 - w], q = mine * 10 - their * 8 + rnd(6); if (!best || q > best.q) best = {q, c, z}; }
    if (!best) break; pool[+best.c[1]]--; moves.push(best.c); b = best.z.b; w = 1 - w; if (Math.min(...b.left) < 1) break; } }
print('FOUND ' + JSON.stringify(bestP) + ' in ' + games + ' games');'''
READ = r'''
const strip = h => h.replace(/<svg[\s\S]*?<\/svg>/g, '[picture]').replace(/<\/(p|li|h3|h4|tr|section|figcaption)>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/ +/g, ' ');
for (const L of LESSONS) { print('\n== ' + L.title + ' (' + L.id + ')' + (L.broken ? ' BROKEN: ' + L.broken : '')); if (L.broken) continue; let S = L.start(); L.steps.forEach((s, i) => { print((i + 1) + '. ' + (s.by ? '[' + s.by + '] ' : '') + s.say + (s.mark.length ? '  {' + s.mark.join(' ') + '}' : '')); if (s.want == null) return;
  const all = E.legal(S), good = all.filter(c => LESSONS.ok(s, S, c)), c = s.by ? LESSONS.move(s, S) : good[0], T = E.apply(S, c), no = new Set(all.filter(c => !good.includes(c)).map(c => LESSONS.answer(s, S, c))); print('     ' + c + ' (' + good.length + ' of ' + all.length + ') -> ' + LESSONS.reply(s, S, c, T)); if (!s.by) for (const t of no) print('     not wanted: ' + t); S = T; }); }
if (typeof GUIDE !== 'undefined') print('\n\n' + strip(GUIDE.html({x: 3, n: 3})));'''

def shots(ONLY=''):
    from playwright.sync_api import sync_playwright
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=R)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    base, out, errs = f'http://127.0.0.1:{srv.server_address[1]}/tests/words.html', os.path.join(R, 'shots'), []; os.makedirs(out, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', headless=True)
        for name, q in (('guide', 'part=guide'), ('guide-on', 'part=guide&x=11&n=3'), ('guide-plain', 'part=guide&plain=1'), *((f'lesson-{l}', 'part=lessons&l=' + l) for l in ('first', 'great', 'village', 'join', 'last', 'more')), ('deep', 'part=deep')):
            if ONLY and ONLY not in name: continue
            pg = b.new_page(viewport={'width': 393, 'height': 852}, device_scale_factor=1.5); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            pg.goto(f'{base}?{q}', wait_until='networkidle'); pg.wait_for_function('document.body.dataset.ready'); wide = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
            if wide > 0: errs.append(f'{name} is {wide} px too wide')
            h = pg.evaluate('document.documentElement.scrollHeight'); step = 2600                       # in pieces: one tall picture can't be read
            for i in range(0, h, step): pg.screenshot(path=os.path.join(out, f'words-{name}-{i // step + 1}.png'), full_page=True, clip={'x': 0, 'y': i, 'width': 393, 'height': min(step, h - i)})
            print(f'{name}: {h} px high'); pg.close()
        b.close()
    print('pictures in', out, '· errors:', errs or 'none'); return 1 if errs else 0

mode = sys.argv[1] if sys.argv[1:] else ''
if mode == 'find':
    p = run(FIND, f'const SECONDS={int(sys.argv[2]) if sys.argv[2:] else 50};\n'); m = re.search(r'FOUND (\{.*\})', p.stdout)
    if not m: sys.exit('nothing found')
    g = json.loads(m.group(1)); s = read('src/lessons.js'); t, n = re.subn(r'/\*LATE\*/.*?/\*END\*/', lambda _: '/*LATE*/const LATE = ' + "{moves: '" + g['moves'] + "', hand: " + json.dumps(g['hand']) + ', b: ' + json.dumps(g['b']) + '};/*END*/', s); assert n == 1
    open(os.path.join(R, 'src/lessons.js'), 'w', encoding='utf-8').write(t); print('written into src/lessons.js'); sys.exit(0)
if mode == 'read': sys.exit(run(READ).returncode)
if mode == 'shots': sys.exit(shots(*sys.argv[2:3]))
# the test takes audit() from the rules' own tests, and the engine's text: every kind of effect in it must have words
fz = read('tests/fuzz.js'); audit = fz[fz.index('function audit('):]; audit = audit[:audit.index('\n}\n') + 3]
w = read('tests/words_test.js')
if mode == 'quick': w = w.replace('for (let x = 0; x < 16; x++)', 'for (let x = n; x < 16; x += 5)'); mode = ''                 # a fifth of the games, for in between
p = run(read('tests/lib.js') + '\n' + audit + '\n' + w, f'const ROUNDS = {int(mode or 1)}, SOURCE = {json.dumps(read("src/engine.js") + read("src/proto.js"))}, PAGE = {json.dumps("".join(read("src/" + f) for f in ("ui1.js", "ui2.js", "ui3.js", "ui4.js", "link.js")))};\n')
sys.exit(0 if p.returncode == 0 and 'all passed' in p.stdout and 'FAIL' not in p.stdout else 1)
