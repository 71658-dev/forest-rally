// The surface of the road close by, drawn from its true shape (relief.js) and not from flat pictures: ruts, heaps of gravel, ripples and holes, with the light and shade they have in the low sun, and the tracks that the car itself leaves.
// A picture that goes along with the camera holds 128 m of road, one point for each 6 or 12 cm: how high it is, which way it slopes, whether the sun reaches it, how many loose stones and how much water lie there, and what the wheels have just turned up.
// It is a ring: while the car drives on, the rows behind it are filled anew with the road ahead, a few for each picture on the screen.
// Fine quality also builds the road from it: a net with a point every few centimetres takes the place of the flat road for 60 m, and thousands of stones lie on it, which the wheels throw about (gravel.js).
import * as T from 'three';
import { smooth as ss } from './stage.js';
import { Relief } from './relief.js';
import { SIGHT } from './sight.js';

// How far from the middle the gravel is seen to go, in metres, on the left (0) and on the right side (1). The stage knows it (verge). But where the ground falls away right beside the road, as into a ditch, moss and grass have taken the last of it, here more, there less:
// what lies lower is out of the driver's sight, and gravel up to the very rim would end along a line, like a slab of concrete. Only for the eye: the wheels hold there as they did.
const FALLS = new WeakMap(), along = (st, A, s, sd) => { const u = Math.min(st.N - 1.001, Math.max(0, s / 2)), a = u | 0, j = sd * st.N + a; return A[j] + (A[j + 1] - A[j]) * (u - a); };
// 0 to 1: how much the ground falls within a metre beyond the edge there
export function fallAt(st, s, sd) { const { N } = st; let F = FALLS.get(st);
  if (!F) { const d = new Float32Array(2 * N); for (const k of [0, 1]) for (let i = 1; i < N - 1; i++) { const c = Math.cos(st.T[i]), n = Math.sin(st.T[i]), y = o => { o = (o + st.half[i]) * (k ? 1 : -1); return st.ground(st.X[i] + c * o, st.Z[i] - n * o, i); }; d[k * N + i] = st.water.some(([q]) => Math.abs(q - i * 2) < 12) ? 0 : ss(.08, .26, y(.3) - y(1)) * (1 - st.worn[k * N + i]); } F = d.map((_, j) => (d[Math.max(0, j - 1)] + 2 * d[j] + d[Math.min(2 * N - 1, j + 1)]) / 4); FALLS.set(st, F); }
  return along(st, F, s, sd); }
export function edgeAt(st, s, sd) { const v = st.verge(s, sd); return v && v - fallAt(st, s, sd) * Math.min(.8, Math.max(.06, .36 + .95 * st.fbm(s * .15, sd * 29 + 71.5, 2))); }

const WIDE = 10, LONG = 128, BACK = 24, LEVELS = 5, REACH = 11; // metres across and along; how much of it lies behind the camera; sizes in which the picture is kept, each half of the one before; rows to each side that can shade a place
const clamp = (v, a, b) => v < a ? a : v > b ? b : v,
  put = globalThis.Float16Array ? (a, i, v) => { a[i] = v; } : (a, i, v) => { a[i] = T.DataUtils.toHalfFloat(v); }; // numbers of 16 bits, which newer browsers write by themselves

// What the ground shader needs. uRing: from where to where along the road the picture is filled; uNet: where the net is, which way it looks (+1 along the road), and whether there is one; uSpan: middle and half the length of the bridge, under which the land falls away
export const SURFACE = { tShape: { value: null }, tState: { value: null }, uRing: { value: new T.Vector2(1, 0) }, uNet: { value: new T.Vector4(0, 1, 0, 0) }, uSpan: { value: new T.Vector2(-1e4, 0) }, tWay: { value: null } };

