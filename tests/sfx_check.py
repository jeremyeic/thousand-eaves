#!/usr/bin/env python3
"""Renders every sound, a few minutes of each music and the air, measures them, then works the switches in a live page. Nothing is played aloud.
  python3 ../games-ios/tools/slot.py ../games-ios/.venv/bin/python tests/sfx_check.py      everything (about three minutes)
  ... levels    just the effects' loudness, with the LV table each would need     ... effects   just the effects
  ... music     just the music and the air                                        ... live      just the live page
  ... pictures  spectrograms in shots/ (sfx-effects.png, sfx-music.png); delete them when looked at"""
import base64, functools, http.server, json, math, os, re, sys, threading
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); WHAT = sys.argv[1] if sys.argv[1:] else 'all'
# How loud each effect should be, in dB: its loudest 125 ms above 250 Hz, which is about what a phone speaker plays
WANT = {'tap': -28.5, 'no': -26, 'page': -27.5, 'lift': -25, 'turn': -26.5, 'snap': -23.5, 'place/1': -21.5, 'place/2': -21.5, 'place/3': -21.5, 'grow': -22, 'join': -20, 'back': -22.5, 'tower/1': -20.5, 'tower/2': -18.5,
        'take': -20.5, 'gate': -21.5, 'draw': -25, 'your': -20.5, 'pass': -26, 'next': -22, 'over/1': -18, 'over/0': -20.5, 'hello': -21.5, 'bell': -22.5}
# how long the main part may last (until it is 20 dB down) and how long until nothing is left, in seconds. The valley acts out an effect in 1.1 s, an ending in 3.5
BODY = {'tap': .15, 'over/1': 4.6, 'over/0': 4.2, 'next': 2.6, 'tower/2': 2.4, 'take': 1.8, 'gate': 1.8, 'join': 1.6, 'bell': 1.7, 'tower/1': 1.7}
GAP = (10, 14); MUSIC = {'home': -34.5, 'dawn': -34.5, 'day': -34, 'dusk': -34.5, 'night': -35}; AIR = -49      # the music's strong moments (the loudest tenth of its 125 ms stretches), same filter; and the air on average
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=R)); threading.Thread(target=srv.serve_forever, daemon=True).start()
# counts audio contexts and players, and records everything that reaches a live page's speaker
TAP = """(() => { window.RUN = 0; window.INT = new Set(); const sT = window.setTimeout, sI = window.setInterval, cI = window.clearInterval;      // every timer that fires, and the intervals still going
  window.setTimeout = (f, ...a) => sT.call(window, (...x) => { RUN++; return f(...x); }, ...a); window.setInterval = (f, ...a) => { const n = sI.call(window, (...x) => { RUN++; return f(...x); }, ...a); INT.add(n); return n; }; window.clearInterval = n => { INT.delete(n); cI.call(window, n); };
  const C = AudioContext; window.MADE = 0; window.AudioContext = class extends C { constructor(...a){ super(...a); window.MADE++; } };
  const P = AudioScheduledSourceNode.prototype, st = P.start, sp = P.stop; window.SRC = [];      // [begins, ends] of every player, seen from outside
  const wrap = q => { const s0 = q.start, e0 = q.stop; q.start = function(t, ...a){ if (this.context instanceof C){ this.__r = [Math.max(t || 0, this.context.currentTime), Infinity]; SRC.push(this.__r); this.addEventListener('ended', () => { this.__r[1] = Math.min(this.__r[1], this.context.currentTime); }); } return s0.call(this, t, ...a); }; q.stop = function(t){ if (this.__r) this.__r[1] = Math.max(t || 0, this.context.currentTime); return e0.call(this, t); }; };
  wrap(P); if (Object.prototype.hasOwnProperty.call(AudioBufferSourceNode.prototype, 'start')){ const q = AudioBufferSourceNode.prototype, s0 = q.start; q.start = function(t, ...a){ if (this.context instanceof C && !this.__r){ this.__r = [Math.max(t || 0, this.context.currentTime), Infinity]; SRC.push(this.__r); this.addEventListener('ended', () => { this.__r[1] = Math.min(this.__r[1], this.context.currentTime); }); } return s0.call(this, t, ...a); }; }
  window.most = (a, b, trim) => { const E = []; for (let [x, y] of SRC){ y -= trim || 0;  if (y > a && x < b && y > x) E.push([Math.max(x, a), 1], [Math.min(y, b), -1]); } E.sort((p, q) => p[0] - q[0] || p[1] - q[1]); let n = 0, m = 0; for (const [, d] of E) m = Math.max(m, n += d); return m; };
  const con = AudioNode.prototype.connect; window.REC = []; window.CTX = null;
  const REC_JS = "registerProcessor('rec', class extends AudioWorkletProcessor { process([i]){ const L = i[0], R = i[1] || L, o = new Float32Array(128); if (L) for (let k = 0; k < 128; k++) o[k] = (L[k] + R[k]) / 2; this.port.postMessage({t: currentTime, a: o}); return true; } })";
  AudioNode.prototype.connect = function(d, ...a){ const c = this.context;      // recorded on the audio thread, so a busy page can't tear it
    if (d instanceof AudioDestinationNode && !(c instanceof OfflineAudioContext) && !c.__rec && this instanceof WaveShaperNode){ c.__rec = true; window.CTX = c;
      c.audioWorklet.addModule(URL.createObjectURL(new Blob([REC_JS], {type: 'text/javascript'}))).then(() => { const n = new AudioWorkletNode(c, 'rec', {numberOfOutputs: 0}); n.port.onmessage = e => { REC.push(e.data); if (REC.length > 14000) REC.shift(); }; con.call(this, n); }); }
    return con.call(this, d, ...a); };
  // rms and peak in a stretch of time, and the sharpest corner in it: a click is a jump far bigger than the sound around it
  window.span = (t0, t1) => { let e = 0, n = 0, j = 0, pk = 0, p = null; for (const r of REC) if (r.t >= t0 && r.t < t1) for (const x of r.a){ e += x * x; n++; pk = Math.max(pk, Math.abs(x)); if (p !== null) j = Math.max(j, Math.abs(x - p)); p = x; } return {rms: 20 * Math.log10(Math.max(1e-7, Math.sqrt(e / Math.max(1, n)))), jump: j, peak: pk, n}; };
})();"""
bad = []
def ok(c, what):
    print(('ok    ' if c else 'FAIL  ') + what, flush=True)
    if not c: bad.append(what)
