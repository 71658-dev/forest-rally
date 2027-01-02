// Spectators: people from the Microsoft Rocketbox library (MIT, see LICENSE-rocketbox.txt), moved by recorded motion.
// Everyone in one group is one mesh, so a group costs a single draw call; bones are worked out here and sent as a small texture.
import * as T from 'three';
import { track } from './loading.js';
import { TAME } from './trackside.js';
import { inTwo, RANK } from './detail.js';
import { rich } from './pictures.js';
import { FINE } from './film.js';

const NB = 28, FPS = 15, got = {}; let A = null;
const TURN = [0, .12, .28, .45, .72, 1, ...[0, 1].flatMap(() => [.45, .45, .45, .45, .45, .45, .45, 0, 0, 0, 0])]; // how much each bone follows the car
const raw = (s, K) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new K(a.buffer); };
const pic = (u, srgb, an) => inTwo(u, i => { const t = new T.Texture(i); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = an; t.needsUpdate = true; return t; }, srgb, RANK.rest);

export async function loadCrowd(hq) {
  hq = rich(hq); const k = hq ? 1 : 0; return A = await (got[k] ||= (async () => {
    const [d, map, nrm] = await Promise.all([track(hq ? 'people.json' : 'people_s.json', fetch(hq ? 'people.json' : 'people_s.json').then(r => r.json())), pic(hq ? 'people.webp' : 'people_s.webp', true, hq ? 4 : 2), hq ? pic('people_n.webp', false, 2) : null]);
    const clips = d.clips.map(c => ({ ...c, q: raw(c.q, Int16Array), h: raw(c.h, Int16Array) })), q = new T.Quaternion(), v = new T.Vector3();
    const av = d.av.map(a => { const o = { n: a.n, f: a.f, p: raw(a.p, Int16Array), o: raw(a.o, Int8Array), u: raw(a.u, Uint16Array), b: raw(a.b, Uint8Array), w: raw(a.w, Uint8Array), i: raw(a.i, Uint16Array), rq: a.rq, rp: a.rp, off: new Float32Array(NB * 3) };
      for (let b = 1; b < NB; b++) { const p = d.par[b]; v.set(a.rp[b * 3] - a.rp[p * 3], a.rp[b * 3 + 1] - a.rp[p * 3 + 1], a.rp[b * 3 + 2] - a.rp[p * 3 + 2]).applyQuaternion(q.fromArray(a.rq, p * 4).normalize().invert()); v.toArray(o.off, b * 3); } return o; });
    return { hq, par: d.par, clips, av, map, nrm };
  })().catch(e => { delete got[k]; throw e; }));
}

