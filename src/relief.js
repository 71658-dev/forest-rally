// The shape of the road surface itself, smaller than the stage knows it: what hundreds of cars, rain and the grader have made of it. No rendering here: the wheels feel it (sim.js), the ground is drawn from it (skin.js), and splashes come up where water stands (spray.js).
// Two ruts follow the line of the cars (stage.js). What the wheels throw out of them lies as loose gravel between and beside them, most of it on the outside of corners. Where cars brake, the road is rippled; here and there it has holes. In the wet, water stands in what is lowest.
import { smooth as ss, rng } from './stage.js';
import { bump } from './bumps.js';

const STEP = 2, RUT = .86, ON = .30; // RUT: metres from the line of the cars to the middle of each rut, as in the pictures of the road; ON: how far beyond the edge the shape of the road runs out
const bell = x => x > 3 || x < -3 ? 0 : Math.exp(-x * x), BELL = Float32Array.from({ length: 1538 }, (_, i) => bell(i / 512)), peak = x => { x = (x < 0 ? -x : x) * 512; return x < 1536 ? BELL[x + .5 | 0] : 0; }, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wave = (n, f) => Float32Array.from({ length: n }, (_, i) => f(i, i * STEP));
const soft = (a, r) => { const n = a.length, o = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = i - r; j <= i + r; j++) s += a[clamp(j, 0, n - 1)]; o[i] = s / (2 * r + 1); } return o; };

