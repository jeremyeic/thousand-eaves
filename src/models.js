// ===== MODELS: everything that stands in the valley, made in code. Shapes and materials only: no rules, no camera, no spaces. =====
// A tower, a house, a reed … is a light handle (an Object3D without geometry). Once it is in a scene, one group ("crowd") in that scene draws all handles
// of a kind with one instanced mesh and follows them by itself. So sixty towers are a handful of draw calls. See notes/models.md for how to call it all.
const MODELS = (() => {
'use strict';
let T = null, Q = 1, OPT = {}, MAT = null, ATLAS = null, Thing = null;
const HOUSE = {
  A: {roof: '#2fb894', trim: '#e8f0b4', wall: '#f3e2c4', glow: '#8dffc9'},
  B: {roof: '#b765d6', trim: '#f0dcff', wall: '#f2dfe6', glow: '#e6a0ff'},
  C: {roof: '#f2ead6', trim: '#3f8fa6', wall: '#6f8f9c', glow: '#ffeec2'},
  D: {roof: '#33323f', trim: '#f6b93a', wall: '#efe0c2', glow: '#ffb52e'}};
const SEATS = 'ABCD';
const uni = {time: {value: 0}, night: {value: 0}, wind: {value: .4}, touch: {value: {x: 0, y: 0, z: 1, w: 0}}};
const PI = Math.PI, TAU = PI * 2, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const rng = s => { s = (s * 2654435761 ^ 0x9e3779b9) >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

// --- colours: linear light, as three wants them ---
const LIN = new Map();
const C = h => { if (typeof h !== 'string') return h; let c = LIN.get(h); if (!c) { const k = new T.Color(h); LIN.set(h, c = [k.r, k.g, k.b]); } return c; };
const mix = (a, b, t) => { a = C(a); b = C(b); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
const mul = (a, k) => { a = C(a); return [a[0] * k, a[1] * k, a[2] * k]; };

// --- what a surface is made of (the third number of aU) ---
const M = {plain: 0, tile: 1, wall: 2, wood: 3, thatch: 4, stone: 5, lamp: 6, frieze: 7, rail: 8, rock: 9, soil: 10, metal: 11, cloth: 12, grass: 13, paper: 14, cobble: 15, pine: 16, feather: 17, scale: 18, window: 19,
  leaf: 30, ear: 31, blade: 32, petal: 33, litter: 34, furrow: 35, pond: 36, bark: 37, crown: 38};
// --- how a part moves (the first number of aX) ---
const MV = {still: 0, base1: 1, f1: 2, f2: 3, crown1: 4, fin1: 5, base2: 11, g1: 12, g2: 13, g3: 14, g4: 15, g5: 16, crown2: 17, fin2: 18, sway: 30, cloth: 31, wing: 32, tail: 33, spin: 34, legs: 35, neck: 36, hoop: 37,
  tree: 40, card: 41, ear: 42, blade: 43, bloom: 44, bed: 45};

// --- a builder of merged geometry. o: c colour or (u, v, p) => colour, m material, g gloss or glow, uv (u, v, p) => [a, b], x (u, v, p) => [move, pivot, amount, extra] or fixed ---
class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.x = []; this.i = []; this.m = new T.Matrix4(); this.nm = new T.Matrix3(); this.st = []; this.mv = [0, 0, 0, 0]; this.v = new T.Vector3(); }
  in(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    this.st.push(this.m.clone()); const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), sv = typeof s === 'number' ? new T.Vector3(s, s, s) : new T.Vector3(...s);
    this.m.multiply(new T.Matrix4().compose(new T.Vector3(x, y, z), q, sv)); this.nm.getNormalMatrix(this.m); return this; }
  out() { this.m = this.st.pop(); this.nm.getNormalMatrix(this.m); return this; }
  move(...a) { this.mv = [a[0] || 0, a[1] || 0, a[2] || 0, a[3] || 0]; return this; }
  vert(p, n, c, u, x) { const v = this.v; v.set(p[0], p[1], p[2]).applyMatrix4(this.m); this.p.push(v.x, v.y, v.z); v.set(n[0], n[1], n[2]).applyMatrix3(this.nm).normalize(); this.n.push(v.x, v.y, v.z);
    this.c.push(c[0], c[1], c[2]); this.u.push(u[0], u[1], u[2], u[3]); x = x || this.mv; this.x.push(x[0], x[1], x[2], x[3]); return this.p.length / 3 - 1; }
  grid(nu, nv, f, o = {}) {      // a patch; us, vs: own steps; wrap: the two ends meet; flip: the other side; nrm: own normals
    const us = o.us || Array.from({length: nu + 1}, (_, i) => i / nu), vs = o.vs || Array.from({length: nv + 1}, (_, i) => i / nv); nu = us.length - 1; nv = vs.length - 1;
    const P = [], N = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(f(us[i], vs[j])); N.push([0, 0, 0]); }
    const W = nu + 1, tri = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; for (const t of [[a, b, d], [a, d, c]]) { if (o.flip) t.reverse();
      const [A, B, D] = t.map(k => P[k]), e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], g = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
      if (Math.hypot(...n) < 1e-10) continue; for (const k of t) for (let q = 0; q < 3; q++) N[k][q] += n[q]; tri.push(t); } }
    if (o.wrap) for (let j = 0; j <= nv; j++) { const a = N[j * W], b = N[j * W + nu]; for (let q = 0; q < 3; q++) a[q] = b[q] = a[q] + b[q]; }
    const id = [], m = o.m || 0, g = o.g == null ? 0 : o.g;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = j * W + i, u = us[i], v = vs[j], p = P[k]; let n = N[k]; if (Math.hypot(...n) < 1e-12) n = [0, 1, 0]; if (o.nrm) n = o.nrm(u, v, p, n);
      const c = typeof o.c === 'function' ? o.c(u, v, p) : C(o.c || '#ffffff'), t = o.uv ? o.uv(u, v, p) : [u, v], x = typeof o.x === 'function' ? o.x(u, v, p) : o.x; id.push(this.vert(p, n, C(c), [t[0], t[1], m, typeof g === 'function' ? g(u, v, p) : g], x)); }
    for (const t of tri) this.i.push(id[t[0]], id[t[1]], id[t[2]]); return this; }
  box(w, h, d, o = {}) {         // stands on y = 0; ao: darker foot; top: colour of the top; tw, td: how much smaller the top is; no: sides left out (b bottom, t top, f front, k back, l, r)
    const W = w / 2, D = d / 2, tw = W * (o.tw == null ? 1 : o.tw), td = D * (o.td == null ? 1 : o.td), no = o.no == null ? 'b' : o.no, c = o.c || '#ffffff', ao = o.ao == null ? .7 : o.ao, lo = mul(c, ao), hi = C(c), tp = C(o.top || c), m = o.m || 0, g = o.g || 0;
    const q = (pts, cs, uv, mm) => { const [A, B, , E] = pts, e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], f = [E[0] - A[0], E[1] - A[1], E[2] - A[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], k = pts.map((p, i) => this.vert(p, n, cs[i], [uv[i][0], uv[i][1], mm, g])); this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); };
    const s = (a, b, A, B, len) => q([a, b, B, A], [lo, lo, hi, hi], [[-len / 2, 0], [len / 2, 0], [len / 2, h], [-len / 2, h]], m);
    if (!no.includes('f')) s([-W, 0, D], [W, 0, D], [-tw, h, td], [tw, h, td], w); if (!no.includes('k')) s([W, 0, -D], [-W, 0, -D], [tw, h, -td], [-tw, h, -td], w);
    if (!no.includes('r')) s([W, 0, D], [W, 0, -D], [tw, h, td], [tw, h, -td], d); if (!no.includes('l')) s([-W, 0, -D], [-W, 0, D], [-tw, h, -td], [-tw, h, td], d);
    if (!no.includes('t')) q([[-tw, h, td], [tw, h, td], [tw, h, -td], [-tw, h, -td]], [tp, tp, tp, tp], [[-tw, td], [tw, td], [tw, -td], [-tw, -td]], o.mt == null ? m : o.mt);
    if (!no.includes('b')) q([[-W, 0, -D], [W, 0, -D], [W, 0, D], [-W, 0, D]], [lo, lo, lo, lo], [[-W, -D], [W, -D], [W, D], [-W, D]], m); return this; }
  lathe(pr, n, o = {}) {         // pr: [[radius, height, colour?], …] from the bottom up
    const k = pr.length - 1; return this.grid(n, k, (u, v) => { const [r, y] = pr[Math.round(v * k)], a = u * TAU + (o.a0 || 0); return [Math.sin(a) * r, y, Math.cos(a) * r]; },
      {wrap: true, ...o, c: typeof o.c === 'function' ? o.c : (u, v) => { const q = pr[Math.round(v * k)]; return C(q[2] || o.c || '#ffffff'); }}); }
  tube(pts, r, n, o = {}) {      // a bent rod through pts; r a number or (t) => radius
    const V = pts.map(p => new T.Vector3(...p)), k = pts.length - 1, up = new T.Vector3(.31, .21, .93), R = typeof r === 'function' ? r : () => r, fr = V.map((p, i) => { const t = V[Math.min(k, i + 1)].clone().sub(V[Math.max(0, i - 1)]).normalize(), a = up.clone().cross(t).normalize(), b = t.clone().cross(a); return [p, a, b]; });
    return this.grid(n, k, (u, v) => { const i = Math.round(v * k), [p, a, b] = fr[i], q = u * TAU, rr = R(v); return [p.x + (a.x * Math.cos(q) + b.x * Math.sin(q)) * rr, p.y + (a.y * Math.cos(q) + b.y * Math.sin(q)) * rr, p.z + (a.z * Math.cos(q) + b.z * Math.sin(q)) * rr]; }, {wrap: true, ...o}); }
  ball(r, nu, nv, o = {}) { const sq = o.sq || 1, bump = o.bump || (() => 1); return this.grid(nu, nv, (u, v) => { const a = u * TAU, b = (v - .5) * PI * (o.cut || 1) + (o.cut ? (1 - o.cut) * PI / 2 : 0), k = r * bump(a, b); return [Math.sin(a) * Math.cos(b) * k, Math.sin(b) * k * sq, Math.cos(a) * Math.cos(b) * k]; }, {wrap: true, ...o}); }
  get tris() { return this.i.length / 3; }
  done() { const g = new T.BufferGeometry(), F = (a, k) => new T.Float32BufferAttribute(a, k); g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('aU', F(this.u, 4)); g.setAttribute('aX', F(this.x, 4));
    g.setIndex(this.p.length / 3 > 65535 ? new T.Uint32BufferAttribute(this.i, 1) : new T.Uint16BufferAttribute(this.i, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e4); return g; }
}