export class Skin {
  constructor(st, look, hq, R) {
    this.st = st; this.R = R; this.hq = hq; this.relief = st.relief ||= new Relief(st); this.rain = !!look.rain; this.cols = hq ? 160 : 80; this.rows = hq ? 2048 : 1024; this.d = LONG / this.rows; this.dx = WIDE / this.cols; const n = this.cols * this.rows;
    this.H = new Float32Array(n); this.G = new Float32Array(n); this.L = new Float32Array(n); this.D = new Float32Array(n); this.F = new Uint8Array(n); // height; the same without what the pictures of the road show themselves; loose stones; what the wheels have pressed down or pushed up; and how fresh that is
    this.T = new Float32Array(this.cols); this.dirty = []; this.lo = this.hi = 0; this.to = 0; // rows lo to hi - 1 are there; those up to `to` are finished and sent
    const d = new T.Vector3(...look.dir).normalize(); this.sun = d; this.flat = Math.hypot(d.x, d.z); this.dim = look.sunny === 0 ? 0 : 1;
    const level = (Type, by) => Array.from({ length: LEVELS }, (_, l) => ({ data: new Type((this.cols >> l) * (this.rows >> l) * 4), width: this.cols >> l, height: this.rows >> l })), make = (type, Type) => { const m = level(Type), t = new T.DataTexture(m[0].data, this.cols, this.rows, T.RGBAFormat, type); t.mipmaps = m; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.wrapT = T.RepeatWrapping; t.anisotropy = hq ? 8 : 4; t.unpackAlignment = 4; t.needsUpdate = true; return t; };
    this.shape = make(T.HalfFloatType, Uint16Array); this.state = make(T.UnsignedByteType, Uint8Array); this.f = level(Float32Array); this.half = this.shape.mipmaps.map(m => globalThis.Float16Array ? new Float16Array(m.data.buffer) : m.data); // f: the shape in plain numbers, of which the smaller sizes are the mean
    { // where the road runs, for each metre and 12 m beyond both ends: x, z, height, direction | slope across, half width, slope along, line of the cars | wet, mud on the wheels, end of the gravel on the left and on the right
      const m = Math.ceil(st.len) + 26, w = 1024, h = Math.ceil(m / w) * 3, px = new Float32Array(w * h * 4); for (let i = 0; i < m; i++) { const s = i - 12, q = st.frame(s), o = ((i / w | 0) * 3 * w + i % w) * 4, mix = A => A[q.a] + (A[q.a + 1] - A[q.a]) * q.t; px.set([q.x, q.z, q.y, q.th], o); px.set([q.bank, q.half, q.slope, mix(st.line)], o + w * 4); px.set([mix(st.wet), mix(st.carry), edgeAt(st, s, 0), edgeAt(st, s, 1)], o + w * 8); }
      const t = this.way = new T.DataTexture(px, w, h, T.RGBAFormat, T.FloatType); t.needsUpdate = true; }
    SURFACE.tShape.value = this.shape; SURFACE.tState.value = this.state; SURFACE.tWay.value = this.way; SURFACE.uRing.value.set(1, 0); SURFACE.uNet.value.set(0, 1, 0, 0); if (st.spans[0]) SURFACE.uSpan.value.set(st.spans[0].s, st.spans[0].long - .1); else SURFACE.uSpan.value.set(-1e4, 0);
  }
  dispose() { this.shape.dispose(); this.state.dispose(); this.way.dispose(); }
  at(r) { return ((r % this.rows) + this.rows) % this.rows * this.cols; } // where row r begins

