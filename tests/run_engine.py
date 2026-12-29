#!/usr/bin/env python3
"""Rules tests in macOS's jsc (no Node needed).  run_engine.py [random games per map, seat count and mix of options]"""
import os, subprocess, sys, tempfile
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'
CORE = ('src/maps.js', 'src/engine.js', 'src/proto.js', 'tests/lib.js')
def run(test, head='', more=(), show=True):
    js = head + '\n'.join(open(os.path.join(R, f), encoding='utf-8').read() for f in (*CORE, *more, 'tests/' + test))
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as t: t.write(js)
    p = subprocess.run([JSC, t.name], capture_output=True, text=True); os.unlink(t.name)
    if show: print('== ' + test + '\n' + p.stdout + p.stderr, end='')
    return p.returncode == 0 and 'all passed' in p.stdout
if __name__ == '__main__':
    n = int(sys.argv[1]) if sys.argv[1:] else 2
    done = [run('rules_test.js'), run('fuzz.js', f'const ROUNDS={n};\n'), run('proto_test.js')]
    sys.exit(0 if all(done) else 1)