export class Relief {
  constructor(st) {
    const { N, LK, half, line, wet, fbm } = this.st = st, n = (f, y) => (i, q) => clamp(.5 + fbm(q * f, y, 2) * 1.25, 0, 1), e = rng(st.def.seed * 71 + 19), [n1, n2, n3, n4, n5, n6] = [n(.06, 91.3), n(.11, 22.9), n(.09, 63.7), n(.13, 38.2), n(.045, 77.1), n(.08, 14.6)];
    // where cars brake (+) and where they accelerate again, from the speed that the line allows
    const v = Float64Array.from(LK, k => Math.min(44, Math.sqrt(9 / Math.max(1e-4, Math.abs(k))))), w = Float64Array.from(v); for (let i = N - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 24)); for (let i = 1; i < N; i++) w[i] = Math.min(w[i], Math.sqrt(w[i - 1] ** 2 + 16));
    const slow = soft(wave(N, i => i < N - 1 && i * STEP > st.start + 20 && v[i] - v[i + 1] > .20 ? 1 : 0), 4), go = soft(wave(N, i => i && i * STEP > st.start - 4 && w[i] - w[i - 1] > .20 ? 1 : 0), 4), turn = soft(wave(N, i => ss(.006, .03, Math.abs(LK[i])) * Math.sign(LK[i])), 3); // turn: + in a bend to the left
    // bare: 0 on a bridge, and fewer traces in the water of a ford and at both ends of the road
    const ends = wave(N, (i, q) => ss(4, 26, q) * ss(st.len - 6, st.len - 40, q)), dry = wave(N, i => 1 - ss(.30, .62, wet[i])); this.bare = wave(N, (i, q) => { let b = ends[i]; for (const [s, kind] of st.water) b *= kind === 'ford' ? .35 + .65 * ss(4, 10, Math.abs(q - s)) : 1; return b; });
    this.rut = wave(N, (i, q) => (.012 + .030 * n1(i, q) + (.008 + .022 * n2(i, q)) * (1 - dry[i]) + .014 * Math.abs(turn[i]) + .008 * slow[i]) * this.bare[i]); // how deep the ruts are, beyond what the picture of the road has
    this.mid = wave(N, (i, q) => (.010 + .030 * n3(i, q)) * (.45 + .55 * dry[i]) * this.bare[i]); // gravel between the wheels
    this.rows = [-1, 1].map(sd => wave(N, (i, q) => (.012 + .034 * (sd < 0 ? n2 : n4)(i, q + 300) + .022 * Math.max(0, turn[i] * sd)) * (.5 + .5 * dry[i]) * this.bare[i])); // beside each rut, on the left and on the right
    this.berm = [-1, 1].map(sd => wave(N, (i, q) => (.080 + .045 * n5(i, q)) * Math.max(0, turn[i] * sd) ** .8 * (.55 + .45 * dry[i]) * this.bare[i])); // thrown to the outside of a corner
    this.edge = [-1, 1].map(sd => wave(N, (i, q) => (.008 + .050 * (sd < 0 ? n4 : n6)(i, q + 700) ** 2) * this.bare[i])); // left along both edges by the grader
    this.wash = wave(N, (i, q) => (.017 * slow[i] + .006 * go[i]) * dry[i] * ss(.50, .85, n2(i, q + 900)) * this.bare[i]); // ripples, here and there
    this.side = wave(N, (i, q) => clamp(line[i] + fbm(q * .021 + 5, 44.4, 2) * 2.4, -half[i] + 1.35, half[i] - 1.35)); this.old = wave(N, (i, q) => this.rut[i] * .75 * ss(.40, .75, n6(i, q + 1300))); // the traces of some who took another line
    this.pool = wave(N, i => .062 * ss(.35, .85, wet[i]) * this.bare[i]); // broad hollows where it is wet
    // holes: [metres along, to the right, radius, depth], in cells of 8 m. Most of them where wheels go
    this.holes = Array.from({ length: Math.ceil(st.len / 8) + 1 }, (_, c) => { const l = []; for (let k = 0; k < 3; k++) { const s = (c + e()) * 8, i = clamp(Math.round(s / 2), 0, N - 1), a = e(), b = e(), r = .16 + .26 * e() ** 1.5, d = r * (.10 + .07 * e()); if (a > .22 + .22 * wet[i] || st.water.some(([q]) => Math.abs(q - s) < 9) || s < st.start + 4 || s > st.finish) continue; const o = b < .7 ? line[i] + (b < .35 ? -1 : 1) * (RUT + (e() - .5) * .5) : (e() - .5) * 2 * (half[i] - .6); if (Math.abs(o) < half[i] - .3) l.push([s, o, r, d]); } return l; });
    this.p = { s: NaN, deep: [0, 0], at: [0, 0] }; this.spans = st.spans;
  }
  // Everything about the road at s metres that is the same for all places across it
  row(s) {
    const { st, p } = this; if (p.s === s) return p; p.s = s; const u = clamp(s / STEP, 0, st.N - 1.001), a = u | 0, t = u - a, mix = A => A[a] + (A[a + 1] - A[a]) * t; p.half = mix(st.half); p.line = mix(st.line); p.wet = mix(st.wet); p.mud = ss(.30, .62, p.wet); p.rut = mix(this.rut); p.mid = mix(this.mid); p.r0 = mix(this.rows[0]); p.r1 = mix(this.rows[1]); p.b0 = mix(this.berm[0]); p.b1 = mix(this.berm[1]); p.e0 = mix(this.edge[0]); p.e1 = mix(this.edge[1]); p.wash = mix(this.wash); p.bare = mix(this.bare); p.side = mix(this.side); p.old = mix(this.old); p.pool = mix(this.pool);
    const { fbm } = st; for (const k of [0, 1]) { p.deep[k] = p.rut * clamp(1 + 1.3 * fbm(s * .31, 70.3 + k * 9, 2), .3, 1.6); p.at[k] = RUT + .13 * fbm(s * .47, 33.1 + k * 7, 2); } // a rut is deeper here and shallower there, and does not run like a rail
    const c = Math.floor(s / 8), h = p.holes ||= []; h.length = 0; for (let k = -1; k <= 1; k++) for (const q of this.holes[c + k] || []) if (Math.abs(q[0] - s) < q[2] * 1.6) h.push(q); p.phase = s / .78 + fbm(s * .19, 5.5, 2) * 2.6; p.lump = fbm(s * .9, 3.1, 2); p.shore = 0; for (const f of st.fords) p.shore = Math.max(p.shore, ss(10, 5, Math.abs(s - f.s))); p.deck = false; for (const b of this.spans) if (Math.abs(s - b.s) < b.long) p.deck = true; return p;
  }
  // How much higher the surface is there than the stage has it: s metres along the road, o to the right of its middle
  at(s, o) {
    const p = this.row(s), e = Math.abs(o) - p.half; if (p.deck) return e < .3 ? .004 * Math.cos(s / .222 * 2 * Math.PI) : 0; if (e > ON) return 0; // the boards of a bridge
    const x = o - p.line, ax = Math.abs(x), right = o > 0, b = right ? p.b1 : p.b0, g = right ? p.e1 : p.e0, r = x > 0 ? p.r1 : p.r0, on = e < -.25 ? 1 : ss(ON, -.25, e), st = this.st;
    const k = x > 0 ? 1 : 0, up = p.mid * bell(x / .34) + r * bell((ax - 1.46) / .24) + b * bell((e + .62) / .42) + g * bell((e + .16) / .24); let h = up - p.deep[k] * bell((ax - p.at[k]) / .27); if (up > .006) h += up * .6 * st.fbm(s * 2.3, o * 2.9, 2); // loose gravel lies in heaps
    if (p.old > .002) h -= p.old * bell((Math.abs(o - p.side) - RUT) / .22);
    if (p.wash > 1e-3 && ax < 1.7) h += p.wash * Math.sin((p.phase + .25 * Math.sin(x * 2.1 + s * .4) + .3 * p.lump) * 2 * Math.PI) * ss(.2, .6, ax) * ss(1.6, 1.1, ax);
    if (p.pool > .002) h -= p.pool * ss(.06, .42, st.fbm(s * .19, o * .34 + 40, 2)) * ss(-.1, -1.3, e);
    if (p.mud > .05) h += p.mud * .030 * st.fbm(s * 2.6 + 31, o * 3.1, 2); // clods
    if (p.shore) h += p.shore * (.075 * st.fbm(s * .5, o * .45 + 77, 2) + .035 * st.fbm(s * 1.9, o * 1.7 + 7, 2)); // the edge of the water in a ford is no straight line
    for (const q of p.holes) { let d = Math.hypot(s - q[0], o - q[1]) / q[2]; if (d < 1.8) d *= 1 + .5 * st.fbm(s * 4 + 9, o * 4, 2); if (d < 1.6) h += q[3] * (.22 * bell((d - 1.12) / .22) - (d < 1 ? (1 - d * d) ** .8 : 0)); }
    return on * (h + (.8 - .3 * p.mud) * bump(x, s, p.mud) * (.35 + .65 * p.bare)) + (ax < 6 ? st.fbm(s * .5, o * .5 + 9, 2) * .014 * on : 0);
  }
  // The same for a whole row of places at once, n of them, d metres apart from o0 on: heights in H, the part of them that the pictures of the road show themselves in T, loose stones in L. For the picture, where many thousand places are needed: what changes slowly is worked out for some places only, and bells are read from a table
  fill(s, o0, d, n, H, T, L) {
    const p = this.row(s), { st } = this, { fbm } = st; if (p.deck) { for (let i = 0; i < n; i++) { H[i] = Math.abs(o0 + i * d) - p.half < .3 ? .004 * Math.cos(s / .222 * 2 * Math.PI) : 0; T[i] = L[i] = 0; } return; }
    const few = Math.max(2, Math.round(.5 / d)), slowly = (f, i, m) => { const a = i / m | 0, t = i / m - a; return f[a] + (f[a + 1] - f[a]) * t; }, A = this.A ||= new Float32Array(64), B = this.B ||= new Float32Array(64); for (let i = 0; i <= n / few + 1; i++) { const o = o0 + i * few * d; A[i] = fbm(s * .5, o * .5 + 9, 2) * .014; B[i] = p.pool > .002 ? p.pool * ss(.06, .42, fbm(s * .19, o * .34 + 40, 2)) : 0; }
    const lv = .55 * p.mid / .03, wash = p.wash > 1e-3, tile = (.8 - .3 * p.mud) * (.35 + .65 * p.bare);
    for (let i = 0; i < n; i++) { const o = o0 + i * d, e = Math.abs(o) - p.half; if (e > ON) { H[i] = T[i] = 0; L[i] = e < .55 ? this.loose(s, o) : 0; continue; } const x = o - p.line, ax = Math.abs(x), right = o > 0, b = right ? p.b1 : p.b0, g = right ? p.e1 : p.e0, k = x > 0 ? 1 : 0, r = k ? p.r1 : p.r0, on = e < -.25 ? 1 : ss(ON, -.25, e);
      const up = p.mid * peak(x / .34) + r * peak((ax - 1.46) / .24) + b * peak((e + .62) / .42) + g * peak((e + .16) / .24); let h = up - p.deep[k] * peak((ax - p.at[k]) / .27); if (up > .006) h += up * .6 * fbm(s * 2.3, o * 2.9, 2); if (p.old > .002) h -= p.old * peak((Math.abs(o - p.side) - RUT) / .22);
      if (wash && ax < 1.7) h += p.wash * Math.sin((p.phase + .25 * Math.sin(x * 2.1 + s * .4) + .3 * p.lump) * 2 * Math.PI) * ss(.2, .6, ax) * ss(1.6, 1.1, ax); if (p.pool > .002) h -= slowly(B, i, few) * ss(-.1, -1.3, e); if (p.mud > .05) h += p.mud * .030 * fbm(s * 2.6 + 31, o * 3.1, 2);
      if (p.shore) h += p.shore * (.075 * fbm(s * .5, o * .45 + 77, 2) + .035 * fbm(s * 1.9, o * 1.7 + 7, 2));
      for (const q of p.holes) { let d = Math.hypot(s - q[0], o - q[1]) / q[2]; if (d < 1.8) d *= 1 + .5 * fbm(s * 4 + 9, o * 4, 2); if (d < 1.6) h += q[3] * (.22 * peak((d - 1.12) / .22) - (d < 1 ? (1 - d * d) ** .8 : 0)); }
      T[i] = on * tile * bump(x, s, p.mud); H[i] = on * h + T[i] + slowly(A, i, few) * on;
      L[i] = clamp((.10 + lv * peak(x / .40) + .75 * r / .04 * peak((ax - 1.48) / .32) + 1.15 * b / .12 * peak((e + .55) / .55) + .8 * g / .04 * peak((e + .12) / .36) + .22 * ss(-1.6, -.2, e)) * (1 - .85 * peak((ax - RUT) / .26)) * (1 - .55 * p.mud) * ss(.55, .05, e), 0, 1); }
  }
  // Loose stones per place, 0 to 1: few where wheels run, many where they throw them
  loose(s, o) {
    const p = this.row(s), e = Math.abs(o) - p.half, x = o - p.line, ax = Math.abs(x), right = o > 0; if (p.deck) return 0; const k = 1 - .55 * p.mud, b = (right ? p.b1 : p.b0) / .12, r = (x > 0 ? p.r1 : p.r0) / .04, g = (right ? p.e1 : p.e0) / .04;
    return clamp((.10 + .55 * p.mid / .03 * bell(x / .40) + .75 * r * bell((ax - 1.48) / .32) + 1.15 * b * bell((e + .55) / .55) + .8 * g * bell((e + .12) / .36) + .22 * ss(-1.6, -.2, e)) * (1 - .85 * bell((ax - RUT) / .26)) * k * ss(.55, .05, e), 0, 1);
  }
  // Can water stand anywhere across the road there?
  damp(s, rain) { const p = this.row(s); return !p.deck && (rain || p.wet >= .34); }
  // Metres of water that stand there. h: from at(). Rain: everywhere. Water lies level, so it is the ground that decides: it fills ruts and holes first, more in one stretch than in the next
  water(s, o, h, rain) {
    const p = this.row(s); if (p.deck) return 0; const e = Math.abs(o) - p.half; if (e > .1) return 0; const w = rain ? Math.max(.62, p.wet) : p.wet; if (w < .34) return 0; if (p.ws !== s) { p.ws = s; p.level = .052 * this.st.fbm(s * .055 + 3, 17.7, 2); } return Math.max(0, -.094 + .036 * ss(.34, .8, w) + p.level + (rain ? .022 : 0) - h - .02 * ss(-1.2, 0, e)); // it runs off towards the edges
  }
}