  // Works out the heights of rows a to b - 1
  grow(a, b) { const { cols, dx, H, G, L, D, F, T: tile, relief } = this, h = this.h ||= new Float32Array(cols), l = this.l ||= new Float32Array(cols); for (let r = a; r < b; r++) { relief.fill((r + .5) * this.d, -WIDE / 2 + dx / 2, dx, cols, h, tile, l); const o = this.at(r); for (let i = 0; i < cols; i++) { H[o + i] = h[i]; G[o + i] = h[i] - tile[i]; L[o + i] = l[i]; D[o + i] = 0; F[o + i] = 0; } } }
  // Slopes, sun and water of rows a to b - 1, when the heights around them are known; then they go to the graphics chip. left, right: only this part of them, for what the wheels have changed
  finish(a, b, left = 0, right = this.cols) {
    const { cols, rows, d, dx, H, G, L, D, F, f, sun, relief, st } = this, W = f[0].data, S = this.state.mipmaps[0].data, P = this.half[0], far = this.hq ? [1, 2, 3.2, 4.7, 6.6, 9] : [.8, 1.7, 2.9, 4.4], n = this.dim ? far.length : 0, AT = this.sAt ||= new Int32Array(8), CO = this.sCo ||= new Int32Array(8), UP = this.sUp ||= new Float64Array(8), SO = this.sSo ||= new Float64Array(8);
    for (let r = a; r < b; r++) { const s = (r + .5) * d, o = this.at(r), up = this.at(r + 1), dn = this.at(r - 1), { th } = st.frame(s, this.q ||= {}), sn = Math.sin(th), cs = Math.cos(th), fs = (-sn * sun.x - cs * sun.z) / this.flat, fo = (cs * sun.x - sn * sun.z) / this.flat, rise = sun.y / this.flat, damp = relief.damp(s, this.rain); // fs, fo: the way to the sun along and across the road, rise: how fast it climbs
      for (let k = 0; k < n; k++) { const m = far[k] * (this.hq ? .0625 : .11), rr = r + Math.round(m * fs / d), c = Math.round(m * fo / dx); AT[k] = this.at(clamp(rr, this.lo, this.hi - 1)) + c; CO[k] = c; UP[k] = Math.hypot((rr - r) * d, c * dx) * rise; SO[k] = 1 / (.004 + .05 * m); } // the places that can shade one: where, how many columns beside it, how high the sun stands over them, how soft the edge of their shade is
      for (let i = left; i < right; i++) { const k = o + i, h = H[k] + D[k], l = i ? k - 1 : k, g = i < cols - 1 ? k + 1 : k, e = k * 4; W[e] = h; W[e + 1] = (G[up + i] + D[up + i] - G[dn + i] - D[dn + i]) / (2 * d); W[e + 2] = (G[g] + D[g] - G[l] - D[l]) / ((g - l) * dx); W[e + 3] = L[k];
        let lit = 1; for (let u = 0; u < n; u++) { const j = i + CO[u]; if (j < 0 || j >= cols) continue; const at = AT[u] + i, v = 1 - (H[at] + D[at] - h - UP[u]) * SO[u]; if (v < lit) lit = v; } S[e] = lit <= 0 ? 0 : lit * 255; S[e + 1] = L[k] * 255; S[e + 2] = damp ? Math.min(1, relief.water(s, -WIDE / 2 + (i + .5) * dx, h, this.rain) / .08) * 255 : 0; S[e + 3] = F[k];
        put(P, e, h); put(P, e + 1, W[e + 1]); put(P, e + 2, W[e + 2]); put(P, e + 3, L[k]); } }
    // the smaller sizes: each point the mean of four
    let u = a, v = b, p0 = left, p1 = right; for (let l = 1; l < LEVELS; l++) { u = Math.floor(u / 2); v = Math.ceil(v / 2); p0 = Math.floor(p0 / 2); p1 = Math.min(cols >> l, Math.ceil(p1 / 2)); const n = rows >> l, w = cols >> l, A = f[l - 1].data, B = f[l].data, Q = this.half[l], Sa = this.state.mipmaps[l - 1].data, Sb = this.state.mipmaps[l].data, big = w * 2, m = rows >> l - 1;
      for (let r = u; r < v; r++) { const y = (r % n + n) % n, y0 = (y * 2 % m) * big * 4, y1 = ((y * 2 + 1) % m) * big * 4; for (let i = p0; i < p1; i++) for (let c = 0; c < 4; c++) { const p = i * 8 + c, e = (y * w + i) * 4 + c; put(Q, e, B[e] = (A[y0 + p] + A[y0 + p + 4] + A[y1 + p] + A[y1 + p + 4]) / 4); Sb[e] = (Sa[y0 + p] + Sa[y0 + p + 4] + Sa[y1 + p] + Sa[y1 + p + 4]) / 4; } } }
    this.send(a, b);
  }
  send(a, b) { // only the rows that have changed; three.js knows no way to do that
    const { R } = this; for (const t of [this.shape, this.state]) { const h = R?.properties.get(t).__webglTexture; if (!h) continue; const gl = R.getContext(), type = t === this.shape ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE; R.state.activeTexture(gl.TEXTURE0); R.state.bindTexture(gl.TEXTURE_2D, h); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      let u = a, v = b; for (let l = 0; l < LEVELS; l++) { const { data, width: w, height: n } = t.mipmaps[l]; if (l) { u = Math.floor(u / 2); v = Math.ceil(v / 2); } for (let r = u; r < v;) { const y = (r % n + n) % n, m = Math.min(v - r, n - y); gl.texSubImage2D(gl.TEXTURE_2D, l, 0, y, w, m, gl.RGBA, type, data, y * w * 4); r += m; } } }
  }
  // s: where the camera is along the road. Keeps the ring filled around it
  follow(s) {
    const { d, rows } = this, want = Math.floor((s - BACK) / d), end = want + rows - 8; // a few rows stay empty, so that the two ends of the ring never touch
    if (this.hi <= this.lo || want > this.hi - 40 / d || end < this.lo + 40 / d) { const a = Math.floor((s - 8) / d), b = a + Math.ceil(34 / d); this.lo = a; this.hi = b; this.grow(a, b); this.from = a + REACH; this.to = b - REACH; this.finish(this.from, this.to); } // somewhere else: first what is close by
    else { const few = Math.ceil((this.hi - this.lo < rows * .9 ? 6 : 3) / d); // no more than some metres for each picture
      if (this.hi < end) { const b = Math.min(end, this.hi + few); this.grow(this.hi, b); this.hi = b; this.lo = Math.max(this.lo, b - rows + 1); this.from = Math.max(this.from, this.lo + REACH); this.finish(this.to, b - REACH); this.to = b - REACH; }
      if (this.lo > want && this.hi - this.lo < rows - 8 - few || want < this.lo - 2 / d) { const a = Math.max(want, this.lo - few); if (a < this.lo) { this.hi = Math.min(this.hi, a + rows - 1); this.to = Math.min(this.to, this.hi - REACH); this.grow(a, this.lo); this.lo = a; const was = this.from; this.from = a + REACH; this.finish(this.from, was); } } }
    SURFACE.uRing.value.set(this.from * d, this.to * d);
  }
  // A wheel goes from (s0, o0) to (s, o): it presses the ground down, pushes some of it up beside itself, and the harder it rubs the more of the darker, moist ground below comes up. press: 0 to 1; rub: 0 to 1
  mark(s0, o0, s, o, press, rub) {
    const { d, dx, cols, D, F, L } = this, R = .24, a = Math.max(this.from + 1, Math.floor((Math.min(s, s0) - R) / d)), b = Math.min(this.to - 1, Math.ceil((Math.max(s, s0) + R) / d)); if (a >= b || this.relief.row(s).deck) return; /* boards keep no tracks */ const c0 = Math.max(1, Math.floor((Math.min(o, o0) - R + WIDE / 2) / dx)), c1 = Math.min(cols - 2, Math.ceil((Math.max(o, o0) + R + WIDE / 2) / dx)), vs = s - s0, vo = o - o0, q = vs * vs + vo * vo || 1e-9;
    for (let r = a; r < b; r++) { const at = this.at(r), y = (r + .5) * d - s0; for (let i = c0; i < c1; i++) { const x = (i + .5) * dx - WIDE / 2 - o0, t = clamp((y * vs + x * vo) / q, 0, 1), e = Math.hypot(y - vs * t, x - vo * t); if (e > R) continue; const k = at + i, soft = .35 + .65 * L[k], sink = (.004 + .012 * soft * press) * (1 + 1.6 * rub), to = e < .11 ? -sink * (1 - ss(.07, .13, e)) : sink * .55 * ss(.24, .17, e) * ss(.09, .15, e);
      if (to < 0 ? to < D[k] : D[k] >= 0 && to > D[k]) D[k] = to; const f = (90 + 165 * rub) * ss(.15, .08, e); if (f > F[k]) F[k] = f; } }
    for (const q of this.dirty) if (a <= q[1] && b >= q[0]) { q[0] = Math.min(q[0], a); q[1] = Math.max(q[1], b); q[2] = Math.min(q[2], c0); q[3] = Math.max(q[3], c1); return; } this.dirty.push([a, b, c0, c1]); // both wheels of an axle make one patch
  }
  flush() { const E = REACH - 1; for (const [a, b, l, r] of this.dirty.splice(0)) if (b - a < 400) this.finish(Math.max(this.from, a - 2), Math.min(this.to, b + 2), Math.max(0, l - E & ~15), Math.min(this.cols, r + E + 15 & ~15)); } // what they have pushed up throws some shade beside itself; to whole points of the smallest size
  clear() { if (this.hi > this.lo) { this.D.fill(0); this.F.fill(0); this.hi = this.lo = 0; this.dirty.length = 0; } } // the road as it was before the car came
  // How high the surface is for the eye, with the tracks
  height(s, o) { const r = Math.floor(s / this.d); if (r < this.lo || r >= this.hi) return this.relief.at(s, o); const i = clamp(Math.floor((o + WIDE / 2) / this.dx), 0, this.cols - 1), k = this.at(r) + i; return this.H[k] + this.D[k]; }
}