// ===== shaders: three's own Phong light, with our own movement, surfaces, night glow and rim =====
const Y1 = [.05, .335, .585], H2 = [.225, .2, .18], CS = .7;      // floor heights shared by all houses: the shader needs them to stack the new floors
const VERT = `
attribute vec4 aU, aX, aI, aT;
uniform float uTime, uNight, uWind; uniform vec4 uTouch; uniform vec3 uTrim[4], uGlow[4], uTimb[4];
varying vec4 vU, vI, vT; varying vec3 vTr, vGl, vTi, vL; varying vec2 vE;
float h1(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }
float back(float x) { x = clamp(x, 0., 1.) - 1.; return 1. + 2.3 * x * x * x + 1.3 * x * x; }
float win(float k, float a, float b) { return clamp((k - a) / (b - a), 0., 1.); }
vec3 toLocal(vec3 d) { mat3 m = mat3(modelMatrix) * mat3(instanceMatrix); return (d * m) / max(1e-6, dot(m[0], m[0])); }
vec3 worldAt(vec3 p) { return (modelMatrix * instanceMatrix * vec4(p, 1.)).xyz; }
float gust(vec2 w) { return n2(w * .42 - uTime * vec2(.55, .22)) * .75 + n2(w * 1.3 - uTime * vec2(1.1, .3)) * .25; }
// what wind and a finger do to a thing that can bend: a push in world space, stronger with flex
vec3 bend(vec3 w, float flex, out float g) {
  g = gust(w.xz); vec3 d = vec3(.9, 0., .38) * (g - .22 + .12 * sin(uTime * 2.3 + w.x * 5. + w.z * 3.)) * uWind * .2 * flex;
  vec2 a = w.xz - uTouch.xy; float l = length(a) + 1e-4, k = uTouch.w * smoothstep(uTouch.z, uTouch.z * .15, l); d.xz += a / l * k * .2 * flex; d.y -= (k * .1 + dot(d.xz, d.xz) * 1.2) * flex; return d; }
void act(inout vec3 p, inout vec3 n) {
  int mv = int(aX.x + .5); float k = aI.x; vE = vec2(aX.w, 0.);
#ifdef PLANT
  float grow = clamp(k, 0., 1.), seed = aI.y, mask = mod(aI.w, 16.), clr = floor(aI.w / 16.) / 15.; vec2 b = aX.yz; vec3 r = p; float flex = aX.w, rnd = h2(b * 7.3 + seed), g = 0.;
  bvec4 jo = bvec4(mod(mask, 2.) > .5, mod(floor(mask / 2.), 2.) > .5, mod(floor(mask / 4.), 2.) > .5, mod(floor(mask / 8.), 2.) > .5);
  if (mv == ${MV.bed}) { p.y *= smoothstep(0., .35, grow); vL = p; vE.x = clr; }
  else if (mv == ${MV.tree} || mv == ${MV.card}) {        // aT.a: how far this tree stands from the middle of its space
    float s = back(win(grow, seed * .25, .7 + seed * .3)); if (clr > 0.) s *= 1. - clr * (1. - smoothstep(.17, .3, aT.a)); vec3 c = vec3(b.x, aX.z, b.x) * 0.; p *= vec3(mix(.5, 1., s) * step(.001, s), s, mix(.5, 1., s) * step(.001, s));
    float lump = .86 + .28 * n2(vec2(atan(p.x, p.z) * 1.1 + seed * 40., p.y * 9. + seed * 17.)); if (flex > .35) p.xz *= lump;
    vec3 w = worldAt(p), d = bend(w, flex * .75, g); if (mv == ${MV.card}) { float t = uTime * (3.2 + rnd * 2.) + rnd * 40.; d += vec3(sin(t), cos(t * 1.3) * .7, sin(t * .8 + 1.)) * .0045 * (.35 + uWind * g * 2.); } p += toLocal(d); vE.y = g; }
  else {
    r = p - vec3(b.x, 0., b.y); vec2 j = vec2(h2(b + seed), h2(b.yx + seed * 1.7)) - .5; float s = back(win(grow, rnd * .4, .6 + rnd * .4));
    if (mv == ${MV.ear}) { b.x += j.x * .05; b.y += j.y * .02 + sin((instanceMatrix[3].x + b.x) * 4.1 + 1.) * .012; s *= .86 + .28 * h2(b.yx + seed * 3.1); } else { b += j * .07; s *= .82 + .36 * h2(b.yx + seed * 3.1); }
    float e = max(abs(b.x), abs(b.y)); s *= 1. - clr * (1. - smoothstep(.2, .3, e) * .55 - smoothstep(.3, .42, e) * .45);
    float a = (mv == ${MV.ear} ? .25 : 6.28) * j.y, ca = cos(a), sa = sin(a); r.xz = mat2(ca, sa, -sa, ca) * r.xz; n.xz = mat2(ca, sa, -sa, ca) * n.xz;
    r *= s; p = vec3(b.x, 0., b.y) + r; vec3 w = worldAt(p); p += toLocal(bend(w, flex * (mv == ${MV.ear} ? 1.15 : .8), g)); vE.y = g; float q = .435;
    if (!jo.x) p.x = min(p.x, q); if (!jo.y) p.z = min(p.z, q); if (!jo.z) p.x = max(p.x, -q); if (!jo.w) p.z = max(p.z, -q); }
#else
  if (mv > 0 && mv < 20) {                                 // the floors of a tower, one after the other
    float y0 = aX.y, s = 1., sx = 1., dy = 0.; bool tall = mv > 10;
    if (!tall) { float a = mv == 1 ? 0. : mv == 2 ? .1 : mv == 3 ? .36 : mv == 4 ? .6 : .84, z = mv == 1 ? .2 : mv == 5 ? 1. : a + .33, x = win(k, a, z); s = back(x); sx = mix(.55, 1., s) * step(.001, x); if (mv == 4) dy = (1. - s) * .22; }
    else { float a0 = back(win(k, 0., .34)), a1 = back(win(k, .27, .6)), a2 = back(win(k, .53, .86)), S = smoothstep(0., .86, k), yc = ${Y1[2]} + ${H2[0]} * a0 + ${H2[1]} * a1 + ${H2[2]} * a2;
      if (mv == ${MV.g2}) { s = a0; sx = mix(.7, 1., s) * step(.001, k); } else if (mv == ${MV.g3}) { s = a1; sx = mix(.7, 1., s) * step(.27, k); } else if (mv == ${MV.g4}) { s = a2; sx = mix(.7, 1., s) * step(.53, k); }
      else if (mv >= ${MV.crown2}) { float c = mix(1. / ${CS}, 1., S), f = mix(.45, 1., back(win(k, .55, 1.))), yt = yc + (y0 - ${(Y1[2] + H2[0] + H2[1] + H2[2]).toFixed(4)}) * c; if (mv == ${MV.crown2}) { p = vec3(p.x * c, yc + (p.y - y0) * c, p.z * c); } else { p = vec3(p.x * f, yt + (p.y - y0) * f, p.z * f); } y0 = p.y; }
    }
    p = vec3(p.x * sx, y0 + (p.y - y0) * s + dy, p.z * sx);
    if (aX.z > 0.) { float t = uTime - aI.y, am = .22 * uWind + 1.5 * exp(-max(t, 0.) * 1.15) * step(0., t) * smoothstep(0., .12, t), ph = p.x * 31. + p.z * 17. + p.y * 9.; vec2 d = normalize(p.xz + 1e-5); p.xz += vec2(-d.y, d.x) * aX.z * am * sin(uTime * 9. + ph) + d * aX.z * am * .5 * sin(uTime * 7.3 + ph * 1.7); } }
  else if (mv == ${MV.sway}) { float g; vec3 w = worldAt(p); p += toLocal(bend(w, aX.z, g)); vE.y = g; }
  else if (mv == ${MV.cloth}) { vec3 w = worldAt(p); float g = gust(w.xz), a = aX.z, t = uTime * (5. + 3. * aI.y) + aX.w; vec3 d = vec3(.95, -.1, .3) * a * (.15 + (uWind * .7 + aI.y) * (.55 + .6 * g)); d.y += a * .35 * (uWind + aI.y) * sin(t - a * 14.) * .6; d.xz += vec2(-.3, .95) * a * .3 * (.3 + uWind + aI.y) * sin(t * 1.1 - a * 17.); p += toLocal(d * length((modelMatrix * instanceMatrix)[0].xyz)); }
  else if (mv == ${MV.spin}) { float a = aI.x, c = cos(a), s = sin(a); vec2 q = p.xy - vec2(0., aX.y); p.xy = vec2(q.x * c - q.y * s, q.x * s + q.y * c) + vec2(0., aX.y); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c); }
  else if (mv == ${MV.hoop}) { float a = sin(aI.x) * .35, c = cos(a), s = sin(a); p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c); n.xz = vec2(n.x * c + n.z * s, -n.x * s + n.z * c); }
  else if (mv == ${MV.wing}) { float f = aI.x, sd = sign(aX.z), d = abs(aX.z), a = (.62 * sin(aI.y - d * 9.) + .12) * f, x0 = p.x - aX.z; float o = mix(.16, 1., f); p.y += (sin(a) * d + (f < .99 ? 0. : 0.)) * o; p.x = x0 + sd * d * o * cos(a); p.z += d * (1. - f) * .9 + d * d * f * .5; p.y += (1. - f) * (.012 - d * .22); n = normalize(n + vec3(-sd * sin(a), 0., 0.)); }
  else if (mv == ${MV.legs}) { float f = aI.x; float d = aX.y - p.y; p.z = mix(p.z, p.z + d * .95, f); p.y = mix(p.y, aX.y - d * .22, f); }
  else if (mv == ${MV.neck}) { float f = aI.x, d = aX.z; p.y -= f * d * .72; p.z -= f * d * .75; }
  else if (mv == ${MV.tail}) { p.x += sin(aI.y - p.z * 16.) * aX.z; }
#endif
}`;
const FRAG = `
uniform float uTime, uNight, uWind;
varying vec4 vU, vI, vT; varying vec3 vTr, vGl, vTi, vL; varying vec2 vE;
vec3 sEm; float sGl, sMe, sTr; vec2 sH;
float hh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1., 0.)), f.x), mix(hh(i + vec2(0., 1.)), hh(i + vec2(1., 1.)), f.x), f.y); }
float line(float d, float w, float f) { return 1. - smoothstep(w - f, w + f, abs(d)); }   // 1 on a line half-width w
vec2 dH(vec2 g) { return vec2(g.x * dFdx(vU.x) + g.y * dFdx(vU.y), g.x * dFdy(vU.x) + g.y * dFdy(vU.y)); }   // slope of a height field over aU.xy, as seen on the page
vec3 bump(vec3 n, vec2 d) { vec3 q = -vViewPosition, x = dFdx(q), y = dFdy(q), a = cross(y, n), b = cross(n, x); float t = dot(x, a); return normalize(abs(t) * n - sign(t) * (d.x * a + d.y * b) + 1e-9 * n); }
`;
const SOLID = `
void surf(inout vec3 c, inout float al) {
  int m = int(vU.z + .5), hs = int(vT.w + .5); float N = uNight * vI.w; sEm = vec3(0.); sGl = .03; sMe = 0.; sTr = 0.; sH = vec2(0.); vec2 u = vU.xy, fw = fwidth(u) + 1e-5; vec3 lamp = vec3(1., .62, .26);
  if (m == ${M.tile}) {                                    // glazed tiles: round ribs down the slope, overlapping rows, a lighter edge along eaves and hips
    float x = u.x * 42., y = u.y * 25., fx = fract(x) - .5, fy = fract(y), ax = 1. - smoothstep(.2, .75, fw.x * 42.), ay = 1. - smoothstep(.2, .8, fw.y * 25.), rib = cos(fx * 6.2832), id = hh(vec2(floor(x), floor(y)) + 3.);
    c *= 1. + ax * (rib * .2 - .02) - ay * .3 * smoothstep(.24, 0., fy) + ay * .05 + (id - .5) * .3 * ax * ay; c *= .93 + .14 * vn(u * 9. + vI.z * 30.);
    c = mix(c, c * vec3(.93, 1.04, 1.02) + .01, smoothstep(.4, 1., vn(u * 21. + 7.)) * .5); sH = dH(vec2(-sin(fx * 6.2832) * .72 * ax, 0.));
    float ew = hs == 0 ? .013 : hs == 1 ? .017 : hs == 2 ? .02 : .019, hw = hs == 0 ? .009 : hs == 1 ? -1. : hs == 2 ? .007 : .015, e = 1. - smoothstep(ew - fw.y, ew + fw.y, u.y), h = hw < 0. ? 0. : 1. - smoothstep(hw - fwidth(vE.x), hw + fwidth(vE.x), vE.x), tr = max(e, h);
    c = mix(c, vTr * (1. + ax * .22 * rib * e), tr); sGl = mix(hs == 3 ? .5 : .42, .6, tr); sMe = hs == 3 ? tr : 0.;
    float dots = mix(.42, smoothstep(.1, .9, rib * .5 + .5), ax); sEm = vGl * N * (e * dots * .85 + h * .12) + lamp * N * .3 * smoothstep(.55, 1., vU.w) * c * 3.; }
  else if (m == ${M.wall}) {                               // plaster between posts, a window in every bay; aU.w: 1 = the middle bay is the door
    float a = vE.x, b = fract(u.x) - .5, id = floor(u.x), v = u.y, f = fw.y, fb = fw.x; vec2 q = vec2(b * a, v - .5); float d, bars, gr = hs == 3 ? .1 : .125, ff = 1. - smoothstep(.2, .7, f / gr);
    bool door = vU.w > .5 && abs(id - (vU.w - 1.)) < .5;
    if (hs == 1) d = length(q * vec2(1., 1.)) - min(.33, a * .4); else if (hs == 2) { float w = a * .34; d = max(abs(q.x) - w, q.y < .1 ? -.3 - q.y : length(vec2(q.x, max(0., q.y - .1))) - w); if (q.y < .1) d = max(d, abs(q.x) - w); } else d = max(abs(q.x) - a * .36, abs(q.y) - (hs == 3 ? .24 : .29));
    if (door) d = max(abs(q.x) - a * .34, max(q.y - .26, -.5 - q.y));
    vec2 gq = abs(fract(q / gr + .5) - .5) * gr; bars = hs == 3 ? line(gq.x, .02, f) : max(line(gq.x, .013, f), line(gq.y, .013, f)); if (door) bars = max(line(q.x, .02, f), line(q.y - .06, .02, f)); bars = mix(.3, bars, ff);
    float post = 1. - smoothstep(.43 - fb, .43 + fb, abs(b)), beam = smoothstep(.93 - f, .93 + f, v) + 1. - smoothstep(.05 - f, .05 + f, v), tim = clamp(1. - post + beam, 0., 1.), fr = line(d, .032, f), in0 = 1. - smoothstep(-f, f, d), lit = .55 + .45 * hh(vec2(id + 3.1, vI.z * 91. + floor(vL.y * 9.))); lit *= .92 + .08 * sin(uTime * (2. + lit * 5.) + id * 9.);
    c *= .94 + .12 * vn(vL.xy * 40.); vec3 ti = vTi * (.8 + .5 * vn(vec2(u.x * 30., v * 4.))); c = mix(c, ti, tim); vec3 pane = mix(vec3(.55, .46, .33), vec3(.22, .2, .22), .35 + .4 * v); c = mix(c, mix(pane, ti * .8, bars), in0 * (1. - tim)); c = mix(c, ti * 1.15, fr * (1. - tim));
    sEm = (mix(lamp, vGl, .22) * lit * 1.7 * (1. - bars * .82) * in0 * (1. - fr) + lamp * c * .5 * (1. - v)) * (1. - tim * .8) * N; }
  else if (m == ${M.frieze}) { float x = u.x, b = abs(fract(x) - .5), f = fw.x, a = 1. - smoothstep(.2, .7, f), t = mix(.5, 1. - smoothstep(.3 - f, .3 + f, b + (u.y - .5) * .28), a), l = line(u.y - .5, .07, fw.y) * a; c = mix(vTi * .55, mix(vTi * 1.5, vTr, .28), t); c = mix(c, vTr * .8, l * t); c *= .62 + .38 * u.y; sEm = lamp * c * N * .5; }
  else if (m == ${M.rail}) { float b = abs(fract(u.x) - .5), f = fw.x, a = 1. - smoothstep(.2, .7, f), bar = mix(.45, 1. - smoothstep(.16 - f, .16 + f, b), a), t = smoothstep(.76 - fw.y, .76 + fw.y, u.y) + line(u.y - .12, .1, fw.y); c = mix(vTi * .35, c, clamp(bar + t, 0., 1.)); sEm = lamp * vTi * .5 * N * (1. - bar); }
  else if (m == ${M.wood}) { float y = u.y * 34., f = fwidth(y), a = 1. - smoothstep(.2, .8, f); c *= .82 + .3 * vn(vec2(u.x * 14., u.y * 130.) + vI.z * 9.); c *= 1. - .4 * a * line(fract(y) - .5, .06, f); }
  else if (m == ${M.thatch}) { float a = 1. - smoothstep(.004, .02, fw.x), s = vn(vec2(u.x * 120., u.y * 9.)), y = u.y * 13. + .35 * vn(vec2(u.x * 14., 3.)), fy = fract(y), ay = 1. - smoothstep(.2, .8, fwidth(y)); c *= .9 + .2 * vn(u * 13. + vI.z * 50.); c *= mix(1., .62 + .7 * s, a); c *= 1. - .34 * ay * smoothstep(.3, 0., fy) + .08 * ay; float mo = smoothstep(.56, .8, vn(u * 11. + vI.z * 77.)) * smoothstep(.45, 1., vU.w); c = mix(c, vec3(.13, .2, .05), mo * .7); sH = vec2(dFdx(s), dFdy(s)) * .003 * a; sEm = lamp * c * N * .25 * (1. - smoothstep(0., .05, u.y)); }
  else if (m == ${M.stone}) { vec2 q = u * vec2(16., 26.); q.x += floor(q.y) * .5; vec2 g = fract(q) - .5; float a = 1. - smoothstep(.2, .8, max(fw.x * 16., fw.y * 26.)), id = hh(floor(q)); c *= .84 + .3 * vn(u * 60.) ; c *= 1. + (id - .5) * .4 * a; c *= 1. - .42 * a * smoothstep(.36, .5, max(abs(g.x), abs(g.y) * .95)); }
  else if (m == ${M.cobble}) { vec2 q = vL.xz * 19.; vec2 i = floor(q), g = fract(q); float d1 = 9., d2 = 9., id = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), r = o + .2 + .6 * vec2(hh(i + o), hh(i + o + 9.)) - g; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = hh(i + o + 5.); } else if (d < d2) d2 = d; } float a = 1. - smoothstep(.15, .6, fwidth(q.x)), e = smoothstep(.02, .22, sqrt(d2) - sqrt(d1)); c *= mix(.94, (.66 + .34 * e) * (.86 + .3 * id), a) * (.9 + .2 * vn(vL.xz * 7. + vI.z * 9.)); }
  else if (m == ${M.rock}) { float s = vL.y * 22. + 2.2 * vn(vL.xz * 5. + vI.z * 7.), st = fract(s), n1 = vn(vL.xz * 26. + vL.y * 19.), n3 = vn(vec2(vL.x - vL.z, vL.y * 1.6) * 60.), a = 1. - smoothstep(.25, .9, fwidth(s)); c *= .72 + .3 * n1 + .22 * n3; c *= 1. - .3 * a * smoothstep(.26, 0., st) + .06; sH = vec2(dFdx(n1 + n3), dFdy(n1 + n3)) * .006; }
  else if (m == ${M.soil}) { float d = -vL.y, w = d + .012 * vn(vL.xz * 14. + d * 9.) , n1 = vn(vec2(vL.x + vL.z, vL.y) * 70.); c = mix(c, c * vec3(.72, .66, .62), smoothstep(.05, .056, w)); c = mix(c, c * vec3(1.35, 1.2, 1.05), smoothstep(.1, .108, w)); c *= .78 + .42 * n1; float p = hh(floor(vec2(vL.x + vL.z, vL.y) * 34.)); c = mix(c, vec3(.42, .38, .32), step(.93, p) * .7); }
  else if (m == ${M.grass}) { float n1 = vn(vL.xz * 46.), n3 = vn(vL.xz * 9. + 4.); c *= .72 + .34 * n1 + .22 * n3; sH = vec2(dFdx(n1), dFdy(n1)) * .006; }
  else if (m == ${M.metal}) { sGl = .9; sMe = 1.; sEm = c * N * .22; }
  else if (m == ${M.lamp}) { c = mix(c, vT.rgb, vT.a); float r = .5 + .5 * cos(u.y * 60.), a = 1. - smoothstep(.02, .06, fw.y); c *= 1. - .18 * a * r; sEm = c * (.12 + 2.1 * N * (.9 + .1 * sin(uTime * 3. + vI.z * 40.))) * (.6 + .4 * vU.w); }
  else if (m == ${M.cloth}) { c = mix(c, vT.rgb, vT.a * step(.5, vU.w)); c *= .86 + .22 * sin(u.x * 60. + uTime * 2.) * .5 + .1; sTr = .4; }
  else if (m == ${M.paper}) { c *= .95 + .08 * vn(u * 60.); sTr = .4; }
  else if (m == ${M.pine}) { float s = vn(vec2(u.x * 60., u.y * 26.)); c *= .68 + .6 * s; sH = vec2(dFdx(s), dFdy(s)) * .008; sTr = .12; }
  else if (m == ${M.feather}) { c *= .92 + .1 * vn(vec2(u.x * 90., u.y * 12.)); sTr = .25; }
  else if (m == ${M.scale}) { float s = vn(u * 26. + vI.z * 61.), t = vn(u * 13. + vI.z * 23. + 5.); c = mix(c, mix(vec3(.95, .28, .06), vec3(1., .55, .1), step(.6, vI.z)), smoothstep(.5, .56, t)); c = mix(c, vec3(.05, .05, .07), smoothstep(.68, .72, s) * step(.45, vI.z)); sGl = .7; }
  else if (m == ${M.window}) { vec2 q = u - .5; float f = max(fw.x, fw.y), d = max(abs(q.x), abs(q.y)) - .4, g = max(line(q.x, .05, f), line(q.y, .05, f)), i = 1. - smoothstep(-f, f, d); vec3 k = c * .5; c = mix(c * .8, mix(vec3(.26, .21, .17), k, g), i); sEm = lamp * 2.1 * i * (1. - g * .85) * N * (.55 + .45 * hh(vec2(vU.w * 17., vI.z * 9.))) * (.93 + .07 * sin(uTime * 3. + vI.z * 50.)); }
  else { c *= .96 + .08 * vn(vL.xz * 50. + vL.y * 31.); sGl = vU.w; }
}`;
const PLANT = `
uniform sampler2D uAtlas;
vec4 tex(vec2 q, vec2 o) { vec2 dx = dFdx(q), dy = dFdy(q); q = clamp(q, .012, .988); vec4 t = textureGrad(uAtlas, (q + o) * .5, dx * .5, dy * .5); float l = .5 * log2(max(dot(dx, dx), dot(dy, dy)) * 65536. + 1e-6); t.a *= 1. + max(0., l) * .3; return t; }
void surf(inout vec3 c, inout float al) {
  int m = int(vU.z + .5); sEm = vec3(0.); sGl = .02; sMe = 0.; sTr = 0.; sH = vec2(0.); vec2 u = vU.xy; float g = vE.y;
  if (m == ${M.leaf}) { vec4 t = tex(u, vec2(0., 0.)); al = t.a; c *= t.rgb * vT.rgb * 1.5; c *= .9 + .25 * g; sTr = .75; }
  else if (m == ${M.crown}) { float n = vn(vL.xy * 60. + vL.z * 40.); c *= vT.rgb * (.6 + .5 * n); sTr = .2; }
  else if (m == ${M.bark}) c *= .75 + .4 * vn(vL.xy * vec2(90., 30.));
  else if (m == ${M.ear}) { vec4 t = tex(u, vec2(1., 0.)); al = t.a; c *= t.rgb * 1.25; c *= .84 + .42 * g; c *= .9 + .2 * vI.y; sTr = .6; }
  else if (m == ${M.blade}) { vec4 t = tex(u, vec2(0., 1.)); al = t.a; c *= t.rgb * 1.3; sTr = .4; }
  else if (m == ${M.petal}) { c *= .9 + .2 * vn(vec2(u.x * 30., u.y * 5.)); c *= .92 + .16 * g; sTr = .5; }
  else {
    int mk = int(mod(vI.w, 16.) + .5); float R = (mk & 1) != 0 ? 1. : 0., D = (mk & 2) != 0 ? 1. : 0., L = (mk & 4) != 0 ? 1. : 0., U = (mk & 8) != 0 ? 1. : 0.;
    vec2 p = vL.xz, w = vec2(vT.x, vT.y) + p; float e = m == ${M.pond} ? .47 : .48, r = .15; e += (vn(w * 17.) - .5) * .05; vec2 q = vec2(p.x > 0. ? (R > .5 ? 0. : max(0., p.x - e + r)) : (L > .5 ? 0. : max(0., -p.x - e + r)), p.y > 0. ? (D > .5 ? 0. : max(0., p.y - e + r)) : (U > .5 ? 0. : max(0., -p.y - e + r)));
    float d = length(q) - r, gk = smoothstep(0., .6, vI.x); d += (1. - gk) * .5; float f = fwidth(d);
    if (m == ${M.litter}) { float n1 = vn(w * 11.), n3 = vn(w * 40.); c = mix(vec3(.09, .06, .03), vec3(.2, .09, .035), n1) * (.75 + .5 * n3); float k = 0.; for (int i = 0; i < 3; i++) { vec2 z = w * (7. + float(i) * 2.3) + float(i) * 3.7, id = floor(z), o = fract(z) - .5; float a = hh(id) * 6.28, s = 1.35 + hh(id + 3.) * .5; o -= (vec2(hh(id + 7.), hh(id + 11.)) - .5) * .3; vec2 lq = mat2(cos(a), sin(a), -sin(a), cos(a)) * o * s + .5; vec4 t = textureGrad(uAtlas, clamp(lq, .02, .98) * .5 + .5, dFdx(w) * 5., dFdy(w) * 5.); float ed = step(max(abs(lq.x - .5), abs(lq.y - .5)), .48), sh = hh(id + 5.); vec3 col = mix(vec3(.62, .07, .035), sh > .7 ? vec3(.85, .36, .05) : vec3(.72, .16, .05), hh(id + 13.)); float kk = smoothstep(.35, .6, t.a) * ed * step(.12, sh); c = mix(c * (1. - .3 * smoothstep(.1, .5, t.a) * ed), col * t.rgb * 1.5 * (.65 + .2 * float(i)), kk); } al = smoothstep(f, -f, d + (vn(w * 34.) - .5) * .05); }
    else if (m == ${M.furrow}) { float n1 = vn(w * vec2(9., 60.)), n3 = vn(w * 50.); c *= .7 + .4 * n1 + .25 * n3; al = smoothstep(f, -f, d); }
    else { float sh = smoothstep(-.12, -.01, d), n1 = vn(w * 9. + uTime * .13), n3 = vn(w * 17. - uTime * .21), rp = (n1 + n3) - 1.; c = mix(vec3(.02, .055, .085), vec3(.05, .1, .1), smoothstep(-.3, .3, rp)); vec3 sky = mix(vec3(.3, .36, .62), vec3(.05, .07, .16), uNight); c = mix(c, sky, .38 + .5 * rp); c = mix(c, vec3(.05, .06, .025), sh); float gl = smoothstep(.985, 1., vn(w * 46. + vec2(uTime * .5, -uTime * .37))) * (1. - sh); sEm = vec3(1., .93, .8) * gl * .9 * (1. - uNight * .6); sGl = .8 * (1. - sh); sH = vec2(dFdx(rp), dFdy(rp)) * .02; al = smoothstep(f, -f, d); }
    if (vE.x > 0.) { float cl = length(max(abs(p) - .13, 0.)) - .13; float k = (1. - smoothstep(-.03, .02, cl + (vn(w * 30.) - .5) * .03)) * vE.x; c = mix(c, vec3(.2, .15, .085) * (.75 + .5 * vn(w * 60.)), k); sEm *= 1. - k; sGl *= 1. - k; } }
  float gy = vI.z; if (gy > 0.) { float l = dot(c, vec3(.3, .6, .1)); c = mix(c, vec3(l) * vec3(.9, .85, .85) + .02, gy * .85); sTr *= 1. - gy; }
}`;
function patchMat(m, name, plant) {
  if (plant) m.defines = {...m.defines, PLANT: 1};
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, {uTime: uni.time, uNight: uni.night, uWind: uni.wind, uTouch: uni.touch, uAtlas: {value: ATLAS}, uTrim: {value: SEATS.split('').map(k => new T.Color(HOUSE[k].trim))}, uGlow: {value: SEATS.split('').map(k => new T.Color(HOUSE[k].glow))}, uTimb: {value: ['#7a3b22', '#4a2b52', '#1f4a5c', '#2b1c1a'].map(k => new T.Color(k))}});
    const depth = m.isMeshDepthMaterial, set = `vU = aU; vI = aI; vT = aT; int hi = int(clamp(aT.w + .5, 0., 3.)); vTr = uTrim[hi]; vGl = uGlow[hi]; vTi = uTimb[hi]; vL = position;`;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT);
    if (depth) { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `${set} vec3 oN = normal; vec3 transformed = position; act(transformed, oN);`);
      if (plant) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vU; uniform sampler2D uAtlas;').replace('#include <alphatest_fragment>', `int m = int(vU.z + .5); if (m >= ${M.litter} && m <= ${M.pond}) discard; if (m >= ${M.leaf} && m <= ${M.blade}) { vec2 o = m == ${M.leaf} ? vec2(0.) : m == ${M.ear} ? vec2(1., 0.) : vec2(0., 1.); if (texture2D(uAtlas, (clamp(vU.xy, .012, .988) + o) * .5).a < .4) discard; }`); }
    else { s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `${set} vec3 objectNormal = normal; vec3 mP = position; act(mP, objectNormal);`).replace('#include <begin_vertex>', 'vec3 transformed = mP;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>').replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + FRAG + (plant ? PLANT : SOLID))
        .replace('#include <color_fragment>', '#include <color_fragment>\nsurf(diffuseColor.rgb, diffuseColor.a);').replace('#include <alphatest_fragment>', plant ? (OPT.a2c ? 'diffuseColor.a = clamp((diffuseColor.a - .5) / max(fwidth(diffuseColor.a), .02) + .5, 0., 1.); if (diffuseColor.a < .02) discard;' : 'if (diffuseColor.a < .5) discard;') : '')
        .replace('#include <specularmap_fragment>', 'float specularStrength = sGl;')
        .replace('#include <normal_fragment_begin>', plant ? 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;' : '#include <normal_fragment_begin>')
        .replace('#include <normal_fragment_maps>', 'if (sH.x != 0. || sH.y != 0.) normal = bump(normal, sH);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += sEm;')
        .replace('#include <opaque_fragment>', `{ vec3 V = normalize(vViewPosition), up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; float fr = pow(1. - abs(dot(normal, V)), 3.);
          #if NUM_DIR_LIGHTS > 0
            vec3 sl = directionalLights[0].direction, sc = directionalLights[0].color; outgoingLight += diffuseColor.rgb * sc * sTr * (.16 + .2 * max(0., dot(-normal, sl)));
            outgoingLight += sc * fr * .05 * (.4 + .6 * max(0., dot(normal, sl))) * (1. - sMe);
          #endif
          if (sMe > 0.) { float e = dot(reflect(-V, normal), up); outgoingLight = mix(outgoingLight, diffuseColor.rgb * (${'reflectedLight.directDiffuse + reflectedLight.indirectDiffuse'}) / max(diffuseColor.rgb, vec3(.02)) * (.55 + 1.1 * smoothstep(-.1, .8, e)) + reflectedLight.directSpecular + totalEmissiveRadiance, sMe * .8); } }
          #include <opaque_fragment>`); }
    if (OPT.patch) OPT.patch(s, name); };
  m.customProgramCacheKey = () => 'eaves-' + name + (OPT.a2c ? 'a' : ''); return m; }

