// Stage geometry: where the road runs and how wide it is, how the land lies around it, streams, the line that the cars take, and pace notes. No rendering here.
export const W = 3.7;                 // the edge of the road, metres from its middle. How far away the edge really is changes along the way (half, below), but all that stands beside the road is placed and tested as if it were this everywhere: W + 2 means two metres beyond the edge
export const STEP = 2;                // spacing of road samples

// Each section is [length m, turn in degrees (+ left), grade %, crest height m]. water: where a stream crosses, metres from the first sample, and how the road gets to the other side
export const STAGES = {
  forest: {
    name: '暮林', sub: '高速林道，三處飛躍，涉水與小橋', hills: 9, seed: 11, gold: 0, water: [[690, 'ford'], [1442, 'bridge']],
    sec: [[110,0,0],[60,35,1],[80,0,2],[70,-60,1],[100,0,0,1.0],[45,72,-2],[60,0,-2],[50,-45,0],[120,0,2],[36,-95,1],
      [70,0,0],[40,80,-1],[60,20,-2],[140,0,0,1.15],[60,-40,1],[50,0,2],[40,132,1],[90,0,0],[70,-72,-2],[60,0,-2],
      [50,-50,0],[110,0,1,1.05],[55,62,1],[40,0,0],[45,-78,-1],[90,42,-1],[160,0,0]]
  },
  mountain: {
    name: '雲山', sub: '山壁間的髮夾上山，再衝下長坡', hills: 20, seed: 29, gold: 0, steep: true, water: [[1140, 'bridge'], [1846, 'ford']],
    sec: [[90,0,1],[70,48,4],[70,0,6],[42,-158,4],[125,0,8],[42,160,4],[125,0,8],[42,-160,4],[110,12,7],[60,60,4],
      [100,0,2,1.0],[80,68,-2],[60,-88,-5],[120,0,-6],[50,62,-5],[44,-112,-4],[110,0,-6,1.0],[70,82,-6],[60,-62,-4],
      [60,0,-4],[48,-96,-4],[90,0,-5],[42,88,-3],[170,0,-1]]
  }
};

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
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

// The way with the gentlest bends between the edges, as drivers take it: wide into a corner, to the inside, and out wide again. Metres to the right of the middle for each sample.
// k: how the middle of the road bends; lo, hi: how far to each side; apex: [sample, + left turn] of tight corners, in the middle of which the inside is what counts. Goes over all samples many times and moves each to where it bends the way least.
function racingLine(k, lo, hi, apex) {
  const n = k.length, x = new Float64Array(n), r = new Float64Array(n), pull = new Float64Array(n).fill(4e-6), goal = new Float64Array(n), h2 = STEP * STEP, bend = i => k[i] - k[i] * k[i] * x[i] - (x[Math.max(0, i - 1)] - 2 * x[i] + x[Math.min(n - 1, i + 1)]) / h2; for (let i = 0; i < n; i++) r[i] = bend(i); for (const [i, dir] of apex) for (let j = i - 1; j <= i + 1; j++) { pull[j] = .003; goal[j] = dir > 0 ? lo[j] : hi[j]; }
  for (let t = 0; t < 900; t++) for (let e = 1; e < n - 1; e++) { const i = t & 1 ? n - 1 - e : e, a = 2 / h2 - k[i] * k[i], d = -1.75 * (r[i] * a - (r[i - 1] + r[i + 1]) / h2 + pull[i] * (x[i] - goal[i])) / (a * a + 2 / h2 / h2 + pull[i]), to = clamp(x[i] + d, lo[i], hi[i]), m = to - x[i]; if (m) { x[i] = to; r[i] += m * a; r[i - 1] -= m / h2; r[i + 1] -= m / h2; } }
  return x;
}