dB = lambda x: 20 * math.log10(max(x, 1e-6))
def mid(L): L = sorted(L); return (L[(len(L) - 1) // 2] + L[len(L) // 2]) / 2
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True, args=['--mute-audio']); pg = b.new_page(); errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type in ('error', 'warning') else None); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('request', lambda r: errs.append('asked for ' + r.url) if not re.search(r'/tests/sfx\.html|/src/sfx\.js|favicon|^blob:', r.url) else None)
    pg.route('**/favicon.ico', lambda r: r.fulfill(status=204)); pg.add_init_script(TAP)
    url = f'http://127.0.0.1:{srv.server_port}/tests/sfx.html#test'; pg.goto(url); J = pg.evaluate; pg.set_default_timeout(240000)
    src = open(os.path.join(R, 'src/sfx.js'), encoding='utf-8').read(); do = lambda k: WHAT in ('all', k); moods = J('SFX.moods'); SET = J('SFX.sets'); fxmid = None
    raw = lambda x, s, **o: J('a => measure(...a)', [x, s, dict(raw=True, **o)]); cooked = lambda x, s, **o: J('a => measure(...a)', [x, s, o])
    odd = lambda notes, mood: sorted({(n['what'], n['m'], mood) for n in notes if n.get('m') is not None and round((n['m'] - 62) % 12, 6) not in SET[mood]})
    forms = lambda n: ['grow/3', 'grow/5', 'grow/8', 'grow/12'] if n == 'grow' else ['bell/1', 'bell/2'] if n == 'bell' else [n]

    # ---- effects ----
    if WHAT in ('all', 'levels', 'effects', 'music'):
        lv = {}; rows = {}; quick = WHAT == 'music'
        for n in WANT:
            s = 9 if n[:4] == 'over' else 7 if n == 'tower/2' else 6; many = [raw(f, s, seed=k, key=moods[k % 5]) for k in range(1, 3 if quick else 6) for f in forms(n)]; rows[n] = (many, sum(x['phone'] for x in many) / len(many))
        fxmid = mid([r[1] for r in rows.values()])
    if WHAT in ('all', 'levels', 'effects'):
        asked = re.sub(r'\([^)]*\)', '', re.search(r'\nNames: (tap.*?)\.\n', open(os.path.join(R, 'DESIGN.md'), encoding='utf-8').read(), re.S).group(1)); asked = [x.strip() for x in asked.split(',')]; names = J('SFX.names')
        ok(sorted(names) == sorted(asked) and {w.split('/')[0] for w in WANT} == set(names), f'the {len(names)} effects are the ones in DESIGN.md'); lens = {}
        print(f"{'':9} {'raw peak':>8} {'peak':>5} {'full':>6} {'phone':>6} {'want':>6} {'body':>5} {'all':>5} {'voices':>6} | under 200, to 800, to 2.5k, to 5k, above | narrowest line")
        for n, (many, ph) in rows.items():
            m = cooked(forms(n)[-1], 9 if n[:4] == 'over' else 7, seed=3); rp = max(x['peak'] for x in many); avg = [sum(x['b'][i] for x in many) / len(many) for i in range(5)]; one = max(x['one'] for x in many); now = float(re.search("[{ ]'?" + n + r"'?: ([\d.]+)", src).group(1)); lv[n] = float(f"{now * 10 ** ((WANT[n] - ph) / 20):.3g}")
            body = max(x['body'] for x in many); print(f"{n:9} {rp:8.3f} {m['peak']:5.2f} {m['full']:6.1f} {ph:6.1f} {WANT[n]:6.1f} {body:5.2f} {m['len']:5.2f} {len(m['notes']):6} | {'  '.join(f'{x:.2f}' for x in avg)} | {one:.2f}")
            clash = [o for k in range(1, 3 if WHAT == 'levels' else 6) for f in forms(n) for o in odd(many[(k - 1) * len(forms(n)) + forms(n).index(f)]['notes'], moods[k % 5])]
            t = [w for w, c in {'NaN': any(x['nan'] for x in many), 'silent': m['peak'] < .01, 'clips': m['peak'] >= .95, 'leans on the limiter': rp > .75, 'loudness': abs(ph - WANT[n]) > 1, 'uneven': max(x['phone'] for x in many) - min(x['phone'] for x in many) > 5, 'body too long': body > BODY.get(n, 1.35), 'starts late': max(x['first'] for x in many) > .03, 'never ends': m['tail'] > -66,
                'clicks at the ends': max(x['ends'] for x in many) > .02, 'offset': max(abs(x['dc']) for x in many) > 1e-4, 'shrill': avg[4] > .06, 'no body': avg[1] < .2, 'nothing for a phone': avg[0] > .6, 'beepy': one > .9, f'out of key {clash[:3]}': bool(clash)}.items() if c]
            if t and WHAT != 'levels': ok(False, f'{n}: ' + ', '.join(t))
        print('LV', json.dumps(lv))
        if WHAT == 'levels': b.close(); sys.exit()
        ok(True, 'every effect measured'); up = [mid([n['m'] for n in J("k => measure('grow/' + k, 2, {raw: true, key: 'day', seed: 2})", k)['notes'] if n['what'] == 'string']) for k in (2, 4, 6, 9, 12)]; ok(up == sorted(up) and up[-1] > up[0] + 6 and J("k => measure('grow/' + k, 2, {raw: true, key: 'day', seed: 2})", 60)['notes'][1]['m'] == J("k => measure('grow/' + k, 2, {raw: true, key: 'day', seed: 2})", 12)['notes'][1]['m'], f'grow climbs with the garden and stops at twelve: {up}')
        same = J('''async () => { const o = []; for (const [w] of ALL){ const a = await SFX.render(w, 2, {raw: true, seed: 1}), b = await SFX.render(w, 2, {raw: true, seed: 1}), c = await SFX.render(w, 2, {raw: true, seed: 2}); let ab = 0, ac = 0, e = 1e-9; for (let i = 0; i < a.length; i++){ ab += (a[i] - b[i]) ** 2; ac += (a[i] - c[i]) ** 2; e += a[i] * a[i]; } o.push([w, ab / e, ac / e]); } return o; }''')
        ok(all(x[1] < 1e-9 for x in same) and all(x[2] > .01 for x in same), f'two plays of one sound differ (least: {min(same, key=lambda x: x[2])[0]} by {min(x[2] for x in same):.2f} of its energy), one seed is always the same')
        half = J('''async () => { const o = []; for (const w of ['tap', 'tower/2', 'gate', 'over/1']){ const g = async q => { const m = await measure(w, 4, Object.assign({raw: true, seed: 3}, q)); return [m.phone, m.L - m.R]; }; o.push([w, ...await g({}), ...await g({v: .5}), ...await g({pan: -1}), ...await g({pan: 1}), (await SFX.render(w, 1, {v: 0})).peak]); } return o; }''')
        ok(all(abs(h[1] - h[3] - 6.02) < .3 and h[6] > 6 and h[8] < -6 and h[9] == 0 for h in half), 'v .5 is 6 dB softer, v 0 is silent, pan goes left and right ' + ', '.join(f'{h[0]} {h[6]:.0f}/{h[8]:.0f} dB' for h in half))
        q = J("async () => { const e = async o => { const a = await SFX.render('tap@0+bell/1@.3', 2, Object.assign({v: .1, seed: 4}, o)); return rms(a); }; return await e({}) / await e({raw: true}); }"); ok(.93 < q < 1.07, f'the limiter leaves quiet sounds alone (x{q:.3f})')
        q = J("async () => { const a = await SFX.render(ALL.map(x => x[0]).join('+') + '+music:day', 6, {seed: 2}); return [a.peak, a.some(x => x !== x)]; }"); ok(q[0] < .92 and not q[1], f'every effect at the same instant over the music: peak {q[0]:.2f}')
        # effects as close together as the page plays them: a voice that has to make room must be nearly gone already
        SEQ = {'a turn': 'place/1@0+place/2@.06+grow/4@.56+tower/1@.62+draw@1.18', 'two gardens join': 'place/3@0+place/1@.06+join@.56+back@1.2+back@1.62+tower/2@2.04+take@2.6+draw@3.22+your@3.5', 'towers and villages': 'place/1@0+tower/1@.56+tower/2@1.12+take@1.68+take@2.3', 'the ending': 'tower/2@0+over/1@.56',
            'fast, join': 'place/3@0+place/1@.06+join@.25+back@.54+back@.73+tower/2@.92+take@1.17+draw@1.45+your@1.6', 'fast, towers': 'place/1@0+tower/1@.25+tower/2@.5+take@.75+take@1.03+draw@1.3'}
        for k, w in SEQ.items():
            q = J("async w => { let n = 0, m = 0; for (let s = 1; s < 5; s++){ const L = (await SFX.render(w, 8, {seed: s, key: 'day', raw: true})).steals; n += L.length; for (const x of L) m = Math.max(m, x.left); } return [n / 4, m]; }", w); ok(q[1] < (.3 if k[:4] == 'fast' else .06), f'{k}: {q[0]:.0f} voices make room, the loudest at {dB(q[1] / .45):.0f} dB against a fresh note')
        tune = J('''async () => { const o = []; for (const [w, L] of Object.entries({string: [50, 56, 62, 71, 80, 83, 88], lute: [50, 62, 71, 77], bass: [40, 43, 50], flute: [62, 69, 74, 81, 84], pad: [45, 57, 62, 69], bell: [62, 74, 86], grand: [57, 62], stone: [69, 74, 88], gong: [52, 57]})) for (const m of L){ const a = await SFX.render('one:' + w + '/' + m, 1.6, {raw: true}), Z = 32768, f = frames(a.slice(4410), Z, Z)[0], want = 440 * 2 ** ((m - 69) / 12), k0 = want * Z / R; let k = Math.round(k0 * .97); for (let i = Math.floor(k0 * .97); i <= Math.ceil(k0 * 1.03); i++) if (f[i] > f[k]) k = i; const [x, y, z] = [f[k - 1], f[k], f[k + 1]].map(v => Math.log(v + 1e-12)), d = (x - z) / (2 * (x - 2 * y + z)); o.push([w, m, 1200 * Math.log2((k + d) / k0)]); } return o; }''')
        off = [t for t in tune if abs(t[2]) > 7]; ok(not off, f'every instrument is in tune within {max(abs(t[2]) for t in tune):.1f} hundredths of a semitone {off or ""}')

    # ---- music ----
    if do('music'):
        for m in moods:
            q = J('''async m => { const a = await SFX.render('music:' + m, 180, {seed: 5}), r = await SFX.render('music:' + m, 60, {seed: 9, raw: true}), h = high(a, 250, R), w = []; for (let t = 2; t < 176; t += 4) w.push(dB(rms(h, t * R, (t + 4) * R)));
                const W8 = windows(h.slice(3 * R), .125), hop = R / 4 | 0, G = frames(a, 4096, hop).map(f => { const v = new Float32Array(36); for (let i = 12; i < 140; i++){ const k = Math.floor(12 * Math.log2(i * R / 4096 / 125)); if (k >= 0 && k < 36) v[k] += f[i]; } return v; }), mean = G[0].map((_, k) => G.reduce((s, v) => s + v[k], 0) / G.length); for (const v of G) for (let k = 0; k < 36; k++) v[k] -= mean[k];
                const like = (i, j, n) => { let s = 0, p = 0, q = 0; for (let t = 0; t < n; t++) for (let k = 0; k < 36; k++){ const x = G[i + t][k], y = G[j + t][k]; s += x * y; p += x * x; q += y * y; } return s / Math.sqrt(p * q); }; let again = -1, at = 0; for (let i = 8; i < 400; i += 40) for (let j = i + 40; j + 80 < G.length; j++){ const c = like(i, j, 80); if (c > again){ again = c; at = (j - i) / 4; } }      // any twenty seconds against any later twenty
                // from the sound itself: how much of what is between 200 and 1200 Hz lies on the five notes (within a third of a semitone)
                const F = frames(a.slice(0, 60 * R), 16384, 8192), set = SFX.sets[m]; let on = 0, all = 0; for (const f of F) for (let i = 75; i < 446; i++){ const c = 12 * Math.log2(i * R / 16384 / 293.665), k = ((c % 12) + 12) % 12, e = f[i] * f[i], d = Math.min(...set.map(x => Math.min(Math.abs(k - x), 12 - Math.abs(k - x)))); all += e; if (d < .34) on += e; }
                const hit = new Uint8Array(a.length); for (const n of a.notes) hit.fill(1, Math.max(0, Math.floor((n.t - .002) * R)), Math.max(0, Math.floor((n.t + .03) * R))); let jump = 0, strike = 0; for (let i = 2; i < a.length; i++){ const j = Math.abs(a[i] - 2 * a[i - 1] + a[i - 2]); if (hit[i]) strike = Math.max(strike, j); else jump = Math.max(jump, j); }      // a corner where no note begins is a click
                const c = spread(a.slice(0, 60 * R)), by = {}; for (const n of a.notes) by[n.what] = (by[n.what] || 0) + 1; let dc = 0; for (const x of a) dc += x;
                const tops = [dB(part(W8, .9))]; for (const s of [8, 11]) tops.push(dB(part(windows(high(await SFX.render('music:' + m, 75, {seed: s}), 250, R).slice(3 * R), .125), .9)));      // three different performances
                return {nan: a.some(x => x !== x), avg: dB(rms(h)), full: dB(rms(a)), top: (tops[0] + tops[1] + tops[2]) / 3, tops, most: dB(Math.max(...W8)), soft: Math.min(...w), loud: Math.max(...w), again, at, on: on / all, peak: a.peak, raw: r.peak, jump, strike, c, by, notes: a.notes, dc: dc / a.length}; }''', m)
            clash = odd(q['notes'], m); gap = fxmid - q['top']; print(f"      {m:5} strong moments {q['top']:.1f} dB ({' '.join(f'{x:.1f}' for x in q['tops'])}; effects are {gap:.1f} above), average {q['avg']:.1f}, four-second stretches {q['soft']:.0f} to {q['loud']:.0f}, peak {q['peak']:.2f}; under 200 Hz, to 800, to 2.5k, to 5k, above: {q['c']['b']}; {q['by']}")
            ok(not q['nan'] and abs(q['top'] - MUSIC[m]) < 1.2 and GAP[0] <= gap <= GAP[1], f"{m}: {gap:.1f} dB below the effects"); ok(q['loud'] - q['soft'] < 15 and q['most'] < q['top'] + 9, f'{m}: no holes, no outbursts'); ok(q['jump'] < .012 and q['strike'] < .035 and abs(q['dc']) < 1e-5, f"{m}: no clicks (sharpest corner {q['jump']:.4f} between the notes, {q['strike']:.4f} where one is struck)"); ok(q['again'] < .72, f"{m}: no twenty seconds come round again in three minutes (most alike {q['again']:.2f}, {q['at']:.0f} s apart)")
            ok(not clash and q['on'] > .84, f"{m}: all {sum(1 for n in q['notes'] if n.get('m') is not None)} notes in the scale; of the sound itself {q['on'] * 100:.0f} percent lies on them (upper harmonics, drums and breath don't; chance would be 28) {clash[:4] or ''}"); ok(q['c']['b'][1] > .3 and q['c']['b'][4] < .02, f'{m}: warm, not shrill')
        for m in moods:
            q = J("async m => { const a = await SFX.render('air:' + m, 60, {seed: 3}), h = high(a, 250, R), W = windows(h.slice(3 * R), .125); return [dB(rms(h)), dB(Math.max(...W)), spread(a).b, a.notes.map(n => n.what)]; }", m); print(f"      air {m:5} average {q[0]:.1f} dB, loudest moment {q[1]:.1f}, {q[2]}, " + ', '.join(f'{w} {q[3].count(w)}' for w in sorted(set(q[3])))); ok(abs(q[0] - AIR) < 4 and q[1] < fxmid - 12 and q[2][4] < .1, f'air of {m}: very soft, not shrill')

    if WHAT == 'pictures':
        def save(name, items, sec, cols, w, h):
            with open(os.path.join(R, 'shots', name), 'wb') as f: f.write(base64.b64decode(J('a => sheet(...a)', [items, sec, cols, w, h])))
        save('sfx-effects.png', [[a[0], a[1]] for a in J('ALL')], 2.6, 5, 330, 190); save('sfx-music.png', [['music:' + m, m] for m in moods] + [['air:' + m, 'air, ' + m] for m in moods], 30, 2, 800, 230); print('pictures are in shots/')

    # ---- a live page ----
    if do('live'):
        pg.goto('about:blank'); pg.goto(url); J("SFX.play('tower', {n: 2}); SFX.music('home'); SFX.hold(false)"); pg.wait_for_timeout(200)
        ok(J('MADE') == 0 and J('SFX.stats().state') == 'none' and J('SFX.ready') is False, 'nothing exists before the first touch, ready is false')
        t0 = J('performance.now()'); pg.mouse.click(5, 5); first = J('performance.now()') - t0; pg.wait_for_timeout(6000); ok(J('MADE') == 1 and J('SFX.stats().state') == 'running' and J('SFX.ready') is True, f'a touch starts it ({first:.0f} ms), ready is true'); now = lambda: J('CTX.currentTime')
        LOUD = 'span(CTX.currentTime - 3, CTX.currentTime).rms'; ok(J(LOUD) > -58, f'music asked for before the touch is playing ({J(LOUD):.0f} dB)'); st = J('SFX.stats()'); ok(st['playing'] == 'home' and st['air'] == 'home', 'and the air with it')
        a = J("SFX.stats()"); J("for (let i = 0; i < 5; i++) SFX.music('home')"); ok(J("SFX.stats().next") is None and J('SFX.stats().playing') == 'home', 'the same word again changes nothing')
        def silent(js, what, back):
            J("SFX.play('over', {n: 1}); SFX.play('tower', {n: 2}); SFX.play('gate')"); pg.wait_for_timeout(700); loud = J('span(CTX.currentTime - .15, CTX.currentTime).rms')
            t = J(f'(() => {{ const t = CTX.currentTime; {js}; return t; }})()'); pg.wait_for_timeout(700); s = J(f'span({t} + .08, {t} + .6)'); st = J('SFX.stats()'); ok(loud > -45 and s['rms'] < -75, f"{what}: {loud:.0f} dB, then {s['rms']:.0f} within 80 ms"); J(back); pg.wait_for_timeout(2600); return st
        def still(what):      # asleep: the audio clock stands, no timer fires, no player starts, no node is left
            J('window.T0 = [CTX.currentTime, RUN, SRC.length]'); pg.wait_for_timeout(1500); x = J('[CTX.state, CTX.currentTime - T0[0], RUN - T0[1], SRC.length - T0[2], INT.size, SFX.stats().nodes]'); ok(x == ['suspended', 0, 0, 0, 0, 0], f'{what}: 1.5 s later the audio clock stands still, no timer, no player, no node {x}')
        HIDE = "Object.defineProperty(document, 'hidden', {value: %s, configurable: true}); document.dispatchEvent(new Event('visibilitychange'))"
        def hide(what, back='0'):
            silent(HIDE % 'true', 'the page hidden, ' + what, '0'); J("SFX.play('tower', {n: 2}); SFX.music('day'); SFX.unlock(); SFX.music('home')"); still('hidden, ' + what); J(HIDE % 'false'); pg.wait_for_timeout(3500); ok(J('SFX.stats().state') == 'running' and J(LOUD) > -70, f'shown again, {what}: it goes on ({J(LOUD):.0f} dB)'); J(back)
        hide('music and air'); J('SFX.musicOn(false)'); hide('air alone', 'SFX.musicOn(true)'); pg.wait_for_timeout(3000); J('SFX.on(false)')
        t = J('(() => { const t = CTX.currentTime; ' + HIDE % 'true' + '; return t; })()'); pg.wait_for_timeout(700); a = J(f'span({t} - 1.5, {t}).rms'); q = J(f'span({t} + .08, {t} + .6).rms'); ok(a > -58 and q < -75, f'the page hidden, music alone: {a:.0f} dB, then {q:.0f}'); still('hidden, music alone'); J(HIDE % 'false'); pg.wait_for_timeout(1500); ok(J('SFX.stats().state') == 'running', 'shown again: running')
        J('SFX.musicOn(false)'); pg.wait_for_timeout(700); still('sounds and music switched off'); J("SFX.play('take'); SFX.music('day'); SFX.unlock()"); pg.mouse.click(5, 5); pg.wait_for_timeout(300); still('switched off and touched'); J("SFX.music('home'); SFX.on(true); SFX.musicOn(true)"); pg.wait_for_timeout(6000); ok(J('SFX.stats().playing') == 'home' and J('SFX.stats().air') == 'home' and J(LOUD) > -60, 'both on again: music and air come back')
        # music off, sounds on: the air stays. Then sounds off as well
        t = J("(() => { const t = CTX.currentTime; SFX.musicOn(false); return t; })()"); pg.wait_for_timeout(1200); st = J('SFX.stats()'); s = J(f'span({t} + .08, {t} + 1)'); ok(st['music'] == 0 and st['playing'] is None and st['air'] == 'home' and s['rms'] < -46, f"musicOn(false): the music is gone at once, the air stays ({s['rms']:.0f} dB)")
        st = silent('SFX.on(false)', 'on(false) with the music off', 'SFX.on(true)'); ok(st['voices'] == 0 and st['state'] == 'suspended', 'and nothing is left running')
        J("SFX.musicOn(true)"); pg.wait_for_timeout(5000); base = J('span(CTX.currentTime - 3, CTX.currentTime)'); J("SFX.play('over', {n: 1})"); pg.wait_for_timeout(900); a = J('span(CTX.currentTime - .2, CTX.currentTime).rms'); t = J("(() => { const t = CTX.currentTime; SFX.on(false); return t; })()"); pg.wait_for_timeout(2700); s = J(f'span({t} + .1, {t} + .7)'); st = J('SFX.stats()')
        ok(a > base['rms'] + 6 and s['rms'] < base['rms'] + 5 and st['fx'] == 0 and st['air'] is None and st['life'] == 0 and st['playing'] == 'home', f"on(false) with music on: {a:.0f} dB, then {s['rms']:.0f}, against {base['rms']:.0f} for the music; effects and air gone, music goes on"); J('SFX.on(true)')
        st = silent('SFX.hold(true)', 'hold(true)', "SFX.play('take'); SFX.unlock(); 0"); ok(st['voices'] == 0 and st['state'] == 'suspended' and J('SFX.ready') is False, 'held: suspended, nothing left over, ready is false'); ok(J('SFX.stats().state') == 'suspended' and J('MADE') == 1 and J('SFX.stats().nodes') == 0, 'a touch or a sound while held does nothing')
        J('SFX.hold(false)'); pg.wait_for_timeout(4500); ok(J('SFX.stats().state') == 'running' and J(LOUD) > -60, 'let go: the music comes back')
        J('for (let i = 0; i < 7; i++) SFX.hold(i % 2 === 0)'); pg.wait_for_timeout(600); ok(J('SFX.stats().state') == 'suspended', 'hold flicked on and off ends held'); J('SFX.hold(false)'); pg.wait_for_timeout(1500)
        J("Object.defineProperty(document, 'hidden', {value: true, configurable: true}); document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(500); x = J('SFX.stats()'); J("Object.defineProperty(document, 'hidden', {value: false, configurable: true}); document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(2500); ok(x['state'] == 'suspended' and x['nodes'] == 0 and J('SFX.stats().state') == 'running', 'the page hidden: suspended; shown again: running')
        J('CTX.suspend()'); pg.wait_for_timeout(900); ok(J('SFX.stats().state') == 'running', 'an interruption from outside: it picks itself up')
        # one part of the day into the next, on a border, with effects going on: no gap, no click, never too many players
        pg.wait_for_timeout(6000); top = 0; calm = J('span(CTX.currentTime - 3, CTX.currentTime).rms')      # music and air with no effects: a second 12 dB softer than that would be a hole (the air alone is about 15 softer)
        for a, c in (('home', 'dawn'), ('dawn', 'day'), ('day', 'dusk'), ('dusk', 'night'), ('night', 'home')):
            t = now(); J(f"SFX.music('{c}')"); took = None
            for i in range(26):
                pg.wait_for_timeout(500); J("k => { SFX.play(['snap', 'place', 'tower', 'draw', 'grow'][k % 5], {n: 1 + k % 2, plant: 1 + k % 3}); }", i) if i % 3 == 0 else None
                if took is None and J('SFX.stats().playing') == c: took = now() - t
            w = [J(f'span({t} + {i}, {t} + {i + 1})') for i in range(12)]; n = J(f'most({t}, {t} + 12, .045)'); top = max(top, n); ok(took is not None and took < 8 and min(x['rms'] for x in w) > calm - 12 and J('SFX.stats().key') == c, f"{a} to {c}: written after {took or -1:.1f} s, {' '.join(str(round(x['rms'])) for x in w)} dB, music alone {calm:.0f}; at most {n} players at once")
        t = now(); J("SFX.on(false); SFX.on(true); for (const m of ['dawn', 'day', 'night', 'dusk', 'home', 'day', 'night', 'home']) SFX.music(m)"); pg.wait_for_timeout(3000); st = J('SFX.stats()'); ok(st['playing'] == 'home' and st['next'] is None, 'the word changed eight times at once: the last one counts, and it was already playing')
        for m in ('dawn', 'day', 'dusk', 'night', 'day'): J(f"SFX.music('{m}')"); pg.wait_for_timeout(1300)
        pg.wait_for_timeout(9000); st = J('SFX.stats()'); w = J(f'span({t} + .3, CTX.currentTime)'); ok(st['playing'] == 'day' and w['jump'] < .06, f"changed every 1.3 s: ends on the last, no clicks ({w['jump']:.3f})"); top = max(top, J(f'most({t}, CTX.currentTime, .045)'))
        # everything at once, while the day changes
        t = now(); J("SFX.music('night')"); peak = 0
        for i in range(12): J("k => { for (const [, , n, a, p] of ALL) SFX.play(n, {n: a, plant: p, pan: Math.sin(k)}); }", i); pg.wait_for_timeout(700); peak = max(peak, J('SFX.stats().voices'))
        x = J(f'span({t}, CTX.currentTime)'); n = J(f'most({t}, CTX.currentTime, .045)'); all_ = J(f'most({t}, CTX.currentTime)'); top = max(top, n); ok(peak <= 24 and n <= 24 and x['peak'] < .92, f"everything at once for eight seconds while the day changes: {peak} voices by its own count, at most {n} players seen from outside, {all_} with those in their last 45 ms (a voice that has to make room fades in 25), peak {x['peak']:.2f}")
        pg.wait_for_timeout(7000); ok(J('SFX.stats().fx') == 0, 'and every effect has ended'); ok(J('SFX.stats().nodes') < 130, f"{J('SFX.stats().nodes')} sound nodes with music and air alone")
        # runs: nothing swallowed
        J("window.HIT = SRC.length; SFX.play('place', {plant: 1}); SFX.play('place', {plant: 2}); SFX.play('tower', {n: 1}); SFX.play('tower', {n: 1})"); x = J("SRC.length - HIT"); ok(x >= 18, f'two halves and two towers at one moment are all heard ({x} notes)')
        J("SFX.music(null)"); pg.wait_for_timeout(7000); st = J('SFX.stats()'); ok(st['nodes'] == 0 and st['air'] is None and st['playing'] is None, f"music(null) fades out music and air and frees everything ({st['nodes']})")
        J("for (const x of [undefined, null, 'nope', '__proto__', 'constructor', 7, {}, [], NaN]){ SFX.play(x); SFX.music(x); SFX.play('tower', x); SFX.play('place', {plant: x}); SFX.play('grow', {n: x}); SFX.play('over', {n: x, v: x, pan: x}); } SFX.play('tap', {v: 'x', pan: NaN}); SFX.play('grow', {n: 1e9, pan: 99, v: -4}); SFX.hold(); SFX.on(true); SFX.musicOn(true); SFX.init(); SFX.unlock()"); r = J("Promise.all([SFX.render('nope', 1), SFX.render(null, 'x'), SFX.render('music:zz', 1), SFX.render('one:zz/3', 1)]).then(a => a.map(x => x.peak))"); ok(r == [0, 0, 0, 0], 'nonsense is taken calmly')
        # what it costs: writing ahead and one effect, on a device six times slower
        cdp = pg.context.new_cdp_session(pg); J("SFX.music('day')"); pg.wait_for_timeout(2000); cdp.send('Emulation.setCPUThrottlingRate', {'rate': 6}); q = J("(() => { const o = []; for (const [w, , n, a, p] of ALL){ const t = performance.now(); SFX.play(n, {n: a, plant: p}); o.push([Math.round((performance.now() - t) * 10) / 10, w]); } return o.sort((x, y) => y[0] - x[0]).slice(0, 4); })()"); cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1}); ok(q[0][0] < 30, f'six times slower, asking for a sound takes at most {q}')
        pg.goto('about:blank'); pg.goto(url); cdp.send('Emulation.setCPUThrottlingRate', {'rate': 6}); q = J("SFX.bank().map(x => [Math.round(x.ms), x.n + '/' + x.k]).sort((a, b) => b[0] - a[0])"); cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1}); print(f'      six times slower, making the instruments: {sum(x[0] for x in q) / 1000:.1f} s in {len(q)} pieces, one at a time; the longest {q[:6]}'); ok(top <= 24, f'never more than {top} players in the whole live test')
        # opened with everything switched off: nothing is made, nothing runs, also after a touch; switched on, it wakes
        pg.goto('about:blank'); pg.goto(url); J("SFX.on(false); SFX.musicOn(false); SFX.music('home')"); pg.wait_for_timeout(400); m0 = J('SFX.stats().made'); pg.mouse.click(5, 5); pg.wait_for_timeout(1500); still('opened with everything off'); m1 = J('SFX.stats().made'); J('SFX.on(true); SFX.musicOn(true)'); pg.wait_for_timeout(6000)
        ok(m1 - m0 <= 1 and J('SFX.stats().state') == 'running' and J(LOUD) > -60, f'instruments made while off: {m1 - m0}; switched on it plays ({J(LOUD):.0f} dB)')
        pg.close(run_before_unload=False); pg2 = b.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e))); pg2.route('**/favicon.ico', lambda r: r.fulfill(status=204)); pg2.add_init_script('delete window.AudioContext; delete window.webkitAudioContext; delete window.OfflineAudioContext; delete window.StereoPannerNode;')
        pg2.goto(url); pg2.mouse.click(5, 5); pg2.evaluate("SFX.unlock(); SFX.play('take'); SFX.music('day'); SFX.on(false); SFX.hold(true); SFX.hold(false)"); ok(pg2.evaluate("SFX.render('take', 1).then(a => a.length)") == 44100 and pg2.evaluate('SFX.ready') is False, 'a browser with no WebAudio: silent, no errors')
    ok('</scr' + 'ipt' not in src and 'fetch(' not in src and 'import ' not in src and 'http' not in src and len(re.findall(r'^(?:const|let|var|function) ', src, re.M)) == 1, 'plain script, one name, no network'); ok(not errs, 'no console errors ' + str(errs[:4])); b.close()
print('SFX CHECK: ' + ('all passed' if not bad else f'{len(bad)} FAILED: ' + ' | '.join(x[:60] for x in bad))); sys.exit(1 if bad else 0)