// ===== the crowd: one instanced mesh per kind of thing and scene; handles only say where and how =====
const KINDS = {};                 // name -> {make: () => geometry, mat, cast, receive, order, geo}
const kind = (name, make, o = {}) => { KINDS[name] = {name, make, mat: 'solid', cast: true, receive: true, order: 0, ...o}; return name; };
const geoOf = k => k.geo || (k.geo = (g => g.isBufferGeometry ? g : g.done())(k.make()));
const share = g => { const s = new T.BufferGeometry(); for (const n in g.attributes) s.setAttribute(n, g.attributes[n]); s.setIndex(g.index); s.boundingSphere = g.boundingSphere; s.boundingBox = g.boundingBox; return s; };
const inst = (n, k) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(T.DynamicDrawUsage); return a; };
function instanced(k, cap) {      // an InstancedMesh with room for cap things and our two own numbers-of-four each
  const g = share(geoOf(k)); g.setAttribute('aI', inst(cap, 4)); g.setAttribute('aT', inst(cap, 4)); const m = new T.InstancedMesh(g, MAT[k.mat], cap); m.name = 'eaves ' + k.name; m.frustumCulled = false; m.castShadow = k.cast && OPT.shadows !== false; m.receiveShadow = k.receive; m.renderOrder = k.order; m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  if (MAT[k.mat + 'Depth']) m.customDepthMaterial = MAT[k.mat + 'Depth']; m.count = 0; m.matrixAutoUpdate = false; return m; }
const CROWDS = new WeakMap(), dropMesh = m => { m.removeFromParent(); for (const n of ['aI', 'aT']) m.geometry.deleteAttribute(n); m.dispose(); };
function defineThings() {
  class Crowd extends T.Group {
    constructor() { super(); this.name = 'eaves crowd'; this.kinds = new Map(); this.matrixAutoUpdate = false; }
    join(t) { t.crowd = this; let e = this.kinds.get(t.kind); if (!e) this.kinds.set(t.kind, e = {list: [], mesh: null}); e.list.push(t); }
    updateMatrixWorld(force) { this.sync(); super.updateMatrixWorld(force); }
    sync() {                      // copy every handle's place into its slot; only what changed goes to the graphics card
      const scene = this.parent, last = scene && scene.children[scene.children.length - 1] === this;
      for (const [name, e] of this.kinds) { let n = 0, keep = 0; const L = e.list;
        for (let i = 0; i < L.length; i++) { const t = L[i]; let seen = t.visible, r = t; while (r.parent) { r = r.parent; if (!r.visible) seen = false; } if (r !== scene || t.kind !== name) { t.crowd = null; if (r === scene) this.moved = (this.moved || []).concat(t); continue; } L[keep++] = t; if (!last) t.updateWorldMatrix(true, false); t.seen = seen && t.on; if (t.seen) n++; }
        L.length = keep; if (!n) { if (e.mesh) e.mesh.visible = false; continue; }
        if (!e.mesh || e.mesh.instanceMatrix.count < n) { if (e.mesh) dropMesh(e.mesh); e.mesh = instanced(KINDS[name], Math.max(4, Math.ceil(n * 1.5))); this.add(e.mesh); }
        const m = e.mesh, A = m.instanceMatrix.array, I = m.geometry.attributes.aI, B = m.geometry.attributes.aT; let s = 0, da = false, di = false, dt = false; m.visible = true;
        for (let i = 0; i < keep; i++) { const t = L[i]; if (!t.seen) continue; const w = t.matrixWorld.elements, o = s * 16; for (let q = 0; q < 16; q++) if (A[o + q] !== Math.fround(w[q])) { A.set(w, o); da = true; break; }
          for (let q = 0, j = s * 4; q < 4; q++, j++) { if (I.array[j] !== Math.fround(t.I[q])) { I.array[j] = t.I[q]; di = true; } if (B.array[j] !== Math.fround(t.C[q])) { B.array[j] = t.C[q]; dt = true; } } s++; }
        m.count = s; if (da) m.instanceMatrix.needsUpdate = true; if (di) I.needsUpdate = true; if (dt) B.needsUpdate = true; }
      if (this.moved) { const a = this.moved; this.moved = null; for (const t of a) if (!t.crowd) this.join(t); } }
  }
  Thing = class extends T.Object3D {
    constructor(kind, tint) { super(); this.kind = kind; this.I = [1, 0, Math.random(), 1]; this.C = [1, 1, 1, 0]; this.on = true; this.crowd = null; if (tint) this.tint(tint); this.addEventListener('added', () => this.find()); }
    be(kind) { if (kind === this.kind) return this; const c = this.crowd; if (c) { const L = c.kinds.get(this.kind).list, i = L.indexOf(this); if (i >= 0) L.splice(i, 1); } this.kind = kind; if (c) c.join(this); return this; }
    find() { if (this.crowd) return; let r = this; while (r.parent) r = r.parent; if (!r.isScene) return; let c = CROWDS.get(r); if (!c) CROWDS.set(r, c = new Crowd()); if (c.parent !== r) r.add(c); c.join(this); }
    tint(h, a = 1) { const c = C(h); this.C[0] = c[0]; this.C[1] = c[1]; this.C[2] = c[2]; this.C[3] = a; return this; }
    seed(s) { this.I[2] = s; return this; }
    updateMatrixWorld(f) { if (!this.crowd) this.find(); super.updateMatrixWorld(f); }
    get obj() { return this; }
  };
}
const put = (o, x = 0, y = 0, z = 0, ry = 0, s = 1) => { o.position.set(x, y, z); o.rotation.y = ry; if (typeof s === 'number') o.scale.setScalar(s); else o.scale.set(...s); return o; };
const pick = (g, name, P, tint) => { const t = new Thing(name, tint); if (P) put(t, ...P); g.add(t); return t; };

