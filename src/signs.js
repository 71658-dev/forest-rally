// Boards and posts beside the road, made in Blender (tools/blender/signs.py): signs.json holds the shapes, signs.webp their faces and backs, signs_n.webp the relief.
import * as T from 'three';
import { fabric } from './cloth.js';

export function signShape({ P, N, U, C, I }, mirror = false, mats = null) { // mirror: an arrow that points the other way. mats: several copies in one shape
  const e = mirror ? -1 : 1, g = new T.BufferGeometry(), p = P.map((x, i) => (i % 3 ? x : x * e) / 1000), n = N.map((x, i) => (i % 3 ? x : x * e) / 99), ix = mirror ? I.map((_, i) => I[i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i]) : I, k = P.length / 3, by = C ? 4096 : 8192;
  const s = new T.BufferGeometry(); s.setAttribute('position', new T.Float32BufferAttribute(p, 3)); s.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); if (!mats) mats = [new T.Matrix4()];
  const out = { position: [], normal: [], uv: [], color: [] }, J = []; mats.forEach((m, j) => { const c = s.clone().applyMatrix4(m); out.position.push(...c.attributes.position.array); out.normal.push(...c.attributes.normal.array); if (U) out.uv.push(...U.map(x => x / by)); if (C) out.color.push(...C.map(x => (x / 255) ** 2)); J.push(...ix.map(i => i + j * k)); });
  for (const [a, w] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) if (out[a].length) g.setAttribute(a, new T.Float32BufferAttribute(out[a], w)); g.setIndex(J); g.computeBoundingSphere(); return g;
}
const made = new WeakMap(); export const boardMaterial = env => { let m = made.get(env.A); if (!m) made.set(env.A, m = fabric(env, env.A.signs_, { roughness: .52, relief: env.A.signsn })); return m; };
