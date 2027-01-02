// Fallen leaves, for fine quality: each one a small curled thing. They lie thick under the trees that shed them, thin elsewhere, and along the edges of the road, where the cars have blown them.
// The air behind this car lifts them as well; they whirl after it and settle somewhere else. And now and then one comes down from a tree.
import * as T from 'three';
import { rng } from './stage.js';
import { blows } from './wind.js';
import { LEAFY } from './film.js';
import { leafLight } from './light.js';
import { SIGHT } from './sight.js';

const CELL = 3, FAR = 16, CAP = 18000, FLY = 280, DROPS = 40; // metres: the side of a square of ground, and how far leaves are drawn; most leaves, most in the air, most of them on their way down from a tree
const HUES = [[.52, .24, .035], [.56, .37, .055], [.36, .055, .025], [.34, .31, .060], [.235, .130, .060]]; // golden, birch, rowan, half green, and brown ones from long ago
const V = new T.Vector3(), U = new T.Vector3(0, 1, 0), Q = new T.Quaternion(), Y = new T.Quaternion();

// trees: [x, y, z, height, which of the colours above, how long a leaf is]. Returns what to call for each picture: where the camera is, which way it looks, and the car
export function litter(env, st, root, trees, cam) {
  const near = new Map(), B = 8, key = (a, b) => a * 100003 + b; for (const t of trees) { const k = key(Math.floor(t[0] / B), Math.floor(t[2] / B)); (near.get(k) || near.set(k, []).get(k)).push(t); }
  const shed = (x, z) => { const a = Math.floor(x / B), b = Math.floor(z / B), l = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of near.get(key(a + i, b + j)) || []) { const R = .30 * t[3] + .8, w = Math.exp(-((t[0] - x) ** 2 + (t[2] - z) ** 2) / (R * R)); if (w > .02) l.push([w, t]); } return l; };

  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, -.5, -.27, 0, -.17, 0, 0, -.17, .27, 0, -.17, -.25, 0, .15, 0, 0, .15, .25, 0, .15, 0, 0, .5], 3)); g.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 5, 1, 5, 4, 2, 3, 6, 2, 6, 5, 4, 5, 7, 5, 6, 7]);
  const inst = ['iA', 'iQ', 'iC'].map(k => { const a = new T.InstancedBufferAttribute(new Float32Array((FLY + CAP) * 4), 4); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; }), [A, TURN, C] = inst.map(a => a.array); g.instanceCount = FLY; // iA: place and length, iQ: how it is turned, iC: colour, and how much it has curled up. Those in the air come first
  const u = { uCam: cam, uSun: env.SUN }, m = new T.MeshLambertMaterial({ side: T.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iA,iQ,iC; uniform vec3 uCam,uSun; varying vec3 vSunny,vRest; vec3 turned(vec3 v){ return v+2.*cross(iQ.xyz,cross(iQ.xyz,v)+iQ.w*v); }')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=turned(normalize(vec3(-4.2*iC.w*position.x,1.,-1.3*iC.w*position.z)));')
      .replace('#include <begin_vertex>', `vec3 leaf=position; leaf.y=iC.w*(2.1*leaf.x*leaf.x+.65*leaf.z*leaf.z); float far=distance(uCam,iA.xyz); vec3 transformed=iA.xyz+turned(leaf*iA.w*(1.+far*.03)*(1.-smoothstep(${(FAR * .66).toFixed(1)},${(FAR * .97).toFixed(1)},far))); `);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n#define HAZED\nvarying vec3 vSunny,vRest;').replace('#include <normal_fragment_begin>', '').replace('#include <normal_fragment_maps>', '').replace('#include <dithering_fragment>', LEAFY);
    leafLight(s, `{ vec3 own=iC.rgb*((abs(position.x)<.01?.78:1.06)*RECIPROCAL_PI), way=normalize(transformed-uCam), n=dot(objectNormal,way)>0.?-objectNormal:objectNormal; float b=max(dot(way,uSun),0.), air=1.-vHaze.a; b=(1.+.9*b*b)*air; /* against the sun it shines through */
        vSunny=own*directionalLights[0].color*(max(dot(n,uSun),0.)*clear_()*b); vRest=own*(skies(n)*(SHADED(n)*air)+lampsOn(n,mvPosition.xyz)*b)+vHaze.rgb*vHaze.a; }`, 'reflectedLight.directDiffuse=vRest+vSunny*sunOn();'); }; // as for the grass: the corners tell the light
  m.customProgramCacheKey = () => 'litter'; const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; root.add(mesh);

  // One square of ground with its leaves, always the same ones as long as no car has passed
  const cells = new Map(), L = { i: 0, a: 0, t: 0, s: 0, off: 0, d: 0, e: 0, th: 0 }, high = (x, z) => { const y = env.lie(L) ?? st.ground(x, z, L.i); return L.d < st.halfAt(L.s) + .8 && st.relief ? y + st.relief.at(L.s, L.off) : y; }; // L: that place
  const flat = (yaw, n, lean, a) => Q.setFromUnitVectors(U, V.set(n[0] + lean * Math.sin(a), 1, n[1] + lean * Math.cos(a)).normalize()).multiply(Y.setFromAxisAngle(U, yaw)), slope = (x, z, i) => { const y = st.ground(x, z, i); return [(y - st.ground(x + .5, z, i)) * 2, (y - st.ground(x, z + .5, i)) * 2]; };
  function lay(a, b) {
    const q = rng((a * 73856093 ^ b * 19349663) >>> 0 || 1), x0 = a * CELL, z0 = b * CELL, l = []; st.locate(x0 + CELL / 2, z0 + CELL / 2, -1, L); const at = L.i; if (L.d > 26) return { n: 0, room: 0 };
    const from = shed(x0 + CELL / 2, z0 + CELL / 2), sum = from.reduce((s, [w]) => s + w, 0), want = (8 + 150 * Math.min(1, sum)) * CELL * CELL * (.6 + .8 * q()), F = st.streamAt(x0 + CELL / 2, z0 + CELL / 2), wet = F.d < F.w + 3, lies = [0, 1, 2, 3].map(k => slope(x0 + (k % 2 + .5) * CELL / 2, z0 + ((k >> 1) + .5) * CELL / 2, at));
    for (let k = want; k > 0; k--) { const u = q(), v = q(), x = x0 + u * CELL, z = z0 + v * CELL, own = q(), yaw = q() * 6.283, c = q(), c2 = q(), big = q(), lean = q(), aside = q() * 6.283, held = q(); let w = q() * sum * 1.35; st.locate(x, z, at, L); const e = L.d - st.halfAt(L.s); if (own > (e < -1.7 ? .09 : e < .5 ? .09 + .65 * (e + 1.7) / 2.2 : .85)) continue; if (wet) { const F = st.streamAt(x, z); if (F.d < F.w + .1) continue; }
      let hue = 4, len = .042; for (const [p, t] of from) { w -= p; if (w < 0) { hue = t[4]; len = t[5]; break; } } const H = HUES[hue], old = c < .25 ? .45 : .75 + .45 * c2; flat(yaw, lies[(u > .5 ? 1 : 0) + (v > .5 ? 2 : 0)], .55 * lean * lean, aside); l.push([x, high(x, z) + .004 + len * .06 + (e > .5 && held < .6 ? .02 + held * .34 : 0) /* many hang in the grass */, z, len * (.7 + .6 * big), Q.x, Q.y, Q.z, Q.w, H[0] * old * (1.1 - .3 * c), H[1] * old * (.85 + .3 * c), H[2] * old, (c2 < .25 ? -.5 : .35) + big * 1.1]); }
    const n = l.length, room = n + 30, o = { n, room, A: new Float32Array(room * 4), Q: new Float32Array(room * 4), C: new Float32Array(room * 4) }; l.forEach((p, i) => { for (let e = 0; e < 4; e++) { o.A[i * 4 + e] = p[e]; o.Q[i * 4 + e] = p[4 + e]; o.C[i * 4 + e] = p[8 + e]; } }); return o;
  }

  const fly = [], free = Array.from({ length: FLY }, (_, i) => FLY - 1 - i), r = Math.random, W2 = [0, 0]; let dirty = true, drops = 0, last = -1, pending = true; const seen = {};
  const up = (o, v) => { if (!free.length) return; const i = free.pop(), a = r() * 6.283, b = r() * 2 - 1, c = Math.sqrt(1 - b * b); for (let e = 0; e < 4; e++) { A[i * 4 + e] = o[e]; TURN[i * 4 + e] = o[4 + e]; C[i * 4 + e] = o[8 + e]; } fly.push({ i, x: o[0], y: o[1], z: o[2], vx: v[0], vy: v[1], vz: v[2], ax: c * Math.cos(a), ay: b, az: c * Math.sin(a), spin: (r() < .5 ? -1 : 1) * (3 + r() * 11), own: r() * 6.283, age: 0, size: o[3], hint: -1, drop: !!v[3] }); if (v[3]) drops++; };
  function car(c, dt) { // it has just passed over or close by these: behind it the air rushes in from the sides and after it
    const v = Math.abs(c.w || 0); if (v < 5 || dt <= 0) return; const s = Math.sign(c.w), fx = -Math.sin(c.yaw) * s, fz = -Math.cos(c.yaw) * s, x = c.x - fx * 1.9, z = c.z - fz * 1.9, a0 = Math.floor((x - 2.4) / CELL), a1 = Math.floor((x + 2.4) / CELL), b0 = Math.floor((z - 2.4) / CELL), b1 = Math.floor((z + 2.4) / CELL), go = Math.min(1.6, v * dt) + .05, k = Math.min(1.3, v / 26);
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const o = cells.get(key(a, b)); if (!o) continue; for (let n = 0; n < o.n; n++) { const px = o.A[n * 4] - x, pz = o.A[n * 4 + 2] - z, back = -(px * fx + pz * fz), side = px * -fz + pz * fx, as = Math.abs(side); if (back < 0 || back > go || as > 2.3 || Math.abs(o.A[n * 4 + 1] - c.y) > 1.2 || r() > (as < 1.1 ? .9 : .9 - (as - 1.1) * .6) * Math.min(1, v / 14) || !free.length) continue;
      const take = [0, 1, 2, 3].map(e => o.A[n * 4 + e]).concat([0, 1, 2, 3].map(e => o.Q[n * 4 + e]), [0, 1, 2, 3].map(e => o.C[n * 4 + e])), out = (side > 0 ? 1 : -1) * (.2 + 1.9 * r()) * k, along = v * (.10 + .34 * r()) * (as < 1.1 ? 1 : .55); up(take, [fx * along - fz * out, (.7 + 3.1 * r()) * k, fz * along + fx * out]); const e = --o.n; for (const t of ['A', 'Q', 'C']) o[t].copyWithin(n * 4, e * 4, e * 4 + 4); n--; dirty = true; } }
  }
  function falls(c, dir, dt) { // from a tree that stands in view
    if (drops >= DROPS || !trees.length || r() > dt * 8) return; const a = Math.floor((c.x + dir.x * 14 + (r() - .5) * 34) / B), b = Math.floor((c.z + dir.z * 14 + (r() - .5) * 34) / B), l = near.get(key(a, b)); if (!l) return; const t = l[Math.floor(r() * l.length)], an = r() * 6.283, R = r() * t[3] * .22, H = HUES[t[4]], k = .8 + r() * .4; up([t[0] + Math.cos(an) * R, t[1] + t[3] * (.35 + .5 * r()), t[2] + Math.sin(an) * R, t[5] * (.8 + r() * .5), 0, 0, 0, 1, H[0] * k, H[1] * k, H[2] * k, .3 + r()], [0, -.5, 0, 1]);
  }
  function step(c, dt, t) {
    for (let k = fly.length - 1; k >= 0; k--) { const p = fly[k], i = p.i, far = Math.hypot(p.x - c.x, p.z - c.z); p.age += dt; let down = false; blows(p.x, p.z, t, W2); const air = p.drop ? .9 : Math.min(1, p.age * .6), f = 1 - Math.exp(-dt * 1.9), sway = Math.sin(p.own + p.age * 5.2), sw2 = Math.cos(p.own * 2 + p.age * 4.1); p.vx += (W2[0] * 2.6 * air + sway * .9 - p.vx) * f; p.vz += (W2[1] * 2.6 * air + sw2 * .9 - p.vz) * f; p.vy += (-1.15 + .55 * sway - p.vy) * (1 - Math.exp(-dt * 2.4)); // it sails: the air soon takes all speed from it, and it comes down in swings
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (far < 45) { st.locate(p.x, p.z, p.hint, L); p.hint = L.i; down = p.y < st.ground(p.x, p.z, L.i) + .01; }
      if (!down && far < 45 && p.age < 30) { const s = p.spin * dt * Math.min(1, .25 + Math.hypot(p.vx, p.vy, p.vz) / 3); Q.fromArray(TURN, i * 4); Y.setFromAxisAngle(V.set(p.ax, p.ay, p.az), s); Q.premultiply(Y).normalize().toArray(TURN, i * 4); A[i * 4] = p.x; A[i * 4 + 1] = p.y; A[i * 4 + 2] = p.z; A[i * 4 + 3] = p.size; continue; }
      if (down) { const o = cells.get(key(Math.floor(p.x / CELL), Math.floor(p.z / CELL))); if (o?.room) { const n = o.n < o.room ? o.n++ : Math.floor(r() * o.n); flat(r() * 6.283, slope(p.x, p.z, L.i), r() * .3, r() * 6.283); o.A.set([p.x, high(p.x, p.z) + .004 + p.size * .06, p.z, p.size], n * 4); Q.toArray(o.Q, n * 4); o.C.set(C.subarray(i * 4, i * 4 + 4), n * 4); dirty = true; } }
      A[i * 4 + 3] = 0; free.push(i); if (p.drop) drops--; fly[k] = fly.at(-1); fly.pop(); }
  }
  for (let i = 0; i < FLY; i++) A[i * 4 + 3] = 0;
  return (c, dir, _, v) => { const t = env.TIME.value, dt = last < 0 || t < last ? 0 : Math.min(.05, t - last); last = t; car(v, dt); falls(c, dir, dt); step(c, dt, t);
    const full = SIGHT.moved(seen, .8, .07) || dirty || pending;
    if (full) { dirty = false; pending = false; const a = Math.floor(c.x / CELL), b = Math.floor(c.z / CELL), R = Math.ceil(FAR / CELL); let n = FLY; const t0 = performance.now(), much = cells.size < 30 ? 1e3 : 1.5; /* milliseconds for new squares: the rest waits for the next picture */
      for (let ring = 0; ring <= R; ring++) for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue; const x = (a + i + .5) * CELL, z = (b + j + .5) * CELL, d = Math.hypot(x - c.x, z - c.z); if (d > FAR + 2 || !SIGHT.sees(x, c.y - 9, z, CELL * .71 + .9 + .07 * d, 16)) continue; // the nearest first
        const k = key(a + i, b + j); let o = cells.get(k); if (!o) { if (performance.now() - t0 > much) { pending = true; continue; } cells.set(k, o = lay(a + i, b + j)); o.x = (a + i) * CELL; o.z = (b + j) * CELL; } const h = Math.min(o.n, FLY + CAP - n); if (h > 0) { A.set(o.A.subarray(0, h * 4), n * 4); TURN.set(o.Q.subarray(0, h * 4), n * 4); C.set(o.C.subarray(0, h * 4), n * 4); n += h; } }
      g.instanceCount = n; if (cells.size > 420) for (const [k, o] of cells) if (Math.hypot(o.x - c.x, o.z - c.z) > 60) cells.delete(k); }
    for (const a of inst) { a.clearUpdateRanges(); a.addUpdateRange(0, (full ? g.instanceCount : FLY) * 4); a.needsUpdate = true; } };
}
