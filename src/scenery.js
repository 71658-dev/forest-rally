// What fills the forest beyond the verges: undergrowth, rock outcrops, fences and stone walls, straw bales, marker posts,
// flags and banners, a few buildings, falling leaves, and the hills on the horizon.
import * as T from 'three';
import { W, rng } from './stage.js';
import { plants, plantMaterial, bushes, bushMaterial, CARD, GROWN } from './plants.js';
import { wood, TAME } from './trackside.js';

const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(), C = new T.Color();
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const picture = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
const place = (x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx, pitch = 0, roll = 0) => new T.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(pitch, yaw, roll, 'YXZ')), S.set(sx, sy, sz));
const beside = (st, i, o) => [st.X[i] + Math.cos(st.T[i]) * o, st.Z[i] - Math.sin(st.T[i]) * o];

// ---------- rock with moss on the upper sides ----------
// Six boulders and three blocks for walls, broken and pressed into pictures in Blender (tools/blender/rocks.py); smooth quality has the versions with fewer corners.
export const rockShapes = (A, hq) => A.rocks.map(a => { const { P, N, U, I } = a[hq ? 0 : 1], g = new T.BufferGeometry(); for (const [k, v, n, by] of [['position', P, 3, 1000], ['normal', N, 3, 99], ['uv', U, 2, 4096]]) g.setAttribute(k, new T.Float32BufferAttribute(v.map(x => x / by), n)); g.setIndex(I); return g; });
export function rockMaterial(A, color) {
  const m = new T.MeshStandardMaterial({ map: A.rock, normalMap: A.rockn, roughness: .95, color });
  m.onBeforeCompile = s => {
    s.uniforms.tA = { value: A.alb }; s.uniforms.tG = { value: A.grain };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vUp; varying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp=normalize(mat3(instanceMatrix)*normal); vAt=(instanceMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vUp; varying vec3 vAt; uniform mediump sampler2DArray tA; uniform sampler2D tG; vec3 gr; float mossy;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        gr=texture2D(tG,vMapUv*vec2(9.5,5.)).rgb; diffuseColor.rgb*=.40+1.2*gr.b; // crystals and pits, which the picture of the whole rock is too small for
        vec3 ms=texture(tA,vec3(vAt.xz*.55+vAt.y*.2,2.)).rgb, big=textureLod(tA,vec3(vAt.xz*.09,2.),5.).rgb;
        diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),diffuseColor.rgb,.45); mossy=.9*smoothstep(.62,.98,vUp.y+(ms.g-.32)*1.3+(big.g-.32)*1.6); diffuseColor.rgb=mix(diffuseColor.rgb,ms*vec3(.50,.56,.20),mossy);`)
      .replace('#include <normal_fragment_maps>', 'vec3 plain=normal;\n' + T.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy=mapN.xy*normalScale+(gr.rg*2.-1.)*.75;') + '\nnormal=normalize(mix(normal,plain,mossy*.7));');
  };
  m.customProgramCacheKey = () => 'mossRock'; return m;
}

// ---------- buildings, chosen before the trees so that they get a clearing ----------
export function landmarks(st, crowd) {
  const q = rng(st.def.seed * 13 + 3), out = [], far = (x, z, R) => crowd.every(([a, b]) => (a - x) ** 2 + (b - z) ** 2 > R * R) && out.every(p => (p.x - x) ** 2 + (p.z - z) ** 2 > 110 ** 2);
  const roadAt = (x, z) => { const { x0, z0, nx, D, dist } = st.grid; return dist[Math.round((z - z0) / D) * nx + Math.round((x - x0) / D)]; };
  for (const [kind, o0, half, n] of [['cabin', W + 12.5, 3.2, 2], ['tower', W + 9, 1.6, 3]]) for (let made = 0, t = 0; t < 900 && made < n; t++) {
    const i = 45 + Math.floor(q() * (st.N - 110)), sd = q() < .5 ? -1 : 1, o = sd * (o0 + q() * 3), [x, z] = beside(st, i, o); if (roadAt(x, z) < o0 - 2 || !far(x, z, 45)) continue;
    const h = [[0, 0], [half, half], [-half, half], [half, -half], [-half, -half]].map(([a, b]) => st.ground(x + a, z + b)), lo = Math.min(...h), hi = Math.max(...h); if (hi - lo > (kind === 'cabin' ? 1.3 : 1.1)) continue;
    const [rx, rz] = beside(st, i, sd * (W + 5)); out.push({ kind, x, z, lo, hi, yaw: st.T[i] - sd * Math.PI / 2 + (q() - .5) * .5, clear: [[x, z, half + 2.6], [(x + rx) / 2, (z + rz) / 2, 3.4]] }); made++; }
  return out;
}

// The cabin and the raised hide, built board by board in Blender (tools/blender/houses.py): simple shapes with pictures of the real ones on them. K: how much sky a corner sees.
function building({ P, N, U, K, I }) { const g = new T.BufferGeometry(); for (const [k, v, n, by] of [['position', P, 3, 1000], ['normal', N, 3, 99], ['uv', U, 2, 4096]]) g.setAttribute(k, new T.Float32BufferAttribute(v.map((x, i) => k === 'uv' && i % 2 ? x / by * 2 : x / by), n)); g.setAttribute('color', new T.Float32BufferAttribute(K.flatMap(k => [k / 99, k / 99, k / 99]), 3)); g.setIndex(I); g.computeBoundingSphere(); return g; }

// ---------- a straw bale: five pictures of one made in Blender (tools/blender/trees.py), each a little larger than its side, so that loose straw sticks out beyond the edges ----------
function baleShape(hq) {
  const L = 1.05, H = .46, D = .52, E = .07, P = [], N = [], UV = [], I = [], S = [[0, 0, 640, 320, L, H, D, [1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 336, 640, 320, L, H, D, [-1, 0, 0], [0, 1, 0], [0, 0, -1]], [0, 672, 640, 352, L, D, H, [1, 0, 0], [0, 0, -1], [0, 1, 0]], [660, 0, 352, 320, D, H, L, [0, 0, 1], [0, 1, 0], [-1, 0, 0]], [660, 336, 352, 320, D, H, L, [0, 0, -1], [0, 1, 0], [1, 0, 0]]];
  S.forEach(([x, y, w, h, a, b, c, R, U, F], f) => {
    const at = (l, k) => k.map(e => Math.sign(e) * (Math.abs(e) > 1 ? l / 2 + E : Math.abs(e) * l / 2)), X = at(a, hq ? [-2, -.96, -.8, -.3, .3, .8, .96, 2] : [-2, -.94, -.7, .7, .94, 2]), Y = at(b, hq ? [-2, -.95, -.7, 0, .7, .95, 2] : [-2, -.94, -.7, .7, .94, 2]), o = P.length / 3, m = X.length;
    for (const v of Y) for (const u of X) { const e = Math.max(Math.abs(u) * 2 / a, Math.abs(v) * 2 / b), z = c / 2 - (e > 1 ? .062 : e > .9 ? .030 : .008 + .010 * Math.sin(u * 9 + f * 2.2) * Math.cos(v * 8 + f)), t = e > 1 ? .985 : 1, /* the ends that stick out lean inwards */ n = [0, 1, 2].map(k => F[k] + R[k] * .6 * Math.max(-1, Math.min(1, 2 * u / a)) ** 5 + U[k] * .6 * Math.max(-1, Math.min(1, 2 * v / b)) ** 5), q = Math.hypot(...n), s = [L, H, D]; for (let k = 0; k < 3; k++) { P.push((R[k] * u * t + U[k] * v * t + F[k] * z) / s[k]); N.push(n[k] / q); } UV.push((x + w * (u / (a + 2 * E) + .5)) / 1024, (y + h * (.5 - v / (b + 2 * E))) / 1024); }
    for (let j = 0; j < Y.length - 1; j++) for (let i = 0; i < m - 1; i++) { const p = o + j * m + i; I.push(p, p + 1, p + m + 1, p, p + m + 1, p + m); }
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); return g;
}
// ---------- pictures drawn here ----------
let art = null;
function drawings() {
  if (art) return art; const q = rng(77), text = (g, s, x, y, h, w, c) => { g.font = `italic 900 ${h}px "Saira Condensed","Noto Sans TC",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, x, y, w); };
  const mud = (g, w, h, n) => { for (let i = 0; i < n; i++) { const y = h - q() ** 2.2 * h, r = .6 + q() ** 5 * 7; g.fillStyle = `rgba(104,80,54,${.1 + q() * .35})`; g.beginPath(); g.ellipse(q() * w, y, r, r * .8, 0, 0, 7); g.fill(); } };
  const [bc, b] = canvas(1024, 256); [['#e24a14', '#fdf8ee', 'NOODLE RALLY'], ['#142a58', '#fdf8ee', '林道拉力賽']].forEach(([bg, fg, t], i) => { b.save(); b.translate(0, i * 128); b.beginPath(); b.rect(0, 0, 1024, 128); b.clip(); b.fillStyle = bg; b.fillRect(0, 0, 1024, 128); b.fillStyle = 'rgba(255,255,255,.12)'; for (let k = 0; k < 5; k++) { b.beginPath(); b.moveTo(k * 26, 128); b.lineTo(k * 26 + 60, 0); b.lineTo(k * 26 + 72, 0); b.lineTo(k * 26 + 12, 128); b.fill(); b.beginPath(); b.moveTo(890 + k * 26, 128); b.lineTo(950 + k * 26, 0); b.lineTo(962 + k * 26, 0); b.lineTo(902 + k * 26, 128); b.fill(); } text(b, t, 512, 68, 92, 640, fg); mud(b, 1024, 128, 500); b.fillStyle = '#e8e2d4'; for (let k = 0; k <= 8; k++) for (const y of [7, 121]) { b.beginPath(); b.arc(8 + k * 126, y, 4, 0, 7); b.fill(); } b.restore(); });
  const [fc, f] = canvas(256, 512); [['#e24a14', '#1a2440'], ['#142a58', '#e24a14']].forEach(([bg, b2], i) => { f.fillStyle = bg; f.fillRect(i * 128, 0, 128, 512); f.fillStyle = b2; f.beginPath(); f.moveTo(i * 128, 512); f.lineTo(i * 128, 400); f.lineTo(i * 128 + 128, 330); f.lineTo(i * 128 + 128, 512); f.fill(); f.save(); f.translate(i * 128 + 64, 215); f.rotate(-Math.PI / 2); text(f, 'RALLY', 0, 0, 104, 300, '#fdf8ee'); f.restore(); });
  const km = n => { const [c, g] = canvas(256, 160); g.fillStyle = '#f0ebdc'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#1c4a35'; g.fillRect(8, 8, 240, 144); text(g, n + ' km', 128, 84, 104, 210, '#f0ebdc'); mud(g, 256, 160, 160); return picture(c); };
  return art = { banner: picture(bc), flag: picture(fc), km, kept: {} };
}

