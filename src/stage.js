// Stage geometry: road centreline, elevation, terrain and pace notes. No rendering here.
export const W = 3.7;                 // half width of the gravel road, metres
export const STEP = 2;                // spacing of road samples

// Each section is [length m, turn in degrees (+ left), grade %, crest height m]
export const STAGES = {
  forest: {
    name: '暮林', sub: '高速林道，三處飛躍', hills: 9, seed: 11, gold: 0,
    sec: [[110,0,0],[60,35,1],[80,0,2],[70,-60,1],[100,0,0,1.0],[45,72,-2],[60,0,-2],[50,-45,0],[120,0,2],[36,-95,1],
      [70,0,0],[40,80,-1],[60,20,-2],[140,0,0,1.15],[60,-40,1],[50,0,2],[40,132,1],[90,0,0],[70,-72,-2],[60,0,-2],
      [50,-50,0],[110,0,1,1.05],[55,62,1],[40,0,0],[45,-78,-1],[90,42,-1],[160,0,0]]
  },
  mountain: {
    name: '雲山', sub: '連續髮夾上山，再衝下長坡', hills: 20, seed: 29, gold: 0,
    sec: [[90,0,1],[70,48,4],[70,0,6],[42,-158,4],[125,0,8],[42,160,4],[125,0,8],[42,-160,4],[110,12,7],[60,60,4],
      [100,0,2,1.0],[80,68,-2],[60,-88,-5],[120,0,-6],[50,62,-5],[44,-112,-4],[110,0,-6,1.0],[70,82,-6],[60,-62,-4],
      [60,0,-4],[48,-96,-4],[90,0,-5],[42,88,-3],[170,0,-1]]
  }
};

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const smooth = ss;

export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function noise2(seed) {
  const r = rng(seed), P = new Float32Array(65536); for (let i = 0; i < 65536; i++) P[i] = r() * 2 - 1;
  const g = (x, y) => P[((x & 255) << 8) | (y & 255)];
  const n = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    return (g(xi, yi) * (1 - fx) + g(xi + 1, yi) * fx) * (1 - fy) + (g(xi, yi + 1) * (1 - fx) + g(xi + 1, yi + 1) * fx) * fy; };
  return (x, y, o = 4) => { let v = 0, a = .5; for (let i = 0; i < o; i++) { v += a * n(x, y); x = x * 2 + 17.3; y = y * 2 + 9.1; a *= .5; } return v; };
}

const boxBlur = (a, r) => { const n = a.length, o = new Float64Array(n); let s = 0; for (let i = -r; i <= r; i++) s += a[Math.min(n - 1, Math.max(0, i))]; for (let i = 0; i < n; i++) { o[i] = s / (2 * r + 1); s += a[Math.min(n - 1, i + r + 1)] - a[Math.max(0, i - r)]; } return o; };