// --- soft light round lamps and windows at night, and smoke: their own small shaders ---
function softMats() {
  const vary = 'attribute vec4 aU, aX, aI, aT; varying vec2 vQ; varying vec4 vC; varying float vA; uniform float uTime, uNight, uWind; float h1(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }';
  const halo = new T.ShaderMaterial({name: 'halo', transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, uniforms: {uTime: uni.time, uNight: uni.night, uWind: uni.wind},
    vertexShader: vary + 'void main() { mat4 m = modelMatrix * instanceMatrix; vec4 c = viewMatrix * vec4(m[3].xyz, 1.); float s = length(m[0].xyz); vQ = position.xy; vC = aT; vA = uNight * aI.w * (.9 + .1 * sin(uTime * 2.7 + aI.z * 60.)); c.xy += position.xy * s; c.z += s * .35; gl_Position = projectionMatrix * c; if (vA < .004) gl_Position = vec4(2., 2., 2., 1.); }',
    fragmentShader: 'varying vec2 vQ; varying vec4 vC; varying float vA; void main() { float d = length(vQ), a = max(0., 1. - d); a = a * a * (.35 + .65 * a); gl_FragColor = vec4(vC.rgb * a * vA * vC.a, 1.); }'});
  const smoke = new T.ShaderMaterial({name: 'smoke', transparent: true, depthWrite: false, uniforms: {uTime: uni.time, uNight: uni.night, uWind: uni.wind},
    vertexShader: vary + 'void main() { mat4 m = modelMatrix * instanceMatrix; float l = fract(uTime * .09 + aX.y + aI.z), s = length(m[0].xyz); vec4 w = vec4(m[3].xyz, 1.); w.y += l * .34 * s; w.x += (l * l * .3 * (.3 + uWind) + .02 * sin(l * 9. + uTime * .7 + aI.z * 30.)) * s; w.z += l * l * .08 * s; vec4 c = viewMatrix * w; vQ = position.xy; float r = (.018 + l * .062) * s, a = aX.y * 40. + l * 2.; c.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * r; vA = smoothstep(0., .12, l) * (1. - l) * (1. - l) * .42 * aI.w; vC = vec4(mix(vec3(.93, .92, .9), vec3(.32, .36, .5), uNight), 1.); gl_Position = projectionMatrix * c; }',
    fragmentShader: 'varying vec2 vQ; varying vec4 vC; varying float vA; void main() { float d = length(vQ); gl_FragColor = vec4(vC.rgb, vA * smoothstep(1., .15, d)); }'});
  return {halo, smoke}; }