export function buildStage(id) {
  const def = STAGES[id], steep = !!def.steep, fbm = noise2(def.seed), sec = [[60, 0, 0], ...def.sec, [130, 0, 0]], own = rng(def.seed * 41 + 9);
  // 60 m of road before the start line and 130 m after the flying finish
  let k = [], g = [], crest = [], notes = [], s = 0;
  sec.forEach(([L, a, gr, c], j) => {
    const n = Math.round(L / STEP), kk = a * Math.PI / 180 / (n * STEP), [u, v, w] = [own(), own(), own()]; let f;
    // No corner bends evenly: it opens, or it closes towards its end, by up to a third.
    if (a) { const R = Math.abs(1 / kk), t = Math.abs(a), lvl = t > 105 && R < 24 ? 0 : R < 27 ? 2 : R < 42 ? 3 : R < 62 ? 4 : R < 95 ? 5 : 6, b = (u * 2 - 1) * (R < 22 ? .13 : .34); notes.push({ s, len: L, dir: Math.sign(a), lvl, long: L > 75, R, closes: b < -.17 }); f = i => kk * (1 + b * Math.cos(Math.PI * (i + .5) / n)); }
    // No straight is quite straight: it swings to one side and back.
    else { const R = L > 108 ? 270 + v * 170 : L > 72 ? 190 + v * 120 : 130 + v * 90, b = !j || j > sec.length - 2 || L < 40 ? 0 : (w < .5 ? -1 : 1) / (c ? R * 1.7 : R); f = i => b * Math.sin(2 * Math.PI * (i + .5) / n); }
    if (c) { crest.push([s + L * .5, c]); notes.push({ s: s + L * .5 - 14, jump: true }); }
    for (let i = 0; i < n; i++) { k.push(f(i)); g.push(gr / 100); }
    s += n * STEP;
  });
  const water = def.water || []; for (const [s, kind] of water) notes.push({ s: s - 8, len: 16, [kind]: true }); notes.sort((a, b) => a.s - b.s);
  k = boxBlur(boxBlur(k, 4), 3); g = boxBlur(boxBlur(g, 22), 14);
  const N = k.length, X = new Float64Array(N), Z = new Float64Array(N), Y = new Float64Array(N), T = new Float64Array(N);
  let x = 0, z = 0, h = 0, y = 0;                        // heading h: forward = (-sin h, -cos h), + turns left
  for (let i = 0; i < N; i++) { X[i] = x; Z[i] = z; Y[i] = y; T[i] = h; h += k[i] * STEP; x -= Math.sin(h) * STEP; z -= Math.cos(h) * STEP; y += g[i] * STEP; }
  for (let i = 0; i < N; i++) { const q = i * STEP; Y[i] += fbm(q * .012, 3.3, 2) * 2.2 + fbm(q * .05, 8.1, 2) * .30; for (const [c, hh] of crest) { const u = (q - c) / (q < c ? 11 : 9); Y[i] += hh * Math.exp(-u * u); } for (const [c, kind] of water) Y[i] += kind === 'ford' ? -.52 * Math.exp(-(((q - c) / 9) ** 2)) : .15 * Math.exp(-(((q - c) / 7) ** 2)); }
  const len = N * STEP, start = 60, finish = len - 130, CT = Float64Array.from(T, Math.cos), ST = Float64Array.from(T, Math.sin), mix = (A, a, t) => A[a] + (A[a + 1] - A[a]) * t;

  // Half the width of the road: a little more here, a little less there, wider in corners, where cars cut and slide, narrow on a bridge.
  const sharp = boxBlur(Array.from(k, Math.abs), 6), half = boxBlur(boxBlur(Array.from(k, (_, i) => { const q = i * STEP, e = Math.max(ss(start + 40, start + 16, q), ss(finish - 40, finish - 16, q)), w = 3.0 + fbm(q * .021 + 3, 71.3, 2) * .55 + 1.15 * ss(.008, .055, sharp[i]); return w + (W - w) * e; }), 4), 3);
  for (const [s, kind] of water) for (let i = 0; i < N; i++) half[i] += ((kind === 'ford' ? 3.35 : 2.62) - half[i]) * ss(24, 8, Math.abs(i * STEP - s));

  // how wet the road is, 0 to 1: earth baked dry by the sun on the heights and in the open, mud where water runs together. A little less than half of the way is wet, in stretches of 40 m and more, and it takes 20 to 50 m from the one to the other. Behind a ford the road is wet from what the cars take along.
  const wet = new Float32Array(N); { const mean = boxBlur(boxBlur(Y, 45), 45), w = Array.from(Y, (v, i) => fbm(i * STEP * .011 + 5.7, 47.7, 2) - .16 * Math.max(-1, Math.min(1, (v - mean[i]) / 1.5))), smooth_ = boxBlur(boxBlur(w, 9), 7), high = Array.from(smooth_).sort((a, b) => b - a)[Math.round(N * .44)]; for (let i = 0; i < N; i++) { const q = i * STEP; wet[i] = ss(-.085, .085, smooth_[i] - high) * ss(start - 10, start + 60, q); for (const [s, kind] of water) if (kind === 'ford') wet[i] = Math.max(wet[i], q > s ? ss(46, 14, q - s) : ss(16, 6, s - q)); } }
  const along = A => s => { const u = Math.max(0, Math.min(N - 1.001, s / STEP)), i = u | 0; return A[i] + (A[i + 1] - A[i]) * (u - i); }, wetAt = along(wet), halfAt = along(half);
  // mud that wheels have carried on to the dry road: a lot of it behind a muddy stretch, a little before one
  const carry = new Float32Array(N); { let c = 0; for (let i = 0; i < N; i++) { c = Math.max(ss(.35, .7, wet[i]), c * Math.exp(-STEP / 24)); carry[i] = c; } c = 0; for (let i = N - 1; i >= 0; i--) { c = Math.max(ss(.35, .7, wet[i]), c * Math.exp(-STEP / 5)); carry[i] = Math.max(carry[i], c); } }

  // spatial hash of samples
  const C = 20, grid = new Map(), key = (a, b) => a * 73856093 ^ b * 19349663;
  for (let i = 0; i < N; i++) { const q = key(Math.floor(X[i] / C), Math.floor(Z[i] / C)); (grid.get(q) || grid.set(q, []).get(q)).push(i); }
  const around = (px, pz, r, f) => { const m = Math.ceil(r / C), cx = Math.floor(px / C), cz = Math.floor(pz / C); for (let a = -m; a <= m; a++) for (let b = -m; b <= m; b++) { const l = grid.get(key(cx + a, cz + b)); if (l) for (const i of l) f(i); } };

  // nearest point on the centreline: {i, a, t: between samples a and a + 1, s, off (+ right), d, e: d as if the edge of the road were at W, th}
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
    const off = (px - cx) * Math.cos(th) - (pz - cz) * Math.sin(th), d = Math.hypot(px - cx, pz - cz), s_ = (a + t) * STEP, e = d - (half[a] + (half[a + 1] - half[a]) * t) + W;
    if (out) { out.i = bi; out.a = a; out.t = t; out.s = s_; out.off = off; out.d = d; out.e = e; out.th = th; return out; }
    return { i: bi, a, t, s: s_, off, d, e, th };
  }
  const _R = { i: 0, a: 0, t: 0, s: 0, off: 0, d: 0, e: 0, th: 0 };

  // ---------- how the land lies ----------
  // lean: how much it rises to the right, metres per metre. Where another part of the road lies higher, there the mountain is; else it goes its own way.
  const lean = new Float64Array(N), crowd = [...notes.filter(n => n.dir && n.lvl <= 3 && n.s > start + 90 && n.s < finish - 40).slice(0, 7).map(n => ({ i: Math.round((n.s + n.len * .55) / 2), side: n.dir })), { i: Math.round((finish + 12) / 2), side: 1 }, { i: Math.round((start + 10) / 2), side: -1 }, { i: Math.round((start + 14) / 2), side: 1 }]; // groups of spectators
  const calm = Float64Array.from(lean, (_, i) => Math.min(ss(start + 12, start + 60, i * STEP), ss(finish + 4, finish - 44, i * STEP))); // 0 at both ends, where the land beside the road is level
  for (let i = 0; i < N; i++) { const q = i * STEP; if (steep) { let a = 0, b = 900; for (const j of co) if (Math.abs(j - i) > 22) { const dx = X[j] - X[i], dz = Z[j] - Z[i], o = dx * CT[i] - dz * ST[i], w = 1 / (dx * dx + dz * dz + 900); a += w * o * (Y[j] - Y[i]); b += w * o * o; } const l = a / b * 5 + fbm(q * .0062 + 11, 29.1, 2) * .4; lean[i] = l + (l < 0 ? -.07 : .07); } else lean[i] = fbm(q * .0068 + 11, 29.1, 2) * .62; }
  { const l = boxBlur(boxBlur(lean, 16), 10); for (let i = 0; i < N; i++) lean[i] = l[i] / Math.sqrt(1 + (l[i] / .36) ** 2) * calm[i]; }

  const bank = i => Math.max(-.075, Math.min(.075, k[i] * 2.2));
  const roadY = (a, t, off) => { const y0 = Y[a] + (Y[a + 1] - Y[a]) * t, b = bank(a) + (bank(a + 1) - bank(a)) * t, h = half[a] + (half[a + 1] - half[a]) * t; const o = Math.max(-h - 1, Math.min(h + 1, off)); return y0 + b * o - .045 * (o / h) * (o / h); };

  // coarse elevation field for the far landscape
  // x^-1.6, read from a table by the bits of the number: right to a millionth, and the way there is worked out for every point of the terrain and every 36 m of road.
  const FL = new Float32Array(1), FI = new Uint32Array(FL.buffer), POW = new Float64Array((16 << 10) + 1); for (let k = 0; k < POW.length; k++) { FI[0] = ((k << 13) + (136 << 23)) >>> 0; POW[k] = FL[0] ** -1.6; }
  const REACH = 34, tilt = (i, dx, dz) => { const o = dx * CT[i] - dz * ST[i]; return lean[i] * o * REACH / Math.sqrt(REACH * REACH + o * o); }; // the slope that the road was cut into goes on for some way to both sides and then levels out
  const far = (px, pz) => { let a = 0, w = 0; for (let k = 0; k < co.length; k++) { const i = co[k], dx = px - X[i], dz = pz - Z[i]; FL[0] = dx * dx + dz * dz + 900; const b = FI[0] - (136 << 23), e = b >> 13, t = (b & 8191) / 8192, q = POW[e] + (POW[e + 1] - POW[e]) * t; a += q * (Y[i] + tilt(i, dx, dz)); w += q; } return a / w; };

  // Beside the road, for each sample, first of the left side, then of the right one, in metres from the edge of the road:
  // foot, brow: where a bank begins and ends; cut: how much higher (+) or lower (-) the land lies there than its slope alone would have it; fade: over how many metres that goes away again; edge: how far from the middle the fine shape of the land goes, beyond it there is only the grid; rise: all in all, how high the bank is; ditch: how deep
  const SIDE = [-1, 1], two = () => new Float64Array(2 * N), foot = two(), brow = two(), cut = two(), fade = two(), edge = two(), rise = two(), ditch = two(), room = two();
  for (const sd of [0, 1]) for (let i = 0; i < N; i++) { let r = 40; for (let o = 8; o < 40; o += 2) if (locate(X[i] + CT[i] * o * SIDE[sd], Z[i] - ST[i] * o * SIDE[sd], -1, _R).d < o - .3) { r = o - 1; break; } room[sd * N + i] = r; } // to where another part of the road is nearer
  const shelf = two(); for (const n of notes) if (n.dir && n.lvl <= 3) for (let i = Math.round((n.s + n.len * .2) / 2); i <= (n.s + n.len * .95) / 2; i++) shelf[(n.dir > 0 ? N : 0) + i] = 4.9; for (const p of crowd) for (let i = p.i - 9; i <= p.i + 9; i++) if (i >= 0 && i < N) shelf[(p.side > 0 ? N : 0) + i] = 9.8; // level ground for the straw bales outside of tight corners, and for people
  for (const sd of [0, 1]) { const at = sd * N, put = (A, f, r = 3) => { const v = boxBlur(boxBlur(Array.from({ length: N }, (_, i) => f(i, i * STEP, at + i)), r), r); A.set(v, at); }, n = (q, f, y) => .5 + fbm(q * f + sd * 31, y, 2);
    put(room, (i, q, j) => Math.min(...[-4, -2, 0, 2, 4].map(e => room[at + clamp(i + e, 0, N - 1)])));
    put(cut, (i, q, j) => { const l = lean[i] * SIDE[sd], free = ss(10, 18, room[j] - half[i]) * calm[i], by = Math.min(...water.map(([s]) => Math.abs(q - s)), 99); let c = steep ? l > 0 ? ss(.03, .13, l) * (.6 + 4.6 * ss(.24, .74, n(q, .017, 12.7))) : -ss(.03, .13, -l) * (.2 + 3.2 * ss(.3, .8, n(q, .015, 5.2))) : clamp(3.8 * fbm(q * .0135 + sd * 31, 12.7, 2), -1.3, 2); return c * free * ss(8, 26, by); }, 4);
    put(foot, (i, q, j) => shelf[j] ? Math.min(shelf[j], room[j] - half[i] - 4) : cut[j] + lean[i] * SIDE[sd] * 5 > 0 ? 1.5 + .7 * n(q, .03, 33.1) : (steep ? .9 : 1.2) + .8 * n(q, .03, 33.1));
    for (let i = 0; i < N; i++) { const j = at + i; let H = 0, w = 2; for (let e = 0; e < 3; e++) { H = cut[j] + lean[i] * SIDE[sd] * (half[i] + foot[j] + w); w = Math.max(1.2, Math.abs(H) / (H < 0 ? .78 : steep && H > 1.5 ? 2.3 : 1.15)) + 1.3 * Math.exp(-1.5 * Math.abs(H)); } rise[j] = H; brow[j] = foot[j] + w; }
    put(brow, (i, q, j) => brow[j], 2); put(ditch, (i, q, j) => (rise[j] > -.4 ? .14 + .26 * ss(.25, .75, n(q, .022, 57.9)) : .05) * calm[i], 4);
    put(edge, (i, q, j) => Math.min(room[j] - .5, half[i] + Math.max(7.5, brow[j] + 3.4)), 1);
    for (let i = 0; i < N; i++) { const j = at + i; fade[j] = clamp(room[j] - half[i] - brow[j] - 1, 2.5, 30); } }
  const beyond = (A, L) => { const j = (L.off > 0 ? N : 0) + L.a; return A[j] + (A[j + 1] - A[j]) * L.t; };
  // Is a place, d metres from the edge of the road, on the face of a bank, or closer to it than m? L: from locate
  const onBank = (L, m = 0) => { const h = Math.abs(beyond(rise, L)); if (h < .9) return false; const o = L.e - W; return o > beyond(foot, L) - m && o < beyond(brow, L) + m; };

  // Where nothing grows: on the face of a rock wall, and in a stream
  const bare = (px, pz, hint = -1) => { const F = streamAt(px, pz); if (F.d < F.w + .2) return true; if (!steep) return false; const L = locate(px, pz, hint, _R); return beyond(rise, L) > 2.1 && onBank(L, .1); };

  function shape(px, pz, L) {      // full analytic height, but for the streams
    const ao = Math.abs(L.off), dd = L.d > ao + .5 ? L.d : ao, w = mix(half, L.a, L.t), o = dd - w; if (o < .5) return roadY(L.a, L.t, L.off);
    let sy = 0, sw = 0; if (L.d < 42) around(px, pz, 40, i => { const dx = px - X[i], dz = pz - Z[i], q = dx * dx + dz * dz + .5, w = 1 / (q * q); sy += w * (Y[i] + tilt(i, dx, dz)); sw += w; });
    const fh = far(px, pz), near = sw ? sy / sw : fh, f = beyond(foot, L), b = beyond(brow, L), c = beyond(cut, L), bumps = fbm(px * .16, pz * .16, 3) * 1.1 * ss(1, 7, o), side = ss(2, 9, o) * (.5 + 1.6 * fbm(px * .02 + 40, pz * .02, 2));
    const base = fh + fbm(px * .0075, pz * .0075, 4) * def.hills * 2.4 * ss(18, 120, dd), land = near + (base - near) * ss(5, 40, o) + bumps + side + c * (1 - ss(b, b + beyond(fade, L), o)); // what the road was cut into
    if (o > b + 2) return land; const h = beyond(rise, L), rock = ss(1.4, 2.6, h) * (steep ? 1 : 0), e = o + rock * (fbm(px * .33 + 7, pz * .33, 2) * 1.5 + fbm(px * 1.1, pz * 1.1 + 3, 2) * .5) * ss(f - .2, f + .6, o), at = roadY(L.a, L.t, Math.sign(L.off) * (w + .5)), on = ss(f, b, e); // the face of a rock wall stands out here and falls back there
    return at + (land - at) * on - beyond(ditch, L) * Math.exp(-(((o - f * .62) / .52) ** 2)) * ss(.5, 1.1, o) - .10 * ss(.5, 1.4, o) * (1 - on);
  }

  // ---------- streams ----------
  // Each is a line of points 2.5 m apart, from its spring side to where it is lost in the wood, with the height of its water and half its width. It finds its way down at the foot of its own small valley.
  const flow = water.map(([s, kind], j) => {
    const i = Math.round(s / STEP), r = rng(def.seed * 53 + j), n = 27, up = shape(X[i] + CT[i] * 22, Z[i] - ST[i] * 22, locate(X[i] + CT[i] * 22, Z[i] - ST[i] * 22, i)) > shape(X[i] - CT[i] * 22, Z[i] + ST[i] * 22, locate(X[i] - CT[i] * 22, Z[i] + ST[i] * 22, i)) ? 1 : -1, ford = kind === 'ford', P = [], ph = r() * 9; // up: the side it comes from
    const way = to => { const l = []; let x = X[i], z = Z[i], y = ford ? Y[i] + .15 : Y[i] - (steep ? 2.7 : 1.9); for (let e = 1; e < n; e++) { const a = .62 * Math.sin(e * .33 + ph) * ss(1.5, 8, e), c = CT[i] * Math.cos(a) - ST[i] * Math.sin(a), d = -ST[i] * Math.cos(a) - CT[i] * Math.sin(a); x += c * to * 2.5; z += d * to * 2.5; const L = locate(x, z, -1, _R), g = shape(x, z, L) - .8; y = to === up ? clamp(g, y + .03, y + (e < 5 ? .16 : .9)) : Math.min(y - .03, Math.max(g, y - (e < 5 ? .12 : .8))); /* gently past the road, farther off in steps */ if (L.e < W + (ford ? .5 : 1.5)) y = Y[i] + (ford ? .15 : steep ? -2.7 : -1.9); /* level under and across the road */ l.push([x, z, y, (ford ? 1.5 : 1.1) * (.85 + .4 * r()), Math.min(1, (n - 1 - e) / 7)]); } return l; };
    P.push(...way(up).reverse(), [X[i], Z[i], ford ? Y[i] + .15 : Y[i] - (steep ? 2.7 : 1.9), ford ? 2.4 : 1.2, 1], ...way(-up)); return { s, i, kind, ford, up, P, R2: 78 ** 2, x: X[i], z: Z[i], deep: ford ? .34 : .30 };
  });
  // Nearest place on a stream: how far from its middle, where along it (points and parts of them), the height of its water, half its width, and how much of a valley it has there
  const _F = { f: null, d: 1e9, u: 0, y: 0, w: 0, g: 0 };
  function streamAt(px, pz) { _F.d = 1e9; _F.f = null; for (const f of flow) { if ((px - f.x) ** 2 + (pz - f.z) ** 2 > f.R2) continue; const P = f.P; for (let j = 0; j < P.length - 1; j++) { const p = P[j], q = P[j + 1], dx = q[0] - p[0], dz = q[1] - p[1], t = clamp(((px - p[0]) * dx + (pz - p[1]) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(px - p[0] - dx * t, pz - p[1] - dz * t); if (d < _F.d) { _F.d = d; _F.f = f; _F.u = j + t; _F.y = p[2] + (q[2] - p[2]) * t; _F.w = p[3] + (q[3] - p[3]) * t; _F.g = p[4] + (q[4] - p[4]) * t; } } } return _F; }
  const VALLEY = 8.5; // metres from the middle of a stream that its fine shape goes to
  function surface(px, pz, L = locate(px, pz)) { const y = shape(px, pz, L), F = flow.length ? streamAt(px, pz) : _F; if (F.d > VALLEY + 1 || !F.f) return y; const { f, d } = F, w = F.w * (1 + .62 * fbm(px * .43 + 3, pz * .43, 2)) /* no ditch: here wider, there narrower */, o = L.e - W, e = d - w, road = f.ford || Math.abs(L.s - f.s) > 4.5;
    if (road && o < .5) return y; // through a ford the cars drive on the bed itself, and on both sides of a bridge the road goes on up to its boards
    const n = fbm(px * .5 + 60, pz * .5, 2), b = Math.max(0, e), rim = F.y + n * .10 * Math.exp(-2 * b), to = e < 0 ? rim - f.deep * (1 - (d / w) ** 2) : Math.max(Math.min(y, rim + b * (f.ford ? .42 : steep ? .98 : .72) * (1 + n * .5)), rim + Math.min(.16, b * .5) - Math.max(0, b - (f.ford ? 1.4 + 3.8 * ss(3.8, 1.6, o) : 1.4)) * .5); // from the bed up to the land; where that falls away, and beside the hollow in the road, a low bank keeps the water in
    return y + (to - y) * F.g * (road ? ss(.5, 1.4, o - (f.ford ? Math.max(0, fbm(px * .42 + 9, pz * .42, 2) + .12) * 2.2 : 0) /* small bays, so that the water does not end in a line along the road */) : 1); }

  // terrain grid
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < N; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
  const M = 190, D = 5; x0 -= M; z0 -= M; const nx = Math.ceil((x1 + M - x0) / D) + 1, nz = Math.ceil((z1 + M - z0) / D) + 1;
  const HH = new Float32Array(nx * nz), DD = new Float32Array(nx * nz), OUT = new Float32Array(nx * nz), _L = { i: 0, a: 0, t: 0, s: 0, off: 0, d: 0, e: 0, th: 0 }; // DD: metres to the road, as L.e. OUT: metres beyond the fine shape along road and streams, less than 0 inside it
  const outside = (px, pz, L) => { const a = L.d - beyond(edge, L); if (a < -30 || !flow.length) return a; const F = streamAt(px, pz); return F.f ? Math.min(a, F.d - VALLEY * Math.sqrt(F.g)) : a; };
  for (let j = 0; j < nz; j++) {
    const pz = z0 + j * D;
    for (let i = 0; i < nx; i++) {
      const px = x0 + i * D, L = locate(px, pz, -1, _L); HH[j * nx + i] = surface(px, pz, L); DD[j * nx + i] = L.e; OUT[j * nx + i] = outside(px, pz, L);
    }
  }
  const gridY = (px, pz) => { const u = Math.max(0, Math.min(nx - 1.001, (px - x0) / D)), v = Math.max(0, Math.min(nz - 1.001, (pz - z0) / D)), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * nx + i;
    // same diagonal as the mesh triangles
    return a + b <= 1 ? HH[q] + (HH[q + 1] - HH[q]) * a + (HH[q + nx] - HH[q]) * b : HH[q + nx + 1] + (HH[q + nx] - HH[q + nx + 1]) * (1 - a) + (HH[q + 1] - HH[q + nx + 1]) * (1 - b); };
  // land: the ground without the bridges; ground: what a wheel or a foot stands on
  const land = (px, pz, hint = -1) => { const L = locate(px, pz, hint, _L), o = outside(px, pz, L); if (o >= 0) return gridY(px, pz); const y = surface(px, pz, L); if (o < -1.6) return y; const f = ss(-1.6, 0, o); return y * (1 - f) + gridY(px, pz) * f; };
  const fords = flow.filter(f => f.ford).map(f => ({ s: f.s, i: f.i, y: Y[f.i] + .15 })), spans = flow.filter(f => !f.ford).map(f => ({ s: f.s, i: f.i, long: 4.6, wide: 2.95 })), deck = L => { for (const b of spans) if (Math.abs(L.s - b.s) < b.long && Math.abs(L.off) < b.wide) return Y[L.a] + (Y[L.a + 1] - Y[L.a]) * L.t; return null; };
  const ground = (px, pz, hint = -1) => { const y = land(px, pz, hint); if (spans.length) { const b = deck(_L); if (b !== null) return b; } return y; };
  // half width of the gravel to look at: the road does not stop at a line, it runs out into the forest floor over the last metres at both ends
  const wide = s => halfAt(s) * Math.sqrt(Math.max(0, Math.min(1, Math.min(s - 3, len - 5 - s) / 20)));
  // How far from the middle the gravel goes, on the left (0) and on the right side (1): grass grows into it here, and is worn away there, most of all where the wheels cut a corner
  const verge = (s, sd) => { const a = clamp(Math.floor(s / STEP), 0, N - 2), t = clamp(s / STEP - a, 0, 1), w = wide(s), j = sd * N + a; return w && w * (1 + .10 * fbm(s * .10, sd * 13 + 5.5, 2) + .09 * fbm(s * .41, sd * 13 + 9.5, 2)) + .75 * (worn[j] + (worn[j + 1] - worn[j]) * t); };
  // The road at s metres, also a little beyond its ends: x, z and height of its middle, direction, slope across and along, half its width
  const frame = (s, o = {}) => { const u = s / STEP, e = clamp(u, 0, N - 1), a = Math.min(N - 2, Math.floor(e)), t = e - a, b = (u - e) * STEP; o.a = a; o.t = t; o.th = mix(T, a, t); o.x = mix(X, a, t) - Math.sin(o.th) * b; o.z = mix(Z, a, t) - Math.cos(o.th) * b; o.y = mix(Y, a, t); o.bank = bank(a) + (bank(a + 1) - bank(a)) * t; o.half = mix(half, a, t); const i = Math.min(N - 2, Math.max(1, Math.round(e))); o.slope = (Y[i + 1] - Y[i - 1]) / (2 * STEP); return o; };
  // Metres to the right of the middle for a place told as if the edge were at W everywhere, and the x and z of it
  const across = (i, o) => { const a = Math.abs(o); return a < W ? o * half[i] / W : Math.sign(o) * (a - W + half[i]); }, beside = (i, o) => { const m = across(i, o); return [X[i] + CT[i] * m, Z[i] - ST[i] * m]; };

  // ---------- the line of the cars ----------
  // Where the middle of the car goes: its wheels stay on the gravel outside, and come close to the grass inside.
  const lim = Array.from(half, (h, i) => [-(h - (k[i] > .004 ? 1.0 : 1.22)), h - (k[i] < -.004 ? 1.0 : 1.22)]), line = boxBlur(racingLine(k, lim.map(l => l[0]), lim.map(l => l[1]), notes.filter(n => n.dir && n.lvl <= 4).map(n => [Math.round((n.s + n.len * .56) / STEP), n.dir])), 2);
  for (let i = 0; i < N; i++) line[i] *= Math.min(ss(start - 4, start + 30, i * STEP), ss(finish + 60, finish, i * STEP));
  // The places of this line, and how it bends. part: 1 for the line itself, less for one that keeps closer to the middle of the road
  const path = part => { const x = Float64Array.from(X, (x, i) => x + CT[i] * line[i] * part), z = Float64Array.from(Z, (z, i) => z - ST[i] * line[i] * part), k = new Float64Array(N); for (let i = 1; i < N - 1; i++) { const ax = x[i] - x[i - 1], az = z[i] - z[i - 1], bx = x[i + 1] - x[i], bz = z[i + 1] - z[i]; k[i] = (az * bx - ax * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(ax + bx, az + bz) / 2); } return { X: x, Z: z, K: k }; }, { X: LX, Z: LZ, K: LK } = path(1);
  const worn = two(); for (const sd of [0, 1]) for (let i = 0; i < N; i++) worn[sd * N + i] = ss(1.6, 1.05, half[i] - line[i] * SIDE[sd]) * ss(.012, .03, Math.abs(LK[i])); // how much the wheels run over the grass at the edge there: inside of corners, 0 to 1
  return { id, def, N, W, half, halfAt, wide, across, beside, frame, verge, wet, wetAt, carry, X, Y, Z, T, K: k, LX, LZ, LK, path, line, lineAt: along(line), len, start, finish, notes, crest, crowd, water, flow, spans, fords, streamAt, VALLEY, bare, worn, locate, ground, land, surface, gridY, bank, fbm, side: { foot, brow, cut, rise, edge, ditch, room, lean }, beyond, onBank, outside, grid: { x0, z0, nx, nz, D, H: HH, dist: DD, out: OUT } };
}