const SPOT = new T.MeshBasicMaterial({ color: 0, transparent: true, side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); // the haze lies over it like over all else: without, black dots flicker far away in the fog
SPOT.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU=uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vU;').replace('#include <color_fragment>', 'diffuseColor.a=.88*smoothstep(1.,.05,length(vU));'); };
const VERT = `attribute vec4 aB; attribute vec3 aW; attribute float aC; uniform highp sampler2D tB; varying float vC, vH;
  mat4 bone(float b){ int x=int(b+.5)*3, y=int(aB.w+.5); vec4 r=texelFetch(tB,ivec2(x,y),0), s=texelFetch(tB,ivec2(x+1,y),0), u=texelFetch(tB,ivec2(x+2,y),0); return mat4(r.x,s.x,u.x,0.,r.y,s.y,u.y,0.,r.z,s.z,u.z,0.,r.w,s.w,u.w,1.); }
  mat4 skin(){ return bone(aB.x)*aW.x+bone(aB.y)*aW.y+bone(aB.z)*aW.z; }\n`;

// groups: arrays of [x, y, z, yaw, scale, rand] ; root: group to add to. Returns update(t, car, cameraPosition).
export function buildCrowd({ root, groups, hq }) {
  const D = A, NC = D.clips.length, byF = x => [0, 1].map(f => D.clips.map((c, i) => i).filter(i => D.clips[i].x === x && D.clips[i].f === f)), CH = byF(1), ID = byF(0), G = [];
  const mat = new T.MeshLambertMaterial({ map: D.map, normalMap: D.nrm, normalScale: new T.Vector2(.9, .9), alphaTest: .45, side: T.DoubleSide }); mat.alphaToCoverage = true;
  const patch = (s, tex) => { s.uniforms.tB = tex; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT); };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let last = [];
  for (const g of groups) {
    const n = g.length, cx = g.reduce((s, p) => s + p[0], 0) / n, cy = g[0][1], cz = g.reduce((s, p) => s + p[2], 0) / n, who = [], pool = [];
    for (const p of g) { if (!pool.length) { pool.push(...D.av.keys()); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; } } who.push(pool.pop()); }
    let nv = 0, ni = 0; for (const w of who) { nv += D.av[w].n; ni += D.av[w].i.length; }
    const P = new Int16Array(nv * 3), O = new Int8Array(nv * 3), U = new Uint16Array(nv * 2), B = new Uint8Array(nv * 4), W = new Uint8Array(nv * 3), C = new Uint8Array(nv), I = new Uint32Array(ni); let v = 0, q = 0;
    who.forEach((w, k) => { const a = D.av[w], c = 205 + Math.floor(rnd() * 50); P.set(a.p, v * 3); O.set(a.o, v * 3); U.set(a.u, v * 2); W.set(a.w, v * 3); C.fill(c, v, v + a.n); for (let i = 0; i < a.n; i++) { B[(v + i) * 4] = a.b[i * 3]; B[(v + i) * 4 + 1] = a.b[i * 3 + 1]; B[(v + i) * 4 + 2] = a.b[i * 3 + 2]; B[(v + i) * 4 + 3] = k; } for (let i = 0; i < a.i.length; i++) I[q++] = a.i[i] + v; v += a.n; });
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(P, 3)); geo.setAttribute('normal', new T.BufferAttribute(O, 3, true)); geo.setAttribute('uv', new T.BufferAttribute(U, 2, true)); geo.setAttribute('aB', new T.BufferAttribute(B, 4)); geo.setAttribute('aW', new T.BufferAttribute(W, 3, true)); geo.setAttribute('aC', new T.BufferAttribute(C, 1, true)); geo.setIndex(new T.BufferAttribute(I, 1));
    const R = Math.max(...g.map(p => Math.hypot(p[0] - cx, p[2] - cz))) + 3; geo.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), R);
    const data = new Float32Array(NB * 3 * n * 4), tx = new T.DataTexture(data, NB * 3, n, T.RGBAFormat, T.FloatType), u = { value: tx }, m = new T.Mesh(geo, mat); m.position.set(cx, cy, cz); m.userData.people = g; m.userData.bones = tx; m.castShadow = m.receiveShadow = true;
    G.push({ m, tx, u, data, cx, cy, cz, next: 0, P: g.map((p, k) => { const a = D.av[who[k]], pickOf = (l, ban) => { let c, t = 0; do c = l[a.f][Math.floor(rnd() * l[a.f].length)]; while (ban.includes(c) && t++ < 6); return c; }; const idle = pickOf(ID, [last[0]]), ch = pickOf(CH, last); last = [idle, ch, last[1]]; return { x: p[0] - cx, y: p[1] - cy - .015, z: p[2] - cz, yaw: p[3], s: p[4], a, idle, ch, ph: rnd() * 60, rate: .9 + rnd() * .2, lag: rnd() * 10, keen: rnd() < .8, w: 0, look: 0 }; }) });
    root.add(m); // a soft dark patch where the feet meet the ground
    const bp = [], bu = [], bi = []; g.forEach((p, k) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { bp.push(p[0] - cx + a * .56, p[1] - cy + .012, p[2] - cz + b * .56); bu.push(a, b); } bi.push(k * 4, k * 4 + 2, k * 4 + 1, k * 4, k * 4 + 3, k * 4 + 2); });
    const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(bp, 3)); bg.setAttribute('uv', new T.Float32BufferAttribute(bu, 2)); bg.setIndex(bi); const bm = new T.Mesh(bg, SPOT); bm.renderOrder = -1; m.add(bm);
  }
  for (const g of G) { // same program for all, but each group reads its own bone texture
    const m = mat.clone(), dep = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: D.map, alphaTest: .45, side: T.DoubleSide });
    m.onBeforeCompile = s => { TAME(s); patch(s, g.u); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 sk=skin(); vec3 objectNormal=mat3(sk)*normal;').replace('#include <begin_vertex>', 'vec3 rp=position/8192.; vC=aC; vH=rp.y; vec3 transformed=(sk*vec4(rp,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vC,vH;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb=(diffuseColor.rgb*.93+.007)*vC;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=mix(.50,1.,smoothstep(0.,1.2,vH));'); };
    dep.onBeforeCompile = s => { patch(s, g.u); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vC=aC; vH=0.; vec3 transformed=(skin()*vec4(position/8192.,1.)).xyz;'); };
    m.customProgramCacheKey = () => 'crowd'; dep.customProgramCacheKey = () => 'crowdd'; g.m.material = m; g.m.customDepthMaterial = dep;
  }

  const Q = new Float32Array(NB * 4), X = new Float32Array(NB * 3), hp = new Float32Array(3), S = 1 / 32767;
  const sample = (ci, fr, w) => { // add clip pose with weight w (first call w = 1 clears)
    const c = D.clips[ci], f = ((fr % c.n) + c.n) % c.n, i = Math.floor(f), j = (i + 1) % c.n, k = f - i, k1 = 1 - k, a = i * NB * 4, b = j * NB * 4, q = c.q;
    for (let n = 0; n < NB; n++) { const o = n * 4, ao = a + o, bo = b + o;
      const a0 = q[ao], a1 = q[ao + 1], a2 = q[ao + 2], a3 = q[ao + 3], b0 = q[bo], b1 = q[bo + 1], b2 = q[bo + 2], b3 = q[bo + 3];
      const ks = (a0 * b0 + a1 * b1 + a2 * b2 + a3 * b3 < 0 ? -k : k);
      const v0 = (a0 * k1 + b0 * ks) * S, v1 = (a1 * k1 + b1 * ks) * S, v2 = (a2 * k1 + b2 * ks) * S, v3 = (a3 * k1 + b3 * ks) * S;
      if (w >= 1) { Q[o] = v0; Q[o + 1] = v1; Q[o + 2] = v2; Q[o + 3] = v3; }
      else { const w1 = 1 - w, s2 = (v0 * Q[o] + v1 * Q[o + 1] + v2 * Q[o + 2] + v3 * Q[o + 3] < 0 ? -w : w); Q[o] = Q[o] * w1 + v0 * s2; Q[o + 1] = Q[o + 1] * w1 + v1 * s2; Q[o + 2] = Q[o + 2] * w1 + v2 * s2; Q[o + 3] = Q[o + 3] * w1 + v3 * s2; } }
    for (let e = 0; e < 3; e++) { const h = (c.h[i * 3 + e] * k1 + c.h[j * 3 + e] * k) / 8192; hp[e] = w >= 1 ? h : hp[e] * (1 - w) + h * w; } };
  const HIP = [.895, .919], par = D.par;
  const person = (g, k, t, dt, car) => { const p = g.P[k], a = p.a, dx = car.x - g.cx - p.x, dz = car.z - g.cz - p.z, d = Math.hypot(dx, dz), on = p.keen && d < 48 + p.lag * 2;
    p.w = Math.max(0, Math.min(1, p.w + (on ? dt * 2.2 : -dt * 1.1)));
    let y = Math.atan2(dx, dz) - p.yaw; y = Math.atan2(Math.sin(y), Math.cos(y)); const aim = d < 110 ? Math.max(-1.25, Math.min(1.25, y)) * (Math.abs(y) > 2.4 ? .3 : 1) : Math.sin(t * .23 + p.ph) * .5; p.look += (aim - p.look) * Math.min(1, dt * 5);
    const w = p.w * p.w * (3 - 2 * p.w), fr = (t * p.rate) * FPS + p.ph; sample(p.idle, fr, 1); if (w > .001) sample(p.ch, fr, w * .9999);
    const s = p.s, lh = a.rp[1] / HIP[a.f], D4 = g.data, row = k * NB * 12; X[0] = hp[0]; X[1] = hp[1] * lh; X[2] = hp[2];
    // turn every bone by its share, put the chain together, then the whole person into place
    for (let b = 0; b < NB; b++) { const o = b * 4, l = Math.hypot(Q[o], Q[o + 1], Q[o + 2], Q[o + 3]) || 1, h = (p.look * TURN[b] + p.yaw) / 2, cy = Math.cos(h) / l, sy = Math.sin(h) / l, x = Q[o], yy = Q[o + 1], z = Q[o + 2], ww = Q[o + 3];
      Q[o] = cy * x + sy * z; Q[o + 1] = cy * yy + sy * ww; Q[o + 2] = cy * z - sy * x; Q[o + 3] = cy * ww - sy * yy; }
    { const c = Math.cos(p.yaw), n = Math.sin(p.yaw), x = X[0], z = X[2]; X[0] = c * x + n * z; X[2] = c * z - n * x; }
    for (let b = 0; b < NB; b++) { const o = b * 4;
      if (b) { const r = par[b], e = r * 4, qx = Q[e], qy = Q[e + 1], qz = Q[e + 2], qw = Q[e + 3], x = a.off[b * 3], y1 = a.off[b * 3 + 1], z = a.off[b * 3 + 2], tx = 2 * (qy * z - qz * y1), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y1 - qy * x);
        X[b * 3] = X[r * 3] + x + qw * tx + qy * tz - qz * ty; X[b * 3 + 1] = X[r * 3 + 1] + y1 + qw * ty + qz * tx - qx * tz; X[b * 3 + 2] = X[r * 3 + 2] + z + qw * tz + qx * ty - qy * tx; }
      const ax = Q[o], ay = Q[o + 1], az = Q[o + 2], aw = Q[o + 3], bx = -a.rq[o], by = -a.rq[o + 1], bz = -a.rq[o + 2], bw = a.rq[o + 3]; // pose x rest^-1
      const x = aw * bx + ax * bw + ay * bz - az * by, y2 = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, wq = aw * bw - ax * bx - ay * by - az * bz;
      const m0 = 1 - 2 * (y2 * y2 + z * z), m1 = 2 * (x * y2 - z * wq), m2 = 2 * (x * z + y2 * wq), m3 = 2 * (x * y2 + z * wq), m4 = 1 - 2 * (x * x + z * z), m5 = 2 * (y2 * z - x * wq), m6 = 2 * (x * z - y2 * wq), m7 = 2 * (y2 * z + x * wq), m8 = 1 - 2 * (x * x + y2 * y2), rx = a.rp[b * 3], ry = a.rp[b * 3 + 1], rz = a.rp[b * 3 + 2], i = row + b * 12;
      D4[i] = m0 * s; D4[i + 1] = m1 * s; D4[i + 2] = m2 * s; D4[i + 3] = p.x + s * (X[b * 3] - m0 * rx - m1 * ry - m2 * rz);
      D4[i + 4] = m3 * s; D4[i + 5] = m4 * s; D4[i + 6] = m5 * s; D4[i + 7] = p.y + s * (X[b * 3 + 1] - m3 * rx - m4 * ry - m5 * rz);
      D4[i + 8] = m6 * s; D4[i + 9] = m7 * s; D4[i + 10] = m8 * s; D4[i + 11] = p.z + s * (X[b * 3 + 2] - m6 * rx - m7 * ry - m8 * rz); } };
  let pt = 0;
  return (t, car, cam) => { const back = t < pt - .01; pt = t; for (const g of G) { const d = Math.hypot(cam.x - g.cx, cam.z - g.cz); g.m.visible = d < 330; g.m.castShadow = d < (hq ? 90 : 45); if (back) g.next = 0; if (!g.m.visible || (t < g.next && g.done)) continue; const dt = g.done ? Math.min(.2, Math.max(0, t - g.at)) : 1; g.at = t; g.next = t + (d < 45 ? 0 : d < 110 ? .045 : .12); g.done = true; for (let k = 0; k < g.P.length; k++) person(g, k, t, dt, car); g.tx.needsUpdate = true; } };
}