kind('halo', () => { const g = new Geo(); g.vert([-1, -1, 0], [0, 0, 1], [1, 1, 1], [0, 0, 0, 0]); g.vert([1, -1, 0], [0, 0, 1], [1, 1, 1], [0, 0, 0, 0]); g.vert([1, 1, 0], [0, 0, 1], [1, 1, 1], [0, 0, 0, 0]); g.vert([-1, 1, 0], [0, 0, 1], [1, 1, 1], [0, 0, 0, 0]); g.i.push(0, 1, 2, 0, 2, 3); return g; }, {mat: 'halo', cast: false, receive: false, order: 8});
kind('smoke', () => { const g = new Geo(); for (let k = 0; k < 7; k++) { const x = [0, k / 7, 0, 0], a = g.p.length / 3; for (const [X, Y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.vert([X, Y, 0], [0, 0, 1], [1, 1, 1], [0, 0, 0, 0], x); g.i.push(a, a + 1, a + 2, a, a + 2, a + 3); } return g; }, {mat: 'smoke', cast: false, receive: false, order: 7});

// ===== towers: many-eaved, one house each. Storeys share their heights (Y1, H2); each house has its own plan, roof line, windows and finial. =====
const TW = {
  A: {plan: 'square', bow: .13, lift: .062, lp: 3.2, prof: v => Math.pow(v, 1.5), hip: '#cfe9a8', post: '#8a4326', stone: '#8d8a7c', under: '#c98a56'},
  B: {plan: 'round', bow: 0, lift: .02, lp: 1, prof: v => Math.pow(v, 1.75), hip: '#f0dcff', post: '#54305c', stone: '#8c8494', under: '#c596b4'},
  C: {plan: 'square', bow: -.2, lift: -.012, lp: 2, wave: .05, prof: v => v + .07 * Math.sin(TAU * v), hip: '#3f8fa6', post: '#24566a', stone: '#9a988c', under: '#b9a88a'},
  D: {plan: 'square', bow: -.02, lift: .022, lp: 9, prof: v => Math.pow(v, 1.06), hip: '#f6b93a', post: '#3a211c', stone: '#6f6a6a', under: '#a8713f'}};
// one roof: from the eave (half width e, height ye) in and up to ri at height yt
function roof(g, s, e, ye, ri, yt, o = {}) {
  const h = HOUSE[s], t = TW[s], rise = yt - ye, hi = Q > 0, col = h.roof, th = .013, tx = [...g.mv];
  const tone = (v, k = 1) => mul(mix(col, mul(mix(col, s === 'C' ? '#c9b48a' : '#1d2a4a', .35), .8), smooth(.3, 1, v)), (s === 'D' ? 1.25 : 1.04) * lerp(1.06, o.crown ? .92 : .6, Math.pow(v, 2.4)) * k);
  if (t.plan === 'round') {
    const n = hi ? 20 : 12, nv = hi ? 3 : 2, pt = (u, v, d = 0) => { const a = u * TAU, r = lerp(e, ri, v), y = ye + rise * t.prof(v) + t.lift * Math.pow(1 - v, 5) - d; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
    const L = Math.hypot(e - ri, rise); g.grid(n, nv, (u, v) => pt(u, v), {vs: hi ? (o.crown ? [0, .2, .55, 1] : [0, .3, 1]) : [0, .4, 1], wrap: true, m: M.tile, g: (u, v) => o.crown ? 0 : v, c: (u, v) => tone(v), uv: (u, v) => [u * 38 / 42 * (o.e0 || 1), v * L], x: () => [tx[0], tx[1], 0, 1]});
    g.grid(n, 1, (u, v) => pt(u, 0, v ? th : 0), {wrap: true, flip: true, c: (u, v) => mul(h.trim, v ? .6 : .9), m: M.plain, g: .2});
    g.grid(n, 1, (u, v) => { const a = u * TAU, r = lerp(e, o.w, v); return [Math.sin(a) * r, lerp(ye + t.lift - th, o.yw, v), Math.cos(a) * r]; }, {wrap: true, flip: true, c: (u, v) => mul(t.under, lerp(.85, .5, v)), m: M.wood, uv: (u, v) => [v * .1, u * .8]}); return; }
  const us = hi ? (t.wave ? [-1, -.72, -.42, -.2, 0, .2, .42, .72, 1] : [-1, -.84, -.5, 0, .5, .84, 1]) : [-1, -.7, 0, .7, 1], vs = hi ? (o.crown ? [0, .24, .6, 1] : [0, .34, 1]) : [0, .4, 1];
  const edge = q => { const a = Math.abs(q); return e * (t.bow > 0 ? 1 - t.bow * (1 - Math.pow(a, 2.2)) : 1 - (-t.bow) * (1 - Math.pow(1 - a * a, .8)) * (a > .999 ? 1 : 1)); };
  const corner = t.bow < 0 ? e * (1 + t.bow) : e;         // where the hips meet the eave
  const pt = (q, v, d = 0) => { const a = Math.abs(q), z = lerp(edge(q), ri, v), x = q * lerp(corner, ri, v), k = Math.pow(1 - v, 2.2), y = ye + rise * t.prof(v) + t.lift * Math.pow(a, t.lp) * k + (t.wave ? t.wave * (e / .31) * Math.pow(Math.max(0, Math.cos(q * PI * .62)), 2.2) * Math.pow(1 - v, 1.3) : 0) - d; return [x, y, z]; };
  for (let k = 0; k < 4; k++) { g.in(0, 0, 0, k * PI / 2);
    g.grid(0, 0, (u, v) => pt(u, v), {us, vs, m: M.tile, g: (u, v) => o.crown ? 0 : v, c: (u, v) => tone(v, 1 - .06 * (k & 1)), uv: (u, v, p) => { const z = pt(u, 0); return [p[0], Math.hypot(z[2] - p[2], p[1] - z[1])]; }, x: (u, v, p) => [tx[0], tx[1], 0, (1 - Math.abs(u)) * lerp(corner, ri, v) * .7]});
    g.grid(0, 1, (u, v) => pt(u, 0, v ? th : 0), {us, vs: [0, 1], flip: true, c: (u, v) => mul(h.trim, v ? .62 : .95), m: s === 'D' ? M.metal : M.plain, g: .2});
    const ub = hi ? [-1, -.5, 0, .5, 1] : [-1, 0, 1]; g.grid(0, 1, (u, v) => { const p = pt(u, 0, th); return v ? [u * o.w, o.yw, o.w] : p; }, {us: t.wave && hi ? us : ub, vs: [0, 1], flip: true, c: (u, v) => mul(t.under, lerp(.85, .5, v)), m: M.wood, uv: (u, v) => [v * .1, u * .2]});
    if (hi) {                                              // a raised ridge along the hip, and its tip
      const n = 3, R = Array.from({length: n + 1}, (_, i) => { const v = [0, .25, .6, 1][i], p = pt(1, v); return p; }), w = .0085 * (e / .31) * (s === 'D' ? 1.35 : 1), up = .011; const d = Math.SQRT1_2;
      g.grid(2, n, (u, v) => { const p = R[Math.round(v * n)], q = (u - .5) * 2; return [p[0] + d * q * w, p[1] + (Math.abs(q) < .1 ? up : -.002), p[2] - d * q * w]; }, {c: (u, v) => mul(t.hip, (u === .5 ? 1.05 : .72) * lerp(1, o.crown ? .95 : .7, v)), m: s === 'D' ? M.metal : M.plain, g: .25});
      const p = R[0], q = d * w * 1.5; if (s === 'A') g.grid(2, 2, (u, v) => { const k = (u - .5) * 2 * (1 - v) * q; return [p[0] + v * .02 + k, p[1] + (Math.abs(u - .5) < .1 ? .012 : 0) + v * v * .036, p[2] + v * .02 - k]; }, {flip: false, c: h.trim, g: .3}); else if (s === 'D') g.in(p[0] - .004, p[1] - .004, p[2] - .004, PI / 4, 1).box(.018, .026, .018, {c: h.trim, m: M.metal, tw: .3, td: .3}).out(); }
    g.out(); }
  if (o.gable) for (let k = 0; k < 4; k++) { g.in(0, 0, 0, k * PI / 2); gable(g, s, e, pt, o.gable); g.out(); }
}
// a small pointed gable on a mountain-house roof: dark tiles, gold edges, a plaster face
function gable(g, s, e, pt, k) {
  const h = HOUSE[s], b = pt(0, .1), z0 = b[2], y0 = b[1] - .004, w = e * .42 * k, y1 = y0 + w * .92, zb = z0 - e * .4, t = .012; const col = mul(h.roof, 1.3);
  for (const q of [-1, 1]) { g.grid(1, 1, (u, v) => [q * w * (1 - v) * 1.12, lerp(y0 - w * .06, y1, v), lerp(z0 + t, zb, u)], {flip: q < 0 ? true : false, m: M.tile, g: 0, c: col, uv: (u, v, p) => [p[2], v * w * 1.3], x: (u, v) => [g.mv[0], g.mv[1], 0, 1]});
    g.grid(1, 1, (u, v) => { const o = v ? 0 : .02; return [q * lerp(w * 1.12, 0, u) , lerp(y0 - w * .06, y1, u) + .004 - (v ? .0 : .021), z0 + t + .001]; }, {flip: q < 0, c: h.trim, m: M.metal, g: .5}); }
  g.grid(1, 1, (u, v) => [lerp(-1, 1, u) * w * (1 - v), lerp(y0 - .02, y1 - .02, v), z0 - .002], {c: mul(h.wall, .9)}); }
function storey(g, s, f, o = {}) {                          // walls, brackets and the railing of one floor; f: {y, h, e, w}
  const t = TW[s], h = HOUSE[s], hi = Q > 0, w = f.w, y = f.y, hw = f.h * .6, hb = f.h * .1, wall = (v) => mul(h.wall, lerp(.72, 1, smooth(0, .35, v)) * lerp(1, .62, smooth(.6, 1, v))), mvx = r => () => [g.mv[0], g.mv[1], 0, r];
  if (t.plan === 'round') { const n = hi ? 16 : 10, bays = 8, r = w * TAU / bays / hw; g.grid(n, 1, (u, v) => [Math.sin((u + 1 / 16) * TAU) * w, y + v * hw, Math.cos((u + 1 / 16) * TAU) * w], {wrap: true, vs: hi ? [0, .55, 1] : [0, 1], c: (u, v) => wall(v), m: M.wall, g: o.door ? 8 : 0, uv: (u, v) => [u * bays, v], x: mvx(r)});
    g.grid(n, 1, (u, v) => { const R = w + .004 + v * f.e * .1; return [Math.sin(u * TAU) * R, y + hw - .004 + v * hb, Math.cos(u * TAU) * R]; }, {wrap: true, m: M.frieze, uv: (u, v) => [u * 24, v]});
    if (o.rail) { const R = w + .026; g.grid(n, 1, (u, v) => [Math.sin(u * TAU) * R, y - .012 + v * f.h * .2, Math.cos(u * TAU) * R], {wrap: true, m: M.rail, c: mul(t.post, 1.9), uv: (u, v) => [u * 34, v]}); g.grid(n, 1, (u, v) => { const q = R - v * .02; return [Math.sin(u * TAU) * q, y - .012 + f.h * .2, Math.cos(u * TAU) * q]; }, {wrap: true, c: mul(h.trim, .8)}); } return; }
  for (let k = 0; k < 4; k++) { g.in(0, 0, 0, k * PI / 2); const bays = 3, r = 2 * w / bays / hw;
    g.grid(1, 1, (u, v) => [lerp(-w, w, u), y + v * hw, w], {vs: hi ? [0, .55, 1] : [0, 1], c: (u, v) => mul(wall(v), 1 - .05 * (k & 1)), m: M.wall, g: o.door && k === 0 ? 2 : 0, uv: (u, v) => [u * bays, v], x: mvx(r)});
    g.grid(1, 1, (u, v) => { const R = w + .003 + v * f.e * .1; return [lerp(-R, R, u), y + hw - .004 + v * hb, R]; }, {m: M.frieze, uv: (u, v) => [u * (hi ? 7 : 7), v]});
    if (o.rail) { const R = w + .028, H = f.h * .2; g.grid(1, 1, (u, v) => [lerp(-R, R, u), y - .012 + v * H, R], {m: M.rail, c: mul(t.post, 1.9), uv: (u, v) => [u * 11, v]}); g.grid(1, 1, (u, v) => [lerp(-R, R, u) * (v ? (R - .014) / R : 1), y - .012 + H, R - v * .014], {c: mul(h.trim, .85)}); if (hi) g.in(R, y - .014, R, PI / 4).box(.013, H + .022, .013, {c: h.trim, ao: .7, no: 'bk', g: .2}).out(); }
    g.out(); } }
function bells(g, s, e, y, n = 4) { const h = HOUSE[s], t = TW[s], r = t.plan === 'round' ? e * .955 : (t.bow < 0 ? e * (1 + t.bow) : e) * .955, sv = [...g.mv], k = .013, col = s === 'D' ? '#f6b93a' : s === 'C' ? '#5aa9bd' : '#d9a545';
  for (let i = 0; i < n; i++) { const a = (i + .5) * TAU / n, R = t.plan === 'round' ? r : r * Math.SQRT2; g.in(Math.sin(a) * R, y, Math.cos(a) * R); const x = (u, v, p) => [sv[0], sv[1], Math.max(.001, -p[1]), 0];
    g.lathe([[k, -.034], [k * .72, -.02], [.001, -.008]], 5, {c: col, m: M.metal, x}); if (Q > 0) g.grid(1, 1, (u, v) => [(u - .5) * .005, -.034 - v * .018, 0], {c: h.trim, x, flip: true}); g.out(); } }
function plinth(g, s, w, H = .05) { const t = TW[s], c = t.stone; if (t.plan === 'round') g.lathe([[w + .05, 0, mul(c, .55)], [w + .042, H * .5, c], [w + .03, H * .5, mul(c, 1.1)], [w + .026, H, c], [0, H, mul(c, 1.15)]], Q ? 16 : 10, {m: M.stone, uv: (u, v) => [u * 1.4, v * H * 2]});
  else { g.box(2 * w + .1, H * .5, 2 * w + .1, {c, ao: .5, m: M.stone, tw: .97, td: .97, top: mul(c, 1.05)}); g.in(0, H * .5, 0).box(2 * w + .055, H * .5, 2 * w + .055, {c, ao: .7, m: M.stone, top: mul(c, 1.15)}).out(); }
  for (let i = 0; i < 2; i++) g.in(0, 0, w + .046 + (1 - i) * .02).box(.1, H * (i ? .74 : .38), .024, {c: mul(c, 1.25), ao: .7}).out(); }
const FIN = {                     // finials: y from 0 up to about H; n 1 or 2
  A(g, H, n, h) { const k = H / .19; g.lathe([[.026, 0, mul(h.trim, .7)], [.03, .014], [.014, .026], [.01, .05 * k]], 6, {c: h.trim, g: .5}); const y = .05 * k, l = H - y, W = .03 * (n > 1 ? 1.15 : 1); g.lathe([[.012, y], [W, y + l * .26], [W * .82, y + l * .5], [W * .34, y + l * .78], [0, H]], 6, {c: (u, v) => mix('#2fb894', '#f4f0a0', Math.pow(v, .7)), g: .6});
    for (let i = 0; i < (n > 1 ? 4 : 3); i++) { g.in(0, y - .006, 0, i * TAU / (n > 1 ? 4 : 3) + .5); g.grid(2, 3, (u, v) => { const w = Math.sin(v * PI * .92 + .16) * .02 * (n > 1 ? 1.3 : 1), q = (u - .5) * 2; return [q * w, v * .05 * k * .55 + .012 * Math.sin(v * 3) - Math.abs(q) * .004, .01 + v * .045 - v * v * .004]; }, {c: (u, v) => mix('#2fb894', '#e8f0b4', v), g: .4}); g.grid(2, 3, (u, v) => { const w = Math.sin(v * PI * .92 + .16) * .02 * (n > 1 ? 1.3 : 1), q = (u - .5) * 2; return [q * w, v * .05 * k * .55 + .012 * Math.sin(v * 3) - Math.abs(q) * .004 - .001, .01 + v * .045 - v * v * .004]; }, {flip: true, c: '#1d7a5e'}); g.out(); }
    if (n > 1) for (const f of [.3, .62]) g.in(0, y * f, 0).lathe([[.012, 0], [.026, .006], [.012, .012]], 6, {c: '#d9a545', m: M.metal}).out(); },
  B(g, H, n, h) { const R = n > 1 ? .07 : .045, y = H - R * 1.12; g.lathe([[.028, 0, mul(h.trim, .6)], [.03, .012], [.012, .024], [.007, y - R * .8]], 7, {c: h.trim, g: .5}); if (n > 1) for (const f of [.3, .55]) g.in(0, y * f, 0).lathe([[.008, 0], [.026 - f * .014, .006], [.008, .012]], 7, {c: h.trim, g: .6}).out();
    const N = Q ? 14 : 9; g.grid(4, N, (u, v) => { const a = v * TAU, q = u * TAU, r = .0095 * (n > 1 ? 1.15 : 1), k = R + Math.cos(q) * r; return [Math.sin(a) * k, y + Math.cos(a) * k, Math.sin(q) * r]; }, {wrap: true, flip: true, c: '#e9c667', m: M.metal}); g.in(0, y, 0).ball(R * .56, 8, 6, {c: '#fff4fb', m: M.lamp, g: 1, x: () => g.mv}).out(); },
  C(g, H, n, h) { g.lathe([[.026, 0, mul(h.trim, .7)], [.03, .014], [.012, .026], [.009, H * .34]], 6, {c: h.trim, g: .5}); const y = H * .34, R = (H - y) * .5, N = Q ? 18 : 11, sp = []; for (let i = 0; i <= N; i++) { const f = i / N, a = f * TAU * 1.45 - .5, r = R * (1 - f * .86); sp.push([Math.sin(a) * r + R * .12, y + R - Math.cos(a) * r, 0]); } g.tube(sp, t => R * lerp(.34, .12, t), 5, {c: (u, v) => mix('#ffffff', h.trim, .25 + .75 * v), g: .7}); if (n > 1) for (const f of [.35, .7]) g.in(0, y * f, 0).lathe([[.01, 0], [.027, .006], [.01, .012]], 6, {c: '#f2ead6', g: .5}).out(); },
  D(g, H, n, h) { const o = {c: h.trim, m: M.metal}; g.lathe([[.03, 0, mul(h.trim, .6)], [.032, .016], [.016, .026]], 4, o); const k = n > 1 ? 4 : 2; for (let i = 0; i < k; i++) { const a = .02 + (H - .02) * i / (k + .35), b = .02 + (H - .02) * (i + 1.35) / (k + .35), r = lerp(.036, .02, i / k); g.lathe([[.006, a], [r, a + (b - a) * .18], [0, b]], 4, o); } }};
const FL = [{y: Y1[0], h: Y1[1] - Y1[0], e: .31, w: .172}, {y: Y1[1], h: Y1[2] - Y1[1], e: .278, w: .146}, {y: Y1[2], h: H2[0], e: .25, w: .128}, {y: Y1[2] + H2[0], h: H2[1], e: .222, w: .112}, {y: Y1[2] + H2[0] + H2[1], h: H2[2], e: .196, w: .097}], CROWN = {y: Y1[2], h: .275, e: .25, w: .128};
const eaveY = f => f.y + f.h * .56;
function floorOf(g, s, f, next, o) { storey(g, s, f, o); roof(g, s, f.e, eaveY(f), next.w + .03, f.y + f.h, {w: f.w + f.e * .1, yw: f.y + f.h * .69, gable: o.gable}); bells(g, s, f.e, eaveY(f) + (TW[s].plan === 'round' ? TW[s].lift : Math.max(0, TW[s].lift)) - .008, TW[s].plan === 'round' ? 6 : 4); }
function crownOf(g, s, f, o) { storey(g, s, f, o); roof(g, s, f.e, eaveY(f), .016, f.y + f.h, {w: f.w + f.e * .1, yw: f.y + f.h * .69, crown: true}); bells(g, s, f.e, eaveY(f) + (TW[s].plan === 'round' ? TW[s].lift : Math.max(0, TW[s].lift)) - .008, TW[s].plan === 'round' ? 6 : 4); }
function towerGeo(s, n) {
  const g = new Geo(), tall = n > 1, last = tall ? 5 : 2; g.move(tall ? MV.base2 : MV.base1, 0); plinth(g, s, FL[0].w);
  for (let i = 0; i < last; i++) { const f = FL[i], nx = FL[i + 1] || {w: CROWN.w * CS}; g.move(tall ? MV.g1 + i : MV.f1 + i, f.y); floorOf(g, s, f, nx, {door: i === 0, rail: i > 0, gable: s === 'D' ? (i % 2 === 0 ? 1 : 0) : 0}); }
  if (!tall) { g.move(MV.crown1, CROWN.y); crownOf(g, s, CROWN, {rail: true}); const y = CROWN.y + CROWN.h - .012; g.move(MV.fin1, y).in(0, y, 0); FIN[s](g, 1.05 - y, 1, HOUSE[s]); g.out(); }
  else { const y0 = FL[4].y + FL[4].h, c = {y: y0, h: CROWN.h * CS, e: CROWN.e * CS, w: CROWN.w * CS}; g.move(MV.crown2, y0); crownOf(g, s, c, {rail: true}); const y = y0 + c.h - .01; g.move(MV.fin2, y).in(0, y, 0); FIN[s](g, 1.75 - y, 2, HOUSE[s]); g.out(); }
  return g; }
function smallGeo(s) {            // for a village square: one storey and a crown, 0.7 high
  const g = new Geo(), f = {y: .05, h: .235, e: .225, w: .118}, c = {y: .285, h: .225, e: .19, w: .088}; g.move(MV.base1, 0); plinth(g, s, f.w); g.move(MV.f1, f.y); floorOf(g, s, f, c, {door: true, gable: s === 'D' ? 1 : 0}); g.move(MV.crown1, c.y); crownOf(g, s, c, {rail: true}); g.move(MV.fin1, .5).in(0, .5, 0); FIN[s](g, .2, 1, HOUSE[s]); g.out(); return g; }
for (const s of SEATS) { kind('T1' + s, () => towerGeo(s, 1)); kind('T2' + s, () => towerGeo(s, 2)); kind('TS' + s, () => smallGeo(s)); }
function makeTower(seat, small) {
  const o = new Thing(small ? 'TS' + seat : 'T1' + seat), i = SEATS.indexOf(seat); o.C = [1, 1, 1, i]; o.I = [1, -99, Math.random(), 1]; const hs = [];
  const halo = (y, s, a) => { const h = pick(o, 'halo', [0, y, 0, 0, s], HOUSE[seat].glow); h.C[3] = a; hs.push(h); return h; }; const low = halo(small ? .2 : .26, small ? .3 : .42, .2), top = halo(small ? .42 : .72, small ? .26 : .36, .24);
  const H = {obj: o, seat, height: small ? .7 : 1.05, stage(n, k = 1) { k = clamp(k); if (small) n = 1; const two = n > 1 && k > 0; if (n > 1 && !two) k = 1; const kd = small ? 'TS' + seat : (two ? 'T2' : 'T1') + seat; o.be(kd); o.I[0] = k; o.on = k > .001; H.height = small ? .7 * k : two ? lerp(1.05, 1.75, k) : 1.05 * k; low.on = o.on; top.on = o.on && k > .5; low.C[3] = .2 * (two ? 1 : k); top.position.y = small ? .42 : two ? lerp(.72, 1.2, k) : .72; top.scale.setScalar(small ? .26 : two ? lerp(.36, .5, k) : .36); return H; },
    tick() {}, ring() { o.I[1] = uni.time.value; return H; }, lit(k) { o.I[3] = k; for (const h of hs) h.I[3] = k; return H; }}; return H; }

// ===== plants: instanced per space (grain, iris) or per tree (maple); pictures of leaves, ears and blades are drawn on one small canvas =====
function drawAtlas() {
  const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n * 2; const x = cv.getContext('2d', {willReadFrequently: true}), R = rng(77);
  const leaf = (r, tone, hue) => { x.beginPath(); const L = 5; for (let i = 0; i <= L * 2; i++) { const a = -PI / 2 + (i / (L * 2) - .5) * PI * 1.72, k = i % 2 ? r * (1 - Math.abs(i / (L * 2) - .5) * .5) : r * .34; const px = Math.cos(a) * k, py = Math.sin(a) * k; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.lineTo(r * .05, r * .3); x.lineTo(r * .02, r * .62); x.lineTo(-r * .04, r * .62); x.lineTo(-r * .05, r * .3); x.closePath(); const v = tone; x.fillStyle = `rgb(${v | 0},${v * (.86 + hue * .12) | 0},${v * (.8 + hue * .05) | 0})`; x.fill(); x.strokeStyle = `rgba(255,235,215,.4)`; x.lineWidth = r * .035; for (let i = 1; i < L * 2; i += 2) { const a = -PI / 2 + (i / (L * 2) - .5) * PI * 1.72; x.beginPath(); x.moveTo(0, r * .15); x.lineTo(Math.cos(a) * r * .7, Math.sin(a) * r * .7); x.stroke(); } };
  const cell = (i, j, f) => { x.save(); x.beginPath(); x.rect(i * n, j * n, n, n); x.clip(); x.translate(i * n, j * n); f(); x.restore(); };
  cell(0, 0, () => { for (let i = 0; i < 46; i++) { const a = R() * TAU, d = Math.sqrt(R()) * n * .36, r = n * (.085 + R() * .055); x.save(); x.translate(n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d); x.rotate(a + PI / 2 + (R() - .5) * 1.6); x.scale(1, .75 + R() * .3); leaf(r, 95 + (i / 46) * 120 + R() * 40, R()); x.restore(); } });
  cell(1, 0, () => { for (let i = 0; i < 13; i++) { const x0 = n * (.5 + (R() - .5) * .5), top = n * (.09 + R() * .22), x1 = x0 + (x0 - n / 2) * .7 + (R() - .5) * n * .12, bend = (R() - .5) * n * .12, k = .74 + .26 * (i / 13), P = t => [lerp(lerp(x0, x0 + bend, t), lerp(x0 + bend, x1, t), t), lerp(n, top, t)];
    const gr = x.createLinearGradient(0, n, 0, top); gr.addColorStop(0, `rgb(${120 * k},${96 * k},${34 * k})`); gr.addColorStop(.55, `rgb(${205 * k},${158 * k},${54 * k})`); gr.addColorStop(1, `rgb(${244 * k},${206 * k},${112 * k})`); x.strokeStyle = gr; x.lineWidth = n * .017; x.beginPath(); for (let t = 0; t <= 1.001; t += .1) { const p = P(t); t ? x.lineTo(...p) : x.moveTo(...p); } x.stroke();
    if (R() < .7) { const p = P(.35 + R() * .25), s = R() < .5 ? -1 : 1; x.lineWidth = n * .016; x.beginPath(); x.moveTo(...p); x.quadraticCurveTo(p[0] + s * n * .07, p[1] - n * .13, p[0] + s * n * .15, p[1] - n * .06); x.stroke(); }
    for (let t = .69; t < 1; t += .036) for (const s of [-1, 1]) { const p = P(t); x.save(); x.translate(p[0] + s * n * .014, p[1]); x.rotate(s * .5 + (x1 - x0) / n); const v = lerp(.86, 1.06, (t - .69) / .3) * k; x.fillStyle = `rgb(${246 * v | 0},${204 * v | 0},${104 * v | 0})`; x.beginPath(); x.ellipse(0, 0, n * .0125, n * .024, 0, 0, TAU); x.fill(); x.strokeStyle = `rgba(255,232,160,.85)`; x.lineWidth = n * .006; x.beginPath(); x.moveTo(0, -n * .02); x.lineTo(s * n * .02, -n * .075); x.stroke(); x.restore(); } } });
  cell(0, 1, () => { for (let i = 0; i < 9; i++) { const f = (i + .5) / 9 - .5 + (R() - .5) * .06, x0 = n * (.5 + f * .34), x1 = n * (.5 + f * 1.25), top = n * (.05 + R() * .28 + Math.abs(f) * .25), w = n * (.024 + R() * .012), k = .7 + R() * .35; const gr = x.createLinearGradient(0, n, 0, top); gr.addColorStop(0, `rgb(${28 * k},${66 * k},${58 * k})`); gr.addColorStop(.5, `rgb(${62 * k},${128 * k},${112 * k})`); gr.addColorStop(1, `rgb(${134 * k},${186 * k},${148 * k})`); x.fillStyle = gr; const mx = lerp(x0, x1, .35), my = lerp(n, top, .6); x.beginPath(); x.moveTo(x0 - w, n); x.quadraticCurveTo(mx - w * 1.1, my, x1, top); x.quadraticCurveTo(mx + w * 1.1, my, x0 + w, n); x.fill(); x.strokeStyle = `rgba(190,225,190,.4)`; x.lineWidth = n * .006; x.beginPath(); x.moveTo(x0, n); x.quadraticCurveTo(mx, my, x1, top); x.stroke(); } });
  cell(1, 1, () => { x.translate(n / 2, n * .54); leaf(n * .46, 190, .5); });
  const im = x.getImageData(0, 0, n * 2, n * 2), d = im.data; // where nothing is drawn take the mean colour of that picture, so that small sizes don't get dark rims
  for (let qy = 0; qy < 2; qy++) for (let qx = 0; qx < 2; qx++) { let r = 0, g = 0, b = 0, s = 0; const each = f => { for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) f(((y + qy * n) * n * 2 + i + qx * n) * 4); }; each(o => { if (d[o + 3] > 200) { r += d[o]; g += d[o + 1]; b += d[o + 2]; s++; } }); r /= s; g /= s; b /= s; each(o => { if (d[o + 3] < 24) { d[o] = r; d[o + 1] = g; d[o + 2] = b; } }); }
  // rows upside down: v runs up
  const out = new Uint8Array(d.length); for (let qy = 0; qy < 2; qy++) for (let y = 0; y < n; y++) out.set(d.subarray((qy * n + n - 1 - y) * n * 8, (qy * n + n - y) * n * 8), (qy * n + y) * n * 8);
  const t = new T.DataTexture(out, n * 2, n * 2, T.RGBAFormat); t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; }

const TREE_R = .185;              // radius of the crown of a tree at size 1; its middle stands at .31
function treeGeo() {
  const g = new Geo(), R = rng(5), hi = Q > 0, cy = .3, lit = y => lerp(.4, 1.12, smooth(-1, .9, y));
  g.move(MV.tree, 0, 0, .1); g.tube([[0, -.01, 0], [.006, .1, .004], [-.004, .2, 0]], t => lerp(.021, .011, t), hi ? 5 : 3, {c: (u, v) => mix('#3a2a26', '#6a4a3c', v), m: M.bark, x: (u, v) => [MV.tree, 0, 0, v * .3]});
  if (hi) for (const a of [.6, 2.8, 4.7]) g.tube([[0, .13, 0], [Math.sin(a) * .1, .25, Math.cos(a) * .1]], t => lerp(.01, .004, t), 3, {c: '#4d3730', m: M.bark, x: (u, v) => [MV.tree, 0, 0, .25]});
  g.in(0, cy, 0).ball(TREE_R * .8, hi ? 8 : 6, hi ? 5 : 4, {sq: .86, cut: .82, m: M.crown, c: (u, v, p) => mul('#ffffff', .5 * lit(p[1] / TREE_R)), x: () => [MV.tree, 0, 0, .6]}).out();
  const N = hi ? 30 : 15, up = new T.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) { const h = 1 - (i + .5) / N * 1.5, a = i * 2.39996 + R() * .3, q = Math.sqrt(Math.max(0, 1 - h * h)), d = new T.Vector3(Math.cos(a) * q, h * .9, Math.sin(a) * q), r = TREE_R * (.86 + R() * .24), s = (hi ? .093 : .125) * (.85 + R() * .35), c = d.clone().multiplyScalar(r).add(new T.Vector3(0, cy, 0));
    const nn = d.clone().add(new T.Vector3((R() - .5) * .9, .35 + (R() - .5) * .5, (R() - .5) * .9)).normalize(), e = nn.clone().cross(Math.abs(nn.y) > .9 ? new T.Vector3(1, 0, 0) : up).normalize(), f = nn.clone().cross(e), t = R() * TAU, ca = Math.cos(t), sa = Math.sin(t), A = e.clone().multiplyScalar(ca).add(f.clone().multiplyScalar(sa)), B = f.clone().multiplyScalar(ca).sub(e.clone().multiplyScalar(sa)), nl = d.clone().add(new T.Vector3(0, .35, 0)).normalize(), k0 = g.p.length / 3, rx = R(), rz = R();
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = c.clone().addScaledVector(A, (u - .5) * 2 * s).addScaledVector(B, (v - .5) * 2 * s); g.vert([p.x, p.y, p.z], [nl.x, nl.y, nl.z], mul('#ffffff', lit((p.y - cy) / TREE_R / .9) * (.86 + R() * .22)), [u, v, M.leaf, 0], [MV.card, rx, rz, .7]); } g.i.push(k0, k0 + 1, k0 + 2, k0, k0 + 2, k0 + 3); }
  return g; }
function bedGrid(g, m, y, c, n) { g.move(MV.bed); g.grid(n, n, (u, v) => { const x = u - .5, z = .5 - v; return [x, y, z]; }, {c, m, nrm: () => [0, 1, 0], uv: (u, v) => [u, v]}); }
kind('litter', () => { const g = new Geo(); bedGrid(g, M.litter, .012, '#ffffff', 1); return g; }, {mat: 'plant', cast: false});
kind('tree', treeGeo, {mat: 'plant'});
function card(g, bx, bz, w, h, a, tilt, m, mv, y0, col, nrm) {   // a standing picture, tilted outward, of width w and height h
  const ca = Math.cos(a), sa = Math.sin(a), k = g.p.length / 3, tx = -sa * Math.sin(tilt) * h, tz = ca * Math.sin(tilt) * h, ty = Math.cos(tilt) * h; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) g.vert([bx + ca * (u - .5) * w + tx * v, y0 + ty * v, bz + sa * (u - .5) * w + tz * v], nrm || [sa * -.3, .9, ca * .3], mul(col, lerp(.55, 1.05, v)), [u, v, m, 0], [mv, bx, bz, v]); g.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
kind('grain', () => { const g = new Geo(), R = rng(9), hi = Q > 0, rows = 5; bedGrid(g, M.furrow, .008, '#6d4a22', 1);
  for (let r = 0; r < rows; r++) { const z = (r + .5) / rows - .5; g.grid(hi ? 4 : 2, 2, (u, v) => { const s = (v - .5) * 2; return [u - .5, .012 + (1 - s * s) * .055, z - s * .075]; }, {c: (u, v) => mul('#8a6428', v === .5 ? 1.1 : .7), m: M.furrow, uv: (u, v) => [u, v], x: () => [MV.bed]});
    const n = hi ? 13 : 7; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x = (i + .5) / n - .5; card(g, x, z + s * .016, .16 + R() * .03, .27 + R() * .05, (R() - .5) * .9 + (s > 0 ? 0 : PI), .24 + R() * .22, M.ear, MV.ear, .03, '#ffffff'); }
    if (hi) for (let i = 0; i < 6; i++) card(g, (i + R()) / 6 - .5, z, .15, .29, PI / 2 + (R() - .5) * .5, (R() - .5) * .5, M.ear, MV.ear, .03, '#fff2d8'); }
  return g; }, {mat: 'plant'});