// ---------- hills on the horizon ----------
// A photograph of wooded ridges, six times around and every second one mirrored so that the ends meet. It moves with the sky.
export function ridges(st, look, photo) {
  const high = st.id === 'mountain', night = look.sky < .5, R = 1250, tall = R * Math.PI / 3 * 520 / 1584 * (high ? 1.25 : 1), top = R * (high ? .24 : .135), g = new T.CylinderGeometry(R, R, tall, 96, 1, true); g.translate(0, top - tall / 2, 0);
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, transparent: true, uniforms: { t: { value: photo }, haze: { value: new T.Color(look.fog).multiply(night ? C.setRGB(.9, .9, .9) : C.setRGB(.66, .80, 1.02)) }, lit: { value: new T.Color(...(night ? [.020, .030, .055] : look.rain ? [.55, .60, .62] : [1.5, 1.22, .92])) }, s: { value: new T.Vector3(...look.dir).normalize() }, near: { value: look.hills || (night ? .25 : .30) } },
    vertexShader: 'varying vec2 k;varying vec3 d;void main(){k=uv;d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D t;uniform vec3 haze,lit,s;uniform float near;varying vec2 k;varying vec3 d;void main(){vec4 c=texture2D(t,vec2(k.x*6.+.35,k.y));if(c.a<.01)discard;float w=pow(max(dot(normalize(d),s),0.),3.);gl_FragColor=vec4(mix(c.rgb*lit*(1.-.45*w),haze*(1.+.35*w),clamp(near+.35*w+.55*smoothstep(.75,.25,k.y),0.,1.)),c.a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 4; return o;
}

