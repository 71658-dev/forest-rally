// The streams that cross a stage: their small valleys, the water, the stones in it, and the bridge that leads over one of them. Where they run and how high the water stands is worked out in stage.js.
import * as T from 'three';
import { W, rng, smooth as ss } from './stage.js';
import { WET } from './weather.js';
import { DOME } from './light.js';
import { GROUND, PARS, LIGHTS, SHADE } from './under.js';
import { wood } from './trackside.js';

const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(), C = new T.Color();
const place = (x, y, z, yaw, sx, sy, sz, pitch = 0, roll = 0) => new T.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(pitch, yaw, roll, 'YXZ')), S.set(sx, sy, sz));

// What is left of a net of triangles where `out`, a number for each corner, is not below 0: edges are cut where it becomes 0. at: for each corner a list of all that belongs to it. More corners are added to both lists.
function cutOpen(at, out, I) {
  const J = [], done = new Map(), cut = (a, b) => { if (a > b) [a, b] = [b, a]; const q = a * 65536 + b; if (!done.has(q)) { const f = out[a] / (out[a] - out[b]); done.set(q, at.push(at[a].map((v, k) => v + (at[b][k] - v) * f)) - 1); } return done.get(q); };
  for (let t = 0; t < I.length; t += 3) { const q = []; for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3]; if (out[a] >= 0) q.push(a); if (out[a] >= 0 !== out[b] >= 0) q.push(cut(a, b)); } for (let e = 2; e < q.length; e++) J.push(q[0], q[e - 1], q[e]); } return J;
}
const solid = (at, names, I) => { const g = new T.BufferGeometry(); let k = 0; for (const [n, size] of names) { const v = new Float32Array(at.length * size); at.forEach((a, i) => { for (let e = 0; e < size; e++) v[i * size + e] = a[k + e]; }); g.setAttribute(n, new T.BufferAttribute(v, size)); k += size; } g.setIndex(I); g.computeBoundingSphere(); return g; };

// Clear, shallow water that runs over gravel: one sees the bed through it, darker and browner the deeper it is, the sky and the wood in its surface, and foam where it falls or breaks.
// vS: metres along the stream and across it, how deep, how much it foams; vF: the way it runs. The rest as in the ground shader.
function waterMaterial(A, TIME, hq, rain) {
  const m = new T.MeshStandardMaterial({ roughness: .06, metalness: 0 }); m.defines.DOME = m.defines.GROUND = '';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { tA: { value: A.alb }, tN: { value: A.nrm }, tDome: DOME }, GROUND, WET.uniforms(TIME));
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aR,aG; attribute vec4 aS; attribute vec2 aF; varying vec3 vR,vG; varying vec4 vS; varying vec2 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=aR; vG=aG; vS=aS; vF=aF;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vR,vG; varying vec4 vS; varying vec2 vF; uniform mediump sampler2DArray tA,tN; vec2 vW,rip; float foam,gW=1.; ${PARS} ${WET.pars(hq)}
      vec2 lap(vec2 p,float l){ return texture(tN,vec3(p,l)).rg*2.-1.; }`)
      .replace('#include <map_fragment>', `vW=cameraPosition.xz+vWay.xz; float deep=max(vS.z,0.), v=.55+1.5*vS.w; vec2 p=vS.xy-vec2(uT*v,0.), q=vec2(vS.x-uT*v*1.7,vS.y);
        vec2 bend=lap(vS.xy*vec2(.043,.071)-vec2(uT*.02,0.),2.); // the pictures that the ripples are read from repeat every metre or two: bent this way and that, no row of equal glints is seen
        rip=lap(p*vec2(.21,.34)+bend*.6,2.)*.6+lap(q*vec2(.47,.73)+.37+bend*1.1,3.)*.6+lap(q.yx*vec2(1.7,1.2)+.6+bend.yx*1.9,2.)*.4; rip/=1.+.9*length(rip); rip*=(.34+1.*vS.w)*(.45+.55*smoothstep(0.,.10,deep));
        vec3 to=normalize(vViewPosition*mat3(viewMatrix)); vec2 at=vW-to.xz/max(to.y,.25)*deep*.72+(rip.x*vF+rip.y*vec2(-vF.y,vF.x))*deep*.5; float way=deep*(1.+1./max(to.y,.3));
        vec3 bed=texture(tA,vec3(at*.42,1.)).rgb*(.42+.35*texture(tN,vec3(at*.42,1.)).b); bed=mix(bed,bed*vec3(.62,.66,.34),smoothstep(.45,.75,texture(tN,vec3(at*.13,3.)).b)); // weed on some of the stones
        diffuseColor.rgb=mix(vec3(.040,.036,.020),bed,exp(-way*vec3(2.6,2.9,4.4)));
        float n=texture(tN,vec3(p*vec2(.13,.83)+bend*.8,3.)).b*.6+texture(tN,vec3(q*vec2(.39,1.7)+bend.yx*1.4+.2,2.)).b*.5+bend.x*.16; /* drawn out along the current */ foam=smoothstep(.80-.42*vS.w,1.10-.36*vS.w,n)*smoothstep(.0,.25,vS.w)+.35*smoothstep(.035,.0,deep)*smoothstep(.5,.8,n); foam=min(foam,.7); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.35,.32),foam);`)
      .replace('#include <normal_fragment_maps>', `vec3 gT=(viewMatrix*vec4(vF.x,0.,vF.y,0.)).xyz, gB=(viewMatrix*vec4(-vF.y,0.,vF.x,0.)).xyz; normal=normalize(normal+(gT*rip.x+gB*rip.y)*.34);${rain ? WET.ripples(hq).replaceAll('vDist', 'length(vViewPosition)') : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.07,.8,foam);')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nmaterial.specularColor=vec3(.05); radiance=mix(radiance,forest(radiance,inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix)),.85);' + LIGHTS('vW')).replace('#include <aomap_fragment>', SHADE('vW')); };
  m.customProgramCacheKey = () => 'stream' + hq + rain; return m;
}