// People take pictures of the car, and where it is dark their flashes go off: a point of white light for a twentieth of a second.
export function flashes(root, groups, look) {
  const often = look.sky < .5 ? 2.6 : look.sunny !== undefined ? .5 : 0, N = 10, at = new T.BufferAttribute(new Float32Array(N * 3), 3), lit = new T.BufferAttribute(new Float32Array(N), 1), g = new T.BufferGeometry(), un = { uF: FINE, h: { value: 600 } }; if (!often || matchMedia('(prefers-reduced-motion:reduce)').matches) return () => { }; for (const a of [at, lit]) a.setUsage(T.DynamicDrawUsage); g.setAttribute('position', at); g.setAttribute('aL', lit);
  const m = new T.Points(g, new T.ShaderMaterial({ uniforms: un, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor, // brief, see film.js
    vertexShader: 'attribute float aL; uniform float h; varying float a; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); a=aL; if(a<=0.||p.z>-.5){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; } p.xyz-=normalize(p.xyz)*.3; gl_Position=projectionMatrix*p; gl_PointSize=clamp(2.4*h*.5*projectionMatrix[1][1]/-p.z,9.,h*.3); }',
    fragmentShader: 'uniform float uF; varying float a; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; vec3 c=vec3(.92,.96,1.)*(exp(-r*90.)*14.+exp(-r*9.)*.8*(1.-r)+.6*exp(-abs(q.x*q.y)*260.)*(1.-r)*(1.-r))*a*(1.+1.6*uF); gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor.rgb*=1.-.68*uF; gl_FragColor.a=uF*min(1.,c.g); }' }));
  m.frustumCulled = false; m.renderOrder = 6; m.visible = false; m.onBeforeRender = R => { un.h.value = (R.getRenderTarget() || R.domElement).height; }; root.add(m); let last = 0, n = 0; const mid = groups.map(l => l.reduce((a, p) => [a[0] + p[0] / l.length, a[1] + p[2] / l.length], [0, 0]));
  return (t, car) => { const dt = Math.min(.1, Math.max(0, t - last)); last = t; let any = false; for (let i = 0; i < N; i++) { lit.array[i] = Math.max(0, lit.array[i] - dt * 20); any ||= lit.array[i] > 0; }
    groups.forEach((l, k) => { const d = Math.hypot(car.x - mid[k][0], car.z - mid[k][1]); if (d > 75 || Math.random() > often * dt * Math.min(1, l.length / 6) * (1.2 - d / 75)) return; const p = l[Math.floor(Math.random() * l.length)], i = n++ % N; at.setXYZ(i, p[0] + Math.sin(p[3]) * .25, p[1] + 1.58 * p[4], p[2] + Math.cos(p[3]) * .25); lit.array[i] = 1; any = true; });
    m.visible = any; if (any) at.needsUpdate = lit.needsUpdate = true; };
}