// ---------- the net ----------
// Rows across the road, close together near the camera and wider apart farther off. Their places never move over the ground: the whole net goes on by quarters of a metre. From where to where, metres between rows, size of the picture that they take the height from, points in a row: as many as that picture has.
const PARTS = [[-14, -6, 1 / 8, 1, 148], [-6, 12, 1 / 16, 0, 148], [12, 28, 1 / 8, 1, 74], [28, 62, 1 / 4, 2, 37]], STRIP = 2;
export function net(material, st) {
  const P = [], I = [], rows = []; for (const [a, b, d, l, n] of PARTS) for (let s = a; s < b - 1e-6 || l === 2 && s <= b; s += d) { rows.push([s, P.length / 3, n]); for (let i = 0; i <= n; i++) P.push(i / n * 2 - 1, s, l); }
  const from = [], F = PARTS[0][0], count = (PARTS.at(-1)[1] - F) / STRIP; for (let r = 0; r < rows.length - 1; r++) { const [s, a, n] = rows[r], [, b, m] = rows[r + 1]; if ((s - F) % STRIP === 0) from.push(I.length); for (let i = 0; i < m; i++) { if (m === n) I.push(a + i, a + i + 1, b + i, a + i + 1, b + i + 1, b + i); else { const q = a + i * 2; I.push(q, q + 1, b + i, q + 1, b + i + 1, b + i, q + 1, q + 2, b + i + 1); } } } from.push(I.length); // from: where each two metres of road begin in the list of triangles
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(new T.BufferAttribute(Uint32Array.from(I), 1)); const o = new T.Mesh(g, material); o.frustumCulled = false; o.receiveShadow = true; o.renderOrder = 1; o.visible = false;
  // s: the camera along the road; way: +1 if it looks along it, -1 against it. What lies behind it or beyond the next bend is not drawn
  const q = {}, seen = t => { const f = st.frame(SURFACE.uNet.value.x + (F + (t + .5) * STRIP) * SURFACE.uNet.value.y, q), w = (f.half + .5) * 2 / 3, cs = Math.cos(f.th) * w, sn = Math.sin(f.th) * w, r = Math.hypot(STRIP / 2, w / 2) + .2; return SIGHT.sees(f.x, f.y, f.z, r) || SIGHT.sees(f.x + cs, f.y, f.z - sn, r) || SIGHT.sees(f.x - cs, f.y, f.z + sn, r); };
  o.userData.follow = (s, way, off) => { const at = Math.round(s * 4) / 4, e = off ? 0 : 1; SURFACE.uNet.value.set(at, way, e, 0); let a = 0, b = count; if (!off) { while (a < b && !seen(a)) a++; while (b > a && !seen(b - 1)) b--; g.setDrawRange(from[a], from[b] - from[a]); } o.visible = !off && b > a; }; return o;
}
// The corners of the net: where the road runs, how high it is there, and the shape of its surface on top of that.
export const NET = {
  pars: `uniform sampler2D tWay,tShape; uniform vec4 uNet; uniform vec2 uRing; vec4 wayAt(int i,int k){ return texelFetch(tWay,ivec2(i%1024,i/1024*3+k),0); }`,
  // gives nAt (the place) and nUp (the direction of the road surface without its small shape), and wA, wB, wC: what tWay has for this metre
  main: `float nS=uNet.x+position.y*uNet.y, nK=clamp(nS+12.,0.,float(textureSize(tWay,0).x*(textureSize(tWay,0).y/3))-2.); int nI=int(nK); float nF=nK-float(nI); vec4 wA=mix(wayAt(nI,0),wayAt(nI+1,0),nF), wB=mix(wayAt(nI,1),wayAt(nI+1,1),nF), wC=mix(wayAt(nI,2),wayAt(nI+1,2),nF); vec3 nUp;
    float nU=position.x*uNet.y, nO=nU*(wB.y+.5), nC=cos(wA.w), nN=sin(wA.w); vec3 nAt=vec3(wA.x+nC*nO,wA.z+wB.x*nO-.045*(nO/wB.y)*(nO/wB.y),wA.y-nN*nO); { float t=wB.x-.09*nO/(wB.y*wB.y); nUp=normalize(cross(vec3(nC,t,-nN),vec3(-nN,wB.z,-nC))); }
    nAt.y+=textureLod(tShape,vec2(nO/10.+.5,nS/128.),position.z).r*smoothstep(1.,.93,abs(nU))*smoothstep(uRing.x,uRing.x+3.,nS)*smoothstep(uRing.y,uRing.y-8.,nS)*smoothstep(62.,52.,abs(position.y));`
};
