// Things people put along a stage: arches (cloth.js), wooden stakes with tape, corner boards (signs.js), stacks of felled timber.
import * as T from 'three';
import { W, rng } from './stage.js';
import { arch } from './cloth.js';
import { signShape, boardMaterial } from './signs.js';

// Shapes made in Blender (tools/blender/timber.py)
export const shape = ({ P, N, U, I }) => { const g = new T.BufferGeometry(); for (const [k, v, n, by] of [['position', P, 3, 1000], ['normal', N, 3, 99], ['uv', U, 2, 4096]]) g.setAttribute(k, new T.Float32BufferAttribute(v.map(x => x / by), n)); g.setIndex(I); return g; };

const ld = new T.TextureLoader(), kept = {}, file = (u, srgb) => kept[u] ||= (() => { const t = ld.load(u); if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; })();
export const wood = (color = 0xffffff) => new T.MeshStandardMaterial({ map: file('planks.webp', true), normalMap: file('planks_n.webp'), roughness: .9, color });
const time = { value: 0 }, M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(1, 1, 1);

// The same for what has to be read, prints and boards: the light that falls on them is held down, not what comes back, so that light and dark stay apart.
export const READ = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n{ const vec3 lum=vec3(.3,.6,.1); float k=1./(1.+dot(lampLight,lum)/max(.004,dot(material.diffuseColor,lum))*1.1); reflectedLight.directDiffuse-=lampLight*(1.-k); reflectedLight.directSpecular*=k; }'); };
export const stakeWood = color => Object.assign(wood(color), { vertexColors: true, onBeforeCompile: READ });
export function stakesAndTape(A, root, posts, tape, up, r) {
  const pm = new T.InstancedMesh(signShape(A.signs.stake[0]), stakeWood(0xe2cfae), posts.length), c = new T.Color(); posts.forEach((p, i) => { M.compose(V.set(...p), Q.setFromEuler(E.set((r() - .5) * .16, r() * 6.28, (r() - .5) * .16)), S.set(1, .94 + r() * .12, 1)); pm.setMatrixAt(i, M); const k = .75 + r() * .4; pm.setColorAt(i, c.setRGB(k, k, k)); }); pm.castShadow = true; pm.computeBoundingSphere(); root.add(pm);
  const P = [], N = [], K = [], G = [], n = 16; for (const [a, b] of tape) { const l = Math.hypot(b[0] - a[0], b[2] - a[2]), dx = (b[0] - a[0]) / l, dz = (b[2] - a[2]) / l, sag = .10 + r() * .22, tw = (r() - .5) * 5, ph = r() * 9;
    const f = t => { const th = tw * Math.sin(t * Math.PI) * (.6 + .4 * Math.sin(t * 9 + ph)), y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, h = .036, ux = -dz * Math.sin(th), uy = Math.cos(th), uz = dx * Math.sin(th); return [[x - ux * h, y - uy * h, z - uz * h], [x + ux * h, y + uy * h, z + uz * h], [-dz * Math.cos(th), -Math.sin(th), dx * Math.cos(th)], Math.sin(t * Math.PI)]; };
    for (let k = 0; k < n; k++) { const u = f(k / n), v = f((k + 1) / n), q = [[u, 0], [v, 0], [v, 1], [u, 0], [v, 1], [u, 1]], s = Math.floor(k / 2) % 2 ? [.70, .035, .03] : [.86, .85, .80]; for (const [e, i] of q) { P.push(...e[i]); N.push(...e[2]); K.push(...s); G.push(e[3]); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3)); g.setAttribute('aS', new T.Float32BufferAttribute(G, 1));
  const m = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .38 }); m.onBeforeCompile = s => { s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; uniform float uT;').replace('#include <begin_vertex>', 'vec3 transformed=position+aS*vec3(sin(uT*3.1+position.x*1.3)*.05,sin(uT*4.3+position.z*1.7)*.035,cos(uT*2.7+position.x)*.05);'); };
  root.add(new T.Mesh(g, m)); up.push(t => { time.value = t; });
}

// Upright things a few metres off stand square in the headlights and would burn out to plain white: the brighter the lamps make them, the less is added.
export const TAME = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nreflectedLight.directDiffuse-=lampLight*(1.-1./(1.+max(0.,dot(lampLight,vec3(.3,.6,.1))-.15)*3.4));'); };

