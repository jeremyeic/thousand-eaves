#!/usr/bin/env python3
"""Test the computer players in macOS's jsc (no Node needed). At most two processes.

  python3 tests/run_ai.py              whole games on every map and mix of options, then matches between the levels and times
  python3 tests/run_ai.py --quick      whole games only: legal, no peeking, the same every time, advice true word for word
  python3 tests/run_ai.py --only 2v1 --seats 4 --deals 60 [--x 2] [--seed 500]    one match: one player of level 2 among level 1, each deal from every seat
"""
import argparse, collections, json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'
ap = argparse.ArgumentParser(); ap.add_argument('--quick', action='store_true'); ap.add_argument('--only'); ap.add_argument('--seats', type=int, default=2); ap.add_argument('--deals', type=int, default=0); ap.add_argument('--x', type=int, default=0); ap.add_argument('--seed', type=int, default=1); ap.add_argument('--every', type=int, default=9)
ap.add_argument('--jobs', type=int, default=2); ap.add_argument('--ai'); ap.add_argument('--maps', help='another maps.js'); ap.add_argument('--on', default='abcdef', help='letters of the maps to play'); ap.add_argument('--rounds', type=int, default=1); opt = ap.parse_args()
rd = lambda p: open(p, encoding='utf-8').read(); code = '\n'.join([rd(opt.maps or R + '/src/maps.js'), rd(R + '/src/engine.js'), rd(opt.ai or R + '/src/ai.js')]); test = rd(R + '/tests/ai_test.js'); pool = ThreadPoolExecutor(min(2, opt.jobs)); bad = 0
def run(part):
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as f: f.write('const PART=' + json.dumps(part) + ';\n' + code + '\n' + test)
    p = subprocess.run([JSC, f.name], capture_output=True, text=True); os.unlink(f.name); return p.stdout, p.stderr
def gather(parts):
    global bad
    for out, err in pool.map(run, parts):
        for l in out.split('\n'):
            if l.startswith('FAIL'): print(l, flush=True)
        m = [l for l in out.split('\n') if l.startswith('RESULT ')]
        if not m: bad += 1; print('FAIL no result', out[-600:], err[-900:]); continue
        o = json.loads(m[0][7:]); bad += o['fails']; yield o
def whole():
    global bad
    games = [(f'w{opt.seed}.{r}.{x}.{n}', n, opt.on[(x + n + r) % len(opt.on)], x | (x + n + r) % 2 * 16, [(j + r + x) % 3 for j in range(n)]) for r in range(opt.rounds) for x in range(16) for n in (2, 3, 4)]; tot = collections.Counter(); asks = collections.Counter(); said = collections.Counter()
    for o in gather([dict(part='whole', seed=opt.seed + i, every=opt.every, games=games[i:i + 4]) for i in range(0, len(games), 4)]): tot.update({k: o[k] for k in ('games', 'moves', 'views', 'tips', 'steps')}); asks.update(o['asks']); said.update(o['said'])
    print(f"whole games: {tot['games']} of {len(games)}, 2 to 4 seats, the 16 mixes of options, every other game with an even start, {tot['moves']} moves, all legal\n  no peeking: {tot['views']} views dealt again twice, same move and advice; in slices: {tot['steps']}; advice checked word for word: {tot['tips']}; asked for {dict(asks)}")
    if tot['games'] < len(games): bad += 1; print('FAIL games are missing')
    if opt.quick: print('  what advice says, most often first:'); [print(f'    {n:4} {k}') for k, n in said.most_common(400)]
def match(a, b, seats, deals, x=0):
    size = max(1, min(12, -(-deals // 6))); T = collections.Counter()
    for o in gather([dict(part='match', a=a, b=b, n=seats, x=x, maps=opt.on, seed=opt.seed + i, deals=min(size, deals - i)) for i in range(0, deals, size)]): T.update({k: o[k] for k in ('win', 'g', 'sq', 'deals')})
    p = T['win'] / T['g']; m = T['win'] / T['deals']; se = (max(1e-9, T['sq'] / T['deals'] - m * m) / T['deals']) ** .5 / seats; print(f"  one {'easy middle hard'.split()[a]} among {'easy middle hard'.split()[b]}, {seats} players, options {x}: wins {100 * p:.1f}% +-{196 * se:.1f} (even would be {100 / seats:.0f}%), {T['g']} games", flush=True); return p, se
if opt.only: a, b = map(int, opt.only.split('v')); match(a, b, opt.seats, opt.deals or 60, opt.x)
else:
    whole()
    if not opt.quick:
        print('matches (each deal played once from every seat; the margin is 95%)')
        for a, b, seats, deals in ((1, 0, 2, 150), (1, 0, 3, 80), (1, 0, 4, 60), (2, 1, 2, 90), (2, 1, 3, 40), (2, 1, 4, 30)):
            p, se = match(a, b, seats, opt.deals or deals)
            if p - 2 * se <= 1 / seats: bad += 1; print('FAIL not clearly better')
        L = [[], [], []]
        for o in gather([dict(part='clock', seed=opt.seed, games=2, maps=opt.on)]): [L[i].extend(v) for i, v in enumerate(o['times'])]
        print('milliseconds a place: ' + '; '.join(f"{n} {sorted(l)[len(l) // 2]:.1f} (nine in ten under {sorted(l)[len(l) * 9 // 10]:.1f}, most {max(l):.0f})" for n, l in zip(('easy', 'middle', 'hard'), L)))
print('%d FAILED' % bad if bad else 'ai: all passed'); sys.exit(1 if bad else 0)
