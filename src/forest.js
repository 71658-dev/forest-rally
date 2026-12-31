// Where the spectators, the buildings and the trees of a stage stand. No rendering here, so that tools/stage-export.mjs can hand the same places to Blender.
// Records depend on every tree keeping its place: the order in which random numbers are drawn must not change.
import { W, rng } from './stage.js';

export const TREE = [[19.13, 7.19], [14.18, 6.56], [14.64, 7.24], [8.87, 6.01], [20.6, 9.45], [17.71, 8.84], [9.04, 5.94], [4.6, 5.94]]; // height, width in metres: fir a b c, young fir, pine a c, young pine, golden broadleaf
// The same scans in other autumn dress, as [colour of the leaves, height, width, part of the trunk below the ground]: so the wood has more kinds of trees than pictures.
// 0 as scanned, 1 yellow birch, 2 low red rowan, 3 broadleaf still half green, 4 golden larch, 5 fir that has dried up
export const SORT = [null, [[1.02, 1.16, .50], 1.30, .92, .04], [[.64, .49, .87], .92, 1.02, .04], [[.64, 1.21, .90], 1.08, 1.10, .03], [[2.05, 1.12, .42], 1, 1, 0], [[1.33, .74, .76], .96, .84, 0]];
// Trees and shrubs grown in Blender needle by needle (tools/blender). They stand in places that the scans had before.
export const GROWN = [[19, 7.4], [15.5, 7], [17.5, 7], [6.4, 6.6]]; // spruce, silver birch, golden larch, rowan

export const hk = (a, b) => a * 73856093 ^ b * 19349663; // key of a square of ground

// groups of people at the tight corners, the start and the finish: [where along the road and on which side, the places themselves]
export function crowds(st) {
  const crowd = []; let cn = 0; for (const n of st.notes) if (!n.jump && n.lvl <= 3 && cn < 7 && n.s > st.start + 90 && n.s < st.finish - 40) { crowd.push({ i: Math.round((n.s + n.len * .55) / 2), side: n.dir }); cn++; } crowd.push({ i: Math.round((st.finish + 12) / 2), side: 1 }, { i: Math.round((st.start + 10) / 2), side: -1 }, { i: Math.round((st.start + 14) / 2), side: 1 });
  return [crowd, crowd.map(c => { const o = c.side * (W + 7.5); return [st.X[c.i] + Math.cos(st.T[c.i]) * o, st.Z[c.i] - Math.sin(st.T[c.i]) * o]; })];
}

const beside = (st, i, o) => [st.X[i] + Math.cos(st.T[i]) * o, st.Z[i] - Math.sin(st.T[i]) * o];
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

// ---------- trees ----------
// Two lists of [x, y, z, yaw, height, width, kind, tint, metres from the road, dress]: kinds of TREE, and kinds of GROWN. r: the random numbers of the whole stage
export function trees({ st, hq, r, cz, glades = [], addHit = () => { } }) {
  const { x0, z0, nx, nz, D, dist } = st.grid, WX = (nx - 1) * D, WZ = (nz - 1) * D, L_ = [], N_ = [];
  const w = rng(st.def.seed * 7 + 5), v = rng(st.def.seed * 23 + 9), used = new Map(), free = (x, z, r_) => { const a = Math.floor(x / 4), b = Math.floor(z / 4); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of used.get(hk(a + i, b + j)) || []) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < r_ * r_) return false; const k = hk(a, b); (used.get(k) || used.set(k, []).get(k)).push([x, z]); return true; };
  const want = Math.round(WX * WZ / (hq ? 17 : 27)); for (let i = 0; i < want; i++) { const x = x0 + r() * WX, z = z0 + r() * WZ, d0 = dist[Math.round((z - z0) / D) * nx + Math.round((x - x0) / D)]; if (d0 < W + 1.5 || d0 > 170) continue; const clear = st.fbm(x * .017, z * .017, 2); if (clear < -.30 && d0 > 12) continue; if (r() > (d0 < 45 ? 1 : d0 < 90 ? .72 : .5)) continue;
    const L = d0 < 26 ? st.locate(x, z) : null, d = L ? L.d : d0; if (d < W + 3.1 || (d < W + 5.5 && r() < .5)) continue; if (cz.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 64)) continue;
    const zone = st.fbm(x * .011 + 9, z * .011, 2) + (r() - .5) * .30, edge = d < 15; let k = edge && r() < .42 ? (r() < .28 ? 7 : r() < .72 ? 3 : 6) : zone > .06 ? (r() < .55 ? 4 : 5) : (r() < .38 ? 0 : r() < .6 ? 1 : 2); if (!edge && r() < .13) k = zone > .06 ? 6 : 3;
    const small = k === 3 || k === 6 || k === 7, sc = k === 7 ? 1.15 + r() * .7 : small ? .38 + r() ** 1.4 * .72 : .72 + r() * .42; if (!free(x, z, small ? 1.4 : 2.5)) continue;
    const yaw = r() * 6.283, tint = .74 + r() * .46; if (glades.some(([a, b, R]) => (a - x) ** 2 + (b - z) ** 2 < R * R)) continue; // room for a building
    // Which dress it wears has its own random numbers, so that every tree keeps its place. Larches stand in groups, birches also deeper in the wood.
    const a = w(), larch = st.fbm(x * .021 + 40, z * .021 + 7, 2); let kd = k, sz = sc; if (k === 3 && !edge && a < .45) { kd = 7; sz = 1.1 + w() * .6; }
    const so = kd === 7 ? (a < .20 ? 1 : a < .32 ? 3 : a < .48 ? 1 : a < .64 ? 2 : a < .80 ? 3 : 0) : (kd === 2 || kd === 3) && larch > .10 && a > .35 ? 4 : kd < 4 && a > .975 ? 5 : 0, [, fh, fw, sink] = SORT[so] || [, 1, 1, 0], h = TREE[kd][0] * sz * fh;
    // Birches, larches and half of the rowans are grown ones; spruces stand in groups between the scanned firs.
    const e = v(), spruce = st.fbm(x * .017 + 13, z * .017 + 51, 2) * 1.3 + .42, g = so === 4 ? 2 : so === 1 ? 1 : kd === 7 && so !== 3 && e < .6 ? 3 : kd < 4 && !so && e < spruce ? 0 : -1;
    const ty = d > st.EDGE ? st.gridY(x, z) : st.ground(x, z, L ? L.i : -1);
    if (g >= 0) { const H = h * (g === 1 ? 1.22 : g === 3 ? 1.12 : 1), k = .92 + v() * .2; N_.push([x, ty - .10, z, yaw, H, H * GROWN[g][1] / GROWN[g][0] * k * (g === 0 && H < 7 ? 1.25 : 1), g, .80 + (tint - .74) * .75, d]); }
    else L_.push([x, ty - .12 - h * sink, z, yaw, h, TREE[kd][1] * sz * fw, kd, tint, d, so]); if (d < 40) addHit(x, z, small ? .12 : .20); }
  return [L_, N_];
}
