#!/usr/bin/env python3
"""The 80 longest lists of ideas out of 760 the computer gave in whole games (ideas.json), on every upright size: they may not lie over the map, and every row must be easy to touch.
ideas.py [sizes...]   EA_SITE=<folder>  VIEW=plain|valley  SHOTS=<folder> keeps a picture of each size's worst list"""
import collections, json, os, sys
import layout as LA
from playwright.sync_api import sync_playwright
T = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ideas.json'), encoding='utf-8')); SHOTS = os.environ.get('SHOTS'); bad = 0
SHOW = "const X=__EA,c=X.legal().filter(c=>c[0]==='p').slice(0,3),show=L=>{X.ui.idea=-1;X.ui.ideas=L.map((why,i)=>({code:c[i],why}));X.redraw()};"
with sync_playwright() as p:
    b = LA.SC.webkit(p)
    for size in sys.argv[1:] or LA.SC.SCREENS:
        ctx = LA.SC.context(b, size, scale=1); LA.edges(ctx, size); ctx.add_init_script("localStorage.setItem('eaves.prefs',JSON.stringify({fast:true,simple:%s,music:false,fx:false}))" % ('true' if LA.PLAIN else 'false')); pg = ctx.new_page(); pg.goto(LA.URL); pg.wait_for_timeout(500)
        pg.add_style_tag(content='*{animation:none!important;transition:none!important}'); pg.evaluate("()=>{const X=__EA;X.prefs.seats={1:'0'};X.ui.n=2;X.ui.map='a';X.ui.x=0;X.ui.via='here';X.DO.start()}"); pg.wait_for_function("()=>__EA.canAct()&&!__EA.playing&&/place|more/.test(__EA.S.ask.k)", timeout=40000); pg.wait_for_timeout(500)
        if pg.evaluate("()=>document.body.classList.contains('side')"): ctx.close(); continue
        r = pg.evaluate("(T)=>{" + SHOW + """const out=[];for(const L of T){show(L);const e=document.querySelector('#panel .ideas'),b=Math.max(...[0,11,156,167].map(i=>{const q=X.board.at(i);return q.y+q.r})),R=[...e.querySelectorAll('.idea')];out.push([Math.round(b-e.getBoundingClientRect().top),e.className,R.length,Math.min(...R.map(q=>q.offsetHeight)),document.querySelectorAll('.pin.idp').length])}return out}""", T)
        over = max(x[0] for x in r); low = min(x[3] for x in r); pins = all(x[2] == x[4] for x in r); ok = over <= 5 and low >= 40 and pins and all(x[2] >= min(2, len(L)) for x, L in zip(r, T)); bad += not ok
        print(f"{'ok  ' if ok else 'FAIL'} {size}: over the map by at most {max(0, over)} px, rows at least {low} px high, as many numbers on the map as rows {pins}, {sum(x[2] < len(L) for x, L in zip(r, T))} lists show one idea fewer; {dict(collections.Counter(x[1] for x in r))}", flush=True)
        if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.evaluate('(L)=>{' + SHOW + 'show(L)}', T[max(range(len(r)), key=lambda i: r[i][0])]); pg.wait_for_timeout(250); pg.screenshot(path=f'{SHOTS}/ideas-{size}.png')
        ctx.close()
    b.close()
print('ALL GOOD' if not bad else f'{bad} WRONG'); sys.exit(1 if bad else 0)
