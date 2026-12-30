#!/usr/bin/env python3
"""The card about a tile, for every place it could go, through whole games: it never covers the map, and its buttons are always in view.
cards.py [sizes...]   EA_SITE=<folder>  GAMES=<how many seeds>  SHOTS=<folder> keeps a picture of each size's worst card"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, '..', 'games-ios', 'tests', 'desktop'))
import screens as SC
SC.SCREENS.update({'iphone-wide': (874, 402, 0, 0, 0), 'iphone-tabs': (874, 292, 0, 0, 0), 'iphone-old': (375, 667, 0, 0, 0), 'iphone-old-wide': (667, 375, 0, 0, 0), 'iphone-safari': (402, 714, 0, 0, 0), 'duo-tabs': (951, 570, 0, 0, 0)})
# What the phone keeps for itself at the edges (left, right, top, bottom): the Dynamic Island and the bar at the bottom. In Safari the bars take the top and bottom
EDGES = {'iphone': (0, 0, 62, 34), 'iphone-wide': (62, 62, 0, 21), 'iphone-tabs': (62, 62, 0, 0), 'duo-shut': (0, 0, 0, 21), 'duo-open': (0, 0, 0, 21)}
def edges(ctx, size):
    if size in EDGES: ctx.add_init_script("(()=>{const f=()=>{const s=document.documentElement.style;%s};if(document.documentElement)f();else new MutationObserver((_,o)=>{if(document.documentElement){o.disconnect();f()}}).observe(document,{childList:true})})()" % ''.join(f"s.setProperty('--sa{k}','{v}px');" for k, v in zip('lrtb', EDGES[size])))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
site = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.environ.get('EA_SITE') or ROOT)); threading.Thread(target=site.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{site.server_address[1]}/index.html'; SHOTS = os.environ.get('SHOTS'); GAMES = int(os.environ.get('GAMES', '1')); bad = 0
# The same games every time, so two builds can be compared
LUCK = "(()=>{let a=%d;const r=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};Math.random=r;crypto.getRandomValues=b=>{const m=2**(8*b.BYTES_PER_ELEMENT);for(let i=0;i<b.length;i++)b[i]=Math.floor(r()*m);return b}})()"
# Shows every place for every tile (about 20 a turn, spread out), measures the card, and gives back the worst
TRY = """()=>{const X=__EA,S=X.S,out={n:0,over:0,many:0,cut:0,scroll:0,code:null,t:''},all=X.legal().filter(c=>c[0]==='p'),step=Math.max(1,Math.floor(all.length/20)),ends=[0,11,156,167].map(i=>X.board.at(i)),R={l:Math.min(...ends.map(p=>p.x-p.r)),r:Math.max(...ends.map(p=>p.x+p.r)),t:Math.min(...ends.map(p=>p.y-p.r)),b:Math.max(...ends.map(p=>p.y+p.r))};let worst=-1;
for(let i=0;i<all.length;i+=step){const t=X.E.dec(all[i]);X.DO.unpick();X.DO.tile({k:S.hand[S.cur].indexOf(t.kind)});X.ui.dir=t.dir;X.ui.s=t.a;X.ui.flip=false;X.redraw();const e=document.querySelector('.pre');if(!e)continue;out.n++;
const r=e.getBoundingClientRect(),b=e.querySelector('.main'),q=b&&b.getBoundingClientRect(),w=Math.min(r.right,R.r)-Math.max(r.left,R.l),h=Math.min(r.bottom,R.b)-Math.max(r.top,R.t),over=w>6&&h>0?h:0,H=document.querySelector('#hand').getBoundingClientRect(),cut=!q||q.top<0||q.bottom>innerHeight||q.bottom>H.top+1&&q.right>H.left&&q.left<H.right?1:0,pt=e.querySelector('.pt'),pn=document.querySelector('#panel'),sc=Math.max(0,pt.scrollHeight-pt.clientHeight-1,innerWidth>innerHeight*1.08?pn.scrollHeight-pn.clientHeight-1:0),m=over*10+cut*1000+sc;
out.over=Math.max(out.over,Math.round(over));if(over>5)out.many++;out.cut+=cut;if(sc)out.scroll++;if(m>worst){worst=m;out.code=all[i];out.t=e.innerText.replace(/\\n+/g,' | ')}}
X.DO.unpick();return out}"""
with sync_playwright() as p:
    eng = SC.webkit(p) if os.environ.get('ENGINE', 'webkit') == 'webkit' else p.chromium.launch(channel='chrome')
    for size in sys.argv[1:] or ['iphone', 'iphone-safari', 'iphone-old', 'iphone-wide', 'iphone-tabs', 'iphone-old-wide', 'duo-shut', 'duo-open', 'duo-tabs']:
        tot = {'n': 0, 'over': 0, 'many': 0, 'cut': 0, 'scroll': 0}; w = (-1, '')
        for n in (2, 3, 4):
            for g in range(GAMES):
                ctx = SC.context(eng, size, scale=1); edges(ctx, size); ctx.add_init_script(LUCK % (n * 1000 + g + 1)); ctx.add_init_script("""localStorage.setItem('eaves.prefs','{"fast":true,"simple":true,"music":false,"fx":false}')"""); pg = ctx.new_page(); pg.goto(URL); pg.wait_for_timeout(300); pg.add_style_tag(content='*{animation:none!important;transition:none!important}')
                pg.evaluate("([n,m])=>{const X=__EA;X.prefs.seats={1:'0',2:'0',3:'0'};X.ui.n=n;X.ui.map=m;X.ui.x=0;X.ui.via='here';X.DO.start()}", [n, 'abcdef'[(g * 3 + n) % 6]])
                for _ in range(200):
                    pg.wait_for_function("()=>{const X=__EA;return !X.playing&&(X.S.over||X.canAct())}", timeout=40000)
                    if pg.evaluate('()=>!!__EA.S.over'): break
                    if pg.evaluate("()=>__EA.S.ask.k==='place'"):
                        o = pg.evaluate(TRY); [tot.__setitem__(k, max(tot[k], o[k]) if k == 'over' else tot[k] + o[k]) for k in tot]; m = o['over'] * 10 + o['cut'] * 1000 + (o['scroll'] > 0)
                        if m > w[0]:
                            w = (m, f'{n} players: ' + o['t'])
                            if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.evaluate("c=>{const X=__EA,t=X.E.dec(c);X.DO.unpick();X.DO.tile({k:X.S.hand[X.S.cur].indexOf(t.kind)});X.ui.dir=t.dir;X.ui.s=t.a;X.redraw()}", o['code']); pg.wait_for_timeout(250); pg.screenshot(path=f'{SHOTS}/{size}.png'); pg.evaluate('()=>__EA.DO.unpick()')
                    pg.evaluate("()=>{const X=__EA,L=X.legal();X.act(L[Math.floor(L.length*.37)])}")
                ctx.close()
        ok = tot['over'] <= 5 and not tot['cut']; bad += not ok; print(('ok  ' if ok else 'FAIL'), f"{size}: {tot['n']} cards, covers the map by at most {tot['over']} px ({tot['many']} cards), buttons out of view {tot['cut']}, words that have to be scrolled {tot['scroll']}" + ('' if ok and not tot['scroll'] else '   worst: ' + w[1]), flush=True)
    eng.close()
print('ALL GOOD' if not bad else f'{bad} SIZES WRONG'); sys.exit(1 if bad else 0)
