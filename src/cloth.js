// Cloth beside the road: the arches filled with air, printed banners and feather flags, and the poles, straps and the fan that go with them.
// How they fold was worked out in Blender (tools/blender/cloth.py): cloth.json has simple shapes, and one picture (cloth_n.webp) the folds
// that those lack, with how open a spot is to the sky as its third number. What is printed on them is drawn here.
import * as T from 'three';
import { TAME, READ } from './trackside.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export const printed = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
const FONT = '"Saira Condensed","Noto Sans TC",sans-serif', SHEET = [2048, 1024], BOX = { arch: [0, 0, 2048, 704], banner: [0, 712, 1360, 304], flag: [1368, 712, 680, 304] };
const spot = (k, u, v) => { const [x, y, w, h] = BOX[k]; return [(x + .5 + u * (w - 1)) / SHEET[0], (y + .5 + v * (h - 1)) / SHEET[1]]; }; // where a point of a piece is in the picture of the folds

// wave: how far the wind moves it, in metres (attribute aW: which way, and how loose a point hangs); thin: share of the sun that comes through from behind
export function fabric({ A, TIME, SUN }, map, { wave = 0, thin = 0, roughness = .7, folds = 1, relief = A.clothn } = {}) {
  const m = new T.MeshStandardMaterial({ map, normalMap: relief, roughness, side: thin ? T.DoubleSide : T.FrontSide });
  m.onBeforeCompile = s => {
    READ(s); s.uniforms.uT = TIME; s.uniforms.uSun = SUN; let v = s.vertexShader, f = s.fragmentShader;
    if (wave) v = v.replace('#include <common>', '#include <common>\nuniform float uT; attribute vec4 aW;')
      .replace('#include <beginnormal_vertex>', `float pa=uT*3.4+position.x*1.7+position.z*1.3+position.y*1.1, pb=uT*5.9+position.y*3.1+position.x, am=aW.w*${wave}; vec3 slope=cos(pa)*vec3(1.7,1.1,1.3)+.5*cos(pb)*vec3(1.,3.1,0.);
        vec3 objectNormal=normalize(normal-am*dot(aW.xyz,normal)*2.*(slope-normal*dot(slope,normal)));`)
      .replace('#include <begin_vertex>', 'vec3 transformed=position+aW.xyz*am*(sin(pa)+.5*sin(pb));');
    if (thin) { v = v.replace('#include <common>', '#include <common>\nuniform vec3 uSun;').replace('#include <shadowmap_vertex>', T.ShaderChunk.shadowmap_vertex.replace('vec4 shadowWorldPosition;', 'shadowWorldNormal*=dot(shadowWorldNormal,uSun)<0.?-1.:1.; vec4 shadowWorldPosition;')); // the side away from the sun is not in the shade of the cloth itself
      f = f.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\nreflectedLight.directDiffuse+=max(0.,-dot(normal,directLight.direction))*directLight.color*BRDF_Lambert(material.diffuseColor*(.35+.65*material.diffuseColor))*${thin.toFixed(2)};`); }
    s.vertexShader = v; s.fragmentShader = f
      .replace('#include <normal_fragment_maps>', `vec3 fold=texture2D(normalMap,vNormalMapUv).xyz; { vec2 e=(fold.xy*2.-256./255.)*${folds.toFixed(2)}; normal=normalize(normalize(tbn[0]+vec3(1e-9))*e.x+normalize(tbn[1]+vec3(1e-9))*e.y+tbn[2]*sqrt(max(.04,1.-dot(e,e)))); }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=.25+.75*fold.z; reflectedLight.indirectSpecular*=fold.z*fold.z; reflectedLight.directDiffuse*=.55+.45*fold.z;');
  };
  m.customProgramCacheKey = () => ['fabric', wave, thin, folds].join(); return m;
}
let solid = null; export const gearMaterial = () => { if (!solid) { solid = new T.MeshStandardMaterial({ vertexColors: true, roughness: .55 }); solid.onBeforeCompile = TAME; } return solid; };
// Small solid things from Blender (tools/blender/gear.py), each with a matrix, joined into one shape. Items may also be shapes with colours made here.
export function join(list) {
  const P = [], N = [], C = [], I = [], v = new T.Vector3(), n = new T.Matrix3(); for (const [g, m] of list) { const o = P.length / 3; n.getNormalMatrix(m); for (let i = 0; i < g.P.length; i += 3) { v.set(g.P[i], g.P[i + 1], g.P[i + 2]).multiplyScalar(.001).applyMatrix4(m); P.push(v.x, v.y, v.z); v.set(g.N[i], g.N[i + 1], g.N[i + 2]).applyMatrix3(n).normalize(); N.push(v.x, v.y, v.z); for (let k = 0; k < 3; k++) C.push((g.C[i + k] / 255) ** 2); } for (const i of g.I) I.push(i + o); }
  const g = new T.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(k, new T.Float32BufferAttribute(a, 3)); g.setIndex(I); return g;
}
// A strap of webbing from a to b that hangs a little, w wide
function strap(a, b, w, col) {
  const d = new T.Vector3().subVectors(b, a), s = new T.Vector3(0, 1, 0).cross(d).normalize(), n = new T.Vector3().crossVectors(d, s).normalize(), g = { P: [], N: [], C: [], I: [] }, K = 8, p = new T.Vector3();
  for (const e of [1, -1]) for (let k = 0; k <= K; k++) { const t = k / K, tw = .5 * Math.sin(t * 5 + a.x), cs = Math.cos(tw), sn = Math.sin(tw); for (const f of [-1, 1]) { p.copy(a).addScaledVector(d, t).addScaledVector(s, f * w / 2 * cs).addScaledVector(n, f * w / 2 * sn + e * .003); p.y -= .10 * 4 * t * (1 - t); g.P.push(p.x * 1000, p.y * 1000, p.z * 1000); g.N.push(...n.toArray().map((x, i) => e * (x * cs - s.getComponent(i) * sn))); g.C.push(...col); }
    if (k < K) { const q = (e > 0 ? 0 : 2 * K + 2) + k * 2; g.I.push(...(e > 0 ? [q, q + 1, q + 3, q, q + 3, q + 2] : [q, q + 3, q + 1, q, q + 2, q + 3])); } } return g;
}

// ---------- the arch ----------
function archShape({ P, N, S, n, L }) { // cloth.json holds the left half, the right one is its mirror image
  const p = [], m = [], u = [], q = [], I = [], half = L / 2, rows = S.length; for (const e of [1, -1]) { const o = p.length / 3;
    S.forEach((s, i) => { for (let j = 0; j < n; j++) { const k = (i * n + j) * 3, mid = i === rows - 1; p.push(mid ? 0 : e * P[k] / 1000, P[k + 1] / 1000, P[k + 2] / 1000); m.push(mid ? 0 : e * N[k], N[k + 1], N[k + 2]); u.push(e > 0 ? s / 1000 / L : 1 - s / 1000 / L, j / (n - 1)); q.push(...spot('arch', s / 1000 / half, j / (n - 1))); if (i < rows - 1 && j < n - 1) { const a = o + i * n + j, b = a + n; I.push(...(e > 0 ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1])); } } }); }
  const g = new T.BufferGeometry(); for (const [k, a, c] of [['position', p, 3], ['normal', m, 3], ['uv', u, 2], ['uv1', q, 2]]) g.setAttribute(k, new T.Float32BufferAttribute(a, c)); g.setIndex(I); g.normalizeNormals(); return g;
}
// low(x, z): how high the ground lies at a place seen from the arch
const archArt = {};
export function arch(env, q, txt, bg, bg2, fg, low) {
  const J = env.A.cloth, { L, seams } = J.arch, w = 5.4, h = 5.2, key = txt + bg + bg2 + fg;
  let art = archArt[key]; const chance = q; if (art) for (let i = 0; i < art.drawn; i++) q(); // what comes after stands where it would if this had been painted anew
  else {
    let drawn = 0; q = () => { drawn++; return chance(); };
    const X = 4096, H = 512, [c, g] = canvas(X, H), px = X / L, all = [...seams, ...seams.map(s => L * 1000 - s)].map(s => s / 1000), foot = seams[2] / 1000, wide = 2 * (w - 1.05), round = Math.PI * 2 * .56;
    g.fillStyle = bg; g.fillRect(0, 0, X, H); g.fillStyle = bg2; g.fillRect(0, 0, foot * px, H); g.fillRect(X - foot * px, 0, foot * px, H); g.fillStyle = fg; for (const x of [foot + .03, L - foot - .12]) g.fillRect(x * px, 0, .09 * px, H);
    for (let i = 0; i + 1 < seams.length; i++) for (const e of [0, 1]) { const a = seams[i] / 1000, b = seams[i + 1] / 1000, x = (e ? L - b : a) * px; g.fillStyle = q() < .5 ? `rgba(255,255,255,${q() * .05})` : `rgba(0,0,0,${q() * .07})`; g.fillRect(x, 0, (b - a) * px, H); } // no two lengths of cloth are quite the same
    const word = (sx, sy, y) => { g.save(); g.translate(X / 2, y); g.scale(sx * px / (H / round), sy); g.font = `italic 900 ${H * .215}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg; g.fillText(txt, 0, 4, (wide - .5) * H / round); g.restore(); }; word(1, -1, H * .75); word(-1, 1, H * .25);
    for (const s of all) { const x = s * px, n = 5.5; g.fillStyle = 'rgba(10,12,18,.26)'; g.fillRect(x - n, 0, n * 2, H); g.fillStyle = 'rgba(255,255,255,.35)'; for (const e of [-3.6, 3.6]) for (let y = 0; y < H; y += 5) g.fillRect(x + e - .5, y, 1.1, 2.6); // the tape over the seam, and its stitches
      const k = g.createLinearGradient(x - 22, 0, x + 22, 0); k.addColorStop(0, 'rgba(70,50,32,0)'); k.addColorStop(.5, 'rgba(70,50,32,.20)'); k.addColorStop(1, 'rgba(70,50,32,0)'); g.fillStyle = k; g.fillRect(x - 22, 0, 44, H); }
    for (const e of [0, 1]) { const k = g.createLinearGradient((e ? L - .4 : .4) * px, 0, (e ? L - 1.5 : 1.5) * px, 0); k.addColorStop(0, 'rgba(112,86,58,.55)'); k.addColorStop(.35, 'rgba(112,86,58,.20)'); k.addColorStop(1, 'rgba(112,86,58,0)'); g.fillStyle = k; g.fillRect(e ? X / 2 : 0, 0, X / 2, H); for (let i = 0; i < 3800; i++) { const d = .42 + q() ** 2.6 * 1.9, x = (e ? L - d : d) * px, r = .35 + q() ** 9 * 5; g.fillStyle = `rgba(${104 + q() * 30},${80 + q() * 22},${54 + q() * 16},${.10 + q() * .45})`; g.beginPath(); g.ellipse(x, q() * H, r * (1.2 + q()), r, 0, 0, 7); g.fill(); } } // thrown up from the road
    for (const e of [0, 1]) for (const f of [-1, 1]) { const x = (e ? L - 4.45 : 4.45) * px, yy = ((1 - f * .075) % 1) * H; g.fillStyle = 'rgba(12,14,20,.85)'; for (const o of [0, H]) { g.beginPath(); g.ellipse(x, yy - o, .13 * px, .13 * H / round, 0, 0, 7); g.fill(); } } // patches that hold the straps
    art = archArt[key] = { tex: printed(c), drawn }; q = chance;
  }
  const m = new T.Mesh(archShape(J.arch), fabric(env, art.tex, { roughness: .42, folds: 1 })), o = new T.Group(); m.castShadow = m.receiveShadow = true;
  const parts = [], a = new T.Vector3(), b = new T.Vector3(), M = (x, y, z, r = 0) => new T.Matrix4().makeRotationY(r).setPosition(x, y, z); for (const sd of [-1, 1]) for (const f of [-1, 1]) { a.set(sd * (w + .50), h - 1.25, f * .25); b.set(sd * (w + 1.75), 0, f * 2.9); b.y = low(b.x, b.z) + .12; parts.push([strap(a, b, .04, [196, 176, 104]), new T.Matrix4()], [J.peg, M(b.x, b.y - .13, b.z, Math.atan2(b.z - a.z, a.x - b.x))]); }
  const sd = Math.abs(low(w + 1.1, 0)) < Math.abs(low(-w - 1.1, 0)) ? 1 : -1; { const x = w + 1.12, tilt = Math.atan2(low(sd * (x + .3), -.1) - low(sd * (x - .3), -.1), .6); parts.push([J.fan, new T.Matrix4().compose(a.set(sd * x, low(sd * x, -.1) - .015, -.1), new T.Quaternion().setFromEuler(new T.Euler(0, sd > 0 ? -.10 : Math.PI + .10, tilt * .9, 'YXZ')), b.set(1, 1, 1))]); } // the fan, on the flatter side
  const k = new T.Mesh(join(parts), gearMaterial()); k.castShadow = k.receiveShadow = true; o.add(m, k); return [o, w];
}

// ---------- banners and flags ----------
let art = null; export function prints(q, eyes) {
  if (art) return art; const mud = (g, x0, y0, w, h, n, k = 1) => { for (let i = 0; i < n; i++) { const y = y0 + h - q() ** 2.4 * h, r = (.7 + q() ** 6 * 9) * k; g.fillStyle = `rgba(${96 + q() * 24},${74 + q() * 18},${50 + q() * 12},${.10 + q() * .42})`; g.beginPath(); g.ellipse(x0 + q() * w, y, r, r * (.6 + q() * .5), q() * 3, 0, 7); g.fill(); } }, text = (g, s, x, y, h, w, c) => { g.font = `italic 900 ${h}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, x, y, w); };
  const W = 1536, H = 310, [bc, b] = canvas(W, H * 2 + 20); // two sheets of 3.86 x .78 m, and a strip in the colour of the cord
  [['#e24a14', '#fdf8ee', 'NOODLE RALLY'], ['#142a58', '#fdf8ee', '林道拉力賽']].forEach(([bg, fg, t], i) => { b.save(); b.translate(0, i * H); b.beginPath(); b.rect(0, 0, W, H); b.clip(); b.fillStyle = bg; b.fillRect(0, 0, W, H); b.fillStyle = 'rgba(255,255,255,.13)'; for (let k = 0; k < 5; k++) for (const x of [70, W - 330]) { const a = x + k * 40; b.beginPath(); b.moveTo(a, H); b.lineTo(a + 90, 0); b.lineTo(a + 108, 0); b.lineTo(a + 18, H); b.fill(); }
    text(b, t, W / 2, H / 2 + 6, 214, W * .60, fg); const k = b.createLinearGradient(0, H * .55, 0, H); k.addColorStop(0, 'rgba(92,70,46,0)'); k.addColorStop(1, 'rgba(92,70,46,.38)'); b.fillStyle = k; b.fillRect(0, 0, W, H); mud(b, 0, 0, W, H, 1100, .9);
    b.fillStyle = 'rgba(0,0,0,.18)'; for (const y of [0, H - 13]) b.fillRect(0, y, W, 13); b.fillStyle = 'rgba(255,255,255,.30)'; for (const y of [12, H - 13]) for (let x = 0; x < W; x += 6) b.fillRect(x, y, 3.4, 1); // a hem that is sewn over
    for (const e of eyes) for (const y of [8, H - 8]) { const x = Math.min(W - 7, Math.max(7, e * W)); b.fillStyle = '#b9b7ae'; b.beginPath(); b.arc(x, y, 6, 0, 7); b.fill(); b.fillStyle = '#15161a'; b.beginPath(); b.arc(x, y, 3, 0, 7); b.fill(); } b.restore(); }); b.fillStyle = '#d9d3c2'; b.fillRect(0, H * 2, W, 20);
  const w = 256, h = 1006, [fc, f] = canvas(w * 4, h), X = x => x / .76 * w, Y = y => h - (y + .10) / 2.99 * h; // two designs, each for the left and for the right side of the road
  [['#e24a14', '#1a2440'], ['#142a58', '#e24a14']].forEach(([bg, b2], i) => { for (const back of [0, 1]) { f.save(); f.beginPath(); f.rect((i * 2 + back) * w, 0, w, h); f.clip(); f.translate((i * 2 + back) * w, 0); f.fillStyle = bg; f.fillRect(0, 0, w, h); f.fillStyle = b2; f.beginPath(); f.moveTo(0, h); f.lineTo(0, h * .78); f.lineTo(w, h * .64); f.lineTo(w, h); f.fill(); f.fillStyle = '#fdf8ee'; f.beginPath(); f.moveTo(0, h * .78); f.lineTo(0, h * .765); f.lineTo(w, h * .625); f.lineTo(w, h * .64); f.fill();
      f.save(); f.translate(w * .53, h * .43); f.rotate(-Math.PI / 2); text(f, 'RALLY', 0, 0, 205, h * .46, '#fdf8ee'); f.restore(); f.save(); if (back) { f.translate(w, 0); f.scale(-1, 1); }
      f.strokeStyle = 'rgba(8,10,18,.55)'; f.lineWidth = X(.085); f.beginPath(); f.moveTo(0, Y(-.1)); f.lineTo(0, Y(2.15)); for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI / 2; f.lineTo(X(.74 * (1 - Math.cos(a))), Y(2.15 + .74 * Math.sin(a))); } f.stroke(); f.strokeStyle = 'rgba(255,255,255,.28)'; f.lineWidth = 1.2; f.setLineDash([4, 3]); f.beginPath(); f.moveTo(w - 7, 0); f.lineTo(w - 7, h - 8); f.lineTo(0, h - 8); f.stroke(); f.restore(); /* the sleeve on the pole, and the hem */ mud(f, 0, h * .5, w, h * .5, 260, .7); f.restore(); } });
  return art = { banner: printed(bc), flag: printed(fc), H: H * 2 + 20 };
}
export const sheet = () => ({ P: [], U: [], F: [], W: [], I: [] });
export function sew(s) { const g = new T.BufferGeometry(); for (const [k, a, n] of [['position', s.P, 3], ['uv', s.U, 2], ['uv1', s.F, 2], ['aW', s.W, 4]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n)); g.setIndex(s.I); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
const lay = (s, rows, n, f) => { const b = s.P.length / 3; for (let i = 0; i < rows; i++) for (let j = 0; j < n; j++) { const { p, uv, uf, w } = f(i, j); s.P.push(...p); s.U.push(...uv); s.F.push(...uf); s.W.push(...w); if (i < rows - 1 && j < n - 1) { const e = b + i * n + j; s.I.push(e, e + 1, e + n + 1, e, e + n + 1, e + n); } } };
// From a to b (x, ground, z). side: 1 or -1, on which side of a to b the road is not; k: which print
export function banner(s, J, a, b, out, side, k, flip) {
  const { P, U, n } = J.banner, rows = U.length, dx = b[0] - a[0], dz = b[2] - a[2], H = 640, at = (x, y, z) => { const t = .015 + x / 3.86 * .97; return [a[0] + dx * t - out[0] * z, a[1] + (b[1] - a[1]) * t + .2 + y, a[2] + dz * t - out[1] * z]; };
  lay(s, rows, n, (i, j) => { const e = ((flip ? rows - 1 - i : i) * n + j) * 3, x = flip ? 3860 - P[e] : P[e], u = U[flip ? rows - 1 - i : i] / 1000, w = flip ? 1 - u : u, v = j / (n - 1); return { p: at(x / 1000, P[e + 1] / 1000, P[e + 2] / 1000), uv: [side > 0 ? 1 - w : w, 1 - (k * 310 + 1 + (1 - v) * 308) / H], uf: spot('banner', u, v), w: [out[0], 0, out[1], Math.sin(u * Math.PI) * (1 - v) * v ** .3 * 1.6] }; });
  for (const x of [.01, 3.85]) for (const y of [.02, .755]) { const p = at(x, y, 0), q = [x < 1 ? a : b, y + .2 + (y > .5 ? .02 : -.02)], r = [q[0][0], q[0][1] + q[1], q[0][2]]; lay(s, 2, 2, (i, j) => { const c = i ? r : p; return { p: [c[0], c[1] + (j - .5) * .012, c[2]], uv: [.5, 10 / H], uf: spot('banner', .06, .35), w: [0, 0, 0, 0] }; }); } // tied to the poles
}
// Stands at x, y, z. out: away from the road; on: along it
export function flag(s, J, [x, y, z], out, on, sd, k) {
  const { P, C, n } = J.flag; lay(s, P.length / 3 / n, n, (i, j) => { const e = i * n + j, X = P[e * 3] / 1000, Z = P[e * 3 + 2] / 1000 * sd, cx = C[e * 2] / 760, cy = (C[e * 2 + 1] / 1000 + .10) / 2.99; return { p: [x + out[0] * X + on[0] * Z, y + .75 + P[e * 3 + 1] / 1000, z + out[1] * X + on[1] * Z], uv: [(k * 2 + (sd > 0 ? 0 : 1) + .008 + (sd > 0 ? cx : 1 - cx) * .984) / 4, cy], uf: spot('flag', i / (P.length / 3 / n - 1), j / (n - 1)), w: [on[0], 0, on[1], j / (n - 1)] }; });
}
