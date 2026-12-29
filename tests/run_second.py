#!/usr/bin/env python3
"""Plays src/engine.js against the naive second engine (tests/second_engine.js) and compares after every move.

    run_second.py [games per map, seat count and table] [seed]     side by side, with counts of the rare events (natural games, fed games)
    run_second.py mutants                                          changes one rule of the second engine at a time: each must be noticed
"""
import json, os, subprocess, sys, tempfile
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'
FILES = ('src/maps.js', 'src/engine.js', 'tests/second_engine.js', 'tests/second_test.js')
MUTANTS = [('great', 'atleast'), ('great', 'tie'), ('tieBelow', True), ('loneFor', True), ('tileFor', True), ('single', True), ('twoGreats', True), ('size', 6), ('size', 4), ('bornTwo', False),
           ('surplus', False), ('ownTower', True), ('greatCounts', 1), ('touches', True), ('tieFrees', True), ('tieTakes', True), ('absent', False), ('vilOrder', 'number'), ('backFirst', False)]


# The hand-written scenes stand on fixed spaces, so they have a map of their own that never changes (Willow Reach as it was first drawn)
SCENE_MAP = """MAPS_SRC.push(['z', 'Scenes', 'Only for tests.', `
..A.......B.
............
.....CC....*
D..........E
....*.......
......m.....
.F........G.
...g....i...
............
H...........
.....*....II
...J........
.......K....
.*........L.`]);"""


def run(games, seed, mutant=None, part='all', show=1):
    if part == 'all':
        a, b = run(games, seed, mutant, 'games', show), run(games, seed, mutant, 'scenes', show); return a[0] and b[0], a[1] + b[1]
    head = f'const GAMES={games}, SEED={seed}, MUTANT={json.dumps(mutant)}, PART="{part}", SHOW={show};\n'
    js = head + '\n'.join(open(os.path.join(R, f), encoding='utf-8').read() + ('\n' + SCENE_MAP if f == 'src/maps.js' and part == 'scenes' else '') for f in FILES)
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as t: t.write(js)
    p = subprocess.run([JSC, t.name], capture_output=True, text=True); os.unlink(t.name)
    return p.returncode == 0 and p.stdout.rstrip().endswith('all passed'), p.stdout + p.stderr


if __name__ == '__main__':
    if sys.argv[1:2] == ['mutants']:
        missed = []
        for k, v in MUTANTS:
            for part in ('built', 'games'):                                      # the scenes don't take part: this is about the comparison itself
                ok, out = run(1, 7, {k: v}, part, 0)
                if not ok: break
            first = next((l for l in out.splitlines() if l.startswith('DIFFERS')), '')
            print(f'{k} = {v}: ' + ('NOT NOTICED' if ok else 'noticed: ' + (json.loads(first[8:])['what'][:110] if first else out[-200:])), flush=True)
            if ok: missed.append(k)
        print('every changed rule was noticed' if not missed else 'NOT NOTICED: ' + ', '.join(missed)); sys.exit(1 if missed else 0)
    ok, out = run(int(sys.argv[1]) if sys.argv[1:] else 1, int(sys.argv[2]) if sys.argv[2:] else 1)
    print(out, end=''); sys.exit(0 if ok else 1)
