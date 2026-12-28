// Things people put along a stage: inflatable arches, wooden stakes with tape, corner boards, stacks of felled timber.
import * as T from 'three';
import { W, rng } from './stage.js';

// Shapes made in Blender (tools/blender/timber.py)
export const shape = ({ P, N, U, I }) => { const g = new T.BufferGeometry(); for (const [k, v, n, by] of [['position', P, 3, 1000], ['normal', N, 3, 99], ['uv', U, 2, 4096]]) g.setAttribute(k, new T.Float32BufferAttribute(v.map(x => x / by), n)); g.setIndex(I); return g; };

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c, srgb = true) => { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
const ld = new T.TextureLoader(), kept = {}, file = (u, srgb) => kept[u] ||= (() => { const t = ld.load(u); if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; })();
export const wood = (color = 0xffffff) => new T.MeshStandardMaterial({ map: file('planks.webp', true), normalMap: file('planks_n.webp'), roughness: .9, color });
const time = { value: 0 }, M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(1, 1, 1);
const spatter = (g, w, h, q, n, y0) => { for (let i = 0; i < n; i++) { const y = h - q() ** 1.8 * (h - y0), R = .5 + q() ** 5 * w * .012; g.fillStyle = `rgba(${95 + q() * 40},${72 + q() * 30},${48 + q() * 20},${.12 + q() * .4})`; g.beginPath(); g.ellipse(q() * w, y, R, R * (.7 + q()), 0, 0, 7); g.fill(); } };

// An air-filled arch: welded panels that bulge between their seams, square shoulders, the name printed on the fabric.
function archShape(w, h, R) {
  const c = 1.05, pts = [[-w, -.5], [-w, h - c], [-w + c, h], [w - c, h], [w, h - c], [w, -.5]].map(p => new T.Vector3(p[0], p[1], 0)), path = [];
  let L = 0; for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1], l = a.distanceTo(b), n = Math.ceil(l / .085); for (let i = k ? 1 : 0; i <= n; i++) path.push([a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, L + l * i / n]); L += l; }
  const NR = 26, P = [], U = [], I = [], panel = L / Math.round(L / 1.02);
  path.forEach(([x, y, s], i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l, f = s / panel % 1, bulge = Math.sqrt(Math.sin(Math.PI * Math.min(.9999, Math.max(1e-4, f)))), r = R * (.925 + .075 * bulge);
    for (let j = 0; j <= NR; j++) { const p = j / NR * 6.283185, pk = 1 + (1 - bulge) * .012 * Math.sin(p * 13 + i); P.push(x - ty * Math.cos(p) * r * pk, y + tx * Math.cos(p) * r * pk, Math.sin(p) * r * pk); U.push(s / L, j / NR); if (i < path.length - 1 && j < NR) { const q = i * (NR + 1) + j; I.push(q, q + 1, q + NR + 1, q + 1, q + NR + 2, q + NR + 1); } } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return [g, L, panel];
}
function arch(txt, bg, bg2, fg) {
  const w = W + 1.7, h = 5.2, R = .56, [geo, L, panel] = archShape(w, h, R), X = 4096, H = 512, [c, g] = cv(X, H), [bc, b] = cv(2048, 256), q = rng(txt.length * 13 + 5), px = X / L, beam = [L / 2 - (w - 1.05), L / 2 + (w - 1.05)];
  g.fillStyle = bg; g.fillRect(0, 0, X, H); g.fillStyle = bg2; g.fillRect(0, 0, 1.6 * px, H); g.fillRect(X - 1.6 * px, 0, 1.6 * px, H); g.fillStyle = fg; g.fillRect(1.6 * px, 0, .09 * px, H); g.fillRect(X - 1.69 * px, 0, .09 * px, H);
  const word = (s, sx, sy, y) => { g.save(); g.translate(X / 2, y); g.scale(sx * px / (H / (6.283 * R)), sy); g.font = `italic 900 ${H * .215}px "Saira Condensed","Noto Sans TC",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg; g.fillText(s, 0, 4, (beam[1] - beam[0] - .5) * H / (6.283 * R)); g.restore(); }; word(txt, 1, -1, H * .75); word(txt, -1, 1, H * .25);
  for (let s = 0; s < L; s += panel) { const x = s * px; const k = g.createLinearGradient(x - 26, 0, x + 26, 0); k.addColorStop(0, 'rgba(0,0,0,0)'); k.addColorStop(.48, 'rgba(0,0,0,.24)'); k.addColorStop(.52, 'rgba(0,0,0,.24)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(x - 26, 0, 52, H); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x - 1, 0, 2, H); }
  for (const e of [0, 1]) for (let i = 0; i < 900; i++) { const d = .4 + q() ** 2.4 * 1.5, x = (e ? L - d : d) * px, rr = 1 + q() ** 4 * 16; g.fillStyle = `rgba(120,92,62,${.05 + q() * .22})`; g.beginPath(); g.ellipse(x, q() * H, rr * 1.6, rr, 0, 0, 7); g.fill(); }
  b.fillStyle = '#808080'; b.fillRect(0, 0, 2048, 256); b.lineCap = 'round'; const bx = 2048 / L; for (let s = 0; s <= L; s += panel) for (let i = 0; i < 46; i++) { const y = q() * 256, d = (q() < .5 ? -1 : 1), l = (.10 + q() ** 2 * .36) * bx, k = b.createLinearGradient(s * bx, 0, s * bx + d * l, 0), v = q() < .5 ? '0,0,0' : '255,255,255'; k.addColorStop(0, `rgba(${v},.5)`); k.addColorStop(1, `rgba(${v},0)`); b.strokeStyle = k; b.lineWidth = 1 + q() * 3; b.beginPath(); b.moveTo(s * bx, y); b.lineTo(s * bx + d * l, y + (q() - .5) * 12); b.stroke(); }
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({ map: tex(c), bumpMap: tex(bc, false), bumpScale: 2.2, roughness: .46, envMapIntensity: .8 })), o = new T.Group(); m.castShadow = m.receiveShadow = true; o.add(m);
  const rope = []; for (const sd of [-1, 1]) for (const f of [-1, 1]) rope.push(sd * (w + .1), h - 1.2, f * .4, sd * (w + 1.5), -.1, f * 3.1); const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(rope, 3)); o.add(new T.LineSegments(rg, new T.LineBasicMaterial({ color: 0x8d8877 }))); return [o, w];
}

const stake = (() => { let g; return () => { if (g) return g; g = new T.BoxGeometry(.045, 1.25, .035, 1, 2, 1).translate(0, .42, 0); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * .05 + .1, u.getY(i) * .8); return g; }; })();
export function stakesAndTape(root, posts, tape, up, r) {
  const pm = new T.InstancedMesh(stake(), wood(0xe2cfae), posts.length), c = new T.Color(); posts.forEach((p, i) => { M.compose(V.set(...p), Q.setFromEuler(E.set((r() - .5) * .16, r() * 6.28, (r() - .5) * .16)), S.set(1, .94 + r() * .12, 1)); pm.setMatrixAt(i, M); const k = .75 + r() * .4; pm.setColorAt(i, c.setRGB(k, k, k)); }); pm.castShadow = true; pm.computeBoundingSphere(); root.add(pm);
  const P = [], N = [], K = [], G = [], n = 16; for (const [a, b] of tape) { const l = Math.hypot(b[0] - a[0], b[2] - a[2]), dx = (b[0] - a[0]) / l, dz = (b[2] - a[2]) / l, sag = .10 + r() * .22, tw = (r() - .5) * 5, ph = r() * 9;
    const f = t => { const th = tw * Math.sin(t * Math.PI) * (.6 + .4 * Math.sin(t * 9 + ph)), y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, h = .036, ux = -dz * Math.sin(th), uy = Math.cos(th), uz = dx * Math.sin(th); return [[x - ux * h, y - uy * h, z - uz * h], [x + ux * h, y + uy * h, z + uz * h], [-dz * Math.cos(th), -Math.sin(th), dx * Math.cos(th)], Math.sin(t * Math.PI)]; };
    for (let k = 0; k < n; k++) { const u = f(k / n), v = f((k + 1) / n), q = [[u, 0], [v, 0], [v, 1], [u, 0], [v, 1], [u, 1]], s = Math.floor(k / 2) % 2 ? [.70, .035, .03] : [.86, .85, .80]; for (const [e, i] of q) { P.push(...e[i]); N.push(...e[2]); K.push(...s); G.push(e[3]); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3)); g.setAttribute('aS', new T.Float32BufferAttribute(G, 1));
  const m = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .38 }); m.onBeforeCompile = s => { s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; uniform float uT;').replace('#include <begin_vertex>', 'vec3 transformed=position+aS*vec3(sin(uT*3.1+position.x*1.3)*.05,sin(uT*4.3+position.z*1.7)*.035,cos(uT*2.7+position.x)*.05);'); };
  root.add(new T.Mesh(g, m)); up.push(t => { time.value = t; });
}

// Upright things a few metres off stand square in the headlights and would burn out to plain white: the brighter the lamps make them, the less is added.
export const TAME = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nreflectedLight.directDiffuse-=lampLight*(1.-1./(1.+max(0.,dot(lampLight,vec3(.3,.6,.1))-.15)*3.4));'); };
const tame = m => { m.onBeforeCompile = TAME; return m; };

export function trackside({ A, root, st, addHit, near, up, r, free }) {
  const side = (i, o) => [st.X[i] + Math.cos(st.T[i]) * o, st.Z[i] - Math.sin(st.T[i]) * o];
  for (const [s, txt, bg, bg2, fg] of [[st.start, 'START   NOODLE RALLY', '#e24a14', '#1a2440', '#fdf8ee'], [st.finish, 'FINISH   NOODLE RALLY', '#142a58', '#e24a14', '#fdf8ee']]) { const i = Math.round(s / 2), [o, w] = arch(txt, bg, bg2, fg); o.position.set(st.X[i], st.ground(st.X[i], st.Z[i], i), st.Z[i]); o.rotation.y = st.T[i]; root.add(o); for (const sd of [-1, 1]) { const [x, z] = side(i, sd * w); addHit(x, z, .5); } }
  { // corner boards: weathered metal faces on two stakes
    const box = new T.BoxGeometry(1.5, .75, .018), at = { 1: [], [-1]: [] }, legs = []; for (const n of st.notes) if (!n.jump && n.lvl <= 4) for (const f of n.lvl < 3 ? [.35, .6, .85] : [.5]) { const i = Math.min(st.N - 1, Math.round((n.s + n.len * f) / 2)), [x, z] = side(i, n.dir * (W + 2.6)), b = Math.max(0, i - 14), y = st.ground(x, z, i), yaw = Math.atan2(st.X[b] - x, st.Z[b] - z), tl = (r() - .5) * .09; at[n.dir].push(new T.Matrix4().compose(V.set(x, y + .92, z), Q.setFromEuler(E.set((r() - .5) * .10, yaw, tl, 'YXZ')), S.set(1, 1, 1))); for (const k of [-.40, .40]) legs.push([x + Math.cos(yaw) * k - Math.sin(yaw) * .035, y - .06, z - Math.sin(yaw) * k - Math.cos(yaw) * .035, yaw, tl]); }
    const edge = wood(0xc9b083); for (const d of [1, -1]) if (at[d].length) { const bt = file('board.webp', true).clone(); bt.anisotropy = 8; if (d > 0) bt.repeat.x = -1; const fc = tame(new T.MeshStandardMaterial({ map: bt, roughness: .55 })), m = new T.InstancedMesh(box, [edge, edge, edge, edge, fc, edge], at[d].length); at[d].forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); root.add(m); }
    const m = new T.InstancedMesh(stake(), wood(0xd8c3a0), legs.length); legs.forEach(([x, y, z, a, tl], i) => { M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, a, tl, 'YXZ')), S.set(1.2, 1.12, 1.2)); m.setMatrixAt(i, M); }); m.castShadow = true; m.computeBoundingSphere(); root.add(m);
  }
  { // felled timber, stacked beside the road
    const logs = []; let made = 0; for (let t = 0; t < 700 && made < 6; t++) { const i = 60 + Math.floor(r() * (st.N - 120)), sd = r() < .5 ? -1 : 1, o = sd * (W + 6.2 + r() * 3), [x, z] = side(i, o); if (!free(x, z) || st.locate(x, z, i).d < W + 5.4) continue; let ok = true; near(x, z, (a, b) => { if ((a - x) ** 2 + (b - z) ** 2 < 12) ok = false; }); if (!ok) continue; const y = Math.min(st.ground(x, z, i), st.ground(x + 1, z, i), st.ground(x - 1, z, i)), a = st.T[i]; if (Math.abs(st.ground(...side(i, o + 1.4), i) - st.ground(...side(i, o - 1.4), i)) > .5) continue; made++;
      const R = .19; for (let row = 0; row < 4; row++) for (let k = 0; k < 7 - row; k++) { const rr = R * (.84 + r() * .26), off = (k - (6 - row) / 2) * R * 2.02, zz = (r() - .5) * .5; logs.push([x + Math.cos(a) * off + Math.sin(a) * zz, y + R * .86 + row * R * 1.72, z - Math.sin(a) * off + Math.cos(a) * zz, a, rr, r()]); } for (const k of [-1.4, 0, 1.4]) addHit(x + Math.sin(a) * k, z + Math.cos(a) * k, 1.25); }
    if (logs.length) { const mat = new T.MeshStandardMaterial({ map: A.wood, normalMap: A.woodn, roughness: .95 }), col = new T.Color(); mat.onBeforeCompile = TAME; A.timber.pile.map(shape).forEach((g, k) => { const l = logs.filter((_, i) => (i * 7 % 5 < 2) === !!k), m = new T.InstancedMesh(g, mat, l.length); /* two kinds, some with the thick end to the back */
      l.forEach(([x, y, z, a, R, q], i) => { const b = i % 3 === 1 ? Math.PI : 0; Q.setFromEuler(E.set(0, a + b, q * 6.28, 'YXZ')); M.compose(V.set(x, y, z), Q, S.set(R, R, 1)); m.setMatrixAt(i, M); m.setColorAt(i, col.setScalar(.8 + q * .4)); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); root.add(m); }); root.userData.logs = logs.filter((_, i) => i % 22 === 0); }
    S.set(1, 1, 1);
  }
}
