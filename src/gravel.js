// Loose stones on the road close to the camera, for fine quality: a few thousand crushed pieces from one to five centimetres, each a solid thing. They lie where the wheels have thrown them (relief.js), get thrown about by the wheels of this car too, bounce and roll, and stay where they come to rest until the camera has gone on.
import * as T from 'three';
import { rng } from './stage.js';

const ROW = .5, ROWS = 64, SLOTS = 132, SHAPES = 3, BEHIND = 4, FLYING = 220; // metres of road and stones in a row; how many rows; different shapes; metres behind the camera; most that move at a time
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export class Gravel {
  // grain: the picture of crystals and pits that the big rocks have too
  constructor(st, skin, root, grain) {
    this.st = st; this.skin = skin; const n = this.n = ROWS * SLOTS, each = n / SHAPES; this.S = new Float32Array(n); this.O = new Float32Array(n); this.R = new Float32Array(n); this.busy = new Uint8Array(n); this.row = new Int32Array(ROWS).fill(-1e6); this.fly = []; this._L = { i: 0, a: 0, t: 0, s: 0, off: 0, d: 0, e: 0, th: 0 };
    const q = rng(77), V = new T.Vector3(), Q = new T.Quaternion(), E = new T.Euler(), M = new T.Matrix4(), one = new T.Vector3(1, 1, 1); this.turns = Array.from({ length: 97 }, () => { M.compose(V.set(0, 0, 0), Q.setFromEuler(E.set((q() - .5) * .9, q() * 6.28, (q() - .5) * .9)), one.set(.8 + q() * .5, .55 + q() * .4, .75 + q() * .4)); return Float32Array.from(M.elements); });
    const mat = this.mat = new T.MeshStandardMaterial({ roughness: .96 }); mat.defines.MATTE = ''; mat.onBeforeCompile = s => { s.uniforms.tG = { value: grain };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp; varying vec2 vOwn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp=(mat3(instanceMatrix)*position).y/length(instanceMatrix[0].xyz); vOwn=fract(instanceMatrix[3].xz*vec2(7.3,3.1)); { vec3 a=abs(normal); vOwn+=a.x>a.y&&a.x>a.z?position.yz*.16:a.y>a.z?position.xz*.16:position.xy*.16; }');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp; varying vec2 vOwn; uniform sampler2D tG;').replace('#include <map_fragment>', 'vec3 gr=texture2D(tG,vOwn).rgb; diffuseColor.rgb*=.50+1.0*gr.b;').replace('#include <normal_fragment_maps>', 'normal=normalize(normal+vec3((gr.rg*2.-1.)*.55,0.));').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=.40+.65*smoothstep(-.45,.75,vUp); reflectedLight.directDiffuse*=.55+.45*smoothstep(-.4,.2,vUp);'); }; mat.customProgramCacheKey = () => 'gravel'; // darker towards the ground, which hides half of the sky from them
    this.mesh = Array.from({ length: SHAPES }, (_, k) => { const g = new T.OctahedronGeometry(1, 1), p = g.attributes.position, at = new Map(); for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const key = [V.x, V.y, V.z].map(v => Math.round(v * 50)).join(); if (!at.has(key)) at.set(key, .74 + q() * .5); V.multiplyScalar(at.get(key)); p.setXYZ(i, V.x, V.y, V.z); } g.computeVertexNormals(); // broken faces, not a ball
      const m = new T.InstancedMesh(g, mat, each); m.setColorAt(0, new T.Color()); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor.setUsage(T.DynamicDrawUsage); m.instanceMatrix.array.fill(0); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = .8; root.add(m); return m; }); this.dirt = this.mesh.map(() => [1e9, -1]);
  }
  put(i, x, y, z, turn, R) { const k = i % SHAPES, j = (i / SHAPES | 0) * 16, A = this.mesh[k].instanceMatrix.array, m = this.turns[turn % this.turns.length]; for (let e = 0; e < 11; e++) A[j + e] = m[e] * R; A[j + 12] = x; A[j + 13] = y; A[j + 14] = z; A[j + 15] = 1; this.touch(k, j / 16); }
  touch(k, j) { const d = this.dirt[k]; if (j < d[0]) d[0] = j; if (j > d[1]) d[1] = j; }
  // Lays out the stones of one row of road. The same row always gets the same stones
  lay(r) {
    const { st, skin: { relief } } = this, at = ((r % ROWS) + ROWS) % ROWS, q = rng(r * 7919 + 101), s0 = r * ROW; this.row[at] = r; const f = st.frame(s0 + ROW / 2), sn = Math.sin(f.th), cs = Math.cos(f.th), w = f.half + .55, on = s0 > 2 && s0 < st.len - 4; let n = 0;
    for (let k = 0; k < 330 && n < SLOTS && on; k++) { const o = (q() * 2 - 1) * w, ds = q() * ROW, s = s0 + ds, a = q(), b = q(), c = q(), l = relief.loose(s, o); if (a > .03 + l * 1.15) continue; const R = (.0050 + .0065 * b + .036 * c ** 7 * (.35 + .65 * l)) * (.85 + .5 * l), i = at * SLOTS + n++, along = ds - ROW / 2, x = f.x - sn * along + cs * o, z = f.z - cs * along - sn * o, h = o / f.half, e = Math.abs(o) - f.half, y = (e < .5 ? f.y + f.slope * along + f.bank * o - .045 * h * h : st.land(x, z, f.a)) + relief.at(s, o);
      this.S[i] = s; this.O[i] = o; this.R[i] = R; this.busy[i] = 0; this.put(i, x, y + R * .22, z, k * 13 + r, R); const t = .50 + .65 * q() ** 1.4, g = q(), wet = 1 - .55 * relief.row(s).mud, C = this.mesh[i % SHAPES].instanceColor.array, j = (i / SHAPES | 0) * 3; C[j] = (.36 + .07 * g) * t * wet; C[j + 1] = (.315 + .035 * g) * t * wet; C[j + 2] = (.258 - .01 * g) * t * wet; }
    for (; n < SLOTS; n++) { const i = at * SLOTS + n; this.R[i] = 0; this.S[i] = -1e6; this.put(i, 0, -1e3, 0, 0, 0); }
  }
  follow(s, way) { const a = Math.floor((s - (way > 0 ? BEHIND : ROWS * ROW - BEHIND)) / ROW); let few = this.row[0] < -1e5 ? ROWS : 10; for (let r = a; r < a + ROWS && few; r++) if (this.row[((r % ROWS) + ROWS) % ROWS] !== r) { this.lay(r); few--; } }
  clear() { this.row.fill(-1e6); this.fly.length = 0; }

  // A wheel at (s, o) on the road goes over the stones with (vx, vz) metres a second; (sx, sz): how fast its tread rubs over the ground; (rx, rz): to the right of the car
  roll(s, o, vx, vz, sx, sz, rx, rz) {
    const v = Math.hypot(vx, vz), rub = Math.hypot(sx, sz); if (v < 3 && rub < 2) return; const r = Math.floor(s / ROW), odds = Math.min(.75, .10 + v * .010 + rub * .05), g = Math.random; for (let e = -1; e <= 1; e++) { const at = (((r + e) % ROWS) + ROWS) % ROWS; if (this.row[at] !== r + e) continue; for (let n = 0; n < SLOTS; n++) { const i = at * SLOTS + n, R = this.R[i]; if (!R) break; const d = this.O[i] - o; if (this.busy[i] || Math.abs(d) > .14 + R || Math.abs(this.S[i] - s) > .34 || this.fly.length >= FLYING) continue; if (g() > odds) { continue; }
      // squeezed out from under the tyre to one side, dragged along with the car a little, and thrown the way the tread rubs
      const A = this.mesh[i % SHAPES].instanceMatrix.array, j = (i / SHAPES | 0) * 16, side = (d > 0 ? 1 : -1) * (.3 + 1.9 * g()) * Math.min(1.4, .3 + v / 22), take = g() * .16, t = .15 + g() * .5, up = .5 + g() * (1.1 + v * .045) + rub * .10 * g(); this.busy[i] = 1;
      this.fly.push({ i, R, row: r + e, x: A[j + 12], y: A[j + 13] + .01, z: A[j + 14], vx: vx * take + rx * side + sx * t, vy: up, vz: vz * take + rz * side + sz * t, turn: g() * 97 | 0, spin: 0, w: 14 + g() * 40, hint: -1 }); } }
  }
  step(dt) {
    const { st, fly, skin, _L: L } = this; for (let k = fly.length - 1; k >= 0; k--) { const p = fly[k]; if (this.row[((p.row % ROWS) + ROWS) % ROWS] !== p.row) { fly[k] = fly.at(-1); fly.pop(); continue; }
      p.vy -= 9.81 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; st.locate(p.x, p.z, p.hint, L); p.hint = L.i; const y = st.ground(p.x, p.z, L.i) + skin.height(L.s, L.off) + p.R * .3; let rest = false;
      if (p.y < y) { p.y = y; if (p.vy < 0) p.vy *= -.28 - .15 * Math.random(); const f = Math.exp(-dt * 9) * (p.vy > .5 ? .72 : 1); p.vx = p.vx * f + (Math.random() - .5) * p.vy * .5; p.vz = p.vz * f + (Math.random() - .5) * p.vy * .5; if (p.vy < .35) { p.vy = 0; rest = Math.hypot(p.vx, p.vz) < .25; } }
      p.spin += p.w * dt * Math.min(1, Math.hypot(p.vx, p.vy, p.vz) / 3); this.put(p.i, p.x, p.y, p.z, p.turn + (p.spin * 1.6 | 0), p.R); if (rest) { this.S[p.i] = L.s; this.O[p.i] = L.off; this.busy[p.i] = 0; fly[k] = fly.at(-1); fly.pop(); } }
    this.mesh.forEach((m, k) => { const [a, b] = this.dirt[k]; if (b < a) return; for (const [t, n] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { t.clearUpdateRanges(); t.addUpdateRange(a * n, (b - a + 1) * n); t.needsUpdate = true; } this.dirt[k] = [1e9, -1]; });
  }
}
