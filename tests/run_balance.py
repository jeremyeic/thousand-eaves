#!/usr/bin/env python3
"""Are the maps and tower counts sound? Whole games between equal computer players in macOS's jsc (no Node needed). At most two processes.

  python3 tests/run_balance.py [--maps abcdef] [--seats 2,3,4] [--deals 100] [--level 1] [--x 0] [--seed 1]
      --towers 24,19,15    try other tower counts (for the seats asked for)      --file other_maps.js    try other maps
      --less 0,1           whoever begins later has so many towers fewer (one number for each place in the turn order)
      --land               also draw each map with how often each space is planted (9: nearly always, -: never) and where games are opened
      --json out.json      keep the numbers
One line per map and number of players: how games end, how long they are, how close, how lively, and who wins by turn order."""
import argparse, json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'
ap = argparse.ArgumentParser(); ap.add_argument('--maps', default='abcdef'); ap.add_argument('--seats', default='2,3,4'); ap.add_argument('--deals', type=int, default=100, help='each is played once with every seat going first'); ap.add_argument('--level', type=int, default=1); ap.add_argument('--x', type=int, default=0); ap.add_argument('--seed', type=int, default=1); ap.add_argument('--towers'); ap.add_argument('--less', help='towers fewer to begin with, by turn order, such as 0,1'); ap.add_argument('--file'); ap.add_argument('--ai'); ap.add_argument('--land', action='store_true'); ap.add_argument('--json'); ap.add_argument('--jobs', type=int, default=2); o = ap.parse_args()
rd = lambda p: open(p, encoding='utf-8').read(); maps = rd(o.file or R + '/src/maps.js'); code = '\n'.join([maps, rd(R + '/src/engine.js'), rd(o.ai or R + '/src/ai.js')]); test = rd(R + '/tests/balance.js'); seats = [int(k) for k in o.seats.split(',')]; towers = dict(zip(seats, map(int, o.towers.split(',')))) if o.towers else {}
def run(part):
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as f: f.write('const PART=' + json.dumps(part) + ';\n' + code + '\n' + test)
    p = subprocess.run([JSC, f.name], capture_output=True, text=True); os.unlink(f.name); m = [l for l in p.stdout.split('\n') if l.startswith('RESULT ')]
    if not m: print('FAIL', p.stdout[-300:], p.stderr[-600:]); sys.exit(1)
    return json.loads(m[0][7:])
def add(a, b):
    if isinstance(a, dict): return {k: add(a[k], b[k]) if k in a and k in b else a.get(k, b.get(k)) for k in {**a, **b}}
    if isinstance(a, list): return [x + y for x, y in zip(a, b)]
    return a + b
KEEP = ('turns', 'left', 'near'); pool = ThreadPoolExecutor(min(2, o.jobs)); size = max(2, min(25, -(-o.deals // 4))); every = {}; names = {l[1]: l.split("'")[3] for l in maps.split('\n') if l.startswith("['")}
print(f"level {o.level}, options {o.x}, towers {towers or 'as in engine.js'}{', fewer by turn order ' + o.less if o.less else ''}, {o.deals} deals each, played once with every seat going first" + (f" from {o.file}" if o.file else ''))
print('map  n | last tower | turns each (middle nine in ten) | losers left, nearest | within 2 | lead changes | villages: first, change hands | joins: rivals, own | great | none of: village change, join | wins by turn order (+-)')
av2 = {}; jobs = [(k, n, [pool.submit(run, dict(map=k, n=n, x=o.x, level=o.level, seed=f'{o.seed}.{i}', games=min(size, o.deals - i), towers=towers.get(n), less=[int(z) for z in o.less.split(',')] if o.less else None)) for i in range(0, o.deals, size)]) for n in seats for k in o.maps]
for k, n, F in jobs:
    T = None
    for f in F:
        r = f.result(); L = {q: r.pop(q) for q in KEEP}
        if T is None: T = r; A = L
        else: T = add(T, r); A = {q: A[q] + L[q] for q in KEEP}
    N = T['games']; M = T['last'] + T['full']; t = sorted(A['turns']); av = lambda l: sum(l) / len(l); every[f'{k}{n}'] = dict(T, **A)
    av2.setdefault(n, []).append((T['last'], M, sum(t), N, T['win'][0], T['pair'], N / n)); print(f"{k} {n:3} | {100 * T['last'] / M:5.1f}% | {av(t):4.1f} ({t[N // 20]:.0f}-{t[-1 - N // 20]:.0f}) | {av(A['left']):4.1f} {av(A['near']):4.1f} | {100 * T['close'] / N:3.0f}% | {T['lead'] / M:4.1f} | {T['villFirst'] / M:4.1f} {T['vill'] / M:4.1f} | {T['joins'] / M:4.1f} {T['own'] / M:3.1f} | {T['great'] / M:4.1f} | {100 * T['margin'][0] / N:3.0f}% {100 * T['margin'][1] / N:3.0f}% | " + ' '.join(f'{100 * w / N:.1f}' for w in T['win']) + f" (first +-{196 * (max(1e-9, T['pair'] / (N / n) - (T['win'][0] / (N / n)) ** 2) / (N / n)) ** .5 / n:.1f})" + (f" | tiles left {T['tiles'] / N:.0f}" if n > 2 else '') + (f" | passes {T['pass'] / M:.2f}" if T['pass'] else '') + (f" | gates {T['gates'] / M:.1f} used {100 * T['second'] / max(1, T['gates']):.0f}%" if o.x & 2 else '') + (f" | open tiles taken {100 * T['taken'] / T['drawn']:.0f}%" if o.x & 1 else ''), flush=True)
    if o.land:
        who = {}; rows = [l for l in maps.split("['" + k + "'")[1].split('`')[1].strip().split('\n')]
        for c in ''.join(rows):
            if c.isupper() and c not in who.values(): who[len(who)] = c
        for y, l in enumerate(rows): print('      ' + l + '   ' + ''.join(c if c in '~^' else '#' if c.isupper() else '-' if not T['used'][y * 12 + x] else str(min(9, 10 * T['used'][y * 12 + x] // N)) for x, c in enumerate(l)))
        vs = sorted(T['open'].items(), key=lambda z: -z[1][0])[:6]; print('      opened near village (share, first player wins): ' + ', '.join(f"{who[int(v)]} {100 * a / N:.0f}% {100 * b / a:.0f}%" for v, (a, b) in vs) + '; least taken villages: ' + ', '.join(f"{who[i]} {100 * v / N:.0f}%" for v, i in sorted((v, i) for i, v in enumerate(T['vown']))[:4]) + '; change hands most: ' + ', '.join(f"{who[i]} {v / N:.2f}" for v, i in sorted(((v, i) for i, v in enumerate(T['vturn'])), reverse=True)[:3]), flush=True)
for n, L in av2.items():
    l, M, t, N, w, p, d = (sum(z) for z in zip(*L)); print(f"all {n} players: {N} games, last tower {100 * l / M:.1f}%, {t / N:.1f} turns each, first player wins {100 * w / N:.1f}% +-{196 * (max(1e-9, p / d - (w / d) ** 2) / d) ** .5 / n:.1f} (fair {100 / n:.1f}%)")
if o.json: json.dump(every, open(o.json, 'w'))