kind('iris', () => { const g = new Geo(), R = rng(21), hi = Q > 0; bedGrid(g, M.pond, .01, '#ffffff', 1);
  const P = [], n = hi ? 5 : 4; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) P.push([(i + .5 + (j % 2 ? .22 : -.22)) / n - .5, (j + .5 + (R() - .5) * .3) / n - .5]);
  P.forEach(([x, z], i) => { const a = R() * TAU; for (let k = 0; k < (hi ? 2 : 1); k++) card(g, x + (R() - .5) * .05, z + (R() - .5) * .05, .19, .27 + R() * .06, a + k * 1.7, .16 + R() * .2, M.blade, MV.blade, .0, '#ffffff'); bloom(g, x + (R() - .5) * .05, z + (R() - .5) * .05, .24 + R() * .1, R, hi, i); }); return g; }, {mat: 'plant'});
function bloom(g, x, z, h, R, hi, i) {                      // an iris: three broad petals falling outward, three standing
  const a0 = R() * TAU, s = .92 + R() * .3, deep = mix('#4a35c8', '#7a4fe0', R()), pale = mix('#8f86f2', '#c3a2ff', R()), mv = f => [MV.bloom, x, z, f]; g.in(x, h, z);
  for (let k = 0; k < 3; k++) { const a = a0 + k * TAU / 3, sa = Math.sin(a), ca = Math.cos(a), W = [.012, .043, .034, .008], L = [.004, .04, .072, .088], Y = [.0, .012, -.012, -.044], n = hi ? 3 : 2, id = hi ? [0, 1, 2, 3] : [0, 1, 3];
    g.grid(1, n, (u, v) => { const j = id[Math.round(v * n)], q = (u - .5) * 2 * W[j] * s, l = L[j] * s; return [sa * l + ca * q, Y[j] * s - Math.abs(u - .5) * .008, ca * l - sa * q]; }, {flip: true, m: M.petal, c: (u, v) => v < .1 ? C('#ffd45a') : v < .5 ? mix(deep, '#efe6ff', .25) : mix(pale, deep, .35 + .3 * v), nrm: (u, v) => [sa * .35 * v, 1, ca * .35 * v], uv: (u, v) => [u, v], x: () => mv(.95)}); }
  for (let k = 0; k < 3; k++) { const a = a0 + PI / 3 + k * TAU / 3, sa = Math.sin(a), ca = Math.cos(a); g.grid(1, 1, (u, v) => { const q = (u - .5) * 2 * lerp(.01, .026, v) * s, l = lerp(.004, .03, v) * s; return [sa * l + ca * q, v * .05 * s, ca * l - sa * q]; }, {flip: true, m: M.petal, c: (u, v) => mix(deep, pale, .3 + .7 * v), nrm: () => [sa * .5, .8, ca * .5], uv: (u, v) => [u, v], x: () => mv(1)}); }
  g.out(); }
const REDS = ['#c8251c', '#d9402a', '#b51a24', '#e2563a', '#e8743a', '#cf2f2f', '#d84a3f', '#f08a3c'];
function plants(plant) {
  const grp = new T.Group(), names = plant === 1 ? ['litter', 'tree'] : [plant === 2 ? 'grain' : 'iris'], L = names.map(() => []), at = new Map(), meshes = []; grp.name = 'eaves plants ' + plant; const key = (x, z) => Math.round(x * 100) + ',' + Math.round(z * 100), mt = [];
  const one = (i, x, y, z, ry, s, I, tint, k) => { L[i].push([x, y, z, ry, s, I, tint]); const e = at.get(k) || at.set(k, []).get(k); e.push([i, L[i].length - 1]); };
  const setI = (x, z, q, v) => { for (const [i, j] of at.get(key(x, z)) || []) { L[i][j][5][q] = v; const m = meshes[i]; if (m && j < m.count) { const a = m.geometry.attributes.aI; a.array[j * 4 + q] = v; a.needsUpdate = true; } } };
  return {obj: grp, plant,
    add(x, z, seed = 1, mask = 0, o = {}) { const R = rng(seed * 7.13 + 3 | 0), k = key(x, z), w = mask + (o.tower ? 240 : 0), g = o.grow == null ? 1 : o.grow, gy = +o.grey || 0; if (at.has(k)) return;
      if (plant !== 1) { const c = R(); one(0, x, 0, z, plant === 3 ? 0 : 0, 1, [g, c, gy, w], [x, z, 1, 0], k); return; }
      one(0, x, 0, z, 0, 1, [g, R(), gy, w], [x, z, 1, 0], k); const E = b => mask & b;
      const tree = (dx, dz, s) => { const c = C(REDS[R() * REDS.length | 0]), v = .85 + R() * .3; one(1, x + dx, 0, z + dz, R() * TAU, [s * (.94 + R() * .12), s * (.92 + R() * .16), s], [g, R(), gy, w], [c[0] * v, c[1] * v, c[2] * v, Math.hypot(dx, dz)], k); }, j = a => (R() - .5) * a;
      const c = .245; for (const [a, b, e, f] of [[-1, -1, 4, 8], [1, -1, 1, 8], [-1, 1, 4, 2], [1, 1, 1, 2]]) tree(a * (E(e) ? .27 : c) + j(.07), b * (E(f) ? .27 : c) + j(.07), .84 + R() * .3); tree(j(.08), j(.08), .78 + R() * .34);
      if (E(1)) tree(.5 + j(.05), j(.3), .72 + R() * .3); if (E(2)) tree(j(.3), .5 + j(.05), .72 + R() * .3); },
    clear() { for (const l of L) l.length = 0; at.clear(); for (const m of meshes) if (m) m.count = 0; },
    commit() { names.forEach((nm, i) => { const n = L[i].length; let m = meshes[i]; if (!m || m.instanceMatrix.count < n) { if (m) dropMesh(m); if (!n) return; m = meshes[i] = instanced(KINDS[nm], Math.max(4, Math.ceil(n * 1.4))); grp.add(m); } const M4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), up = new T.Vector3(0, 1, 0), I = m.geometry.attributes.aI, B = m.geometry.attributes.aT;
      L[i].forEach(([x, y, z, ry, sc, a, t], j) => { M4.compose(p.set(x, y, z), q.setFromAxisAngle(up, ry), typeof sc === 'number' ? s.setScalar(sc) : s.set(...sc)); M4.toArray(m.instanceMatrix.array, j * 16); I.array.set(a, j * 4); B.array.set(t, j * 4); }); m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = I.needsUpdate = B.needsUpdate = true; }); },
    grow(x, z, k) { setI(x, z, 0, clamp(k)); }, grey(x, z, g) { setI(x, z, 2, clamp(g)); },
    clearing(x, z, k) { for (const [i, j] of at.get(key(x, z)) || []) { const v = L[i][j][5][3] % 16 + 16 * Math.round(clamp(k) * 15); setI(x, z, 3, v); break; } },
    get tris() { return meshes.reduce((a, m) => a + (m ? m.count * m.geometry.index.count / 3 : 0), 0); }}; }

// ===== villages, crags, reeds, wind gates, boats, lanterns, birds and fish =====
const rr = (a, W, D, p = .42) => { const c = Math.cos(a), s = Math.sin(a); return [Math.sign(s) * Math.pow(Math.abs(s), p) * W, Math.sign(c) * Math.pow(Math.abs(c), p) * D]; };   // a rounded rectangle
function thatch(g, W, D, y0, h, ridge, o = {}) {           // a soft, thick straw roof on a rounded rectangle, up to a ridge of half-length `ridge` along x
  const n = Q ? 18 : 12, V = Q ? [0, .3, .62, .88, 1] : [0, .45, 1], th = o.th || .02, c = o.c || '#c8a263', pt = (u, v) => { const k = Math.pow(v, 1.18), W1 = lerp(W, ridge, k), D1 = lerp(D, .012, k), [x, z] = rr(u * TAU, W1, D1, lerp(.45, .7, v)); return [x, y0 + h * (Math.pow(v, .92)) + (o.sag || .008) * Math.pow(Math.abs(x) / W, 2) * v, z]; };
  g.grid(n, 0, pt, {vs: V, wrap: true, m: M.thatch, g: (u, v) => v, c: (u, v, p) => mul(mix(c, '#8d7a58', smooth(.5, 1, v) * .5), lerp(.94, 1.12, v)), uv: (u, v, p) => [Math.abs(p[0]) > Math.abs(p[2]) * W / D ? p[2] : p[0], v * Math.hypot(D, h)]});
  g.grid(n, 1, (u, v) => { const p = pt(u, 0); return [p[0] * (1 - v * .05), p[1] - v * th, p[2] * (1 - v * .05)]; }, {wrap: true, flip: true, c: (u, v) => mul(c, v ? .42 : .8), m: M.thatch, uv: (u, v) => [u * .9, v * .02]});
  g.grid(n, 1, (u, v) => { const p = pt(u, 0); return v ? [p[0] * .5, y0 + .012, p[2] * .5] : [p[0] * .95, p[1] - th, p[2] * .95]; }, {wrap: true, flip: true, c: mul('#6b4a2c', .8)});
  g.tube([[-ridge - .012, y0 + h + .006, 0], [0, y0 + h - .002, 0], [ridge + .012, y0 + h + .006, 0]], .0125, 5, {c: '#a98a52', m: M.thatch, g: 0, uv: (u, v) => [u * .1, v * .1]}); if (Q) for (const x of [-.7, 0, .7]) g.in(x * ridge, y0 + h - .012, 0).box(.009, .03, .036, {c: '#7a5a34'}).out(); }
