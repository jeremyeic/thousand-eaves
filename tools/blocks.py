#!/usr/bin/env python3
"""Bring the code this game shares with the others up to date in src/eaves.src.html. Each has one master, never edited here:
NET ../relay/client/net.js, SND ../facet-duel/src/facet.src.html, NEAR and SYNC ../games-ios/nearby (through its near_copy.py).
  python3 tools/blocks.py          copy
  python3 tools/blocks.py --check  exit 1 if a copy differs from its master"""
import os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); GAMES = os.path.dirname(ROOT); PAGE = os.path.join(ROOT, 'src', 'eaves.src.html')
read = lambda *p: open(os.path.join(GAMES, *p), encoding='utf-8').read()
net = read('relay', 'client', 'net.js'); assert net.count("'saltmarket-'") == 1; net = net[net.index('const NET = '):].replace("'saltmarket-'", "'eaves-'").rstrip()
facet = read('facet-duel', 'src', 'facet.src.html'); snd = re.search(r'^const SND = \(\(\) => \{.*?^\}\)\(\);', facet, re.S | re.M).group(0); assert snd.count("'fd.snd'") == 2; snd = snd.replace("'fd.snd'", "'ea.snd'")
old = page = open(PAGE, encoding='utf-8').read()
for name, text in (('NETBLOCK', net), ('SNDBLOCK', snd)):
    a, b = f'/*@@{name}-BEGIN@@*/\n', f'/*@@{name}-END@@*/'; i, j = page.index(a) + len(a), page.index(b); page = page[:i] + text + '\n' + page[j:]
check = '--check' in sys.argv
if check: print('NET and SND:', 'same' if page == old else 'DIFFER')
elif page != old: open(PAGE, 'w', encoding='utf-8').write(page); print('NET and SND: updated')
r = subprocess.run([sys.executable, os.path.join(GAMES, 'games-ios', 'tools', 'near_copy.py'), *(['--check'] if check else []), PAGE]); sys.exit(r.returncode or (check and page != old))
