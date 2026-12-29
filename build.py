#!/usr/bin/env python3
"""Build the standalone site from the files in src/ (GitHub Pages serves the repo root): index.html, sw.js, manifest, icons.
The cache name in sw.js changes on every build so devices pick up new versions. Icons need Pillow.
EA_DRAFT=1 builds even when a file is still missing. EA_SKIP=world.js,sfx.js leaves files out of a draft. EA_HEAD=models.js,world.js takes files as they were last committed (while somebody is still editing them). EA_OUT=<folder> writes somewhere else."""
import hashlib, json, os, re, subprocess, time
from PIL import Image
ROOT = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get('EA_OUT') or ROOT; S = lambda *p: os.path.join(ROOT, 'src', *p); O = lambda f: os.path.join(OUT, f); os.makedirs(OUT, exist_ok=True)
src = open(S('eaves.src.html'), encoding='utf-8').read()
for name in ('ENGINE', 'PROTO', 'NET', 'NEAR', 'SYNC', 'UI'): assert f'/*@@{name}-BEGIN@@*/' in src and f'/*@@{name}-END@@*/' in src, f'missing {name} markers'
def include(m):
    if not os.path.exists(S(m.group(1))) or os.environ.get('EA_DRAFT') and m.group(1) in os.environ.get('EA_SKIP', '').split(','): assert os.environ.get('EA_DRAFT'), m.group(1) + ' is missing'; print('left out:', m.group(1)); return {'lessons.js': "const LESSONS = [{id: 'x', title: 'Draft', line: '', steps: [], broken: 'draft'}];", 'guide.js': "const GUIDE = {toc: [], html: () => ''};"}.get(m.group(1), '')
    text = subprocess.run(['git', '-C', ROOT, 'show', 'HEAD:src/' + m.group(1)], capture_output=True, text=True, check=True).stdout if m.group(1) in os.environ.get('EA_HEAD', '').split(',') else open(S(m.group(1)), encoding='utf-8').read(); assert '</script' not in text.lower(), m.group(1); return text
src = re.sub(r'/\*@@INCLUDE ([\w.-]+)@@\*/', include, src)
three = open(S('vendor', 'three.module.min.js'), encoding='utf-8').read()          # a module: turn its export list into one global
m = re.search(r'export\{([^}]*)\};?\s*$', three); names = [n.strip().split(' as ') for n in m.group(1).split(',') if n.strip()]
three = "(function(){'use strict';" + three[:m.start()] + '\nself.THREE={' + ','.join(f'{n[-1]}:{n[0]}' for n in names) + '};})();'
version = os.environ.get('EA_VERSION') or time.strftime('%Y%m%d-%H%M') + '-' + hashlib.sha256((src + three).encode()).hexdigest()[:8]
html = src.replace('@@VERSION@@', version).replace('/*@@THREE@@*/', three); assert '/*@@INCLUDE' not in html
open(O('index.html'), 'w', encoding='utf-8').write(html)
LIB = 'https://cdn.jsdelivr.net/npm/ggwave@0.4.0/ggwave.js'
open(O('sw.js'), 'w').write(f"""// Thousand Eaves service worker. Pages: network first (so updates arrive), everything else: cache first.
const CACHE = 'eaves-{version}', LIB = '{LIB}', CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(async c => {{ await c.addAll(CORE); try {{ const r = await fetch(LIB, {{mode: 'cors'}}); if (r.ok) await c.put(LIB, r); }} catch (_) {{}} }}).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('eaves-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {{
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.hostname.endsWith('ntfy.sh') || url.hostname.startsWith('game-relay.')) return;
  if (req.mode === 'navigate') {{ e.respondWith(fetch(req).then(r => {{ if (r.ok) {{ const k = r.clone(); caches.open(CACHE).then(c => c.put('index.html', k)); }} return r; }}).catch(() => caches.match('index.html', {{ignoreSearch: true}}))); return; }}
  e.respondWith(caches.open(CACHE).then(async c => {{ const hit = await c.match(req, {{ignoreSearch: url.origin === location.origin}}); if (hit) return hit; try {{ const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }} catch (_) {{ return Response.error(); }} }}));
}});
""")
json.dump({"name": "Thousand Eaves", "short_name": "Thousand Eaves", "description": "Plant a hidden valley, raise many-eaved towers over your gardens, and win over the villages. Two to four players.", "start_url": "./", "scope": "./", "display": "standalone", "orientation": "any", "background_color": "#10201f", "theme_color": "#10201f",
  "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"}, {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}]}, open(O('manifest.webmanifest'), 'w'), indent=2)
if os.path.exists(S('icon.png')):
    art = Image.open(S('icon.png')).convert('RGB')
    for name, size in (('icon-512.png', 512), ('icon-192.png', 192), ('apple-touch-icon.png', 180)): art.resize((size, size), Image.LANCZOS).save(O(name), optimize=True)
else: print('no src/icon.png yet: icons skipped')
print('built', version, os.path.getsize(O('index.html')) // 1024, 'KB')