function shed(g, W, D, y0, h, c, o = {}) {                 // a tiled gable roof along x
  for (const s of [-1, 1]) g.grid(Q ? 4 : 2, Q ? 3 : 1, (u, v) => [lerp(-W, W, u), y0 + h * Math.pow(v, 1.25) + .016 * Math.pow(Math.abs(u - .5) * 2, 3), s * D * (1 - v)], {flip: s < 0, m: M.tile, g: 0, c: (u, v) => mul(c, lerp(.92, 1.12, v)), uv: (u, v) => [lerp(-W, W, u), .03 + v * Math.hypot(D, h)], x: () => [0, 0, 0, 1]});
  for (const s of [-1, 1]) g.grid(1, 1, (u, v) => [lerp(-W, W, u), y0 + .016 - v * .012, s * D], {flip: s > 0, c: mul(c, .55)}); for (const s of [-1, 1]) g.grid(1, 1, (u, v) => [s * W * .86, y0 + v * h * .92, (u - .5) * 2 * D * .8 * (1 - v)], {flip: s > 0, c: '#d9c6a0'}); g.in(0, y0 + h - .004, 0).box(W * 2 + .01, .016, .02, {c: mul(c, .7), ao: 1}).out(); }
function walls(g, W, D, H, c, o = {}) { const t = '#5b3a25'; g.box(W * 2, H, D * 2, {c, ao: .55, no: 'bt'}); if (Q) for (const [x, z] of [[-W, D], [W, D], [W, -D], [-W, -D]]) g.in(x, 0, z).box(.014, H, .014, {c: t, no: 'bt'}).out();
  const pane = (x, y, z, ry, w, h, id) => g.in(x, y, z, ry).grid(1, 1, (u, v) => [(u - .5) * w, v * h, 0], {c: t, m: M.window, g: id}).out(); const y = H * .32, h = H * .46;
  g.in(o.door || 0, 0, D + .0015).grid(1, 1, (u, v) => [(u - .5) * .038, v * H * .76, 0], {c: '#4a2c1c', m: M.window, g: .77}).out(); for (const x of W > .09 ? [-.62, .62] : [.58]) pane(x * W, y, D + .001, 0, .04, h, x + 2); pane(W + .001, y, 0, PI / 2, .046, h, 3); pane(-W - .001, y, 0, -PI / 2, .046, h, 4); pane(.2 * W, y, -D - .001, PI, .046, h, 5); }
kind('hutA', () => { const g = new Geo(); walls(g, .092, .064, .07, '#e8d3aa'); thatch(g, .128, .1, .06, .1, .058); if (Q) g.in(.05, .1, -.02).box(.02, .06, .02, {c: '#8a7d6e', m: M.stone}).out(); return g; });
kind('hutB', () => { const g = new Geo(); walls(g, .062, .056, .062, '#e2c79b'); thatch(g, .094, .088, .054, .092, .022, {c: '#d4ae6c'}); return g; });
kind('hutC', () => { const g = new Geo(); walls(g, .074, .058, .098, '#efe2c6'); shed(g, .1, .084, .09, .062, '#54707e'); g.in(0, .046, .058).box(.13, .006, .03, {c: '#54707e', ao: .7}).out(); return g; });
kind('hutD', () => { const g = new Geo(); walls(g, .06, .05, .056, '#d8b98a'); shed(g, .08, .076, .05, .05, '#a2624a'); return g; });
kind('lampPost', () => { const g = new Geo(); g.tube([[0, 0, 0], [0, .09, 0], [.012, .115, 0], [.03, .118, 0]], .0045, 4, {c: '#4a3324'}); g.in(.03, .088, 0).ball(.0145, 6, 5, {sq: 1.25, c: '#ffe3ae', m: M.lamp, g: 1}).out(); return g; });
kind('well', () => { const g = new Geo(); g.lathe([[.034, 0, '#6f6a60'], [.032, .03, '#a49d8e'], [.024, .03, '#b8b1a0'], [.022, .012, '#1c2a30'], [0, .012, '#1c3a44']], 8, {m: M.stone, uv: (u, v) => [u * .3, v * .06]}); for (const s of [-1, 1]) g.in(s * .03, 0, 0).box(.007, .075, .007, {c: '#5b3a25'}).out(); g.in(0, .068, 0); shed(g, .045, .03, 0, .022, '#8a6a44'); g.out(); return g; });
kind('stack', () => { const g = new Geo(); for (const [x, y, z, r] of [[0, 0, 0, 0], [.028, 0, .006, .4], [.012, .022, .003, .2]]) g.in(x, y, z, r).box(.026, .022, .026, {c: '#a87b4a', m: M.wood, top: '#c49a62'}).out(); g.in(-.034, 0, .004).lathe([[.012, 0, '#6d4326'], [.016, .014, '#8a5a34'], [.012, .028, '#7a4c2a'], [0, .027, '#3a2618']], 7).out(); return g; });
kind('bush', () => { const g = new Geo(); for (const [x, z, r] of [[0, 0, .036], [.034, .012, .026], [-.018, .028, .024]]) g.in(x, r * .55, z).ball(r, 7, 5, {sq: .85, cut: .8, m: M.pine, c: (u, v, p) => mix('#1d3b1e', '#5f8a3a', smooth(-.8, 1, p[1] / r)), uv: (u, v) => [u * .4, v * .4], bump: (a, b) => 1 + .12 * Math.sin(a * 3 + b * 5)}).out(); return g; });
kind('fence', () => { const g = new Geo(); for (let i = 0; i < 4; i++) g.in(-.06 + i * .04, 0, 0).box(.006, .034, .006, {c: '#7d5b3a'}).out(); g.in(0, .022, 0).box(.13, .005, .004, {c: '#96714a', ao: 1}).out(); return g; });
kind('stall', () => { const g = new Geo(); for (const [x, z] of [[-.034, .022], [.034, .022], [-.034, -.022], [.034, -.022]]) g.in(x, 0, z).box(.005, z > 0 ? .055 : .066, .005, {c: '#5b3a25'}).out(); g.in(0, .02, 0).box(.07, .006, .042, {c: '#b98a55', ao: .7}).out(); g.grid(4, 1, (u, v) => [lerp(-.044, .044, u), lerp(.055, .068, v) - .006 * Math.sin(u * PI), lerp(.036, -.03, v)], {c: '#efe3c8', m: M.cloth, g: 1, uv: (u, v) => [u * .42, v]}); g.grid(4, 1, (u, v) => [lerp(-.044, .044, u), lerp(.055, .068, v) - .006 * Math.sin(u * PI) - .002, lerp(.036, -.03, v)], {flip: true, c: '#a89878'}); for (let i = 0; i < 4; i++) g.in(-.026 + i * .017, .026, .006).ball(.007, 5, 3, {c: ['#d8632f', '#e0a93a', '#b3352a', '#8a9a3a'][i]}).out(); return g; });
kind('bunting', () => { const g = new Geo(); for (const s of [-1, 1]) g.in(s * .1, 0, 0).box(.006, .125, .006, {c: '#5b3a25'}).out(); const P = Array.from({length: 7}, (_, i) => { const t = i / 6; return [lerp(-.1, .1, t), .12 - .026 * Math.sin(t * PI), 0]; }); g.tube(P, .0016, 3, {c: '#efe3c8'}); for (let i = 0; i < 6; i++) { const x = (P[i][0] + P[i + 1][0]) / 2, y = (P[i][1] + P[i + 1][1]) / 2; for (const f of [false, true]) g.grid(1, 1, (u, v) => [x + (u - .5) * .02 * (1 - v * .9), y - v * .026, 0], {flip: !f, c: '#efe3c8', m: M.cloth, g: 1, x: (u, v) => [MV.cloth, 0, v * .02, i]}); } return g; });
function pave(n) { return () => { const g = new Geo(), R = rng(31 + n), N = 30, W = n > 1 ? .96 : .465, D = .465, cx = 0; const ring = (u, k, y) => { const a = u * TAU, [x, z] = rr(a, W, D, .5), j = 1 - .05 * (.5 + .5 * Math.sin(a * 5 + n)) - .035 * Math.sin(a * 9 + 2); return [cx + x * k * j, y, z * k * j]; };
  g.grid(N, 0, (u, v) => ring(u, v < .02 ? 1.02 : v < .5 ? .955 : v < .9 ? .55 : .001, v < .02 ? -.004 : .012), {vs: [0, .3, .6, 1], wrap: true, m: M.cobble, c: (u, v) => v < .1 ? C('#6d6a4a') : v < .5 ? C('#a39a80') : C('#c4b697')}); return g; }; }
kind('pave1', pave(1), {cast: false}); kind('pave2', pave(2), {cast: false});
const SLOTS1 = [[-.315, -.33, .35, 'ACB'], [.02, -.385, 0, 'BAD'], [.33, -.3, -.5, 'CAB'], [-.375, .0, 1.35, 'BDA'], [.38, .05, -1.4, 'DBA'], [-.29, .345, 2.5, 'DB'], [.3, .36, -2.4, 'BD']];
const SLOTS2 = [[-.83, -.31, .6, 'ACB'], [-.47, -.39, 0, 'BAD'], [-.1, -.36, -.2, 'CAB'], [.24, -.375, .1, 'ACB'], [.6, -.35, -.1, 'CAB'], [.86, -.16, -1.3, 'DBA'], [.44, -.03, .15, 'ACA'], [.8, .24, -2.2, 'BDA'], [.48, .36, 3.0, 'CDB'], [.12, .345, 2.9, 'BD'], [-.8, .35, 2.5, 'DB'], [-.885, .02, 1.45, 'BD']];
function village(cells, seed = 1) {
  const g = new T.Group(), R = rng(seed * 31 + 7 | 0), at = (Array.isArray(cells) ? cells : [cells]).map(c => typeof c === 'number' ? [c % 12, c / 12 | 0] : Array.isArray(c) ? c : [c.x || 0, c.z || c.y || 0]), two = at.length > 1, dx = two ? at[1][0] - at[0][0] : 0, dz = two ? at[1][1] - at[0][1] : 0, all = [], smoke = [], tinted = [];
  g.name = 'eaves village'; const mid = new T.Group(); mid.position.set(dx / 2, 0, dz / 2); mid.rotation.y = two ? -Math.atan2(dz, dx) : 0; g.add(mid); const add = (k, P, tint) => { const t = pick(mid, k, P, tint); t.I[2] = R(); all.push(t); return t; };
  add(two ? 'pave2' : 'pave1', [0, 0, 0, two || R() < .5 ? 0 : PI / 2, 1]); const mir = !two && R() < .5 ? -1 : 1, S = (two ? SLOTS2 : SLOTS1).slice(), skip = two ? [3 + (R() * 2 | 0), 9 + (R() * 2 | 0)] : [5 + (R() * 2 | 0)];
  S.forEach(([x, z, r, kinds], i) => { const X = x * mir + (R() - .5) * .04, Z = z + (R() - .5) * .03, ry = r * mir + (R() - .5) * .35; if (skip.includes(i)) { add(['stall', 'stack', 'well'][R() * 3 | 0], [X * .92, .01, Z * .92, ry, 1]); if (R() < .6) add('bush', [X * 1.1, .005, Z * 1.08, R() * 6, .9]); return; }
    const k = kinds[Math.min(kinds.length - 1, R() * kinds.length | 0)], s = .92 + R() * .2; add('hut' + k, [X, .008, Z, ry, [s, s * (.94 + R() * .16), s]]); if ((k === 'A' || k === 'B') && smoke.length < (two ? 3 : 2) && R() < .6) { const c = new T.Vector3(X, .17 * s, Z); const q = add('smoke', [c.x, c.y, c.z, 0, 1]); q.I[3] = 1; smoke.push(c.applyEuler(mid.rotation).add(mid.position)); }
    if (R() < .7) add(R() < .55 ? 'bush' : R() < .5 ? 'stack' : 'fence', [X + (R() < .5 ? -1 : 1) * .12 * (R() * .4 + .8), .006, Z + (Z < 0 ? .07 : -.02) * (R()), R() * 6, .7 + R() * .4]); });
  const lamps = two ? [[-.72, -.18], [-.27, -.2], [.18, .06], [.7, .04]] : [[-.21, -.17], [.2, -.19], [.17, .24]]; for (const [x, z] of lamps) { const l = add('lampPost', [x * mir, .008, z, R() * 6, 1], '#ffd08a'); tinted.push(l); const h = add('halo', [x * mir, .1, z, 0, .2], '#ffb45a'); h.C[3] = .5; tinted.push(h); }
  const b = add('bunting', [two ? -.12 : -.24 * mir, .008, two ? .2 : .19, two ? .3 : .9 * mir, 1], '#efe3c8'); tinted.push(b); const glowH = add('halo', [0, .08, 0, 0, two ? .75 : .5], '#ff9a40'); glowH.C[3] = .16;
  const H = {obj: g, smoke, spot: new T.Vector3(0, .012, 0), glow(k) { for (const t of all) if (t.kind !== 'smoke') t.I[3] = k; return H; }, own(s) { const c = s == null ? null : HOUSE[s]; for (const t of tinted) { const a = t.C[3]; t.tint(!c ? t.kind === 'halo' ? '#ffb45a' : t.kind === 'bunting' ? '#efe3c8' : '#ffd08a' : t.kind === 'bunting' ? (s === 'D' ? c.trim : c.roof) : s === 'D' ? c.trim : c.glow, t.kind === 'halo' ? a : c ? .75 : 1); } return H; }}; H.glow(1); return H; }

function pine(g, x, y, z, s, R) { g.in(x, y, z, R() * 6, s, (R() - .5) * .12, (R() - .5) * .12); g.tube([[0, -.02, 0], [0, .05, 0]], .008, 4, {c: '#4a342a', x: () => [MV.sway, 0, 0, 0]}); const L = Q ? 4 : 3; for (let i = 0; i < L; i++) { const t = i / L, r = lerp(.062, .022, t), y0 = .03 + t * .125, h = .07 - t * .012; g.grid(Q ? 8 : 6, 1, (u, v) => { const a = u * TAU + i, k = v ? 0 : r * (1 + .16 * Math.cos(a * 4 + i)); return [Math.sin(a) * k, y0 + (v ? h : -.008 * (1 + Math.cos(a * 4 + i))), Math.cos(a) * k]; }, {wrap: true, m: M.pine, c: (u, v) => v ? mix('#2f6248', '#5d9a68', t) : mul('#1f4a3a', .8 + t * .5), uv: (u, v) => [u * .4, v * .1], x: (u, v, p) => [MV.sway, 0, p[1] * .35, 0]}); } g.out(); }
function cragGeo(k) { return () => { const g = new Geo(), R = rng(100 + k * 17), hi = Q > 0, mass = [[[0, 0, .34, .5], [.2, .16, .22, .28], [-.24, .14, .2, .22]], [[-.1, -.06, .3, .56], [.2, .02, .25, .38], [.02, .24, .22, .2]], [[.08, -.08, .3, .44], [-.2, .06, .26, .34], [.16, .22, .2, .18]]][k];
  for (const [x, z, r, h] of mass) { const s1 = R() * 9, n = hi ? 11 : 8, V = hi ? [0, .22, .5, .74, .9, 1] : [0, .4, .8, 1]; g.in(x, -.02, z, R() * 6); g.grid(n, 0, (u, v) => { const a = u * TAU, nz = .76 + .3 * Math.sin(a * 2 + s1) * .5 + .22 * Math.sin(a * 3.0 + s1 * 2 + v * 2.2) + .1 * Math.sin(a * 5 + v * 7), q = r * nz * (v < .85 ? lerp(1, .6, Math.pow(v / .85, 1.25)) : lerp(.6, 0, (v - .85) / .15) * .9), y = h * (v < .85 ? v / .85 * .86 : lerp(.86, 1, (v - .85) / .15)) * (1 + .07 * Math.sin(a * 2 + s1)); return [Math.sin(a) * q, y, Math.cos(a) * q]; }, {vs: V, wrap: true, m: M.rock, c: (u, v) => v > .86 ? C('#6f8f4a') : mix('#5d5a5e', '#a9a197', Math.pow(v, .8))}); g.out(); }
  const spots = [[[.02, .47, .02, 1.05], [-.12, .42, .04, .8], [.2, .24, .18, .85], [-.26, .19, .16, .8], [.1, .4, -.12, .75], [.32, .02, .02, .6]], [[-.1, .52, -.05, 1], [-.2, .42, .06, .8], [.2, .35, .03, .95], [.05, .17, .26, .8], [.3, .1, .16, .65]], [[.08, .41, -.08, 1.05], [.2, .32, 0, .8], [-.2, .31, .06, .95], [-.3, .16, .14, .7], [.18, .15, .23, .75]]][k]; for (const [x, y, z, s] of spots) pine(g, x, y - .02, z, s, R); return g; }; }
