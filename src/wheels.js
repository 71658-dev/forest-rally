// What a wheel looks like at speed. A rim that turns fast is a blur: for each distance from the hub the eye sees the mean of all that passes there. From a slow pace on, a disc that shows
// just that fades in where the rim was, and a wheel that the handbrake holds shows its spokes again. And brakes that have worked hard glow.
import * as T from 'three';
import { smooth as ss } from './stage.js';

const GRAIN = 'fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJit.y)'; // see film.js

// The face of the rim as seen from outside, drawn here point by point, then averaged around its axis
function disc(rim) {
  const g = rim.geometry, { position: P, normal: N, color: C, _rm: M } = g.attributes, I = g.index, n = 224, R = .2145, at = v => (v * 1e-4 / R * .5 + .5) * n, deep = new Float32Array(n * n).fill(1e9), px = new Float32Array(n * n * 8), k = [0, 0, 0];
  for (let t = 0; t < I.count; t += 3) { for (let e = 0; e < 3; e++) k[e] = I.getX(t + e); const [a, b, c] = k, ya = at(P.getY(a)), za = at(P.getZ(a)), yb = at(P.getY(b)), zb = at(P.getZ(b)), yc = at(P.getY(c)), zc = at(P.getZ(c)), area = (yb - ya) * (zc - za) - (yc - ya) * (zb - za); if (Math.abs(area) < 1e-6) continue;
    for (let j = Math.max(0, Math.floor(Math.min(za, zb, zc))); j <= Math.min(n - 1, Math.max(za, zb, zc)); j++) for (let i = Math.max(0, Math.floor(Math.min(ya, yb, yc))); i <= Math.min(n - 1, Math.max(ya, yb, yc)); i++) {
      const y = i + .5, z = j + .5, v = ((y - ya) * (zc - za) - (yc - ya) * (z - za)) / area, w = ((yb - ya) * (z - za) - (y - ya) * (zb - za)) / area, u = 1 - v - w; if (u < 0 || v < 0 || w < 0) continue; const mix = (A, f) => A[f](a) * u + A[f](b) * v + A[f](c) * w, x = mix(P, 'getX') * 1e-4, q = j * n + i; if (x >= deep[q]) continue; deep[q] = x; // the outer side looks along -x
      const l = Math.hypot(y - n / 2, z - n / 2) || 1; px.set([mix(C, 'getX'), mix(C, 'getY'), mix(C, 'getZ'), Math.abs(mix(N, 'getX')), (mix(N, 'getY') * (y - n / 2) + mix(N, 'getZ') * (z - n / 2)) / l, mix(M, 'getX'), mix(M, 'getY'), mix(M, 'getZ')], q * 8); } }
  const K = 30, A = 48, pos = [], nor = [], col = [], rm = [], idx = []; let last = null;
  for (let r = 0; r <= K; r++) { const f = Math.min(r / K, .995), s = new Float64Array(8); let has = 0, x = 0; for (let a = 0; a < 360; a++) { const i = Math.floor((.5 + .5 * f * Math.cos(a / 57.3)) * n), j = Math.floor((.5 + .5 * f * Math.sin(a / 57.3)) * n), q = j * n + i; if (deep[q] > 1e8) continue; has++; x += deep[q]; for (let e = 0; e < 8; e++) s[e] += px[q * 8 + e]; }
    const m = has ? [x / has, ...s.map(v => v / has)] : last || [-.05, .1, .1, .1, 1, 0, .6, 0, .3]; last = m; const l = Math.hypot(m[4], m[5]) || 1; for (let a = 0; a <= A; a++) { const c = Math.cos(a / A * 2 * Math.PI), d = Math.sin(a / A * 2 * Math.PI); pos.push(Math.min(m[0], -.064) /* before the brakes */, f * R * c, f * R * d); nor.push(-m[4] / l, m[5] / l * c, m[5] / l * d); col.push(m[1], m[2], m[3], r === K ? 0 : has / 360); rm.push(m[6], m[7], m[8]); if (r && a) { const o = r * (A + 1) + a; idx.push(o - A - 2, o - A - 1, o, o - A - 2, o, o - 1); } } }
  const o = new T.BufferGeometry(); for (const [name, list, w] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 4], ['_rm', rm, 3]]) o.setAttribute(name, new T.Float32BufferAttribute(list, w)); o.setIndex(idx); return o;
}

// wheels: as game.js has them; like(o): a material of the kind that the solid parts of the car have
export class Spin {
  constructor(wheels, rim, like) {
    const g = disc(rim); this.own = wheels.map(w => { const solid = like({}), f = solid.onBeforeCompile, fade = { value: 0 }, m = Object.assign(like({ transparent: true }), { side: T.FrontSide }), q = new T.Mesh(g, m) /* it has a place in the picture's distances, or the shade of what is behind it would be laid on it (film.js) */, r = w.sp.children[1];
      solid.onBeforeCompile = s => { f(s); s.uniforms.uFade = fade; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFade;').replace('#include <map_fragment>', `#include <map_fragment>\nif(uFade>${GRAIN}) discard;`); }; r.material = solid; q.renderOrder = 2; q.rotation.copy(r.rotation); q.receiveShadow = true; q.visible = false; w.sp.add(q); return { r, q, m, fade }; });
  }
  turn(om) { this.own.forEach((o, i) => { const k = ss(13, 34, Math.abs(om[i])); o.fade.value = ss(.25, 1, k); o.r.visible = k < 1; o.q.visible = k > 0; o.m.opacity = Math.min(1, k * 1.4); }); }
}

// ---------- hot brakes ----------
// Discs of cast iron shine dark red from about 500 degrees on, and orange when they are much hotter. They are a ring around the hub.
export const HEAT = { value: 0 };
export const hot = m => { const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.uniforms.uHeat = HEAT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHub;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHub=position*1e-4;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHub; uniform float uHeat;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float r=length(vHub.yz), k=max(0.,uHeat-.18); totalEmissiveRadiance+=vec3(1.,.10+.22*k,.012)*k*k*7.*smoothstep(.085,.105,r)*smoothstep(.172,.150,r)*smoothstep(-.074,-.066,vHub.x)*smoothstep(-.028,-.038,vHub.x); }'); }; return m; };
// brake: 0 to 1; v: metres per second, whose wind cools them
export const warm = (brake, v, dt) => { HEAT.value = Math.min(1, Math.max(0, HEAT.value + (brake * v * .021 - HEAT.value * (.05 + .0028 * v)) * dt)); };