export function buildStage(id) {
  const def = STAGES[id], fbm = noise2(def.seed), sec = [[60, 0, 0], ...def.sec, [130, 0, 0]];
  // 60 m of road before the start line and 130 m after the flying finish
  let k = [], g = [], crest = [], notes = [], s = 0;
  for (const [L, a, gr, c] of sec) {
    const n = Math.round(L / STEP), kk = a * Math.PI / 180 / (n * STEP);
    if (a) { const R = Math.abs(1 / kk), t = Math.abs(a), lvl = t > 105 && R < 24 ? 0 : R < 27 ? 2 : R < 42 ? 3 : R < 62 ? 4 : R < 95 ? 5 : 6; notes.push({ s, len: L, dir: Math.sign(a), lvl, long: L > 75, R }); }
    if (c) { crest.push([s + L * .5, c]); notes.push({ s: s + L * .5 - 14, jump: true }); }
    for (let i = 0; i < n; i++) { k.push(kk); g.push(gr / 100); }
    s += n * STEP;
  }
  k = boxBlur(boxBlur(k, 4), 3); g = boxBlur(boxBlur(g, 22), 14);
  const N = k.length, X = new Float64Array(N), Z = new Float64Array(N), Y = new Float64Array(N), T = new Float64Array(N);
  let x = 0, z = 0, h = 0, y = 0;                        // heading h: forward = (-sin h, -cos h), + turns left
  for (let i = 0; i < N; i++) { X[i] = x; Z[i] = z; Y[i] = y; T[i] = h; h += k[i] * STEP; x -= Math.sin(h) * STEP; z -= Math.cos(h) * STEP; y += g[i] * STEP; }
  for (let i = 0; i < N; i++) { const q = i * STEP; Y[i] += fbm(q * .012, 3.3, 2) * 2.2 + fbm(q * .05, 8.1, 2) * .30; for (const [c, hh] of crest) { const u = (q - c) / (q < c ? 11 : 9); Y[i] += hh * Math.exp(-u * u); } }
  const len = N * STEP, start = 60, finish = len - 130;

  // how wet the road is, 0 to 1: earth baked dry by the sun on the heights and in the open, mud where water runs together. A little less than half of the way is wet, in stretches of 40 m and more.
  const wet = new Float32Array(N); { const mean = boxBlur(boxBlur(Y, 45), 45), w = Array.from(Y, (v, i) => fbm(i * STEP * .011 + 5.7, 47.7, 2) - .16 * Math.max(-1, Math.min(1, (v - mean[i]) / 1.5))), smooth_ = boxBlur(boxBlur(w, 9), 7), high = Array.from(smooth_).sort((a, b) => b - a)[Math.round(N * .44)]; for (let i = 0; i < N; i++) wet[i] = ss(-.035, .035, smooth_[i] - high) * ss(start - 10, start + 60, i * STEP); }
  const wetAt = s => { const u = Math.max(0, Math.min(N - 1.001, s / STEP)), i = u | 0; return wet[i] + (wet[i + 1] - wet[i]) * (u - i); };

  // spatial hash of samples
  const C = 20, grid = new Map(), key = (a, b) => a * 73856093 ^ b * 19349663;
  for (let i = 0; i < N; i++) { const q = key(Math.floor(X[i] / C), Math.floor(Z[i] / C)); (grid.get(q) || grid.set(q, []).get(q)).push(i); }
  const around = (px, pz, r, f) => { const m = Math.ceil(r / C), cx = Math.floor(px / C), cz = Math.floor(pz / C); for (let a = -m; a <= m; a++) for (let b = -m; b <= m; b++) { const l = grid.get(key(cx + a, cz + b)); if (l) for (const i of l) f(i); } };

  // nearest point on the centreline: {i, t, s, off (+ right), d}
  const co = []; for (let i = 0; i < N; i += 18) co.push(i);
  function locate(px, pz, hint = -1, out = null) {
    let bi = -1, bd = 1e18;
    if (hint >= 0) {
      const i0 = hint > 14 ? hint - 14 : 0, i1 = hint + 14 < N ? hint + 14 : N - 1;
      for (let i = i0; i <= i1; i++) { const dx = px - X[i], dz = pz - Z[i], q = dx * dx + dz * dz; if (q < bd) { bd = q; bi = i; } }
    } else {
      const cx = Math.floor(px / C), cz = Math.floor(pz / C);
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
        const l = grid.get(key(cx + a, cz + b)); if (!l) continue;
        for (let k = 0; k < l.length; k++) { const i = l[k], dx = px - X[i], dz = pz - Z[i], q = dx * dx + dz * dz; if (q < bd) { bd = q; bi = i; } }
      }
      if (bi < 0) {
        let cb = 1e18, ci = 0;
        for (let k = 0; k < co.length; k++) { const i = co[k], dx = px - X[i], dz = pz - Z[i], q = dx * dx + dz * dz; if (q < cb) { cb = q; ci = i; } }
        const thr = (Math.sqrt(cb) + 36) ** 2;
        for (let k = 0; k < co.length; k++) { const c0 = co[k], cdx = px - X[c0], cdz = pz - Z[c0]; if (cdx * cdx + cdz * cdz > thr) continue;
          const j0 = c0 > 18 ? c0 - 18 : 0, j1 = c0 + 18 < N ? c0 + 18 : N - 1;
          for (let i = j0; i <= j1; i += 3) { const dx = px - X[i], dz = pz - Z[i], q = dx * dx + dz * dz; if (q < bd) { bd = q; bi = i; } }
        }
        if (bi < 0) bi = ci;
      }
    }
    const j = bi < 0 ? 0 : bi > N - 2 ? N - 2 : bi;
    let a = j, dx = X[a + 1] - X[a], dz = Z[a + 1] - Z[a], t = ((px - X[a]) * dx + (pz - Z[a]) * dz) / (dx * dx + dz * dz);
    if (t < 0 && j > 0) { a = j - 1; dx = X[a + 1] - X[a]; dz = Z[a + 1] - Z[a]; t = ((px - X[a]) * dx + (pz - Z[a]) * dz) / (dx * dx + dz * dz); }
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = X[a] + dx * t, cz = Z[a] + dz * t, th = T[a] + (T[a + 1] - T[a]) * t;
    const off = (px - cx) * Math.cos(th) - (pz - cz) * Math.sin(th), d = Math.hypot(px - cx, pz - cz), s_ = (a + t) * STEP;
    if (out) { out.i = bi; out.a = a; out.t = t; out.s = s_; out.off = off; out.d = d; out.th = th; return out; }
    return { i: bi, a, t, s: s_, off, d, th };
  }
  const bank = i => Math.max(-.075, Math.min(.075, k[i] * 2.2));
  const roadY = (a, t, off) => { const y0 = Y[a] + (Y[a + 1] - Y[a]) * t, b = bank(a) + (bank(a + 1) - bank(a)) * t; const o = Math.max(-W - 1, Math.min(W + 1, off)); return y0 + b * o - .045 * (o / W) * (o / W); };

  // coarse elevation field for the far landscape
  // x^-1.6, read from a table by the bits of the number: right to a millionth, and the way there is worked out for every point of the terrain and every 36 m of road.
  const FL = new Float32Array(1), FI = new Uint32Array(FL.buffer), POW = new Float64Array((16 << 10) + 1); for (let k = 0; k < POW.length; k++) { FI[0] = ((k << 13) + (136 << 23)) >>> 0; POW[k] = FL[0] ** -1.6; }
  const far = (px, pz) => { let a = 0, w = 0; for (let k = 0; k < co.length; k++) { const i = co[k], dx = px - X[i], dz = pz - Z[i]; FL[0] = dx * dx + dz * dz + 900; const b = FI[0] - (136 << 23), e = b >> 13, t = (b & 8191) / 8192, q = POW[e] + (POW[e + 1] - POW[e]) * t; a += q * Y[i]; w += q; } return a / w; };
  function surface(px, pz, L = locate(px, pz)) {      // full analytic height
    const ao = Math.abs(L.off), dd = L.d > ao + .5 ? L.d : ao;
    if (dd < W + .5) return roadY(L.a, L.t, L.off);
    let sy = 0, sw = 0; if (L.d < 42) around(px, pz, 40, i => { const dx = px - X[i], dz = pz - Z[i], q = dx * dx + dz * dz + .5, w = 1 / (q * q); sy += w * Y[i]; sw += w; });
    const near = dd < W + 3 ? roadY(L.a, L.t, L.off) : 0, fh = far(px, pz), idw = sw ? sy / sw : fh, yr = dd < W + 3 ? near + (idw - near) * ss(W + .5, W + 3, dd) : idw;
    const o = dd - W, ditch = -.34 * Math.exp(-(((o - 1.7) / .75) ** 2)), bumps = fbm(px * .16, pz * .16, 3) * 1.1 * ss(1, 7, o), side = ss(2, 9, o) * (.5 + 1.6 * fbm(px * .02 + 40, pz * .02, 2));
    const base = fh + fbm(px * .0075, pz * .0075, 4) * def.hills * 2.4 * ss(18, 120, dd);
    return yr + (base - yr) * ss(5, 40, dd) + ditch + bumps + side;
  }

  // terrain grid
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < N; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
  const M = 190, D = 5; x0 -= M; z0 -= M; const nx = Math.ceil((x1 + M - x0) / D) + 1, nz = Math.ceil((z1 + M - z0) / D) + 1;
  const HH = new Float32Array(nx * nz), DD = new Float32Array(nx * nz), _L = { i: 0, a: 0, t: 0, s: 0, off: 0, d: 0, th: 0 };
  for (let j = 0; j < nz; j++) {
    const pz = z0 + j * D;
    for (let i = 0; i < nx; i++) {
      const px = x0 + i * D, L = locate(px, pz, -1, _L); HH[j * nx + i] = surface(px, pz, L); DD[j * nx + i] = L.d;
    }
  }
  const gridY = (px, pz) => { const u = Math.max(0, Math.min(nx - 1.001, (px - x0) / D)), v = Math.max(0, Math.min(nz - 1.001, (pz - z0) / D)), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * nx + i;
    // same diagonal as the mesh triangles
    return a + b <= 1 ? HH[q] + (HH[q + 1] - HH[q]) * a + (HH[q + nx] - HH[q]) * b : HH[q + nx + 1] + (HH[q + nx] - HH[q + nx + 1]) * (1 - a) + (HH[q + 1] - HH[q + nx + 1]) * (1 - b); };
  const EDGE = W + 5.5;
  const ground = (px, pz, hint = -1) => { const L = locate(px, pz, hint, _L); if (L.d > EDGE) return gridY(px, pz); if (L.d < W + 3.5) return surface(px, pz, L); const f = ss(W + 3.5, EDGE, L.d); return surface(px, pz, L) * (1 - f) + gridY(px, pz) * f; };
  // half width of the gravel to look at: the road does not stop at a line, it runs out into the forest floor over the last metres at both ends
  const wide = s => W * Math.sqrt(Math.max(0, Math.min(1, Math.min(s - 3, len - 5 - s) / 20)));
  return { id, def, N, wide, wet, wetAt, X, Y, Z, T, K: k, len, start, finish, notes, crest, locate, ground, surface, gridY, bank, fbm, EDGE, grid: { x0, z0, nx, nz, D, H: HH, dist: DD } };
}