for (let k = 0; k < 3; k++) kind('crag' + k, cragGeo(k));
const wrap = t => { const g = new T.Object3D(); g.add(t); g.obj = g; g.thing = t; return g; };      // so that whoever places it may turn it without undoing its own turn
function crag(seed = 0) { const R = rng(seed + 3 | 0), t = new Thing('crag' + (R() * 3 | 0)); t.rotation.y = R() * TAU; const s = .92 + R() * .16; t.scale.set(s, .9 + R() * .3, s); t.I[2] = R(); return wrap(t); }
function reedGeo(k) { return () => { const g = new Geo(), R = rng(60 + k), n = Q ? 15 : 8; for (let i = 0; i < n; i++) { const a = R() * TAU, d = Math.sqrt(R()) * .1, h = .12 + R() * .14, b = R() * TAU, l = .03 + R() * .05, w = .006, x = Math.sin(a) * d, z = Math.cos(a) * d, bx = Math.sin(b), bz = Math.cos(b), head = i % 4 === 0; const c0 = mix('#2c4a2c', '#4d6b34', R()), c1 = mix('#9fb05a', '#c9c07a', R());
    for (const f of [false, true]) g.grid(1, 2, (u, v) => { const q = (u - .5) * 2 * w * (1 - v * .85); return [x + bx * l * v * v + bz * q, h * v, z + bz * l * v * v - bx * q]; }, {flip: f, c: (u, v) => mix(c0, c1, v), nrm: () => [bx * .3, .9, bz * .3], x: (u, v) => [MV.sway, 0, v * v * 1.1, 0]}); if (head) g.in(x + bx * l * .8, h * .92, z + bz * l * .8).lathe([[.002, -.02], [.009, -.012], [.009, .022], [.002, .034]], 5, {c: '#6d4426', x: () => [MV.sway, 0, .9, 0]}).out(); }
  if (k) for (let i = 0; i < 3; i++) { const a = R() * TAU, d = .1 + R() * .06, r = .024 + R() * .014; g.in(Math.sin(a) * d, .004 + i * .001, Math.cos(a) * d, R() * 6).grid(7, 1, (u, v) => { const q = .35 + u * (TAU - .7); return [Math.sin(q) * r * v, .001 * v, Math.cos(q) * r * v]; }, {flip: true, c: (u, v) => mix('#5b8f4a', '#33663c', v), g: .3}).out(); }
  return g; }; }
kind('reeds0', reedGeo(0), {cast: false}); kind('reeds1', reedGeo(1), {cast: false});
function reeds(seed = 0) { const R = rng(seed + 5 | 0), t = new Thing('reeds' + (R() < .5 ? 0 : 1)); t.rotation.y = R() * TAU; t.scale.setScalar(.85 + R() * .35); t.I[2] = R(); return wrap(t); }
kind('gate', () => { const g = new Geo(), R = .245, cy = .36, N = Q ? 28 : 16, wood = '#f1e4c6'; g.lathe([[.085, 0, '#5c5a52'], [.075, .022, '#a09a8a'], [.05, .024, '#b9b2a0'], [.042, .05, '#a8a190'], [0, .052, '#c4bda9']], 9, {m: M.stone, uv: (u, v) => [u * .5, v * .08]}); g.move(MV.hoop); g.in(0, .04, 0).box(.022, .08, .022, {c: '#7a5636', tw: .8, td: .8}).out();
  const hoop = (R, r, y, c, m, n = N) => g.grid(4, n, (u, v) => { const a = v * TAU, q = u * TAU, k = R + Math.cos(q) * r; return [Math.sin(a) * k, y + Math.cos(a) * k, Math.sin(q) * r]; }, {wrap: true, flip: true, c, m}); hoop(R, .011, cy, wood, M.wood); hoop(R - .03, .0035, cy, '#d9a545', M.metal); hoop(.03, .004, cy, '#d9a545', M.metal, 10);
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6; g.tube([[Math.sin(a) * .03, cy + Math.cos(a) * .03, 0], [Math.sin(a) * (R - .03), cy + Math.cos(a) * (R - .03), 0]], .0022, 3, {c: '#d9a545'}); }
  g.move(MV.spin, cy); const sail = ['#e7775a', '#f3d27a', '#59b6a8', '#e7775a', '#f3d27a', '#59b6a8']; for (let i = 0; i < 6; i++) { const a = i * TAU / 6; for (const f of [false, true]) g.in(0, cy, .012, 0, 1, 0, -a).grid(1, 2, (u, v) => { const w = .006 + .052 * Math.sin(Math.min(1, v * 1.15) * PI * .62); return [u * w, .02 + v * .135, .001 + u * .02]; }, {flip: f, c: (u, v) => mul(sail[i], lerp(.8, 1.1, v)), m: M.paper}).out(); } g.in(0, cy, .018).ball(.014, 6, 4, {c: '#e9c667', m: M.metal}).out();
  const rib = ['#e7775a', '#59b6a8', '#f3d27a', '#8f86f2', '#e7775a']; rib.forEach((c, i) => { const a = -1.15 + i * .575, x = Math.sin(a) * R, y = cy + Math.cos(a) * R, L = .2 + .05 * (i % 2), n = Q ? 7 : 4; for (const f of [false, true]) g.grid(1, n, (u, v) => [x + (u - .5) * .004, y - v * L * .8, (u - .5) * .022], {flip: f, c: (u, v) => mul(c, 1.05 - .15 * v), m: M.paper, x: (u, v) => [MV.cloth, 0, v * L, i * 1.7]}); }); return g; });
function gate() { const t = new Thing('gate'), H = {obj: t, tick(dt = .016) { const w = uni.wind.value; H.v = (H.v || 0) + ((.6 + w * 3 + (H.o || 0) * 16) - (H.v || 0)) * Math.min(1, dt * 3); t.I[0] += H.v * dt; H.o = Math.max(0, (H.o || 0) - dt * .7); t.I[1] = H.o * 1.6; }, open() { H.o = 1; return H; }}; t.I[0] = Math.random() * 6; return H; }
kind('boat', () => { const g = new Geo(), L = .23, hull = (t, k) => { const s = Math.pow(Math.sin(clamp(t * .92 + .04) * PI), .62); return [k * .056 * s, .012 + .05 * Math.pow(Math.abs(t - .5) * 2, 2.6), lerp(-L, L, t)]; }, n = Q ? 10 : 6; for (const [f, sc, y] of [[false, 1, 0], [true, .86, .004]]) g.grid(6, n, (u, v) => { const q = (u - .5) * PI, [w, top, z] = hull(v, 1); return [Math.sin(q) * w * sc, top + .03 - Math.cos(q) * (.036 * sc) - (f ? 0 : .0), z * sc]; }, {flip: f, c: (u, v) => mul(f ? '#a87b4a' : '#6b3f28', .6 + .7 * Math.abs(u - .5) * 2), m: M.wood, uv: (u, v) => [v * .4, u * .1]});
  for (const s of [-1, 1]) g.tube(Array.from({length: n + 1}, (_, i) => { const [w, y, z] = hull(i / n, s); return [w, y + .031, z]; }), .005, 4, {c: '#e0c48a'}); for (const z of [-.1, .02, .12]) g.in(0, .032, z).box(.085, .006, .02, {c: '#c49a62', ao: 1}).out();
  g.grid(6, 1, (u, v) => { const a = (u - .5) * PI; return [Math.sin(a) * .05, .04 + Math.cos(a) * .06, lerp(-.09, .03, v)]; }, {flip: true, c: (u, v) => mix('#c9a869', '#8d6d3e', Math.abs(u - .5) * 2), m: M.thatch, uv: (u, v) => [v * .12, u * .2]}); g.grid(6, 1, (u, v) => { const a = (u - .5) * PI; return [Math.sin(a) * .047, .04 + Math.cos(a) * .056, lerp(-.09, .03, v)]; }, {c: '#6a4c2c'});
  g.tube([[0, .05, .19], [0, .16, .2], [0, .17, .215]], .004, 4, {c: '#5b3a25'}); g.in(0, .142, .218).ball(.016, 7, 5, {sq: 1.2, c: '#ffcf86', m: M.lamp, g: 1}).out(); return g; });
function boat() { const t = new Thing('boat'), h = pick(t, 'halo', [0, .14, .218, 0, .24], '#ffb45a'); h.C[3] = .7; return t; }
kind('lantern', () => { const g = new Geo(); g.grid(Q ? 10 : 7, 5, (u, v) => { const a = u * TAU, r = .034 * Math.pow(Math.sin((.14 + v * .72) * PI), .6); return [Math.sin(a) * r, v * .062, Math.cos(a) * r]; }, {wrap: true, c: '#ffffff', m: M.lamp, g: (u, v) => 1 - v * .5, uv: (u, v) => [u, v * .62]}); g.lathe([[.018, -.006, '#6b4326'], [.02, .004, '#6b4326']], 7); g.in(0, .06, 0).lathe([[.02, 0, '#6b4326'], [.018, .008, '#8a5a34'], [0, .01, '#8a5a34']], 7).out(); return g; }, {cast: false});
function lantern(c = '#ffcf86') { const t = new Thing('lantern', c), h = pick(t, 'halo', [0, .03, 0, 0, .19], c); h.C[3] = .8; t.colour = k => { t.tint(k); h.tint(k, .8); return t; }; return t; }
kind('crane', () => { const g = new Geo(), w = '#f6f3ea', k = '#23252e', f = {c: w, m: M.feather}; const body = [[0, .115, -.075], [0, .122, -.045], [0, .128, 0], [0, .138, .04], [0, .15, .062]], br = [.004, .024, .031, .02, .009]; g.tube(body, t => br[Math.round(t * 4)], 7, f);
  g.tube([[0, .148, .058], [0, .175, .078], [0, .205, .076], [0, .232, .086], [0, .24, .098]], t => lerp(.009, .0075, t), 5, {c: (u, v) => v > .55 && v < .95 ? C(k) : C(w), m: M.feather, x: (u, v) => [MV.neck, 0, v * .11, 0]}); g.in(0, .243, .102).ball(.0105, 6, 4, {c: (u, v) => v > .7 ? C('#d8402c') : C(w), x: () => [MV.neck, 0, .112, 0]}).out(); g.tube([[0, .242, .11], [0, .238, .143]], t => lerp(.0036, .0008, t), 3, {c: '#c9a24a', x: () => [MV.neck, 0, .113, 0]});
  for (const s of [-1, 1]) { g.tube([[s * .01, .108, .002], [s * .011, .055, -.006], [s * .011, .003, .002], [s * .011, .002, .02]], .0026, 3, {c: '#3a3a40', x: () => [MV.legs, .108, 0, 0]}); for (const fl of [false, true]) g.grid(Q ? 6 : 4, 2, (u, v) => { const d = u * .2, c = lerp(.075, .03, u * u), z = .028 - v * c - u * .012; return [s * (.014 + d), .142 + .006 * Math.sin(v * PI) + (fl ? -.001 : 0), z]; }, {flip: (s > 0) !== fl, m: M.feather, c: (u, v) => v > .6 && u > .15 || u > .82 ? C(k) : C(w), uv: (u, v) => [u * .2, v * .07], x: (u, v) => [MV.wing, 0, s * (u * .2 + .0005), 0]}); }
  g.grid(2, 1, (u, v) => [(u - .5) * .03 * (1 + v), .12 - v * .012, -.06 - v * .04], {c: k, flip: true}); g.grid(2, 1, (u, v) => [(u - .5) * .03 * (1 + v), .119 - v * .012, -.06 - v * .04], {c: k}); return g; });
function crane() { const t = new Thing('crane'); let want = 0; const H = {obj: t, get fly() { return want; }, set fly(v) { want = +v; }, tick(dt = .016) { t.I[0] += (want - t.I[0]) * Math.min(1, dt * 4); t.I[1] += dt * (7.5 - 2.5 * Math.sin(t.I[1] * .11)); }}; t.I[0] = 0; return H; }
kind('carp', () => { const g = new Geo(), n = Q ? 9 : 6, L = .075, r = t => .0165 * Math.pow(Math.sin(clamp(.06 + t * .9) * PI), .75), x = (u, v, p) => [MV.tail, 0, .012 * Math.pow(clamp((L - p[2]) / (2 * L)), 1.6), 0]; g.grid(7, n, (u, v) => { const a = u * TAU, k = r(v); return [Math.sin(a) * k * .8, Math.cos(a) * k * .9, lerp(L, -L * .8, v)]; }, {wrap: true, c: (u, v, p) => mix('#f7efe2', '#cfc4b4', smooth(0, -.012, p[1])), m: M.scale, uv: (u, v) => [Math.abs(u - .5) * .1, v * .16], x});
  for (const f of [false, true]) { g.grid(2, 2, (u, v) => [0 + (u - .5) * .002, (u - .5) * (.008 + v * .034), -L * .78 - v * .034 + Math.abs(u - .5) * -.016 * v], {flip: f, c: '#ffd9b8', m: M.scale, uv: (u, v) => [u * .03, .2 + v * .03], x}); for (const s of [-1, 1]) g.grid(1, 1, (u, v) => [s * (.01 + v * .024), -.004 - v * .006, .036 - u * .016 - v * .016], {flip: f, c: '#ffe6cf', x}); } return g; }, {cast: false});
function carp() { const t = new Thing('carp'), H = {obj: t, speed: 1, tick(dt = .016) { t.I[1] += dt * 7 * H.speed; }}; t.I[1] = Math.random() * 9; return H; }
kind('slab', () => { const g = new Geo(), N = Q ? 40 : 24, P = [[1, 0], [1.0, -.012], [.985, -.05], [.96, -.1], [.9, -.15], [.7, -.175], [0, -.18]]; const ring = (u, k, y) => { const a = u * TAU, [x, z] = rr(a, .985, .485, .22), j = 1 + (y < -.03 ? .018 * Math.sin(a * 11 + y * 60) + .012 * Math.sin(a * 23 + y * 90) : 0); return [x * (1 - (1 - k) * .5) * j * (k === 0 ? 0 : 1), y, z * k * j]; };
  g.grid(N, P.length - 1, (u, v) => { const p = P[Math.round(v * (P.length - 1))]; return ring(u, p[0], p[1]); }, {wrap: true, flip: true, m: M.soil, c: (u, v) => v < .2 ? C('#4d7a34') : mix('#7a5636', '#3d2b20', v)}); g.grid(N, 1, (u, v) => ring(u, v ? 1 : 0, 0), {wrap: true, flip: true, m: M.grass, c: '#5f8f3a', nrm: () => [0, 1, 0]}); return g; });
function tileBase() { return new Thing('slab'); }

// ===== start =====
function init(three, o = {}) {
  T = three || THREE; const q = o.q == null ? 1 : o.q ? 1 : 0, first = !MAT; if (!first && q !== Q) for (const n in KINDS) KINDS[n].geo = null; Q = q; OPT = {a2c: !!o.a2c, ...o};
  if (!first) return api; LIN.clear(); const t = uni.touch.value; uni.touch.value = new T.Vector4(t.x, t.y, t.z, t.w); defineThings(); ATLAS = drawAtlas();
  const solid = new T.MeshPhongMaterial({vertexColors: true, shininess: 46, specular: 0xffffff}), plant = new T.MeshPhongMaterial({vertexColors: true, shininess: 60, specular: 0xffffff, side: T.DoubleSide, shadowSide: T.DoubleSide});
  if (OPT.a2c) Object.assign(plant, {alphaToCoverage: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.ZeroFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor});
  MAT = {solid: patchMat(solid, 'solid', false), plant: patchMat(plant, 'plant', true), solidDepth: patchMat(new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking}), 'solidD', false), plantDepth: patchMat(new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking, side: T.DoubleSide}), 'plantD', true), ...softMats()}; api.ready = true; return api; }
const api = {init, ready: false, uni, HOUSE, tower: s => makeTower(s, false), towerSmall: s => makeTower(s, true), plants, village, crag, reeds, gate, boat, lantern, crane, carp, tileBase,
  stats() { const o = {}; for (const n in KINDS) o[n] = geoOf(KINDS[n]).index.count / 3; return o; }};
return api; })();