// ---------- everything placed along the stage ----------
export function scenery({ env, st, look, root, lods, hq, addHit, near, up, sites, crowd, rocks }) {
  const { A, TIME } = env, q = rng(st.def.seed * 31 + 7), high = st.id === 'mountain', D = drawings(), spots = root.userData.spots = sites.map(s => [s.kind, s.x, s.z]), pick = a => a[Math.floor(q() * a.length)], range = (a, b) => a + q() * (b - a);
  const roadAt = (x, z) => { const { x0, z0, nx, nz, D, dist } = st.grid, i = Math.round((x - x0) / D), j = Math.round((z - z0) / D); return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : dist[j * nx + i]; };
  const blocked = (x, z, R) => { let hit = false; near(x, z, (a, b, r) => { if ((a - x) ** 2 + (b - z) ** 2 < (R + r) ** 2) hit = true; }); return hit; }, quiet = (x, z, R) => crowd.every(c => (c.x - x) ** 2 + (c.z - z) ** 2 > R * R) && sites.every(c => (c.x - x) ** 2 + (c.z - z) ** 2 > 81);
  // instanced copies in cells, each hidden beyond `far`; an item is [matrix, x, z, brightness or colour]
  const copies = (geo, mat, items, far, shadow = true) => { const cell = new Map(), D = hq ? 60 : 90; for (const p of items) { const k = Math.floor(p[1] / D) + ',' + Math.floor(p[2] / D); (cell.get(k) || cell.set(k, []).get(k)).push(p); }
    for (const l of cell.values()) { const m = new T.InstancedMesh(geo, mat, l.length); l.forEach(([a, , , c], i) => { m.setMatrixAt(i, a); m.setColorAt(i, typeof c === 'number' ? C.setScalar(c) : c); }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); root.add(m); lods.push([m, far]); } };

  { // undergrowth under the trees, and patches of bilberry in autumn colours
    const l = [], b = [], shrub = bushes(st, b), q2 = rng(st.def.seed * 17 + 2), n = Math.round(st.N * (hq ? 38 : 13)); for (let k = 0; k < n; k++) { const i = Math.floor(q() * (st.N - 1)), d = 5 + q() ** 1.4 * 40, sd = q() < .5 ? -1 : 1, [x, z] = beside(st, i, sd * (W + d)), red = st.fbm(x * .045 + 70, z * .045, 2) > .10; if (d < 12 ? !red : roadAt(x, z) < W + 9) continue; if (d < 12 && st.locate(x, z, i).d < W + 4.2) continue;
        const dens = red ? .95 : .62 + st.fbm(x * .06 + 11, z * .06, 2) * 1.5; if (q() > dens) continue; const old = red ? 4 : pick([2, 1, 4, 5, 2, 0]), s = red ? range(.5, 1) : range(.85, 1.5), v = q2(), kind = red ? (v < .70 ? 6 : v < .82 ? 7 : v < .90 ? 8 : 4) : v < .16 ? 8 : v < .34 ? 9 : v < .50 ? 6 : old, size = CARD[kind], yaw = q() * 6.283, tint = range(.7, 1.1); if (d > 7 && kind < 6 && shrub(x, z, i, red ? .3 : .16)) continue;
        l.push([x, st.ground(x, z, i) - .06, z, yaw, size[0] * s, size[1] * s * 1.15, kind, (red && kind === 4 ? 2 : 0) + tint]); }
    for (const [list, mats] of [[l, plantMaterial(env, A.ca, A.can, 8, 5, 4, 2, true, false)], [b, bushMaterial(env, A)]]) { const cell = new Map(); for (const p of list) { const k = Math.floor(p[0] / 40) + ',' + Math.floor(p[2] / 40); (cell.get(k) || cell.set(k, []).get(k)).push(p); } for (const c of cell.values()) { const m = plants(c, mats, false); m.receiveShadow = true; root.add(m); lods.push([m, hq ? 105 : 60]); } }
  }
  { // young firs and pines coming up between the big ones
    const l = [], n = Math.round(st.N * (hq ? 2.6 : 1.2)), kinds = [[3, 8.87, 6.01], [6, 9.04, 5.94]]; for (let k = 0; k < n; k++) { const i = Math.floor(q() * (st.N - 1)), [x, z] = beside(st, i, (q() < .5 ? -1 : 1) * (W + 6 + q() ** 1.3 * 34)); if (roadAt(x, z) < W + 5 || st.fbm(x * .05 + 23, z * .05, 2) + q() * .5 < .16 || !quiet(x, z, 14) || blocked(x, z, .3)) continue; const [kind, h, w] = kinds[st.fbm(x * .011 + 9, z * .011, 2) > .06 ? 1 : 0], s = .13 + q() ** 2 * .24; l.push([x, st.ground(x, z, i) - .06, z, q() * 6.283, h * s, w * s * 1.15, kind, range(.75, 1.15)]); }
    const mats = plantMaterial(env, A.tr, A.trn, 16, 4, 8, 2, false, false), cell = new Map(); for (const p of l) { const k = Math.floor(p[0] / 60) + ',' + Math.floor(p[2] / 60); (cell.get(k) || cell.set(k, []).get(k)).push(p); } for (const c of cell.values()) { const m = plants(c, mats, false); root.add(m); lods.push([m, hq ? 170 : 100]); }
  }
  { // outcrops: one or two big rocks with smaller ones around, most of them where the ground rises
    const sets = [0, 1, 2, 3, 4, 5].map(() => []), one = (x, z, i, R, sink) => { const y = st.ground(x, z, i); sets[Math.floor(q() * (hq ? sets.length : 3))].push([place(x, y - R * sink, z, q() * 6.28, R * range(.85, 1.2), R * range(.8, 1.35), R, range(-.3, .3), range(-.3, .3)), x, z, range(.75, 1.25)]); if (R > .3) addHit(x, z, R * .95); };
    for (let made = 0, t = 0, n = Math.round(st.len / (high ? 15 : 28)); t < 4000 && made < n; t++) { const i = 6 + Math.floor(q() * (st.N - 12)), sd = q() < .5 ? -1 : 1, d = 4.6 + q() ** 1.9 * 15, [x, z] = beside(st, i, sd * (W + d)), rise = st.ground(...beside(st, i, sd * (W + d + 3))) - st.ground(...beside(st, i, sd * (W + d - 2))); if (rise < q() * 1.2 - .5 || roadAt(x, z) < W + 3 || !quiet(x, z, 17)) continue;
      const R = range(.8, high ? 2.2 : 1.5), L = st.locate(x, z, i); if (L.d < W + 3 + R || blocked(x, z, R * .7)) continue; made++; spots.push(['rock', x, z]); one(x, z, i, R, .1);
      for (let k = 0, m = 3 + q() * 4; k < m; k++) { const a = q() * 6.28, r = R * range(1, 1.9), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, s = R * range(.28, .65); if (st.locate(px, pz, i).d > W + 2.6 + s && !blocked(px, pz, -.1)) one(px, pz, i, s, .15); }
      for (let k = 0; k < (hq ? 9 : 4); k++) { const a = q() * 6.28, r = R * range(1.2, 2.8), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (st.locate(px, pz, i).d > W + 1.2) one(px, pz, i, range(.07, .24), .1); } }
    const mat = rockMaterial(A, new T.Color(1.55, 1.5, 1.42)); sets.forEach((l, k) => copies(rocks[k], mat, l, hq ? 170 : 110));
  }
  const straight = (i, n) => { for (let k = 0; k <= n; k += 3) if (Math.abs(st.K[Math.min(st.N - 1, i + k)]) > .012) return false; return true; }, runs = (n, len, f) => { const used = []; for (let made = 0, t = 0; t < 700 && made < n; t++) { const i = 36 + Math.floor(q() * (st.N - 110)), sd = q() < .5 ? -1 : 1; if (!straight(i, len) || used.some(([a, s]) => s === sd && Math.abs(a - i) < len + 12)) continue; const [x, z] = beside(st, i + (len >> 1), sd * (W + 5)); if (!quiet(x, z, 24 + len)) continue; used.push([i, sd]); spots.push([high ? 'wall' : 'fence', x, z]); f(i, sd); made++; } };
  if (high) { // dry stone walls
    const stone = rocks.slice(6), l = [];
    runs(12, 14, (i, sd) => { const o = sd * (W + 4.4); for (let s = 0; s < 28; s += .4) { const j = i + Math.floor(s / 2), f = s / 2 % 1, a = beside(st, j, o), b = beside(st, j + 1, o), x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f; if (blocked(x, z, .15) && !l.some(e => Math.hypot(e[1] - x, e[2] - z) < 1.4)) continue; const y = st.ground(x, z, j), end = Math.min(s, 27.6 - s), n = end < .5 ? 2 : end < 1.2 ? 3 : 4; let h = -.05; const al = [-Math.sin(st.T[j]), -Math.cos(st.T[j])]; for (let r = 0; r < n; r++) { const big = range(.09, .16) * (r ? 1 : 1.25), e = range(-.2, .2), wide = range(.15, .33); l.push([place(x + al[0] * e + range(-.05, .05), y + h + big, z + al[1] * e + range(-.05, .05), st.T[j] + Math.PI / 2 + range(-.5, .5), wide, big * 1.15, range(.18, .27) * (1 - r * .07), range(-.2, .2), range(-.28, .28)), x, z, range(.55, 1.3)]); h += big * 1.7; } if (Math.round(s / .4) % 2 === 0) addHit(x, z, .24); } });
    const mat = rockMaterial(A, new T.Color(1.5, 1.62, 1.75)); stone.forEach((g, k) => copies(g, mat, l.filter((_, i) => i % 3 === k), hq ? 130 : 75));
  } else { // split-rail fences
    const b = [], rails = []; runs(13, 15, (i, sd) => { const o = sd * (W + 4.5), at = []; for (let k = 0; k <= 15; k++) { const [x, z] = beside(st, i + k, o); at.push([x, st.ground(x, z, i + k), z, blocked(x, z, .12)]); } at.forEach(([x, y, z, bad], k) => { if (bad) return; b.push([place(x, y + .42, z, q() * 6.28, .1, 1.25, .1, range(-.06, .06), range(-.06, .06)), x, z, range(.7, 1.1)]); const n = at[k + 1]; if (!n || n[3]) return; const mx = (x + n[0]) / 2, mz = (z + n[2]) / 2, l = Math.hypot(n[0] - x, n[2] - z), yaw = Math.atan2(n[0] - x, n[2] - z); if (blocked(mx, mz, .1)) return; addHit(x, z, .12); addHit(mx, mz, .1);
      for (const h of [.38, .82]) { if (q() < .07) continue; const slip = q() < .05 ? -.3 : 0; rails.push([place(mx, (y + n[1]) / 2 + h + slip / 2, mz, yaw, range(.06, .085), range(.09, .12), l * 1.06, Math.atan2(y - n[1] - slip, l) + range(-.015, .015)), mx, mz, range(.7, 1.15)]); } }); });
    const g = new T.BoxGeometry(1, 1, 1), g2 = g.clone(); for (const [a, long] of [[g, 1], [g2, 2]]) { const p = a.attributes.position, u = a.attributes.uv; for (let i = 0; i < p.count; i++) { const c = [p.getX(i), p.getY(i), p.getZ(i)]; u.setXY(i, c[long] * (long === 1 ? 1 : 1.7), (c[0] + c[3 - long]) * .1 + .3); } } const mat = wood(0x9d9180); copies(g, mat, b, hq ? 150 : 85); copies(g2, mat, rails, hq ? 150 : 85);
  }
  { // straw bales on the outside of tight corners
    const g = baleShape(hq); const l = [];
    for (const n of st.notes) if (!n.jump && n.lvl <= 3) { const a = Math.round((n.s + n.len * .32) / 2), e = Math.round((n.s + n.len * .82) / 2); for (let i = a, row = 0; i <= e && row < 14; i++) for (const f of [0, .55]) { row++; const o = n.dir * (W + 4.05), [x0, z0] = beside(st, i, o), [x1, z1] = beside(st, Math.min(st.N - 1, i + 1), o), x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f; if (st.locate(x, z, i).d < W + 3.6 || blocked(x, z, .45) && !l.some(b => Math.hypot(b[1] - x, b[2] - z) < 1.6) || q() < .06) continue; const y = st.ground(x, z, i), yaw = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2; l.push([place(x, y + .2, z, yaw + range(-.09, .09), 1.05, .46, .52, 0, range(-.03, .03)), x, z, range(.85, 1.15)]); if (q() < .62) l.push([place(x + range(-.1, .1), y + .655, z + range(-.1, .1), yaw + range(-.14, .14), 1.05, .45, .5), x, z, range(.85, 1.15)]); addHit(x, z, .5); } }
    const e = rng(23); for (const i of [5, st.N - 6]) for (let k = -4; k <= 4; k++) for (const up of [0, 1]) { if (up && e() < .45) continue; /* a row across the road where it is closed, before the start and after the finish */ const [x, z] = beside(st, i, k * 1.12 + (up ? .3 : 0) + (e() - .5) * .1); l.push([place(x, st.ground(x, z, i) + .2 + up * .455, z, st.T[i] + (e() - .5) * .2, 1.05, .46, .52), x, z, .85 + e() * .3]); if (!up) addHit(x, z, .5); }
    const straw = new T.MeshStandardMaterial({ map: A.bale, normalMap: A.balen, roughness: 1, alphaTest: .4, side: T.DoubleSide }); straw.onBeforeCompile = s => { TAME(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.')); }; copies(g, straw, l, hq ? 170 : 110);
  }
  { // flexible marker posts: they lie down when the car runs over them
    const g = new T.CylinderGeometry(.038, .045, 1, 7, 8).translate(0, .5, 0), p = g.attributes.position, k = new Float32Array(p.count * 3), car = { value: new T.Vector3() }; for (let i = 0; i < p.count; i++) { const y = p.getY(i); k.set(y > .70 && y < .80 ? [.9, .30, .05] : y > .6 && y < .9 ? [.03, .03, .035] : [1.1, 1.08, 1.0], i * 3); } g.setAttribute('color', new T.BufferAttribute(k, 3)); const l = [];
    for (let i = 20; i < st.N - 12; i += Math.abs(st.K[i]) > .012 ? 6 : 13) for (const sd of [-1, 1]) { const [x, z] = beside(st, i, sd * (W + .95)); if (st.locate(x, z, i).d < W + .8 || q() < .05) continue; l.push([place(x, st.ground(x, z, i) - .05, z, q() * 6, 1, range(.95, 1.08), 1, range(-.05, .05), range(-.05, .05)), x, z, range(.8, 1.05)]); }
    const m = new T.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = s => { s.uniforms.uCar = car; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uCar;').replace('#include <begin_vertex>', 'vec3 transformed=position; { vec2 e=instanceMatrix[3].xz-uCar.xz; float f=1.-smoothstep(1.1,1.7,length(e)); transformed.xz+=normalize(e+vec2(1e-4))*position.y*f*.9; transformed.y*=1.-f*.93; }')
      ; s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.55,.16,.02)*step(.5,vColor.r-vColor.g);'); };
    copies(g, m, l, hq ? 150 : 90, false); up.push((t, c) => car.value.set(c.x, c.y, c.z));
  }
  const cloth = (pic, wave) => { const m = new T.MeshStandardMaterial({ map: pic, side: T.DoubleSide, roughness: .7 }); m.onBeforeCompile = s => { TAME(s); s.uniforms.uT = TIME; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; attribute vec4 aW;').replace('#include <begin_vertex>', `vec3 transformed=position+aW.xyz*aW.w*${wave}*(sin(uT*3.4+position.x*1.7+position.z*1.3+position.y*1.1)+.5*sin(uT*5.9+position.y*3.1+position.x));`); }; m.customProgramCacheKey = () => 'cloth' + wave; return m; };
  const sheet = () => ({ P: [], U: [], W: [], I: [] }), sew = (s, mat) => { if (!s.I.length) return; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(s.P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(s.U, 2)); g.setAttribute('aW', new T.Float32BufferAttribute(s.W, 4)); g.setIndex(s.I); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new T.Mesh(g, mat); m.boundingSphere = g.boundingSphere; m.castShadow = m.receiveShadow = true; root.add(m); lods.push([m, 260]); };
  const patch = (s, nu, nv, f) => { const b = s.P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const { p, uv, w } = f(i / nu, j / nv); s.P.push(...p); s.U.push(...uv); s.W.push(...w); if (i < nu && j < nv) { const e = b + j * (nu + 1) + i; s.I.push(e, e + 1, e + nu + 2, e, e + nu + 2, e + nu + 1); } } };
  const posts = [];
  { // printed banners on the crowd's tape line, flags before the arches
    for (const c of crowd) { const s = sheet(), o = c.side * (W + 4.95); for (let k = -3; k < 3; k++) { const i = c.i + k * 2, j = i + 2; if (i < 1 || j > st.N - 1 || q() < .12) continue; const a = beside(st, i, o), b = beside(st, j, o), ya = st.ground(...a, i), yb = st.ground(...b, j), nx = Math.cos(st.T[i]), nz = -Math.sin(st.T[i]), v0 = k & 1 ? .5 : 0, sag = range(.02, .06); posts.push([a[0], ya, a[1], 1.15], [b[0], yb, b[1], 1.15]);
        patch(s, 10, 3, (u, v) => { const t = .03 + u * .94, y = ya + (yb - ya) * t + .2 + v * .78 - sag * Math.sin(u * Math.PI) * v; return { p: [a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t], uv: [c.side > 0 ? 1 - u : u, v0 + .003 + v * .494], w: [nx, 0, nz, Math.sin(u * Math.PI) * (1 - v * .5)] }; }); }
      sew(s, cloth(D.banner, '.022')); }
    for (const s0 of [st.start, st.finish]) { const s = sheet(); for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { const i = Math.round(s0 / 2) - 3 - k * 4; if (i < 1) continue; const [x, z] = beside(st, i, sd * (W + 2.1)), y = st.ground(x, z, i), fx = Math.cos(st.T[i]) * sd, fz = -Math.sin(st.T[i]) * sd, col = (k + (sd > 0)) & 1; posts.push([x, y, z, 3.7]);
        patch(s, 5, 10, (u, v) => { const wide = .78 * Math.min(1, .55 + 1.1 * Math.sqrt(Math.max(0, 1 - v))) * u; return { p: [x + fx * wide, y + .75 + v * 2.85 - u * u * .1 * v, z + fz * wide], uv: [(col + (sd > 0 ? u : 1 - u) * .98 + .01) / 2, v], w: [-Math.sin(st.T[i]), 0, -Math.cos(st.T[i]), u] }; }); }
      sew(s, cloth(D.flag, '.075')); }
    copies(new T.CylinderGeometry(.022, .026, 1, 6).translate(0, .5, 0), new T.MeshStandardMaterial({ color: 0xb9bcc0, roughness: .4, metalness: .6 }), posts.map(([x, y, z, h]) => [place(x, y - .1, z, 0, 1, h + .1, 1), x, z, 1]), 140);
  }
  { // kilometre boards
    const leg = []; for (let k = 1; st.start + k * 500 < st.finish - 30; k++) { const i = Math.round((st.start + k * 500) / 2), [x, z] = beside(st, i, W + 1.9), y = st.ground(x, z, i), yaw = st.T[i] - .12, n = (k / 2).toFixed(1), m = new T.Mesh(new T.BoxGeometry(.72, .45, .025), new T.MeshStandardMaterial({ map: D.kept[n] ||= D.km(n), roughness: .6 })); m.position.set(x, y + 1.05, z); m.rotation.y = yaw; m.castShadow = true; root.add(m); leg.push([place(x - Math.sin(yaw) * .04, y + .5, z - Math.cos(yaw) * .04, yaw, .07, 1.5, .05), x, z, .9]); }
    if (leg.length) copies(new T.BoxGeometry(1, 1, 1), wood(0xd8c3a0), leg, 160);
  }
  { // cabins and raised hides
    const H = A.homes, shape = { cabin: building(H.cabin), tower: building(H.tower) }, mat = new T.MeshStandardMaterial({ map: A.house, normalMap: A.housen, roughness: .9, vertexColors: true }), panes = []; mat.onBeforeCompile = TAME;
    for (const s of sites) { const cabin = s.kind === 'cabin', m = new T.Mesh(shape[s.kind].clone().applyMatrix4(place(s.x, s.hi + (cabin ? .12 : 0), s.z, s.yaw)), mat); m.castShadow = m.receiveShadow = true; root.add(m); lods.push([m, 260]);
      if (!cabin) { addHit(s.x, s.z, 1.15); continue; } for (const [x, y, z, w, h] of H.panes) panes.push(new T.Matrix4().multiplyMatrices(place(s.x, s.hi + .12, s.z, s.yaw), place(x, y, z, 0, w, h, 1)));
      for (const [a, c] of [[-1.5, -1], [0, -1], [1.5, -1], [-1.5, 1], [0, 1], [1.5, 1]]) addHit(s.x + Math.cos(s.yaw) * a + Math.sin(s.yaw) * c, s.z - Math.sin(s.yaw) * a + Math.cos(s.yaw) * c, 1.25); }
    if (panes.length) { const [x, y, w, h] = H.window, g = new T.PlaneGeometry(1, 1), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (x + 1 + uv.getX(i) * (w - 2)) / 2048, (y + 1 + (1 - uv.getY(i)) * (h - 2)) / 1024); const m = new T.InstancedMesh(g, new T.MeshBasicMaterial({ map: A.house, color: new T.Color().setScalar(look.sky < .5 ? .9 : 1) }), panes.length); panes.forEach((a, i) => m.setMatrixAt(i, a)); m.computeBoundingSphere(); root.add(m); }
  }
  { // leaves in the air: a box of them goes with the camera, each leaf keeps its place in the world
    const n = hq ? 110 : 45, P = new Float32Array(n * 3).map(() => q()), g = new T.BufferGeometry(), eye = { value: new T.Vector3() }, night = look.sky < .5; g.setAttribute('position', new T.BufferAttribute(P, 3));
    const m = new T.ShaderMaterial({ uniforms: { uT: TIME, uEye: eye, h: { value: 600 }, k: { value: night ? .10 : look.rain ? .35 : .8 } }, vertexShader: 'uniform vec3 uEye;uniform float uT,h;varying float a;varying vec3 c;void main(){vec3 B=vec3(30.,11.,30.),s=position*B;float r=fract(position.x*91.7+position.z*37.);s.y-=uT*(.5+r*.5);s.xz+=vec2(sin(uT*1.1+r*40.),cos(uT*.9+r*70.))*.6+uT*.25;vec3 p=uEye-B*.5+mod(s-uEye,B);a=uT*(2.+r*3.)+r*50.;c=mix(vec3(.75,.33,.06),vec3(.62,.46,.14),r);vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=-v.z<1.2?0.:min(14.,.075*h/-v.z);}',
      fragmentShader: 'uniform float k;varying float a;varying vec3 c;void main(){vec2 p=gl_PointCoord-.5;p=mat2(cos(a),sin(a),-sin(a),cos(a))*p;p.y/=.35+.65*abs(cos(a*1.7));if(abs(p.y)>.24*(1.-4.*p.x*p.x))discard;gl_FragColor=vec4(c*k,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    const o = new T.Points(g, m); o.frustumCulled = false; o.onBeforeRender = R => { m.uniforms.h.value = R.domElement.height; }; root.add(o); up.push((t, c, cam) => eye.value.copy(cam));
  }
}
