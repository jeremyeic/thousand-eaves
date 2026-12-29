// ===== SFX: every sound of the valley, its air and its music, made in code with WebAudio (no recordings, no network) =====
// SFX.init()                     once at the start: listens for touches (the first one starts the sound) and for the page being hidden
// SFX.unlock()                   from any touch, as often as you like. iPhones count a finger going up or a click, not one going down
// SFX.play(name, {v, pan, n, plant})   an effect. v = loudness 0..1 (1 if left out), pan = -1 left .. 1 right
//                                place: plant 1 maple, 2 grain, 3 iris. grow: n = size of the garden. tower: n 1 or 2. over: n 1 won, 0 not
//                                bell: n 2 rings a tall tower. Effects are in the key of the music that is playing
// SFX.music('home'|'dawn'|'day'|'dusk'|'night'|null)   the part of the day: music and the valley's air. Changes on the next phrase border
//                                (at most about six seconds), so it can be called whenever the day moves on. The same word again does nothing
// SFX.on(bool)                   the sounds: effects AND the air (wind, water, birds, frogs, crickets)
// SFX.musicOn(bool)              the music only. With the music off the valley can still be heard
// SFX.hold(bool)                 silent at once and lets go of the audio session (play by sound uses the microphone)
// SFX.ready                      true while sound can really be heard (a value, not a function)
// SFX.names, SFX.moods, SFX.stats(), SFX.render(what, seconds, opts) -> Promise<Float32Array>   for tests and tests/sfx.html
// Nothing here ever throws, and no audio context exists before the first touch.
//
// How it is made. Each instrument is worked out sample by sample once (BANK: strings, flute, bells, wood, leaves, water…) in spare
// moments, so a note costs one player, one gain and one pan. One player = one voice; book() keeps them to 24 (music 9, air 3, effects 12).
const SFX = (() => {
  'use strict';
  const W = typeof window !== 'undefined' ? window : {}, DOC = typeof document !== 'undefined' ? document : null;
  const SR = 22050, TAU = Math.PI * 2;                       // the instruments are made at this rate: nothing here needs more than 9 kHz
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const seeded = s => { let a = s >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  let dice = Math.random;                                    // the tests put a seeded one here
  const rnd = (a, b) => a + dice() * (b - a), pick = L => L[Math.floor(dice() * L.length)];
  const num = (v, d, lo, hi) => { v = v == null || typeof v === 'boolean' ? NaN : +v; return v === v ? Math.min(hi, Math.max(lo, v)) : d; };
  const own = (o, k) => (typeof k === 'string') && Object.prototype.hasOwnProperty.call(o, k);
  const ms = () => W.performance ? performance.now() : Date.now();
  const quiet = p => { try { if (p && p.catch) p.catch(() => {}); } catch (_) {} };

  // ---------- the key ----------
  // One ground note, D, for the whole day. Five notes at a time, never two a semitone apart, and each part of the day differs from the
  // next by one note: F sharp at dawn, G by day, C for B at dusk, F for E at night. So nothing clashes while one fades into another.
  const SET = {home: [0, 2, 5, 7, 9], dawn: [0, 2, 4, 7, 9], day: [0, 2, 5, 7, 9], dusk: [0, 2, 5, 7, 10], night: [0, 3, 5, 7, 10]};
  const step = (mood, d) => { const s = SET[mood] || SET.home, o = Math.floor(d / 5); return 62 + 12 * o + s[d - o * 5]; };      // 0 is the D above middle C

  // ================= making the instruments =================
  const blank = s => new Float32Array(Math.ceil(s * SR));
  // struck things: a sum of dying partials [ratio, level, seconds to die away, beating in Hz, seconds to bloom]
  function modes(a, f, L, at, g){
    const i0 = Math.floor((at || 0) * SR); g = g == null ? 1 : g;
    for (const [ratio, lv, T, beat, bloom] of L) for (const b of beat ? [-beat / 2, beat / 2] : [0]){
      const w = TAU * (f * ratio + b) / SR; if (w > 2.6) continue;
      const r = Math.pow(10, -3 / (T * SR)), cw = Math.cos(w) * r, sw = Math.sin(w) * r, k = bloom ? Math.exp(-1 / (bloom * SR)) : 0; let c = lv * g * (beat ? .5 : 1), s = 0, e = 1; const i1 = Math.min(a.length, i0 + Math.ceil(T * 1.35 * SR));
      for (let i = i0; i < i1; i++){ const n = s * cw + c * sw; c = c * cw - s * sw; s = n; e *= k; a[i] += s * (1 - e); }
    }
    return a;
  }
  // a breath of noise round a pitch: o = {f, to: where the pitch goes, q, a: rise, d: fall, h: hold, g}
  function puff(a, t, o, h){
    const i0 = Math.floor(t * SR), A = Math.max(4, (o.a || .002) * SR), H = (o.h || 0) * SR, D = (o.d || .05) * SR, n = Math.floor(A + H + D), k = 1 / (o.q || 1), amp = k * (o.g == null ? 1 : o.g); let b1 = 0, b2 = 0, f = o.f, g = Math.tan(Math.PI * Math.min(f, 9500) / SR), q = 1 / (1 + g * (g + k));
    for (let j = 0; j < n && i0 + j < a.length; j++){
      if (o.to && j % 16 === 0){ f = o.f * Math.pow(o.to / o.f, j / n); g = Math.tan(Math.PI * Math.min(f, 9500) / SR); q = 1 / (1 + g * (g + k)); }
      const v3 = h() * 2 - 1 - b2, v1 = q * (b1 + g * v3), v2 = b2 + g * v1; b1 = 2 * v1 - b1; b2 = 2 * v2 - b2;
      const e = j < A ? .5 - .5 * Math.cos(Math.PI * j / A) : j < A + H ? 1 : Math.pow(1 - (j - A - H) / D, 2); a[i0 + j] += v1 * e * amp;
    }
  }
  // a whistle or a drop: the pitch glides through the list f; o = {a, h2: second harmonic, vib: [Hz, part], am: [Hz, depth]}
  function glide(a, t, d, f, g, o){
    o = o || {}; const i0 = Math.floor(t * SR), n = Math.floor(d * SR), A = (o.a || .01) * SR; let p = 0, dp = 0;
    for (let j = 0; j < n && i0 + j < a.length; j++){
      if (j % 8 === 0){ const x = j / n * (f.length - 1), i = Math.min(f.length - 2, x | 0), u = x - i; dp = TAU / SR * f[i] * Math.pow(f[i + 1] / f[i], u * u * (3 - 2 * u)); if (o.vib) dp *= 1 + o.vib[1] * Math.sin(TAU * o.vib[0] * j / SR); }
      p += dp; let e = o.hump ? Math.pow(Math.sin(Math.PI * Math.pow(j / n, .8)), .7) : Math.min(1, j / A) * Math.pow(1 - j / n, o.fall == null ? .8 : o.fall); if (o.am) e *= 1 - o.am[1] * (.5 + .5 * Math.cos(TAU * o.am[0] * j / SR));
      a[i0 + j] += (Math.sin(p) + (o.h2 || 0) * Math.sin(2 * p)) * e * g;
    }
  }
  function steady(a, w, p, g, w2, p2, dep){ const c = Math.cos(w), s = Math.sin(w), c2 = Math.cos(w2 || 0), s2 = Math.sin(w2 || 0); let x = Math.cos(p) * g, y = Math.sin(p) * g, u = Math.cos(p2 || 0) * (dep || 0), v = Math.sin(p2 || 0) * (dep || 0); for (let i = 0; i < a.length; i++){ a[i] += y * (1 + v); const t = x * c - y * s; y = x * s + y * c; x = t; if (w2){ const q = u * c2 - v * s2; v = u * s2 + v * c2; u = q; } } }      // one partial that neither rises nor falls; w2, dep: it swells a little
  function low(a, f, twice){ const k = 1 - Math.exp(-TAU * f / SR); for (let n = twice ? 2 : 1; n--;){ let y = 0; for (let i = 0; i < a.length; i++) a[i] = y += k * (a[i] - y); } return a; }
  function high(a, f, twice){ const k = 1 / (1 + TAU * f / SR); for (let n = twice ? 2 : 1; n--;){ let y = 0, x = 0; for (let i = 0; i < a.length; i++){ y = k * (y + a[i] - x); x = a[i]; a[i] = y; } } return a; }
  const mix = (a, b, g, at) => { const i0 = Math.floor((at || 0) * SR); for (let i = 0; i < b.length && i0 + i < a.length; i++) a[i0 + i] += b[i] * g; return a; };
  // how loud it seems on a small speaker: the loudest tenth of a second above 250 Hz or so
  function seems(a){
    const w = Math.floor(.1 * SR), top = b => { let e = 0, t = 0; for (let i = 0; i < b.length; i++){ e += b[i] * b[i]; if (i >= w) e -= b[i - w] * b[i - w]; if (e > t) t = e; } return Math.sqrt(t / w); };
    return Math.max(top(high(Float32Array.from(a), 250, true)), .62 * top(a));      // deep things count too, or they would boom on headphones
  }
  const LOUD = .12, TOP = .9;                                // everything in the bank seems equally loud, so a gain in a recipe means what it says
  function done(a, o){
    o = o || {}; let dc = 0, pk = 0; if (!o.loop){ for (const x of a) dc += x; dc /= a.length; const n = Math.floor(Math.min(.3, o.out || .15) * a.length), m = Math.floor((o.soft || .0012) * SR); for (let i = 0; i < a.length; i++) a[i] -= dc; for (let i = 0; i < n; i++) a[a.length - 1 - i] *= i / n; for (let i = 0; i < m; i++) a[i] *= i / m; }
    for (const x of a) pk = Math.max(pk, Math.abs(x)); const g = pk ? Math.min(LOUD / Math.max(1e-6, seems(a)), TOP / pk) : 0; for (let i = 0; i < a.length; i++) a[i] *= g; return a;
  }

  // a plucked string: a shape goes round and round a loop and wears away. o = {T: seconds to die, dull: 0..1, at: where it is plucked, tone: how fast the shape's harmonics fall, twin: cents to a second string, body}
  function string(m, len, o, h){
    const f0 = hz(m), a = blank(len);
    for (const cents of o.twin ? [0, o.twin] : [0]){
      const f = f0 * Math.pow(2, cents / 1200), w = TAU * f / SR, N = SR / f, b = o.dull, mag = Math.sqrt((1 - b) * (1 - b) + b * b + 2 * b * (1 - b) * Math.cos(w)), lag = Math.atan2(b * Math.sin(w), 1 - b + b * Math.cos(w)) / w;
      let n = Math.floor(N - lag - .3), d = N - lag - n, C = (1 - d) / (1 + d);      // the rest of the loop is an all-pass, tuned until it is exact at this pitch
      for (let i = 0; i < 4; i++){ const got = Math.atan2(Math.sin(w) * (1 - C * C), 2 * C + (1 + C * C) * Math.cos(w)) / w; d += N - lag - n - got; C = (1 - d) / (1 + d); }
      const keep = Math.min(.99995, Math.pow(10, -3 / (f * o.T)) / mag), line = new Float32Array(n), top = Math.min(40, Math.floor(6500 / f));
      for (let k = 1; k <= top; k++){ const g = Math.sin(Math.PI * k * o.at) / Math.pow(k, o.tone), p = h() * TAU; for (let i = 0; i < n; i++) line[i] += g * Math.sin(TAU * k * i / N + p); }
      let i = 0, last = 0, x1 = 0, y1 = 0; const G = cents ? .6 : 1;
      for (let j = 0; j < a.length; j++){ const s = line[i], u = keep * ((1 - b) * s + b * last); last = s; const y = C * u + x1 - C * y1; x1 = u; y1 = y; line[i] = y; if (++i === n) i = 0; a[j] += s * G; }
    }
    let pk = 0; for (const x of a) pk = Math.max(pk, Math.abs(x)); for (let i = 0; i < a.length; i++) a[i] *= .5 / pk;
    const r = Math.floor((o.soft || .003) * SR); for (let i = 0; i < r; i++) a[i] *= i / r;      // a fingertip, not a hammer
    modes(a, o.body || 190, [[1, .16, .09], [1.72, .1, .07], [2.61, .06, .05]]); puff(a, 0, {f: 1100, q: .7, a: .001, d: .014, g: .12}, h);      // the box answers
    return done(a, {out: .25});
  }
  // a bamboo flute: [breath and first moment] then a stretch that can go round for as long as the note lasts
  const LEAD = .28, ROUND = 1.5;
  function flute(m, h){
    const a = blank(LEAD + ROUND), n = a.length, L = Math.round(ROUND * SR), i1 = n - L, cyc = Math.round(hz(m) * L / SR), f = cyc * SR / L, air = blank(LEAD + ROUND + .1);
    puff(air, 0, {f: f * 1.02, q: 5, a: .03, h: 99, d: 1, g: .5}, h); puff(air, 0, {f: f * 2.4, q: 1.2, a: .03, h: 99, d: 1, g: .28}, h);
    const w = TAU * f / SR, sw = TAU / L; [[1, 1, 0], [2, .4, .4], [3, .23, 1], [4, .08, 0], [5, .05, 2]].forEach(([k, g, p]) => steady(a, w * k, p, g * .5, sw * (1 + k), k, .06));
    for (let i = 0, e = 1, k = Math.exp(-1 / (.045 * SR)); i < n; i++){ a[i] *= 1 - e; e *= k; } glide(a, 0, .16, [2 * f, 2 * f], .12, {a: .012, fall: 2});
    const X = Math.floor(.09 * SR); for (let i = 0; i < n; i++){ const k = i - (n - X), x = k > 0 ? k / X : 0; a[i] += .46 * (air[i] * Math.sqrt(1 - x) + (k > 0 ? air[i - L] * Math.sqrt(x) : 0)); }      // the breath's end runs into its beginning
    puff(a, 0, {f: f * 2.1, q: 1.4, a: .008, d: .07, g: .3}, h); a.f0 = f; a.loop = [i1 / SR, n / SR]; return done(a, {loop: 1});
  }
  // a held chord's one voice: reeds and glass far away. Every partial goes round a whole number of times, so the seam can't be heard
  function pad(m, h){
    const L = 3 * SR, a = new Float32Array(L), f = Math.round(hz(m) * 3) / 3;
    [[1, 1], [2, .42], [3, .2], [4, .1], [5, .045], [6, .02]].forEach(([k, g]) => { const c = Math.round(f * k * 3); for (const [d, x] of [[0, 1], [k < 3 ? -1 : -2, .2], [k < 3 ? 2 : 3, .16]]) steady(a, TAU * (c + d) / L, h() * TAU, g * x, TAU * Math.floor(1 + h() * 3) / L, h() * TAU, .15); });
    a.f0 = f; a.loop = [0, 3]; return done(a, {loop: 1});
  }
  // noise that goes round without a seam
  function around(len, make){ const X = .4, a = blank(len + X), L = Math.round(len * SR), x = a.length - L; make(a); const b = a.slice(0, L); for (let i = 0; i < x; i++){ const k = i / x; b[i] = a[i] * Math.sqrt(k) + a[L + i] * Math.sqrt(1 - k); } b.loop = [0, L / SR]; return done(b, {loop: 1}); }
  // people talking low, some way off: buzzes through a moving mouth, a syllable at a time. No words
  function crowd(len, h){
    const a = blank(len);
    for (let v = 0; v < 7; v++){ const base = [104, 121, 138, 164, 187, 208, 232][v] * (1 + (h() - .5) * .06); let t = h() * .12;
      while (t < len - .1){ const d = .09 + h() * .12, n = Math.floor(d * SR), i0 = Math.floor(t * SR), F1 = 300 + h() * 380, F2 = 850 + h() * 650, f = base * (1 + (h() - .5) * .16), to = f * (1 + (h() - .6) * .14), g1 = Math.tan(Math.PI * F1 / SR), g2 = Math.tan(Math.PI * F2 / SR), k = .13, q1 = 1 / (1 + g1 * (g1 + k)), q2 = 1 / (1 + g2 * (g2 + k)), G = .5 + h() * .5; let p = 0, y = 0, a1 = 0, a2 = 0, b1 = 0, b2 = 0;
        for (let j = 0; j < n && i0 + j < a.length; j++){ p += (f + (to - f) * j / n) / SR; if (p >= 1) p -= 1; y += .22 * (p * 2 - 1 - y); let v3 = y - a2, v1 = q1 * (a1 + g1 * v3), v2 = a2 + g1 * v1; a1 = 2 * v1 - a1; a2 = 2 * v2 - a2; const o1 = v1 * k; v3 = y - b2; v1 = q2 * (b1 + g2 * v3); v2 = b2 + g2 * v1; b1 = 2 * v1 - b1; b2 = 2 * v2 - b2; a[i0 + j] += (o1 + v1 * k * .5) * Math.sin(Math.PI * j / n) * G; }
        t += d * (h() < .16 ? 2.4 : 1.02); } }
    return low(a, 1500);
  }

  const range = (lo, hi, by) => { const L = []; for (let m = lo; m <= hi; m += by) L.push(m); return L; };
  // name: {at: the pitches it is made at, or the pitch of its one recording} or {takes: how many different ones}
  const BANK = {
    string: {at: range(50, 83, 3), make: (h, m) => string(m, m < 62 ? 2.6 : m < 74 ? 2.2 : 1.7, {T: 5.2 - (m - 50) * .085, dull: .22 * Math.pow(.945, m - 50), at: .13, tone: .85, twin: 3.5, body: 210}, h)},      // long strings over a hollow board
    lute: {at: range(50, 77, 3), make: (h, m) => string(m, m < 62 ? 1.7 : 1.3, {T: 2.3 - (m - 50) * .04, dull: .4 * Math.pow(.945, m - 50), at: .23, tone: 1.02, body: 165, soft: .004}, h)},                    // round-bellied, short, dark
    bass: {at: [38, 42, 46, 50], make: (h, m) => string(m, 2.4, {T: 3.6, dull: .36, at: .14, tone: .85, body: 130, soft: .005}, h)},
    flute: {at: [62, 66, 70, 74, 78, 82], make: (h, m) => flute(m, h)},
    pad: {at: [50, 57, 64], make: (h, m) => pad(m, h)},
    bell: {at: 81, make: h => { const a = blank(2.6); modes(a, hz(81), [[.5, .3, 1.9, .7], [1, 1, 2.2, 1.3], [1.5, .2, 1.2, .9], [2.002, .6, 1.3, 2.1], [2.52, .16, .8], [3.01, .36, .75, 2.9], [4.1, .2, .42], [5.42, .1, .2]]); puff(a, 0, {f: 2800, q: 1, a: .002, d: .012, g: .3}, h); return done(a, {soft: .003}); }},
    grand: {at: 62, make: h => { const a = blank(4.4); modes(a, hz(62), [[.5, .4, 4.4, .5], [1, 1, 3.8, .9], [1.5, .34, 2.6, .7], [2, .8, 2.3, 1.3], [2.52, .22, 1.5], [3, .5, 1.5, 1.6], [4.04, .32, 1, 2.2], [5.3, .2, .6], [6.6, .1, .3]]); puff(a, 0, {f: 900, q: .8, a: .002, d: .03, g: .5}, h); return done(a, {out: .3, soft: .003}); }},
    gong: {at: 57, make: h => { const a = blank(2.6); modes(a, hz(57), [[1, 1, 2.4, .8, .004], [1.498, .5, 1.9, 1.2, .02], [2, .55, 1.7, 1.4, .03], [2.38, .28, 1.3, 2, .06], [2.99, .3, 1.2, 2.2, .08], [3.61, .2, 1, 2.6, .1], [4.2, .14, .8, 3, .1], [5.1, .09, .6, 3, .1]]); puff(a, 0, {f: 500, q: .7, a: .002, d: .06, g: .6}, h); return done(a, {out: .3}); }},
    stone: {at: 74, make: h => { const a = blank(1.5); modes(a, hz(74), [[1, 1, 1.2, .9], [1.503, .34, .7], [2.01, .4, .5, 1.5], [2.76, .46, .3], [4.1, .2, .14], [5.2, .16, .08]]); puff(a, 0, {f: 2400, q: 1.2, a: .0008, d: .01, g: .7}, h); return done(a); }},
    drum: {takes: 2, make: h => { const a = blank(.7), f = 118 + h() * 6; modes(a, f, [[1, 1, .5], [1.59, .7, .3], [2.14, .5, .22], [2.65, .3, .15], [3.5, .2, .1]]); puff(a, 0, {f: 420, q: .7, a: .002, d: .05, g: .8}, h); return done(a); }},
    rim: {takes: 2, make: h => { const a = blank(.3), f = 310 + h() * 20; modes(a, f, [[1, 1, .16], [1.63, .6, .1], [2.4, .35, .07], [3.9, .15, .03]]); puff(a, 0, {f: 1300, q: .8, a: .001, d: .02, g: .5}, h); return done(a); }},
    wood: {takes: 4, make: h => { const a = blank(.22), f = 560 * (.97 + h() * .06); modes(a, f, [[1, 1, .055], [1.44 + h() * .06, .6, .042], [2.13, .4, .034], [2.76, .5, .03], [4.3, .24, .018]]); modes(a, 270, [[1, .5, .045]]); puff(a, 0, {f: 1500, q: .7, a: .0008, d: .01, g: 1.3}, h); return done(a); }},
    knock: {takes: 4, make: h => { const a = blank(.34), f = 215 * (.96 + h() * .08); modes(a, f, [[1, 1, .13], [1.57 + h() * .08, .75, .1], [2.35, .5, .07], [3.72, .28, .045], [5.6, .1, .02]]); puff(a, 0, {f: 900, q: .7, a: .001, d: .014, g: .8}, h); puff(a, .004, {f: 380, q: .8, a: .004, d: .07, g: .4}, h); return done(a); }},
    clap: {takes: 2, make: h => { const a = blank(.26), f = 880 * (.98 + h() * .04); modes(a, f, [[1, 1, .09], [1.52, .5, .07], [2.31, .3, .04]]); modes(a, 410, [[1, .5, .06]]); puff(a, 0, {f: 1900, q: .9, a: .0008, d: .01, g: .9}, h); return done(a); }},
    slide: {takes: 3, make: h => { const a = blank(.24); let t = 0; puff(a, 0, {f: 620, to: 1150, q: 1.1, a: .03, h: .1, d: .08, g: .7}, h); while (t < .19){ puff(a, t, {f: 900 + h() * 900 + t * 2500, q: 2, a: .001, d: .008 + h() * .008, g: .3 + h() * .6}, h); t += .004 + h() * .009; } return done(a); }},
    // leaves: soft flakes of noise, thickest a third of the way in
    leaf: {takes: 4, make: h => { const a = blank(.5), n = 46; for (let i = 0; i < n; i++){ const x = Math.pow(h(), 1.35); puff(a, x * .42, {f: 1100 + h() * h() * 3000, q: 1.6, a: .003 + h() * .004, d: .012 + h() * .03, g: (.25 + h() * .75) * (1 - x * .8)}, h); } puff(a, 0, {f: 900, to: 620, q: .7, a: .06, h: .06, d: .3, g: .55}, h); return done(a); }},
    // dry grain: a brush of many fine stalks, and seeds ticking
    straw: {takes: 4, make: h => { const a = blank(.55), n = 90; puff(a, 0, {f: 1500, to: 2900, q: .9, a: .12, h: .04, d: .32, g: .8}, h); for (let i = 0; i < n; i++){ const x = h(); puff(a, x * .46, {f: 1700 + h() * 2300, q: 2.4, a: .001, d: .004 + h() * .008, g: (.2 + h() * .8) * Math.sin(Math.PI * Math.min(1, x * 1.05 + .08))}, h); } for (let i = 0; i < 5; i++) modes(a, 1500 + h() * 700, [[1, .3, .012]], .1 + h() * .3, .7); return low(done(a), 5200); }},
    // stems in water: a soft splash, reeds rubbing, a few drops closing
    stem: {takes: 4, make: h => { const a = blank(.7); puff(a, 0, {f: 480, to: 900, q: .7, a: .02, h: .03, d: .26, g: .9}, h); puff(a, .02, {f: 1500, to: 1050, q: 1, a: .03, d: .22, g: .3}, h); for (let i = 0; i < 6; i++) puff(a, .03 + h() * .22, {f: 700 + h() * 500, q: 5, a: .01, d: .04 + h() * .04, g: .35}, h); let t = .06; for (let i = 0; i < 5; i++){ const f = 420 + h() * 420; glide(a, t, .055 + h() * .03, [f, f * 1.05, f * (1.7 + h() * .5)], .3 * (1 - i * .13), {a: .006, h2: .08}); t += .05 + h() * .1; } return done(a); }},
    paper: {takes: 3, make: h => { const a = blank(.3); puff(a, 0, {f: 900, to: 1900, q: .7, a: .05, h: .03, d: .15, g: .8}, h); puff(a, .01, {f: 430, to: 640, q: .8, a: .04, h: .02, d: .14, g: .9}, h); for (let i = 0; i < 16; i++) puff(a, h() * .2, {f: 1500 + h() * 1800, q: 1.4, a: .001, d: .006 + h() * .01, g: .25 + h() * .4}, h); return low(done(a), 4200); }},
    crowd: {takes: 3, make: h => done(crowd(1.5, h), {out: .3})},
    air: {takes: 2, make: h => around(4.6, a => { let x = 0, y = 0; for (let i = 0; i < a.length; i++){ const w = h() * 2 - 1; x += .06 * (w - x); y += .4 * (w - y); a[i] = x * 2.4 + y * .5; } })},
    // a stream over stones, some way off
    brook: {takes: 1, make: h => around(3.2, a => { for (let i = 0; i < a.length; i++) a[i] = 0; puff(a, 0, {f: 700, q: .7, a: .01, h: 99, d: 1, g: .22}, h); let t = 0; while (t < a.length / SR){ const f = 380 + h() * h() * 1300, d = .02 + h() * .05; glide(a, t, d, [f, f * (1.1 + h() * .5)], .12 + h() * .2, {a: .004}); t += .006 + h() * .02; } low(a, 1900); })},
    // the small lives of the valley, all invented
    bird: {takes: 7, make: (h, k) => { const a = blank(1.3), v = (h() - .5) * .04, S = [
      [[0, .16, [2300, 2750], .7], [.2, .12, [2750, 2500], .6], [.36, .3, [2050, 2150, 1850], .8]],
      [[0, .09, [2500, 3000, 2600], .6], [.13, .09, [2500, 3000, 2600], .7], [.26, .09, [2500, 3000, 2600], .7], [.42, .22, [2900, 2200], .6]],
      [[0, .38, [1750, 1820, 1800], .8, {vib: [6, .006]}], [.46, .26, [2350, 2200], .7]],
      [[0, .06, [3000, 2600], .5], [.09, .06, [3000, 2600], .55], [.18, .06, [3000, 2600], .6], [.27, .06, [3000, 2600], .6], [.36, .34, [2250, 2350, 2050], .75, {am: [24, .6]}]],
      [[0, .2, [1550, 1950], .8], [.28, .2, [1950, 1550], .8], [.62, .34, [1750, 1700], .7]],
      [[0, .12, [2100, 2500], .6], [.17, .3, [2500, 1900, 2300], .8, {vib: [9, .012]}], [.55, .1, [2700, 2400], .5]],
      [[0, .5, [1450, 1600, 1500], .7, {am: [17, .7]}], [.6, .16, [2100, 1900], .5]]][k % 7]; for (const [t, d, f, g, o] of S) glide(a, t, d, f.map(x => x * (1 + v)), g, Object.assign({hump: 1, h2: .06}, o)); return done(a); }},
    frog: {takes: 4, make: (h, k) => { const a = blank(.62), f = [300, 370, 255, 440][k % 4], n = [9, 7, 12, 5][k % 4], gap = [.031, .036, .027, .05][k % 4]; for (let i = 0; i < n; i++) modes(a, f * (1 + i * .006), [[1, 1, .045], [2.1, .5, .03], [3.3, .2, .02]], .01 + i * gap, Math.sin(Math.PI * (i + .8) / (n + .6))); return low(done(a), 1700); }},
    cricket: {takes: 3, make: (h, k) => { const L = [.62, .74, .9][k % 3], a = new Float32Array(Math.round(L * 2 * SR)), f = [2650, 2880, 2420][k % 3]; for (let r = 0; r < 2; r++) for (let i = 0; i < 3 + k % 2; i++) glide(a, .02 + r * L + i * .043, .034, [f, f * 1.012], .8 + r * .1, {a: .012, fall: 1}); a.loop = [0, L * 2]; return done(a, {loop: 1}); }},
    hum: {takes: 2, make: (h, k) => around(2.8, a => { puff(a, 0, {f: 2300 + k * 350, q: 6, a: .01, h: 99, d: 1, g: 1}, h); const r = [31, 38][k % 2]; for (let i = 0; i < a.length; i++) a[i] *= .35 + .65 * Math.pow(.5 + .5 * Math.sin(TAU * r * i / SR), 2); })},      // insects in the warm grass
    owl: {takes: 1, make: h => { const a = blank(1.5); glide(a, 0, .26, [415, 440, 425], .7, {hump: 1, h2: .12}); glide(a, .5, .7, [440, 465, 400], .9, {hump: 1, h2: .12, vib: [7, .008]}); return done(a); }},
  };
  const bank = new Map();                                    // 'string/62' -> AudioBuffer, or the bare numbers until there is a context
  const keyOf = (name, k) => name + '/' + k;
  function raw(name, k){
    const id = keyOf(name, k); let x = bank.get(id); if (x) return x; let s = 7; for (let i = 0; i < id.length; i++) s = Math.imul(s ^ id.charCodeAt(i), 16777619);
    const a = BANK[name].make(seeded(s), k); x = {a, f0: a.f0 || 0, loop: a.loop || null, len: a.length / SR, buf: null}; bank.set(id, x); return x;
  }
  function sample(c, name, k){ const x = raw(name, k); if (!x.buf){ x.buf = c.createBuffer(1, x.a.length, SR); x.buf.getChannelData(0).set(x.a); x.a = null; } return x; }      // a buffer serves every context
  const every = () => { const L = []; for (const n of ['wood', 'string', 'lute', 'pad', 'bass', 'flute', 'leaf', 'straw', 'stem', 'knock', 'bell', 'stone', 'drum', 'rim', 'air', 'brook', 'bird', 'slide', 'paper', 'gong', 'crowd', 'grand', 'clap', 'cricket', 'frog', 'hum', 'owl']){ const B = BANK[n]; if (B.takes) for (let i = 0; i < B.takes; i++) L.push([n, i]); else for (const m of [].concat(B.at)) L.push([n, m]); } return L; };

  // ================= one kit per context: groups, rooms, limiter, echo =================
  let echo = {};
  function ir(c){                                            // a wide green valley: a hush, a few answers from the far side, a tail that darkens
    const r = c.sampleRate; if (echo[r]) return echo[r]; const b = c.createBuffer(2, Math.floor(1.9 * r), r), h = seeded(23);
    for (let ch = 0; ch < 2; ch++){ const d = b.getChannelData(ch), n = d.length; let y = 0; for (let i = 0; i < n; i++){ const t = i / n, s = i / r; y += (.42 * Math.pow(1 - t, 3) + .05) * (h() * 2 - 1 - y); d[i] = y * Math.exp(-4.4 * t) * Math.min(1, s / .04) * (1 - t); }
      for (const [at, g] of [[.029, .12], [.053, -.1], [.089, .08], [.137, -.06], [.211, .05]]){ const i0 = Math.floor((at + ch * .0061) * r); for (let i = 0; i < 40; i++) d[i0 + i] += g * Math.exp(-i / 9) * .3; } }
    return echo[r] = b;
  }
  let guard = null;
  function guardCurve(){ if (guard) return guard; const n = 2049; guard = new Float32Array(n); for (let i = 0; i < n; i++){ const x = (i / (n - 1) * 2 - 1) * 2, v = Math.abs(x); guard[i] = Math.sign(x) * (v < .6 ? v : .6 + .3 * Math.tanh((v - .6) / .3)); } return guard; }      // the last stop: straight to 0.6, then bends, never past 0.9
  const CAP = {fx: 12, mus: 9, air: 3}, MAKEUP = .78;       // voices each group may use; and what undoes the gain a compressor adds by itself (measured by the test)
  // near, mid and far: how much of a sound comes straight and how much by way of the hills
  const ROOM = {near: [1, .1], mid: [1, .34], far: [.42, .9]};
  function rooms(K, dry, wet){ const o = {n: []}; for (const k in ROOM){ const i = K.c.createGain(), d = K.c.createGain(), w = K.c.createGain(); d.gain.value = ROOM[k][0]; w.gain.value = ROOM[k][1]; i.connect(d); d.connect(dry); i.connect(w); w.connect(wet); o[k] = i; o.n.push(i, d, w); } return o; }
  function kit(c, plain){
    const g = v => { const n = c.createGain(); n.gain.value = v; return n; }, K = {c, fx: g(1), fxWet: g(1), mus: g(1), musWet: g(1), air: g(1), airWet: g(1), ret: g(1), master: g(1), off: false, until: 0, mood: null, log: null, V: {fx: new Set(), mus: new Set(), air: new Set()}};
    const cut = c.createBiquadFilter(), sub = c.createBiquadFilter(), conv = c.createConvolver(); cut.type = sub.type = 'highpass'; cut.frequency.value = 240; sub.frequency.value = 55; cut.Q.value = sub.Q.value = .7; conv.buffer = ir(c);
    for (const n of [K.fxWet, K.musWet, K.airWet]) n.connect(cut); cut.connect(conv); conv.connect(K.ret); for (const n of [K.fx, K.mus, K.air, K.ret]) n.connect(K.master); K.master.connect(sub);
    K.fxRooms = rooms(K, K.fx, K.fxWet); K.airRooms = rooms(K, K.air, K.airWet);
    if (plain){ sub.connect(c.destination); return K; }
    const comp = c.createDynamicsCompressor(), P = {threshold: -6, knee: 6, ratio: 12, attack: .003, release: .18}; for (const k in P) comp[k].value = P[k];
    const pre = g(.5 * MAKEUP), clip = c.createWaveShaper(); clip.curve = guardCurve(); sub.connect(comp); comp.connect(pre); pre.connect(clip); clip.connect(c.destination); return K;
  }
  function slide(p, to, t, tau){ const v = p.value; p.cancelScheduledValues(0); p.setValueAtTime(v, t); p.setTargetAtTime(to, t, tau); }      // from wherever it is now, so no jump
  function duck(K, from, until, to){ K.until = Math.max(K.until, until); for (const p of [K.mus.gain, K.musWet.gain]){ p.cancelScheduledValues(from); p.setTargetAtTime(to, from, .12); p.setTargetAtTime(1, K.until, .8); } }      // the music steps back for the big moments

  // ================= voices =================
  function free(v){ if (v.dead) return; v.dead = true; v.home.delete(v); v.s.onended = null; try { v.s.stop(); } catch (_) {} for (const n of v.n) try { n.disconnect(); } catch (_) {} v.n = []; }
  const levelAt = (v, t) => { const P = v.env; if (t <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (t < P[i][0]){ const [a, x] = P[i - 1], [b, y] = P[i]; return x + (y - x) * (t - a) / (b - a); } return P[P.length - 1][1]; };
  const SNIP = .025;
  function end(v, t, tau){                                   // fades out from time t on (now or later) and ends
    t = Math.max(t, v.K.c.currentTime); if (v.dead || t >= v.t1) return; if (t <= v.t0 + .002) return void free(v); const x = levelAt(v, t), g = v.G.gain; tau = tau || SNIP; v.t1 = t; v.env = v.env.filter(p => p[0] < t).concat([[t, x], [t + tau, 0]]);
    try { g.cancelScheduledValues(t); g.setValueAtTime(x, t); g.linearRampToValueAtTime(0, t + tau); v.s.stop(t + tau + .004); } catch (_) {}
  }
  const strength = (v, t) => levelAt(v, t) * (v.loop ? 1.6 : Math.exp(-(t - v.t0) / (v.t2 - v.t0) * 5));      // about how much it would be missed
  // room for one more: wherever too many would sound together, the faintest ends early
  function book(K, home, cap, v){
    home.add(v); const at = [v.t0]; for (const x of home) if (x.t0 > v.t0 && x.t0 < v.t1) at.push(x.t0);
    for (const t of at.sort((a, b) => a - b)){ const on = [...home].filter(x => x.t0 <= t && t < x.t1); while (on.length > cap){ let j = -1, least = 1e9; for (let i = 0; i < on.length; i++){ const s = on[i].t0 === t ? 1e6 : strength(on[i], t); if (s < least){ least = s; j = i; } } if (K.log && on[j].t0 < t - .002) K.log.push({t, steal: on[j].what, by: v.what, group: on[j].home === K.V.fx ? 'fx' : 'mus', left: least, part: least / Math.max(1e-6, ...on[j].env.map(p => p[1]))}); end(on[j], t); if (on[j].t1 > t) on[j].t1 = t; on.splice(j, 1); } }
  }
  // one voice. what: a name in BANK. o = {m pitch | r speed, g level, p pan, hold seconds for the ones that go round, a rise, z fall, bend: [semitones it comes from, seconds],
  //   vib, f: a filter's path [type, q, Hz, to, seconds, to, seconds…], lp: a plain lowpass, off: where in the sound to begin, k: which take}
  function voice(K, group, to, t, what, o){
    const c = K.c, B = BANK[what], base = B.takes ? 0 : [].concat(B.at).reduce((a, b) => Math.abs(b - o.m) < Math.abs(a - o.m) ? b : a), S = sample(c, what, B.takes ? (o.k == null ? Math.floor(dice() * B.takes) : o.k % B.takes) : base);
    const s = c.createBufferSource(), G = c.createGain(), g = o.g == null ? .5 : o.g, rate = B.takes ? o.r || 1 : hz(o.m) / (S.f0 || hz(base)), v = {K, s, G, n: [s, G], home: K.V[group], t0: t, loop: !!S.loop, dead: false, what};
    s.buffer = S.buf; const R = s.playbackRate; R.value = rate; let len;
    if (o.bend){ R.value = rate * Math.pow(2, o.bend[0] / 12); R.setValueAtTime(R.value, t); R.exponentialRampToValueAtTime(rate, t + o.bend[1]); }
    if (S.loop){ s.loop = true; s.loopStart = S.loop[0]; s.loopEnd = S.loop[1]; const a = o.a || .05, z = o.z || .2, h = Math.max(.01, (o.hold || 1) - a); len = a + h + z; v.env = [[t, 0], [t + a, g], [t + a + h * .6, g * (o.ebb || .8)], [t + a + h, g * (o.ebb || .8) * .9], [t + len, 0]];
      if (o.vib && h > .45){ let x = t + a + .22, n = 0; const D = o.vib[1] / 1200; R.setValueAtTime(rate, x); while (x < t + a + h){ x += .5 / o.vib[0]; n++; R.linearRampToValueAtTime(rate * Math.pow(2, D * Math.min(1, n / 5) * (n % 2 ? 1 : -1)), x); } } }
    else { len = (S.len - (o.off || 0)) / rate; v.env = [[t, g]]; if (o.a){ v.env = [[t, 0], [t + o.a, g]]; } if (o.hold && o.hold < len){ v.env.push([t + o.hold, g], [t + o.hold + (o.z || .12), 0]); len = o.hold + (o.z || .12); } }
    G.gain.value = v.env[0][1]; for (const [x, y] of v.env) x <= t ? G.gain.setValueAtTime(y, t) : G.gain.linearRampToValueAtTime(y, x); let head = G;
    if (o.lp || o.f){ const f = c.createBiquadFilter(), F = o.f || ['lowpass', .5, o.lp]; f.type = F[0]; f.Q.value = F[1]; f.frequency.value = F[2]; if (F.length > 3){ let x = t; f.frequency.setValueAtTime(F[2], t); for (let i = 3; i < F.length; i += 2){ x += F[i + 1]; f.frequency.exponentialRampToValueAtTime(F[i], x); } } f.connect(G); v.n.push(f); head = f; }
    s.connect(head); let last = G; if (o.p && c.createStereoPanner){ last = c.createStereoPanner(); last.pan.value = Math.max(-1, Math.min(1, o.p)); if (o.p2 != null){ last.pan.setValueAtTime(last.pan.value, t); last.pan.linearRampToValueAtTime(o.p2, t + len * .8); } G.connect(last); v.n.push(last); } last.connect(to);
    v.t1 = v.t2 = t + len; s.onended = () => free(v); s.start(t, o.off || (S.loop && what !== 'flute' ? dice() * S.loop[1] : 0)); s.stop(v.t1 + .01); book(K, v.home, CAP[group], v);
    if (K.log) K.log.push({t, group, what, m: B.takes ? null : o.m, g, mood: K.mood}); return v;
  }

  // ================= the effects =================
  // A recipe calls X(what, seconds from now, {…, d: a step of the scale instead of a pitch}). [level, how much room]
  let X = null;                                              // set while a recipe runs
  const LV = {
    tap: 0.754, no: 0.923, page: 0.524, lift: 0.728, turn: 0.981, snap: 1.0, 'place/1': 0.834, 'place/2': 0.854, 'place/3': 0.759, grow: 1.04, join: 1.63, back: 1.92, 'tower/1': 1.53, 'tower/2': 1.43,
    take: 1.4, gate: 1.72, draw: 0.605, your: 1.24, pass: 1.1, next: 1.26, 'over/1': 1.63, 'over/0': 1.53, hello: 1.01, bell: 1.14,
  };
  const BIG = {'tower/2': [1.6, .6], join: [1.1, .6], next: [2, .5], 'over/1': [4, .22], 'over/0': [3.6, .22], take: [1.1, .7], gate: [1.2, .7]};      // the music steps back: for how long, to how much
  const FX = {
    tap(){ X('wood', 0, {r: rnd(1.02, 1.12), g: .8, lp: 3600}); },
    // a dull double knock, like a lid that won't fit
    no(){ X('knock', 0, {r: rnd(1.18, 1.26), g: .5, lp: 1300}); X('knock', .115, {r: rnd(1, 1.06), g: .6, lp: 1100}); X('lute', .115, {d: -5, g: .22, hold: .1, z: .1, lp: 900}); },
    page(){ X('paper', 0, {r: rnd(.92, 1.08), g: .8}); X('wood', .16, {r: rnd(.8, .86), g: .12}); },
    // roots let go of the ground, leaves shake
    lift(){ X('leaf', 0, {r: rnd(1.02, 1.16), g: .6, a: .03}); X('stem', 0, {r: rnd(.85, .95), g: .3, hold: .12}); X('wood', .02, {r: rnd(.86, .94), g: .34}); X('string', .07, {d: pick([3, 5]), g: .16, lp: 1800, room: 'mid'}); },
    turn(){ const s = pick([-1, 1]); X('leaf', 0, {r: rnd(1.02, 1.18), g: .5, a: .02, lp: 4200, hold: .2, z: .12, p: -.25 * s, p2: .25 * s}); X('wood', .05, {r: rnd(1.1, 1.2), g: .4}); },
    snap(){ X('wood', 0, {r: rnd(.9, .98), g: .76, lp: 3600}); X('wood', .034, {r: rnd(1.2, 1.3), g: .24}); X('leaf', .015, {r: rnd(.98, 1.1), g: .34, hold: .16, z: .12, lp: 4600}); },
    place(o){ const plant = o.plant, up = {1: [3, -2], 2: [4, -1], 3: [5, 0]}[plant];
      X('knock', 0, {r: rnd(.72, .8), g: .62, lp: 1500}); X('drum', 0, {r: rnd(1.02, 1.1), g: .34});
      if (plant === 1){ X('leaf', .03, {r: rnd(.86, .96), g: .8}); X('leaf', .16, {r: rnd(1, 1.1), g: .4, p: .3}); }
      else if (plant === 2){ X('straw', .02, {r: rnd(.94, 1.04), g: .85}); X('straw', .19, {r: rnd(1.1, 1.2), g: .3, p: -.3}); }
      else { X('stem', .01, {r: rnd(.92, 1.02), g: .85}); X('stem', .2, {r: rnd(1.15, 1.3), g: .3, p: .3}); }
      X('lute', .06, {d: up[1], g: .3, room: 'mid'}); X('string', .12, {d: up[0], g: .26, room: 'mid', lp: 2600}); },
    // two quick notes up; the bigger the garden the higher they begin (up to twelve spaces)
    grow(o){ const s = Math.max(0, Math.min(10, o.n - 2)), d = Math.round(s * .7); X('lute', 0, {d: d - 2, g: .42, room: 'mid'}); X('string', .085, {d, g: .44, room: 'mid', bend: [-.5, .05], hold: .5, z: .4}); X('string', .17, {d: d + (s > 5 ? 3 : 2), g: .42, room: 'mid', hold: .6, z: .4}); X('leaf', .02, {r: rnd(1.05, 1.2), g: .24}); if (o.n >= 5) X('stone', .17, {d: d + 7, g: .1, room: 'far'}); },
    // two gardens run together: a hand goes across all the strings
    join(){ const n = 9, from = pick([-3, -2]); let t = 0; for (let i = 0; i < n; i++){ X('string', t, {d: from + i, g: .2 + i * .022, p: -.45 + .9 * i / (n - 1), room: 'mid', hold: i < n - 2 ? .4 : .8, z: .3}); t += .062 - i * .0025; } X('leaf', .04, {r: .82, g: .34, p: -.4, p2: .4, a: .12}); X('drum', .5, {r: 1.1, g: .22}); X('bass', .5, {d: -5, g: .2}); X('bell', .53, {d: 8, g: .15, room: 'far'}); },
    // a tower folds up floor by floor, light as paper, and drifts off as lanterns
    back(){ const L = pick([[7, 5, 4, 1], [6, 5, 3, 1], [7, 6, 3, 1]]); for (let i = 0; i < 3; i++) X('wood', i * .085, {r: .95 - i * .11, g: .42 - i * .1, p: .1 - i * .1, lp: 2200}); L.forEach((d, i) => X(i < 3 ? 'stone' : 'string', .04 + i * .125, {d: i < 3 ? d : d - 5, g: i < 3 ? .34 - i * .03 : .3, room: 'mid', p: (i - 1.5) * .14, hold: i < 3 ? .5 : .7, z: .4})); X('air', .1, {a: .3, hold: .45, z: .4, g: .26, f: ['bandpass', .8, 520, 1200, .8], p: .2, room: 'mid'}); X('flute', .42, {d: 1, g: .1, a: .1, hold: .22, z: .26, bend: [1.2, .2], room: 'far'}); },
    tower(o){ const tall = o.n === 2, n = tall ? 5 : 3, gap = tall ? .125 : .13; let t = 0;
      for (let i = 0; i < n; i++){ X('knock', t, {r: (tall ? .88 : 1.02) * (1 + i * (tall ? .07 : .11)) * rnd(.985, 1.015), g: .5 + i * .04, p: (i % 2 ? .12 : -.12)}); if (tall && i % 2 === 0) X('drum', t, {r: 1 + i * .05, g: .24}); t += gap * (1 - i * .035); }
      if (tall){ X('grand', t + .04, {d: 0, g: .56, room: 'mid'}); X('bell', t + .05, {d: 10, g: .18, room: 'mid', p: .3}); X('bell', t + .2, {d: 13, g: .09, room: 'far', p: -.3}); X('string', t + .04, {d: -5, g: .3}); X('string', t + .1, {d: 0, g: .3, p: -.2}); X('string', t + .16, {d: 3, g: .28, p: .2}); }
      else { X('bell', t + .03, {d: pick([8, 8, 10]), g: .4, room: 'mid', hold: 1, z: .7}); X('string', t + .03, {d: 0, g: .34, room: 'mid', hold: .9, z: .5}); X('string', t + .03, {d: 3, g: .2, room: 'mid', hold: .9, z: .5}); X('bell', t + .16, {d: 13, g: .12, room: 'far', p: .3}); } },
    // a village changes hands: a small gong and people talking
    take(){ X('gong', 0, {d: pick([-2, -2, 0]), g: .62, room: 'mid'}); X('drum', 0, {r: .95, g: .3}); X('crowd', .06, {r: rnd(.95, 1.06), g: .5, a: .15, p: -.15, room: 'mid'}); X('crowd', .3, {r: rnd(1.1, 1.2), g: .2, a: .2, p: .3, room: 'mid', hold: .6, z: .3}); X('string', .2, {d: 0, g: .26, room: 'mid'}); X('string', .32, {d: 3, g: .28, room: 'mid'}); },
    // wind comes through the gate and sets the chimes going
    gate(){ const s = pick([-1, 1]); X('air', 0, {a: .34, hold: .62, z: .7, g: .8, f: ['bandpass', 1.1, 380, 1500, .5, 520, .8], p: -.5 * s, p2: .5 * s, room: 'mid'}); X('air', .1, {a: .3, hold: .5, z: .5, g: .22, f: ['bandpass', 1.6, 1300, 2700, .5, 1500, .6], p: .3 * s, room: 'mid'}); let t = .22, d = pick([3, 4, 5]); for (let i = 0; i < 6; i++){ X(i % 3 === 1 ? 'bell' : 'stone', t, {d: d + (i % 3 === 1 ? 5 : 2), g: .34 - i * .035, p: rnd(-.5, .5), room: 'mid'}); t += rnd(.07, .13); d += pick([-2, -1, 1, 2]); if (d < 2) d += 3; if (d > 9) d -= 3; } },
    draw(){ X('slide', 0, {r: rnd(.92, 1.05), g: .75}); X('wood', .15, {r: rnd(.8, .88), g: .6}); X('wood', .205, {r: rnd(1, 1.1), g: .16}); },
    // your turn: two warm notes and the light behind them
    your(){ X('lute', 0, {d: 3, g: .5, room: 'mid'}); X('string', 0, {d: -2, g: .22, room: 'mid'}); X('string', .19, {d: 5, g: .46, room: 'mid', bend: [-.6, .06]}); X('lute', .19, {d: 0, g: .4, room: 'mid'}); X('bell', .2, {d: 10, g: .11, room: 'far'}); },
    pass(){ X('air', 0, {a: .12, hold: .16, z: .3, g: .4, f: ['bandpass', .8, 800, 420, .5]}); X('lute', .05, {d: 0, g: .34, room: 'mid'}); X('lute', .2, {d: -2, g: .3, room: 'mid'}); },
    // mist over the valley: everything goes soft, one far bell, and air again
    next(){ X('air', 0, {a: .7, hold: .9, z: 1.5, g: .9, f: ['bandpass', .6, 260, 760, .9, 330, 1.4], p: -.4, p2: .4, room: 'mid'}); for (const [d, t] of [[-5, 0], [-2, .1], [1, .25]]) X('pad', t, {d, g: .3, a: .6, hold: 1.1, z: 1.3, room: 'mid'}); X('grand', .5, {d: -2, g: .26, room: 'far'}); [3, 5, 6].forEach((d, i) => X('stone', .72 + i * .17, {d, g: .15, room: 'far', p: (i - 1) * .5})); },
    // over/1: lanterns go up from every tower. over/0: well played, the evening is still beautiful
    over(o){
      if (o.n){ for (let i = 0; i < 8; i++) X('string', i * .055, {d: -5 + i, g: .24, p: -.4 + i * .11, room: 'mid', hold: .4, z: .3}); X('drum', .44, {r: 1.05, g: .18}); X('grand', .46, {d: 0, g: .26, room: 'mid'}); [[.46, 5], [.82, 6], [1.18, 8], [1.6, 6], [1.84, 8], [2.1, 10]].forEach(([t, d], i) => { X('string', t, {d, g: .42, room: 'mid', p: i % 2 ? .15 : -.15}); if (i % 2 === 0 || i > 3) X('lute', t, {d: d - 5, g: .28, room: 'mid'}); });
        X('bass', 1.18, {d: -7, g: .2}); X('bass', 2.1, {d: -5, g: .17}); X('drum', 2.1, {r: 1.05, g: .18}); X('pad', .5, {d: 0, g: .26, a: .4, hold: 2.4, z: 1.2, room: 'mid'}); X('pad', .6, {d: 3, g: .24, a: .5, hold: 2.3, z: 1.2, room: 'mid'}); X('bell', 2.12, {d: 8, g: .3, room: 'mid'}); [10, 13, 11, 15].forEach((d, i) => X('bell', 2.36 + i * .17, {d, g: .17 - i * .02, room: 'far', p: (i % 2 ? .5 : -.5)})); }
      else { X('pad', 0, {d: -2, g: .28, a: .4, hold: 2.4, z: 1.2, room: 'mid'}); X('pad', .1, {d: 0, g: .24, a: .5, hold: 2.3, z: 1.2, room: 'mid'}); [[0, 3], [.42, 2], [.84, 0], [1.4, 1], [1.72, 2], [2.1, 3]].forEach(([t, d], i) => X(i < 3 ? 'lute' : 'string', t, {d, g: .42, room: 'mid', p: i % 2 ? .12 : -.12})); X('bass', 0, {d: -7, g: .32}); X('bass', 1.05, {d: -8, g: .3}); X('bass', 2.1, {d: -5, g: .34}); X('flute', 2.14, {d: 5, g: .16, a: .12, hold: .8, z: .6, room: 'far', vib: [4.6, 14], bend: [-1, .1]}); X('bell', 2.5, {d: 10, g: .14, room: 'far'}); } },
    // somebody arrives: two taps on a clapper and a small tune at the door
    hello(){ X('clap', 0, {r: rnd(.86, .92), g: .4, lp: 3200}); X('clap', .12, {r: rnd(.94, 1), g: .3, lp: 3200}); [[.2, 3], [.31, 5], [.42, 6]].forEach(([t, d]) => X('string', t, {d, g: .42, room: 'mid'})); X('lute', .42, {d: 0, g: .4, room: 'mid'}); X('bell', .43, {d: 11, g: .1, room: 'far'}); },
    // a finger on a tower: the little bells under its eaves. A different handful each time
    bell(o){ const d = o.n === 2 ? pick([5, 6, 8]) : pick([8, 9, 10, 11]), z = {hold: .9, z: .7}; X('bell', 0, {d, g: .5, room: 'mid', ...z}); X('bell', rnd(.06, .1), {d: d + pick([2, 3]), g: .24, room: 'mid', p: .25, ...z}); X('bell', rnd(.17, .24), {d: d + pick([-1, 4, 5]), g: .13, room: 'mid', p: -.25, ...z}); if (o.n === 2) X('grand', 0, {d: 0, g: .2, room: 'mid', ...z}); },
  };
  const names = Object.keys(FX);
  function which(name, o){ return name === 'place' ? 'place/' + o.plant : name === 'tower' || name === 'over' ? name + '/' + o.n : name; }
  function tidy(name, o){                                    // whatever came in, a sensible number goes on
    o = o && typeof o === 'object' ? o : {}; let n = num(o.n, 1, 0, 168); if (name === 'tower' || name === 'bell') n = n >= 1.5 ? 2 : 1; if (name === 'over') n = n > 0 ? 1 : 0; if (name === 'grow') n = Math.max(2, num(o.n, 3, 0, 168));
    return {v: num(o.v, 1, 0, 1), pan: num(o.pan, 0, -1, 1), n, plant: Math.round(num(o.plant, 1, 1, 3))};
  }
  // how long things may ring in an effect [full, then dying away], so that a quick run of effects doesn't run out of voices. An ending may ring longer
  const RING = {string: [.75, .4], lute: [.55, .4], bass: [.7, .4], bell: [.7, .6], stone: [.45, .45], gong: [1, .7], grand: [1.3, .9]};
  function effect(K, name, t, o){
    const w = which(name, o), long = name === 'over' ? 1.5 : 1, lv = LV[w] * o.v, mood = K.mood || 'home'; if (!(lv > 0)) return;
    X = (what, at, q) => { const p = Math.max(-1, Math.min(1, o.pan + (q.p || 0) * (1 - Math.abs(o.pan) * .7))), z = Object.assign({}, q, {g: (q.g == null ? .5 : q.g) * lv * rnd(.94, 1.06), p}), ring = RING[what]; if (ring && q.hold == null){ z.hold = ring[0] * long; z.z = ring[1] * long; } if (q.p2 != null) z.p2 = Math.max(-1, Math.min(1, o.pan + q.p2 * (1 - Math.abs(o.pan) * .7))); if (q.d != null) z.m = step(mood, q.d); return voice(K, 'fx', K.fxRooms[q.room || 'near'], t + at + (at ? rnd(0, .006) : 0), what, z); };
    try { FX[name](o); } finally { X = null; } if (own(BIG, w)) duck(K, t, t + BIG[w][0], 1 - (1 - BIG[w][1]) * o.v);
  }

  // ================= the music =================
  // Written: for each part of the day six little tunes of two bars (A to E, and Z that comes home), chords, ways to accompany and orders to
  // play them in. They are all cousins: the first notes of A (ground, one up, then a leap to the fifth) are the valley's own call, and each
  // part of the day has it in its own notes, its own metre and on its own instrument. Grown live: which order, who plays, what is left out,
  // turned or answered. [when in eighths, step of the scale, how long]
  const MOOD = {
    home: {n: 6, st: .35, pace: 1, level: 1, tunes: {
      A: [[0, 0, 2], [2, 1, 1], [3, 3, 4], [7, 4, 1], [8, 3, 2], [10, 2, 2]], B: [[0, 1, 2], [2, 2, 1], [3, 1, 3], [6, 0, 5]], C: [[0, 5, 3], [3, 4, 2], [5, 3, 1], [6, 4, 5]],
      D: [[0, 3, 2], [2, 2, 1], [3, 1, 2], [5, 2, 1], [6, 1, 5]], E: [[0, 5, 2], [2, 6, 1], [3, 8, 3], [6, 7, 1], [7, 6, 1], [8, 5, 4]], Z: [[0, 2, 2], [2, 1, 1], [3, -1, 2], [5, 1, 1], [6, 0, 6]]},
      forms: ['ABAZ', 'ABCZ', 'EDAZ', 'CB-Z', 'A-DZ', 'EBCZ'], chords: {a: [-5, -5, -2, 0, 1], b: [-8, -3, -1, 0, 2], c: [-9, -4, -1, 1, 2], d: [-7, -2, 0, 1, 3]}, prog: ['aabbccda', 'aaccbbda', 'bbaaddca', 'aaddccba', 'ccbbaada'],
      comp: [[[0, 0, 1], [2, 1, .7], [4, 2, .8]], [[0, 0, 1], [3, 2, .8], [5, 3, .6]], [[0, 0, .9], [1, 1, .5], [2, 2, .7], [3, 3, .8], [5, 2, .5]]], beat: [[[0, 'drum', .5]], []], lead: ['string', 'string', 'flute'], back: 'flute',
      mix: {string: .34, flute: .2, lute: .2, bass: .15, pad: .07, drum: .13, stone: .11, bell: .1}, spark: ['bell', .3, 5, 9], dark: 2600, tex: {full: 3, thin: 2, duet: 2, still: 1}},
    dawn: {n: 10, st: .345, pace: 1, level: 1, tunes: {
      A: [[0, 0, 3], [3, 1, 1], [4, 3, 6], [12, 4, 1], [13, 3, 2], [15, 2, 4]], B: [[0, 3, 4], [4, 4, 1], [5, 5, 5], [11, 4, 2], [13, 3, 5]], C: [[2, 5, 3], [5, 6, 1], [6, 5, 2], [8, 3, 6], [15, 2, 1], [16, 3, 4]],
      D: [[0, 2, 2], [2, 1, 1], [3, 0, 6], [11, 1, 2], [13, 2, 1], [14, 1, 5]], E: [[0, 8, 4], [4, 7, 1], [5, 6, 2], [7, 5, 6], [15, 3, 4]], Z: [[0, 1, 3], [3, 2, 1], [4, 0, 9]]},
      forms: ['A-BZ', 'AD-Z', 'C-BZ', 'E-AZ', 'BD-Z', '-ACZ'], chords: {a: [-5, -5, -2, 0, 2], b: [-6, -3, -1, 0, 2], c: [-9, -4, -1, 1, 2], d: [-7, -2, 1, 3, 4]}, prog: ['aabbccaa', 'aaddbbaa', 'bbaaccda', 'ccaabbdd', 'aaccddba'],
      comp: [[[0, 1, .9], [.6, 2, .7], [1.2, 3, .8]], [[0, 0, .9], [5, 2, .6]], [[0, 0, .8], [2, 1, .6], [4, 2, .6], [7, 3, .6]]], beat: [[]], lead: ['flute', 'flute', 'string'], back: 'stone',
      mix: {string: .31, flute: .25, lute: .2, bass: .13, pad: .08, drum: .1, stone: .17, bell: .09}, spark: ['stone', .75, 5, 10], dark: 2300, tex: {full: 2, thin: 3, duet: 2, still: 2}},
    day: {n: 8, st: .285, pace: 1, level: 1, tunes: {
      A: [[0, 0, 1], [1, 1, 2], [3, 3, 3], [6, 4, 1], [7, 3, 1], [8, 2, 3], [11, 1, 2], [13, 2, 3]], B: [[0, 3, 2], [2, 4, 1], [3, 5, 3], [6, 4, 2], [8, 3, 1], [9, 2, 2], [11, 1, 5]], C: [[0, 5, 1], [1, 6, 2], [3, 5, 1], [4, 4, 2], [6, 3, 2], [8, 4, 3], [11, 3, 5]],
      D: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 2, 3], [6, 1, 2], [8, 0, 3], [11, -1, 2], [13, 0, 3]], E: [[0, 6, 3], [3, 8, 3], [6, 7, 2], [8, 6, 1], [9, 5, 2], [11, 6, 5]], Z: [[0, 2, 2], [2, 3, 1], [3, 1, 3], [6, -1, 2], [8, 0, 7]]},
      forms: ['ABAZ', 'CDAZ', 'ABEZ', 'EC-Z', 'D-BZ', 'BCDZ'], chords: {a: [-8, -3, -1, 0, 2], b: [-5, -5, -2, 0, 1], c: [-9, -4, -1, 1, 2], d: [-7, -2, 0, 1, 3]}, prog: ['aaccbbda', 'abcdaaba', 'aabbccdb', 'ccaabbda', 'bbccaadb', 'ddaaccba'],
      comp: [[[0, 0, 1], [3, 1, .7], [6, 2, .8]], [[0, 0, 1], [2, 1, .5], [3, 2, .8], [6, 3, .7], [7, 2, .45]], [[0, 0, 1], [1, 2, .45], [3, 3, .8], [4, 2, .45], [6, 1, .7]], [[0, 0, .9], [3, 2, .8], [5, 1, .5], [6, 3, .6]]],
      beat: [[[0, 'drum', 1], [3, 'rim', .5], [6, 'drum', .6]], [[0, 'drum', 1], [3, 'rim', .45], [5, 'rim', .25], [6, 'rim', .5]], [[0, 'drum', .9], [3, 'clap', .35], [6, 'rim', .5], [7, 'rim', .3]]], lead: ['string', 'string', 'flute', 'lute'], back: 'flute',
      mix: {string: .34, flute: .19, lute: .22, bass: .16, pad: .05, drum: .16, rim: .09, clap: .07, stone: .11, bell: .08}, spark: ['stone', .25, 5, 9], dark: 3200, tex: {full: 4, thin: 1, duet: 2, still: 2}},
    dusk: {n: 6, st: .375, pace: 1, level: 1, tunes: {
      A: [[0, 0, 2], [2, 1, 1], [3, 3, 3], [6, 4, 1], [7, 3, 1], [8, 2, 4]], B: [[0, 4, 2], [2, 3, 1], [3, 2, 3], [6, 1, 2], [8, 0, 4]], C: [[0, 5, 2], [2, 4, 1], [3, 3, 3], [6, 1, 1], [7, 2, 1], [8, 3, 4]],
      D: [[0, 3, 1], [1, 4, 2], [3, 6, 3], [6, 5, 2], [8, 4, 1], [9, 3, 3]], E: [[0, 1, 3], [3, 2, 1], [4, 1, 2], [6, -1, 3], [9, 0, 3]], Z: [[0, 2, 1], [1, 1, 2], [3, -1, 3], [6, 0, 6]]},
      forms: ['ABCZ', 'CEAZ', 'DB-Z', 'A-CZ', 'EDBZ', 'C-DZ'], chords: {a: [-7, -2, -1, 1, 3], b: [-5, -5, -2, 0, 2], c: [-6, -4, -3, -1, 1], d: [-8, -3, 0, 1, 2]}, prog: ['bbccddab', 'aabbccdb', 'bbaaccab', 'ccddaabb', 'aaccddab'],
      comp: [[[0, 0, 1], [2, 2, .7], [4, 1, .7]], [[0, 0, 1], [1, 1, .5], [2, 2, .7], [4, 3, .7]], [[0, 0, .9], [3, 3, .7], [4, 2, .5]]], beat: [[[0, 'drum', .9]], [[0, 'drum', .9], [4, 'rim', .4]], []], lead: ['lute', 'string', 'flute'], back: 'string', drop: -5,
      mix: {string: .32, flute: .21, lute: .3, bass: .15, pad: .065, drum: .16, rim: .07, stone: .1, bell: .09}, spark: ['bell', .35, 3, 8], dark: 1900, tex: {full: 3, thin: 2, duet: 2, still: 2}},
    night: {n: 8, st: .41, pace: 1, level: 1, tunes: {
      A: [[0, 0, 3], [3, 1, 1], [4, 3, 6], [11, 4, 2], [13, 3, 3]], B: [[0, 5, 4], [4, 4, 2], [6, 3, 6]], C: [[2, 3, 2], [4, 2, 2], [6, 1, 6], [13, 0, 3]], D: [[0, 6, 3], [3, 5, 3], [8, 3, 4], [12, 2, 4]], E: [[0, -2, 4], [4, 0, 4], [8, 1, 7]], Z: [[0, 2, 3], [3, 1, 1], [4, 0, 10]]},
      forms: ['A-BZ', 'C-AZ', 'DE-Z', 'B-CZ', '-DAZ', 'E-CZ', 'BA-Z', '-EDZ'], chords: {a: [-5, -5, -2, 0, 1], b: [-9, -4, -2, -1, 1], c: [-8, -3, -1, 0, 2], d: [-6, -3, -1, 0, 2]}, prog: ['aabbccda', 'aaccbbaa', 'bbaaddca', 'ddbbccaa', 'ccaaddba'],
      comp: [[[0, 0, .9], [4, 2, .6]], [[0, 0, .8], [2, 1, .5], [4, 2, .6], [6, 3, .5]], [[0, 1, .7], [.5, 2, .6], [1, 3, .6]]], beat: [[]], lead: ['stone', 'string', 'stone', 'flute'], back: 'bell',
      mix: {string: .3, flute: .17, lute: .21, bass: .13, pad: .07, drum: .1, stone: .4, bell: .11}, spark: ['bell', .4, 3, 8], dark: 1500, tex: {full: 2, thin: 3, duet: 2, still: 2}},
  };
  const SIDE = {string: -.14, flute: .22, lute: .3, bass: 0, pad: 0, drum: -.05, rim: .12, clap: -.25, stone: -.4, bell: .45};
  const vary = (T, R, h, much) => {                          // a tune comes back a little different each time
    let L = T.map(x => [...x]); if (h() < .3 * much && L.length > 4) L.splice(1 + Math.floor(h() * (L.length - 2)), 1);
    if (h() < .35 * much){ const i = L.findIndex(x => x[2] >= 3); if (i >= 0){ const [t, d, n] = L[i]; h() < .5 ? L.splice(i, 1, [t, d, n - 2], [t + n - 2, d + 1, 1], [t + n - 1, d, 1]) : L.splice(i, 1, [t, d + 1, .5, 1], [t + .5, d, n - .5]); } }
    if (h() < .3 * much){ const z = L[L.length - 1]; z[1] += h() < .5 ? 1 : -1; } return L;
  };
  // two bars, as a list of [time, instrument, {…}]. M: where the piece has got to
  function compose(q, M, h, t0){
    const R = (a, z) => a + h() * (z - a), one = L => L[Math.floor(h() * L.length)], other = (L, key) => { const was = M[key + 's'] = M[key + 's'] || [], left = L.filter(x => !was.includes(x)), x = one(left.length ? left : L); was.push(x); if (was.length > (L.length > 3 ? 2 : 1)) was.shift(); return x; }, u = M.u % 4, ev = [];
    if (u === 0){                                            // a new page of eight bars: an order, a player, a way to accompany
      const bag = []; for (const k in q.tex) for (let i = 0; i < q.tex[k]; i++) bag.push(k); M.tex = M.u ? one(bag.filter(x => x !== M.tex)) : 'thin'; M.form = M.u ? other(q.forms, 'form') : (M.forms = [q.forms[0]], q.forms[0]); M.prog = other(q.prog, 'prog'); M.lead = M.u ? one(q.lead) : q.lead[0]; M.pace = R(.97, 1.04); M.comp = [one(q.comp), one(q.comp)]; M.beat = one(q.beat); M.held = one([[2, 4], [2, 3], [1, 3], [3, 4]]); if (M.tex === 'still') M.form = '--' + one(['-', 'B', 'D']) + 'Z';
    }
    const st = q.st * M.pace, len = st * q.n * 2, G = q.mix, T = M.tex, letter = M.form[u], put = (e, what, o) => ev.push([t0 + e * st + R(0, .014), what, o]), drop = q.drop || 0, arc = [.92, 1, 1.05, .9][u];
    const ch = [0, 1].map(b => q.chords[M.prog[u * 2 + b]]);
    // what is held underneath
    [0, 1].forEach(b => { const c = ch[b], same = b && ch[1] === ch[0]; if (same) return; const span = (ch[1] === ch[0] ? 2 : 1) * q.n; M.held.map(i => c[i]).forEach((d, k) => put(b * q.n + k * .7, 'pad', {d, g: G.pad * (k ? .8 : 1), a: Math.min(1.6, span * st * .4), hold: span * st * .92, z: 1.5, p: k ? .35 : -.35, room: 'mid', lp: q.dark * .7})); });
    [0, 1].forEach(b => { if (T !== 'thin' || !b || h() < .4) put(b * q.n, 'bass', {d: ch[b][0], g: G.bass * R(.85, 1) * (b ? .85 : 1), lp: q.dark * .8, room: 'near'}); });
    if (T !== 'thin' || (u === 3 && h() < .6)) [0, 1].forEach(b => M.comp[b].forEach(([e, i, lv], k) => { if (k && h() < (T === 'still' ? .12 : .24)) return; put(b * q.n + e, 'lute', {d: ch[b][1 + i], g: G.lute * lv * R(.8, 1) * (letter === '-' ? 1.1 : .85), p: SIDE.lute + (i - 1.5) * .06, lp: q.dark, room: 'mid', hold: 1.1, z: .3}); }));
    if (M.beat.length && (T === 'full' || T === 'duet') && M.u > 1) [0, 1].forEach(b => M.beat.forEach(([e, w, lv]) => { if (e && h() < .2) return; put(b * q.n + e, w, {r: R(.97, 1.03), g: G[w] * lv * R(.75, 1), p: SIDE[w], room: 'mid'}); }));
    // the tune
    const say = (what, L, g, lift, late, room) => L.forEach(([e, d, n, grace], k) => { const x = d + lift, lv = g * arc * R(.86, 1) * (k ? .92 : 1) * (grace ? .55 : 1), sec = n * st;
      if (what === 'flute') put(e + late, 'flute', {d: x, g: lv, a: k ? .05 : .09, hold: Math.max(.14, sec * .96), z: .16 + Math.min(.35, sec * .2), vib: [R(4.4, 5.1), R(9, 15)], bend: h() < .4 || !k ? [-R(.4, 1.1), .09] : null, p: SIDE.flute, lp: q.dark * 1.3, room});
      else put(e + late, what, {d: x, g: lv, p: SIDE[what], lp: what === 'stone' || what === 'bell' ? null : q.dark * R(.9, 1.15), room, bend: what === 'string' && !grace && n > 2 && h() < .28 ? [-R(1, 2), R(.07, .12)] : null}); });
    if (letter !== '-'){ const tune = vary(q.tunes[letter], R, h, M.u < 2 ? 0 : 1), lift = drop + (M.lead === 'stone' ? 5 : M.lead === 'lute' && !drop ? -5 : 0) + (M.lead === 'flute' && drop ? 5 : 0); say(M.lead, tune, G[M.lead], lift, 0, M.lead === 'stone' ? 'far' : 'mid');
      // the last few notes come back from across the water, or a second player goes along in long notes
      if (T === 'duet' && letter !== 'Z'){ const b = q.back === M.lead ? 'stone' : q.back; if (h() < .55) say(b, tune.slice(-3).map(([e, d, n]) => [e - tune[tune.length - 3][0], d, n]), G[b] * .55, b === 'flute' ? 0 : b === 'string' ? drop : 5, q.n * 2 - Math.max(3, Math.ceil(tune[tune.length - 1][0] - tune[tune.length - 3][0]) + 1), 'far'); else [0, 1].forEach(k => say(b, [[k * q.n, ch[k][3] + (b === 'flute' ? 0 : 5), q.n * .8]], G[b] * .5, 0, 0, 'far')); } }
    // now and then a chime by itself, high and far
    { const [w, p, lo, hi] = q.spark; if (h() < p * (letter === '-' ? 1.3 : .7)){ const n = 1 + Math.floor(h() * 3), at = R(.3, .7) * q.n * 2; let d = Math.round(R(lo, hi)); for (let i = 0; i < n; i++){ put(at + i * R(1.2, 1.9), w, {d, g: G[w] * (.6 - i * .13), p: R(-.6, .6), room: 'far'}); d += one([-2, -1, 1, 2]); } } }
    M.u++; ev.sort((a, b) => a[0] - b[0]); return {ev, end: t0 + len, bar: t0 + len / 2};
  }
  function scene(K, mood, t0, rise, seed){
    const c = K.c, q = MOOD[mood], gain = () => { const n = c.createGain(); n.gain.value = 0; return n; }, out = gain(), wet = gain(), S = {mood, t0, mine: new Set(), stop: Infinity}, h = seeded(seed), M = {u: 0}; let R = null, todo = [], next = t0, bars = []; out.connect(K.mus); wet.connect(K.musWet); R = rooms(K, out, wet);
    for (const g of [out.gain, wet.gain]){ g.setValueAtTime(0, t0); g.setTargetAtTime(MUSIC[mood], t0, rise); }
    S.fill = (now, until) => {
      while (next < until && next < S.stop - .01){ if (next < now - .05) next = now + .05; const p = compose(q, M, h, next); todo.push(...p.ev); bars = bars.filter(x => x > now); bars.push(p.bar, p.end); S.unit = p.end; next = p.end; }
      while (todo.length && todo[0][0] < until){ const [t, what, o] = todo.shift(); if (t >= S.stop - .01) continue; if (t < now - .03) continue; const z = Object.assign({}, o); if (o.d != null) z.m = step(mood, o.d); const m = K.mood; K.mood = mood; const v = voice(K, 'mus', R[o.room || 'mid'], Math.max(now, t), what, z); K.mood = m; S.mine.add(v); if (S.mine.size > 40) for (const x of S.mine) if (x.dead) S.mine.delete(x); }
    };
    S.border = (from, most) => { const L = bars.filter(x => x >= from); if (!L.length) return Math.max(from, next); const u = S.unit >= from ? S.unit : L[L.length - 1]; return u - from <= most ? u : L[0]; };      // the end of these two bars if that is soon, else the bar line
    S.leave = (t, tau) => { S.stop = Math.min(S.stop, t); for (const g of [out.gain, wet.gain]){ g.cancelScheduledValues(t); g.setTargetAtTime(0, t, tau); } S.gone = t + tau * 6; };
    S.cut = tau => { S.stop = -1; todo = []; for (const g of [out.gain, wet.gain]) slide(g, 0, c.currentTime, tau); S.gone = c.currentTime + tau * 8; };
    S.clear = () => { todo = []; S.stop = -1; for (const v of S.mine) free(v); S.mine.clear(); for (const n of [out, wet, ...R.n]) try { n.disconnect(); } catch (_) {} };
    return S;
  }
  const MUSIC = {home: .78, dawn: .97, day: .82, dusk: .79, night: 1.43};      // each part of the day's level, set from the measurements

  // ================= the air =================
  // Two beds that never stop (a breeze, a stream) and now and then something alive. wind, water: how strong; who: [what, how often, how loud]
  const AIR = {
    home: {wind: .7, wf: 620, water: .5, who: [['bird', 1, .5]], gap: [4, 11]}, dawn: {wind: .5, wf: 520, water: .85, who: [['bird', 1, .8]], gap: [1.6, 5.5]}, day: {wind: 1, wf: 760, water: .35, who: [['hum', 3, .5], ['bird', 2.4, .5]], gap: [1.2, 5]},
    dusk: {wind: .55, wf: 480, water: .5, who: [['frog', 6, .75], ['bird', .7, .35], ['cricket', 1, .25]], gap: [1.2, 5]}, night: {wind: .5, wf: 430, water: .62, who: [['cricket', 7, .5], ['frog', .8, .3], ['owl', .8, .35], ['far', .9, .5]], gap: [.3, 3]},
  }, AIRS = {wind: .062, water: .044, life: .1};
  function breeze(K, mood, t0, seed){
    const c = K.c, h = seeded(seed), R = (a, z) => a + h() * (z - a), A = {mood}, out = c.createGain(), beds = {}; let life = t0 + R(.5, 2.5), gust = t0; out.gain.value = 0; out.connect(K.air);
    for (const [k, what, type, f] of [['wind', 'air', 'bandpass', 600], ['water', 'brook', 'lowpass', 1500]]){ const s = c.createBufferSource(), S = sample(c, what, 0), F = c.createBiquadFilter(), g = c.createGain(); s.buffer = S.buf; s.loop = true; s.loopEnd = S.loop[1]; F.type = type; F.Q.value = .4; F.frequency.value = f; g.gain.value = 0; s.connect(F); F.connect(g); g.connect(out); s.start(t0, h() * 3);
      const v = {K, s, G: g, n: [s, F, g], home: K.V.air, t0, t1: Infinity, t2: Infinity, env: [[t0, 1]], loop: true, dead: false, what}; K.V.air.add(v); beds[k] = {v, g: g.gain, f: F.frequency}; }
    A.level = (v, t, tau) => out.gain.setTargetAtTime(v, t, tau); A.to = (m, t) => { A.mood = m; beds.water.g.setTargetAtTime(AIRS.water * AIR[m].water, t, 1.6); gust = Math.min(gust, t); life = Math.min(life, t + R(1, 3)); }; A.to(mood, t0);
    A.fill = (now, until) => { const q = AIR[A.mood];
      while (gust < until){ const t = Math.max(now, gust), x = Math.pow(h(), 1.6) * .95 + .05; beds.wind.g.setTargetAtTime(AIRS.wind * q.wind * x, t, R(.8, 1.8)); beds.wind.f.setTargetAtTime(q.wf * (.6 + x * .7), t, 1.1); gust = t + R(2, 6); }
      while (life < until){ const t = Math.max(now, life); let n = 0; for (const w of q.who) n += w[1]; n *= h(); const [what, , lv] = q.who.find(w => (n -= w[1]) < 0) || q.who[0], g = AIRS.life * lv * R(.55, 1), p = R(-.8, .8), long = what === 'cricket' || what === 'hum'; let wait = 0;
        if (what === 'far') voice(K, 'air', K.airRooms.far, t, 'grand', {m: step(A.mood, pick([0, -2])), g: g * 1.1, p: p * .5, lp: 1400});
        else if (long){ const hold = R(3, 7), z = R(1, 2); voice(K, 'air', K.airRooms.mid, t, what, {g, p, r: R(.94, 1.05), a: R(.8, 1.6), hold, z}); wait = hold + z; }      // the next one waits until this one has died away, or it would be cut off
        else { const k = what === 'frog' ? 1 + Math.floor(h() * 3) : 1, take = Math.floor(h() * BANK[what].takes), r = R(.92, 1.06); for (let i = 0; i < k; i++) voice(K, 'air', K.airRooms[what === 'frog' ? 'mid' : 'far'], t + i * R(.55, .8), what, {k: take, g: g * (1 - i * .15) * (what === 'bird' ? 1.5 : 1), p, r}); }
        life = t + wait + R(...q.gap); } };
    A.stop = () => { for (const v of [...K.V.air]) free(v); try { out.disconnect(); } catch (_) {} }; A.out = out; return A;
  }

  // ================= the live side =================
  const TICK = 210, AHEAD = 1.3, WAIT = 6, FADE = .9;        // written this far ahead (s), from a coarse timer (ms); the longest wait for a border; how slowly the old part of the day fades
  let ctx = null, K = null, held = false, mood = null, fxOn = true, musOn = true, live = null, old = null, turn = null, air = null, timer = 0, tried = 0, stuckAt = 0, stuckCt = -1, up = false, busy = 0, list = null;
  const lastAt = {}, calls = {};
  const hidden = () => !!(DOC && DOC.hidden), session = t => { try { if (W.navigator && navigator.audioSession) navigator.audioSession.type = t; } catch (_) {} };
  const safe = f => (...a) => { try { return f(...a); } catch (_) { X = null; } };
  const newSeed = () => Math.floor(Math.random() * 1e9);

  function write(){                                          // called a few times a second
    if (!K || K.off || ctx.state !== 'running') return; const now = ctx.currentTime;
    if (old && now > old.gone){ old.clear(); old = null; }
    if (turn && live){ if (turn.mood === live.mood){ turn = null; live.stop = Infinity; } else if (!turn.t){ turn.t = Math.max(now + .06, live.border(Math.max(now + .25, old ? old.gone - 2.2 : 0), WAIT)); live.stop = turn.t; } }
    if (turn && live && now + AHEAD > turn.t){ drop(); live.fill(now, turn.t); live.leave(turn.t, FADE); old = live; live = scene(K, turn.mood, turn.t, .5, newSeed()); turn = null; }
    if (live){ live.fill(now, now + AHEAD); K.mood = now >= live.t0 || !old ? live.mood : old.mood; } else K.mood = mood || 'home';
    if (air) air.fill(now, now + AHEAD);
  }
  function drop(){ if (!old) return; const x = old; old = null; x.cut(.01); setTimeout(safe(x.clear), 120); }      // never more than one part of the day on its way out
  function band(sharp){                                      // start, change or end music and air to match the word and the switches
    if (!K) return; const now = ctx.currentTime, want = musOn && !K.off ? mood : null, wind = fxOn && !K.off ? mood : null;
    if (!want){ turn = null; if (live){ drop(); old = live; live = null; old.cut(sharp ? .004 : .5); } else if (sharp && old) old.cut(.004); }
    else if (!live){ if (made(want)) live = scene(K, want, now + (old ? .5 : .06), .5, newSeed()); }
    else if (turn ? turn.mood !== want : live.mood !== want) turn = {mood: want, t: turn ? turn.t : 0};
    if (!wind){ if (air){ const a = air; air = null; slide(a.out.gain, 0, now, sharp ? .005 : .5); setTimeout(safe(() => { if (!air) a.stop(); }), sharp ? 60 : 3500); } }
    else if (!air){ if (made('air')){ for (const v of [...K.V.air]) free(v); air = breeze(K, wind, now + .03, newSeed()); air.level(1, now + .03, 1.2); } } else if (air.mood !== wind) air.to(wind, now);
    write(); if ((live || old || air) && !timer) timer = setInterval(safe(() => { write(); if (!live && !old && !air && timer){ clearInterval(timer); timer = 0; } }), TICK);
  }
  function wipe(){ if (live) live.clear(); if (old) old.clear(); live = old = turn = null; if (air) air.stop(); air = null; if (timer){ clearInterval(timer); timer = 0; } for (const g in K.V) for (const v of [...K.V[g]]) free(v); }
  function sync(){                                           // run or rest, whichever is called for now
    if (warm) spare(); if (!ctx) return; const g = K.master.gain, t = ctx.currentTime;
    if (!held && !hidden() && (fxOn || musOn)){
      if (K.off){ K.off = false; g.cancelScheduledValues(0); g.setValueAtTime(0, t); g.linearRampToValueAtTime(1, t + .05); }
      if (ctx.state !== 'running'){ tried = ms(); quiet(ctx.resume()); } band();
    } else if (!K.off){ K.off = true; g.cancelScheduledValues(0); g.setValueAtTime(0, t); wipe(); K.until = 0; for (const p of [K.mus.gain, K.musWet.gain]){ p.cancelScheduledValues(0); p.setValueAtTime(1, t); } quiet(ctx.suspend()); }
  }
  function unlock(){
    if (held || hidden() || !(W.AudioContext || W.webkitAudioContext)) return;
    if (!ctx || ctx.state === 'closed'){
      session('ambient');                                    // mixes with the player's own music and obeys the silent switch
      ctx = new (W.AudioContext || W.webkitAudioContext)(); K = kit(ctx); live = old = turn = air = null; if (timer){ clearInterval(timer); timer = 0; }
      const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0);      // older iPhones want a sound inside the touch
      ctx.onstatechange = safe(() => { if (ctx.state === 'running') K.off ? quiet(ctx.suspend()) : write(); else if (!K.off && ctx.state !== 'closed') quiet(ctx.resume()); });      // a call or an alarm is over; or a quick hold and release finished out of order
    }
    const now = ms(), ct = ctx.currentTime;                  // after a phone call an iPhone can say "running" with its clock stopped
    if (ctx.state === 'running' && ct === stuckCt && now - stuckAt > 700 && !K.off) quiet(ctx.suspend().then(() => K.off ? 0 : ctx.resume()));
    if (ct !== stuckCt){ stuckCt = ct; stuckAt = now; }
    warm = true; sync();
  }
  const heard = () => !!ctx && !K.off && fxOn && (ctx.state === 'running' || ms() - tried < 600);      // otherwise it wouldn't sound soon: drop it
  function play(name, o){
    if (!own(FX, name) || !heard()) return; o = tidy(name, o); const id = name + o.n + o.plant, now = ctx.currentTime + .004, wall = ms(); let t = now;
    const C = calls[name] = (calls[name] || []).filter(x => wall - x < 260), A = calls.all = (calls.all || []).filter(x => wall - x < 120); if (C.length >= 5 || A.length >= 8) return; C.push(wall); A.push(wall);      // a hurry (WORLD.rush) may ask for many at once: five of a kind will do, eight in all
    if (own(lastAt, id) && t - lastAt[id] < .045) t = lastAt[id] + .055; if (t - now > .3) return; lastAt[id] = t;      // two at the same moment would only be louder: the second a breath later
    effect(K, name, t, o);
  }
  const needs = m => { const L = []; if (m === 'air') L.push(['air', 0], ['brook', 0]); else for (const n in MOOD[m].mix){ const B = BANK[n]; if (B.takes) for (let i = 0; i < B.takes; i++) L.push([n, i]); else for (const x of [].concat(B.at)) L.push([n, x]); } return L.filter(([n, k]) => !bank.has(keyOf(n, k))); };
  let waiting = false;
  function made(m){                                          // are the instruments for this ready? If not they are made next, and band() is called again
    const L = needs(m); if (!L.length) return true; if (!list) list = every(); list = L.concat(list); waiting = true; if (busy) clearTimeout(busy); busy = 0; spare(); return false;
  }
  const awake = () => (fxOn || musOn) && !held && !hidden(); let warm = false;
  function spare(){                                          // instruments not made yet, one at a time, with a breath between; not while everything is switched off or out of sight
    if (busy || !awake()) return; if (!list) list = every(); if (!list.length) return; busy = setTimeout(() => { busy = 0; if (!awake()) return; try { while (list.length){ const [n, k] = list.shift(); if (!bank.has(keyOf(n, k))){ raw(n, k); break; } }
      if (waiting && !(mood && (musOn && needs(mood).length || fxOn && needs('air').length))){ waiting = false; if (ctx && !K.off) band(); } } catch (_) {} if (list.length) spare(); }, waiting ? 7 : 45);
  }
  function hush(){ const g = K.ret.gain, t = ctx.currentTime; slide(g, 0, t, .004); g.setTargetAtTime(1, t + 1.7, .3); }      // the echo of what was just switched off goes too
  function hold(v){ v = !!v; if (v === held) return; held = v; if (!v) session('ambient'); sync(); }
  function on(v){ v = !!v; if (v === fxOn) return; fxOn = v; if (ctx && !K.off && !v){ for (const x of [...K.V.fx]) end(x, ctx.currentTime, .012); band(true); hush(); K.until = 0; for (const g of [K.mus.gain, K.musWet.gain]) slide(g, 1, ctx.currentTime, .2); } sync(); }
  function musicOn(v){ v = !!v; if (v === musOn) return; musOn = v; if (ctx && !K.off && !v){ band(true); hush(); } sync(); }
  function music(m){ m = m || null; if (m && !own(MOOD, m)) return; if (m === mood) return; mood = m; if (ctx && !K.off) band(); }
  function init(){
    if (up || !DOC) return; up = true; const go = safe(unlock), look = safe(sync), P = {capture: true, passive: true}; for (const e of ['pointerup', 'touchend', 'click', 'keydown']) DOC.addEventListener(e, go, P);
    DOC.addEventListener('visibilitychange', look); W.addEventListener('pagehide', look); W.addEventListener('pageshow', look); if (W.AudioContext || W.webkitAudioContext) setTimeout(safe(() => { warm = true; spare(); }), 900);
  }
  // for tests: 'tower/2@.5+music:day' -> what the speaker would get. opts {seed, v, pan, raw: before the limiter, key: the part of the day effects are tuned to, dry: no air}
  function render(what, seconds, o){
    const OC = W.OfflineAudioContext || W.webkitOfflineAudioContext, r = 44100, n = Math.ceil(num(seconds, 2, .05, 600) * r), lead = .3, z = Math.round(lead * r), stop = lead + n / r; o = o || {};      // the limiter needs a moment to settle
    const none = () => { const a = new Float32Array(n); a.L = a.R = a; a.peak = 0; a.notes = []; a.steals = []; return a; }, s0 = Math.floor(num(o.seed, 1, 0, 1e9)), was = dice;
    try {
      const c = new OC(2, n + z, r), k = kit(c, o.raw), L = [], shots = []; let kth = 0; k.log = []; k.mood = own(MOOD, o.key) ? o.key : null; dice = seeded(s0 + 77);
      for (const word of String(what).split('+')){ const [p, at] = word.split('@'), t = lead + num(at, 0, 0, 600), sd = s0 + kth++;
        if (p.startsWith('music:') && own(MOOD, p.slice(6))){ k.mood = k.mood || p.slice(6); L.push(scene(k, p.slice(6), t, .05, sd)); } else if (p.startsWith('air:') && own(AIR, p.slice(4))){ const a = breeze(k, p.slice(4), t, sd + 1); a.level(1, t, .05); L.push(a); } else shots.push([p, t]); }
      for (const [p, t] of shots){ const [name, x] = p.split('/'); if (own(FX, name)) effect(k, name, t, tidy(name, {v: o.v, pan: o.pan, n: x, plant: x})); else if (p.startsWith('one:')){ const [w, m] = p.slice(4).split('/'); if (own(BANK, w)) voice(k, 'fx', k.fx, t, w, {m: +m, k: +m, g: .5, hold: num(o.hold, 1.5, .1, 9), a: raw(w, BANK[w].takes ? +m % BANK[w].takes : [].concat(BANK[w].at)[0]).loop ? .05 : 0, z: .2}); } }
      const fill = t => { const d = dice; dice = seeded(s0 + Math.round(t * 10)); try { for (const s of L) s.fill(0, Math.min(stop, t + 3)); } finally { dice = d; } };
      fill(0); if (L.length && c.suspend) for (let t = 2; t < stop; t += 2) quiet(c.suspend(t).then(() => { try { fill(t); } catch (_) {} c.resume(); })); else fill(stop);
      return c.startRendering().then(b => { const A = b.getChannelData(0).slice(z), B = b.getChannelData(1).slice(z), a = new Float32Array(n); let pk = 0; for (let i = 0; i < n; i++){ a[i] = (A[i] + B[i]) / 2; pk = Math.max(pk, Math.abs(A[i]), Math.abs(B[i])); } a.L = A; a.R = B; a.peak = pk; for (const x of k.log) x.t -= lead; a.notes = k.log.filter(x => !x.steal); a.steals = k.log.filter(x => x.steal); return a; }, none);
    } catch (_) { X = null; return Promise.resolve(none()); } finally { dice = was; }
  }
  const sounding = (s, t) => { let n = 0; for (const v of s) if (v.t0 <= t && t < v.t1 + SNIP) n++; return n; };
  function stats(){ const t = ctx ? ctx.currentTime : 0, G = K ? K.V : {fx: [], mus: [], air: []}, all = K ? [...G.fx, ...G.mus, ...G.air] : []; return {state: ctx ? ctx.state : 'none', timer: !!timer, held, mood, playing: live ? live.mood : null, next: turn ? turn.mood : null, leaving: old ? old.mood : null, air: air ? air.mood : null, key: K ? K.mood : null,
    voices: sounding(all, t), fx: sounding(G.fx, t), music: sounding(G.mus, t), life: sounding(G.air, t), nodes: all.reduce((n, v) => n + v.n.length, 0), made: bank.size, toMake: list ? list.length : -1}; }
  return {names, moods: Object.keys(MOOD), sets: SET, init: safe(init), unlock: safe(unlock), play: safe(play), music: safe(music), on: safe(on), musicOn: safe(musicOn), hold: safe(hold), get ready(){ return !!ctx && !K.off && ctx.state === 'running'; },
    render, stats, bank: () => every().map(([n, k]) => { const t = ms(), had = bank.has(keyOf(n, k)), x = raw(n, k); return {n, k, ms: had ? -1 : ms() - t, len: x.len}; }), LV};
})();