export function trackside({ env, root, lods, st, addHit, near, up, r, free }) {
  const { A } = env, side = (i, o) => st.beside(i, o);
  for (const [s, txt, bg, bg2, fg] of [[st.start, 'START   NOODLE RALLY', '#e24a14', '#1a2440', '#fdf8ee'], [st.finish, 'FINISH   NOODLE RALLY', '#142a58', '#e24a14', '#fdf8ee']]) { const i = Math.round(s / 2), y = st.ground(st.X[i], st.Z[i], i), cs = Math.cos(st.T[i]), sn = Math.sin(st.T[i]), [o, w] = arch(env, rng(txt.length * 13 + 5), txt, bg, bg2, fg, (a, b) => st.ground(st.X[i] + cs * a + sn * b, st.Z[i] - sn * a + cs * b, i) - y); o.position.set(st.X[i], y, st.Z[i]); o.rotation.y = st.T[i]; root.add(o); for (const sd of [-1, 1]) { const [x, z] = side(i, sd * w); addHit(x, z, .5); } }
  { // corner boards on two stakes: bent and scratched metal, one shape for each corner
    const legs = [], J = A.signs; let kind = 0; for (const n of st.notes) if (n.dir && n.lvl <= 4) { const at = J.corner.map(() => []); for (const f of n.lvl < 3 ? [.35, .6, .85] : [.5]) { const i = Math.min(st.N - 1, Math.round((n.s + n.len * f) / 2)), [x, z] = side(i, n.dir * (W + Math.min(2.6, st.side.foot[(n.dir > 0 ? st.N : 0) + i] - .3))) /* before the foot of a bank */, b = Math.max(0, i - 14), y = st.ground(x, z, i), yaw = Math.atan2(st.X[b] - x, st.Z[b] - z), tl = (r() - .5) * .09; at[kind++ % at.length].push(new T.Matrix4().compose(V.set(x, y + .92, z), Q.setFromEuler(E.set((r() - .5) * .10, yaw, tl, 'YXZ')), S.set(1, 1, 1))); for (const k of [-.40, .40]) legs.push([x + Math.cos(yaw) * k - Math.sin(yaw) * .046, y - .06, z - Math.sin(yaw) * k - Math.cos(yaw) * .046, yaw, tl]); }
      at.forEach((l, k) => { if (!l.length) return; const m = new T.Mesh(signShape(J.corner[k], n.dir > 0, l), boardMaterial(env)); m.castShadow = m.receiveShadow = true; m.boundingSphere = m.geometry.boundingSphere; root.add(m); lods.push([m, 300]); }); }
    const m = new T.InstancedMesh(signShape(J.stake[1]), stakeWood(0xfff2dc), legs.length); legs.forEach(([x, y, z, a, tl], i) => { M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, a, tl, 'YXZ')), S.set(1.2, 1.12, 1.2)); m.setMatrixAt(i, M); }); m.castShadow = true; m.computeBoundingSphere(); root.add(m);
  }
  { // felled timber, stacked beside the road
    const logs = []; let made = 0; for (let t = 0; t < 700 && made < 6; t++) { const i = 60 + Math.floor(r() * (st.N - 120)), sd = r() < .5 ? -1 : 1, o = sd * (W + 6.2 + r() * 3), [x, z] = side(i, o); if (!free(x, z) || st.locate(x, z, i).e < W + 5.4 || st.onBank(st.locate(x, z, i), 1.6) || st.streamAt(x, z).d < 6) continue; let ok = true; near(x, z, (a, b) => { if ((a - x) ** 2 + (b - z) ** 2 < 12) ok = false; }); if (!ok) continue; const y = Math.min(st.ground(x, z, i), st.ground(x + 1, z, i), st.ground(x - 1, z, i)), a = st.T[i]; if (Math.abs(st.ground(...side(i, o + 1.4), i) - st.ground(...side(i, o - 1.4), i)) > .5) continue; made++;
      const R = .19; for (let row = 0; row < 4; row++) for (let k = 0; k < 7 - row; k++) { const rr = R * (.84 + r() * .26), off = (k - (6 - row) / 2) * R * 2.02, zz = (r() - .5) * .5; logs.push([x + Math.cos(a) * off + Math.sin(a) * zz, y + R * .86 + row * R * 1.72, z - Math.sin(a) * off + Math.cos(a) * zz, a, rr, r()]); } for (const k of [-1.4, 0, 1.4]) addHit(x + Math.sin(a) * k, z + Math.cos(a) * k, 1.25); }
    if (logs.length) { const mat = new T.MeshStandardMaterial({ map: A.wood, normalMap: A.woodn, roughness: .95 }), col = new T.Color(); mat.onBeforeCompile = TAME; A.timber.pile.map(shape).forEach((g, k) => { const l = logs.filter((_, i) => (i * 7 % 5 < 2) === !!k), m = new T.InstancedMesh(g, mat, l.length); /* two kinds, some with the thick end to the back */
      l.forEach(([x, y, z, a, R, q], i) => { const b = i % 3 === 1 ? Math.PI : 0; Q.setFromEuler(E.set(0, a + b, q * 6.28, 'YXZ')); M.compose(V.set(x, y, z), Q, S.set(R, R, 1)); m.setMatrixAt(i, M); m.setColorAt(i, col.setScalar(.8 + q * .4)); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); root.add(m); }); root.userData.logs = logs.filter((_, i) => i % 22 === 0); }
    S.set(1, 1, 1);
  }
}