// ground: the material of the road and the land beside it
export function streams({ env, st, root, lods, hq, ground, rain, stones, addHit }) {
  if (!st.flow.length) return; const { A, TIME } = env, wet = waterMaterial(A, TIME, hq, rain), e = rng(st.def.seed * 61 + 3), at = (a, b) => a + e() * (b - a), planks = [], logs = [];
  const mesh = (g, m, order) => { const o = new T.Mesh(g, m); o.receiveShadow = true; o.renderOrder = order; root.add(o); lods.push([o, Infinity]); return o; };
  for (const f of st.flow) {
    // rows across the stream, 1.25 m apart. l: metres from its spring side; way: the direction in which it runs
    const { P } = f, rows = [], spot = u => { const i = Math.min(P.length - 2, u | 0), t = u - i, p = P[i], q = P[i + 1], a = P[Math.max(0, i - (t < .5 ? 1 : 0))], b = P[Math.min(P.length - 1, i + (t < .5 ? 1 : 2))], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { x: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t, y: p[2] + (q[2] - p[2]) * t, w: p[3] + (q[3] - p[3]) * t, g: p[4] + (q[4] - p[4]) * t, fall: (p[2] - q[2]) / 2.5, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, l: u * 2.5 }; };
    for (let u = 0; u <= P.length - 1; u += .5) rows.push(spot(u));
    { // the valley, but for the part that belongs to the road
      const c = [], out = [], I = [], cols = [-1.3, -1, -.72, -.52, -.38, -.28, -.20, -.13, -.06, 0, .06, .13, .20, .28, .38, .52, .72, 1, 1.3], n = cols.length, R = st.VALLEY; rows.forEach((r, i) => cols.forEach((k, j) => { const s = Math.max(.12, Math.sqrt(r.g)), v = k * R * s, x = r.x - r.dz * v, z = r.z + r.dx * v, L = st.locate(x, z), free = L.d - st.beyond(st.side.edge, L) + .5, skirt = Math.abs(k) > 1;
        c.push([x, skirt ? st.gridY(x, z) - .15 /* a little below the rest of the land, for the corners that its cut leaves open */ : st.land(x, z) - (free < 1 ? .02 : 0), z, 0, 1, 0, 99, .7, 0, 9, L.s, Math.cos(L.th), Math.sin(L.th), 0, 0, r.g * ss(r.w + 1.3, r.w - .1, Math.abs(v))]); out.push(free); if (i && j) { const b = i * n + j; I.push(b - n - 1, b - n, b - 1, b - n, b, b - 1); } }));
      c.forEach((p, k) => { const i = k / n | 0, j = k % n, a = c[i * n + Math.max(0, j - 1)], b = c[i * n + Math.min(n - 1, j + 1)], d = c[Math.max(0, i - 1) * n + j], g = c[Math.min(rows.length - 1, i + 1) * n + j], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [g[0] - d[0], g[1] - d[1], g[2] - d[2]], m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) * (m[1] < 0 ? -1 : 1) || 1; p[3] = m[0] / l; p[4] = m[1] / l; p[5] = m[2] / l; });
      const m = mesh(solid(c, [['position', 3], ['normal', 3], ['aG', 4], ['aR', 3], ['aL', 3]], cutOpen(c, out, I)), ground, 1); if (m.geometry.index.count) { const p = m.geometry.attributes.position.array, i = m.geometry.index.array; if ((p[i[1] * 3 + 2] - p[i[0] * 3 + 2]) * (p[i[2] * 3] - p[i[0] * 3]) - (p[i[1] * 3] - p[i[0] * 3]) * (p[i[2] * 3 + 2] - p[i[0] * 3 + 2]) < 0) i.reverse(); } }
    { // the water. It is drawn wider than it is: where it ends, the land comes up through it
      const c = [], I = [], cols = [-1, -.7, -.45, -.22, 0, .22, .45, .7, 1], n = cols.length; rows.forEach((r, i) => { const near = st.locate(r.x, r.z, f.i), on = f.ford ? 1 - ss(W + .4, W + 3, near.e) : 0, wide = r.w + .9 + (6.2 - r.w) * on, foam = Math.min(1, ss(.02, .30, r.fall) + (f.ford ? .32 * on + .5 * ss(1.6, .3, Math.abs(near.e - W - .7)) * (near.off * f.up < 0 ? 1 : .3) : .1)); // up: the side of the road it comes from
        cols.forEach((k, j) => { const x = r.x - r.dz * k * wide, z = r.z + r.dx * k * wide, L = st.locate(x, z, f.i); c.push([x, r.y - (1 - r.g) * .5, z, 0, 1, 0, L.s, Math.cos(L.th), Math.sin(L.th), L.off, 0, 0, r.l, k * wide, r.y - st.land(x, z), foam, r.dx, r.dz]); if (i && j) { const b = i * n + j; I.push(b - n - 1, b - n, b - 1, b - n, b, b - 1); } }); });
      { const a = c[I[0]], b = c[I[1]], d = c[I[2]]; if ((b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]) < 0) I.reverse(); } mesh(solid(c, [['position', 3], ['normal', 3], ['aR', 3], ['aG', 3], ['aS', 4], ['aF', 2]], I), wet, 1.5); }
    for (const r of rows) for (let k = 0; k < (hq ? 5 : 3); k++) { // stones in the bed and along the banks
      const v = (r.w * at(.35, 1.2) + .1) * (e() < .5 ? -1 : 1), x = r.x - r.dz * v + r.dx * at(-.6, .6), z = r.z + r.dx * v + r.dz * at(-.6, .6), L = st.locate(x, z), R = (.06 + e() ** 3 * .42) * (f.ford ? 1 : 1.25); if (r.g < .4 || f.ford && L.e < W + .5 + R || !f.ford && L.e < W - .4 && R > .5) continue; stones.add(Math.floor(e() * 6), place(x, st.land(x, z) + R * at(-.35, .15), z, e() * 6.28, R * at(.8, 1.3), R * at(.6, .9), R * at(.8, 1.3), at(-.3, .3), at(-.3, .3)), at(.45, .8)); if (R > .3 && L.e > W + .6) addHit(x, z, R * .9); /* not for those under the bridge */ }
    if (f.ford) continue;
    // ---------- the bridge: boards across it on five beams, a log along each edge, and rails ----------
    const LONG = 4.75, WIDE = 2.86, road = s => { const u = s / 2, a = Math.min(st.N - 2, u | 0), t = u - a, mix = X => X[a] + (X[a + 1] - X[a]) * t; return { x: mix(st.X), y: mix(st.Y), z: mix(st.Z), th: mix(st.T) }; }, on = (s, o, y = 0) => { const p = road(s); return [p.x + Math.cos(p.th) * o, p.y + y, p.z - Math.sin(p.th) * o, p.th]; };
    const pitch = s => Math.atan2(road(s + 1).y - road(s - 1).y, 2), beam = (l, a, b, o, y0, r, k, o2 = o, y1 = y0) => { const p = on(a, o, y0), q = on(b, o2, y1), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); l.push([place((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, Math.atan2(q[0] - p[0], q[2] - p[2]), r, r * at(.95, 1.05), d, -Math.asin((q[1] - p[1]) / d), at(-.05, .05)), k]); };
    for (let s = f.s - LONG; s < f.s + LONG; s += .222) { const [x, y, z, th] = on(s + .11, at(-.03, .03)); planks.push([place(x, y - .034 + at(-.004, .004), z, th + at(-.006, .006), WIDE * 2 + at(-.10, .16), .068, .211, pitch(s), at(-.004, .004)), at(.55, 1.05)]); }
    for (const o of [-2.3, -1.15, 0, 1.15, 2.3]) beam(logs, f.s - LONG - .3, f.s + LONG + .3, o, -.24, .34, .6);
    for (const sd of [-1, 1]) { for (const [a, b] of [[-LONG, -1.6], [-1.6, 1.6], [1.6, LONG]]) beam(logs, f.s + a, f.s + b, sd * 2.70, .10, .19, at(.75, 1)); // the low log that keeps the wheels in
      const posts = [-LONG - .1, -LONG / 3, LONG / 3, LONG + .1]; for (const s of posts) { const [x, y, z, th] = on(f.s + s, sd * 2.98); logs.push([place(x, y + .22, z, th, .15, 1.75, .15, at(-.03, .03), at(-.03, .03)), at(.7, 1)]); } for (const h of [.55, 1.0]) for (let k = 0; k < 3; k++) beam(logs, f.s + posts[k] - .15, f.s + posts[k + 1] + .15, sd * 2.90, h + at(-.02, .02), .115, at(.7, 1.05));
      for (const s of [-1, 1]) { beam(logs, f.s + s * (LONG + .1), f.s + s * (LONG + 3.4), sd * 2.98, .92, .12, at(.7, 1), sd * 3.75, .62); const [x, y, z, th] = on(f.s + s * (LONG + 3.3), sd * 3.75); logs.push([place(x, y + .05, z, th, .15, 1.35, .15, 0, 0), at(.7, 1)]); } // the rails open towards the road
      for (let s = -LONG - 3.2; s <= LONG + 3.2; s += .42) { const [x, , z] = on(f.s + s, sd * (2.98 + .23 * Math.max(0, Math.abs(s) - LONG))); addHit(x, z, .10); } }
    for (const s of [-1, 1]) for (let row = 0; row < 7; row++) for (let o = -2.9 + (row & 1) * .22; o < 3; o += .44) { const [x, y, z, th] = on(f.s + s * (LONG - .42 + row * .02), o + at(-.05, .05), -.55 - row * .30); stones.add(6 + Math.floor(e() * 3), place(x, y + at(-.03, .03), z, th + at(-.15, .15), at(.24, .33), at(.17, .21), at(.26, .36), at(-.08, .08), at(-.08, .08)), at(.55, 1.05)); } // walls of stone that carry its ends
  }
  if (!planks.length) return; const box = long => { const g = new T.BoxGeometry(1, 1, 1), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const c = [p.getX(i), p.getY(i), p.getZ(i)]; u.setXY(i, c[long] * 2.1, (c[long ? 0 : 2] + c[1]) * .13 + .3); } return g; };
  for (const [l, g, c] of [[planks, box(0), 0xb9a78e], [logs, box(2), 0x9d8c76]]) { const m = new T.InstancedMesh(g, wood(c), l.length); l.forEach(([a, k], i) => { m.setMatrixAt(i, a); m.setColorAt(i, C.setRGB(k, k, k)); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); root.add(m); lods.push([m, 320]); }
}
