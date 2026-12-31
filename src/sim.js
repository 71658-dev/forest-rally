// Rally car dynamics: a sprung body that heaves, pitches and rolls on four wheels. Every wheel has its own
// spring, damper, speed and load, and loose-surface tyres that share one grip between driving, braking and cornering. Units are SI.
import { Relief } from './relief.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const MUD = .13;                                      // how much of the grip a muddy stretch takes away
export const GEAR = [0, 13, 20, 28, 37, 49];                  // top speed of each gear, m/s
const M = 1250, IZ = 1900, IP = 1750, IR = 560, G = 9.81, HC = .48, RW = .325; // mass; inertia in yaw, pitch and roll; height of the centre of mass; wheel radius
const WF = [1.29, 1.29, -1.26, -1.26], WR = [-.80, .80, -.80, .80], L = WF[0] - WF[2]; // wheels: front left, front right, rear left, rear right; metres ahead of and to the right of the centre
// Suspension, after gravel rally cars: 270 mm of travel (the limit of the Rally1 rules) and springs of 20 N/mm all round with stiff anti-roll bars, 17.6 mm in front and 21.6 mm behind
// (published gravel setup of a 1230 kg R5 car; sources in the README). A wheel with its hub and brake weighs about 40 kg and stands on a tyre of about 220 N/mm. The dampers are strong: when wheels move fast, .44 of what would stop
// all swinging on the way in and .83 on the way out, about 1 to 2, as is best on rough ground; slow movements of the body, as in braking and landing, are held back more; the last 70 mm of the way in are caught by oil and rubber.
const MW = 40, MS = M - 4 * MW, KS = 20e3, KT = 220e3, CT = 700, BAR = [8e3, 8e3, 14e3, 14e3]; // wheel; body; spring; tyre and its damping; what a bar adds for each metre between left and right
const DROOP = .12, SOFT = .08, STOP = .15;                     // how far a wheel hangs below its place at rest; where the bump stop begins, and where the way in ends
const REST = WF.map(f => M * G * (f > 0 ? -WF[2] : WF[0]) / L / 2), RS = REST.map(n => n * MS / M), SINK = REST.map(n => n / KT); // load of tyre and spring at rest, and how far the tyre gives
const BUMP = 3400, BACK = 6500, KNEE = .25;                    // dampers, N for each m/s, up to KNEE m/s; beyond it six tenths of that
const damper = v => { const c = v > 0 ? BUMP : BACK, a = Math.abs(v); return Math.sign(v) * c * (a < KNEE ? a : KNEE + (a - KNEE) * .6); };
const PW = 372e3, FMAX = 12400, BRK = 16500, SUB = 4;          // engine, most force the clutch passes on, brakes, steps per tick
const torque = e => e < .6 ? 1 - (.6 - e) * (.6 - e) * 3 : 1 - (e - .6) * (e - .6) * 1.1; // engine pull over engine speed
const shape = s => Math.sin(1.42 * Math.atan(7.6 * s)) / s;    // grip over slip, a soft peak as on gravel

export function newCar(st) { const c = { x: 0, y: 0, z: 0, yaw: 0, w: 0, u: 0, r: 0, vy: 0, steer: 0, inp: 0, gas: 0, brk: 0, boost: 0, gear: 1, rpm: .2, shift: 0, air: 0, hint: 0, Y: 0, P: 0, Q: 0, p: 0, q: 0, gp: 0, gr: 0, sus: 0, pitch: 0, roll: 0, ax: 0, ay: 0, slipR: 0, slipF: 0, scrub: 0, off: 0, dist: 0, s: 0, surf: 1, wet: 0, ford: 0, hit: 0, land: 0, grip: 1,
  b0: 0, b1: 0, b2: 0, b3: 0, s0: 0, s1: 0, s2: 0, s3: 0, h: new Float64Array(4), dh: new Float64Array(4), ext: new Float64Array(4), hz: new Float64Array(4), hv: new Float64Array(4), load: new Float64Array(4), om: new Float64Array(4), sx: new Float64Array(4) }; place(c, st, st.start - 6); return c; }
export function place(c, st, s) {
  const i = clamp(Math.round(s / 2), 0, st.N - 2); c.x = st.X[i]; c.z = st.Z[i]; c.yaw = st.T[i]; c.hint = i; c.w = c.u = c.r = c.vy = c.p = c.q = c.steer = c.inp = c.gas = c.brk = c.boost = c.ax = c.ay = c.air = c.shift = c.slipR = c.slipF = c.scrub = 0; c.gear = 1; c.s = i * 2; c.off = 0; c.dist = 0; c.surf = 1;
  c.dh.fill(0); c.om.fill(0); c.sx.fill(0); c.ext.fill(0); c.hv.fill(0); c.load.set(REST); heights(c, st, c.h, 1, 0); const h = c.h; c.hz.set(h); c.P = (h[0] + h[1] - h[2] - h[3]) / 2 / L; c.Q = (h[1] + h[3] - h[0] - h[2]) / 2 / (2 * WR[1]); c.Y = (h[0] + h[1] + h[2] + h[3]) / 4 - c.P * (WF[0] + WF[2]) / 2; shown(c);
}
// ground under the four wheels, with all that cars have made of the road: ruts, heaps of gravel, ripples and holes, as the picture shows them (relief.js). ct, sT: how the car stands to the road. LS: for each wheel, how loose the stones under it lie; WD: how deep it stands in the water of a ford
const LS = new Float64Array(4), WD = new Float64Array(4);
function heights(c, st, out, ct, sT) {
  const r = st.relief ||= new Relief(st), sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), wide = st.halfAt(c.s); for (let i = 0; i < 4; i++) { const f = WF[i], a = WR[i], x = c.x - sn * f + cs * a, z = c.z - cs * f - sn * a, off = c.off + a * ct - f * sT, s = c.s + f * ct + a * sT, on = 1 - clamp((Math.abs(off) - wide + .1) / 1.6, 0, 1);
    out[i] = st.ground(x, z, c.hint) + r.at(s, off) + (on < 1 ? st.fbm(x * .5, z * .5, 2) * (1 - on) * .036 : 0); LS[i] = r.loose(s, off); WD[i] = 0; for (const w of st.fords) if (Math.abs(s - w.s) < 8 && Math.abs(off) < wide + 1) WD[i] = Math.max(0, w.y - out[i]); }
}
// what the picture needs: the plane through the bottoms of the wheels, and how the body stands on it
function shown(c) {
  const b = i => Math.max(c.hz[i], c.h[i] - .02) /* the tyre gives where it stands, it does not go into the ground */, a = c.b0 = b(0), d = c.b1 = b(1), e = c.b2 = b(2), f = c.b3 = b(3), gp = (a + d - e - f) / 2 / L, gr = (d + f - a - e) / 2 / (2 * WR[1]);
  c.gp = Math.atan(gp); c.gr = Math.atan(gr); c.y = (a + d + e + f) / 4 - gp * (WF[0] + WF[2]) / 2; c.sus = c.Y - c.y; c.pitch = c.gp - Math.atan(c.P); c.roll = Math.atan(c.Q) - c.gr;
}

// ctl: {steer -1..1 (+ left), gas 0..1, brake 0..1, hand bool}; assist 0..1
export function step(c, st, ctl, dt, assist = 1, trees = null) {
  const v = Math.hypot(c.w, c.u), fwd = c.w >= -.3, beta = v > 4 && c.w > 1 ? Math.atan2(c.u, c.w) : 0;
  const Lc = st.locate(c.x, c.z, c.hint, _L); c.hint = Lc.i; c.off = Lc.off; c.dist = Lc.d; c.s = Lc.s; const turn = c.yaw - Lc.th, ct = Math.cos(turn), sT = Math.sin(turn);
  // steering: quick hands, less lock at speed; the front wheels turn themselves towards where the car is going, as on a real one
  const rate = ctl.steer * c.inp < 0 ? 7 : Math.abs(ctl.steer) > Math.abs(c.inp) ? 3.4 / (1 + v * .022) : 6.5; c.inp += clamp(ctl.steer - c.inp, -rate * dt, rate * dt);
  const lock = .50 / (1 + Math.max(0, v - 6) * .055); let along = 0;
  if (assist && Math.abs(c.inp) < .25 && c.w > 4) { const e = st.T[Math.min(st.N - 2, c.hint + 2 + (v * .16 | 0))] - (c.yaw - beta); along = clamp(Math.atan2(Math.sin(e), Math.cos(e)) * 1.1, -.35, .35) * assist * (1 - Math.abs(c.inp) * 4) * c.surf; } // hands off, the aided car follows the road
  const want = clamp(c.inp * lock + along * Math.min(1, L / Math.max(v, 4) + .12) - beta * .88 - c.r * .030, -.62, .62); c.steer += clamp(want - c.steer, -5.5 * dt, 5.5 * dt);
  // feet: a key is all or nothing, a foot takes a moment
  c.gas += clamp(ctl.gas - c.gas, -14 * dt, 9 * dt); c.brk += clamp(ctl.brake - c.brk, -14 * dt, 8 * dt); const slow = fwd && c.w > .8 ? c.brk : c.w < -.8 ? c.gas : 0, back = c.w <= .8 && ctl.brake > 0, hold = v < .6 && !ctl.gas && !ctl.brake;
  // gearbox and engine: speed of the wheels sets the engine speed, so spinning wheels are heard
  const vf = Math.abs(c.w), spin = Math.abs(c.om[0] + c.om[1] + c.om[2] + c.om[3]) / 4 * RW; if (c.shift > 0) c.shift -= dt;
  else if (c.gear < 5 && Math.max(vf, spin * .85) > GEAR[c.gear] * .97 && ctl.gas > .1) { c.gear++; c.shift = .11; } else if (c.gear > 1 && vf < GEAR[c.gear - 1] * .70) { c.gear--; c.shift = .07; }
  const top = GEAR[c.gear], e = Math.max(vf, spin) / top; c.rpm += (Math.max(clamp(e, .16, 1.04), ctl.gas * (c.gear > 1 ? .30 : .48) + .14) - c.rpm) * Math.min(1, dt * 14); c.boost += (c.gas - c.boost) * Math.min(1, dt * (c.gas > c.boost ? 5 : 3)); // the turbo needs a moment
  let drive = 0; if (back) drive = -c.brk * 5200 * clamp((9 + c.w) / 3, 0, 1); else if (c.w > -.8) drive = c.gas * (.74 + .26 * c.boost) * (c.shift > 0 ? .2 : 1) * (e > 1.03 ? .1 : 1) * Math.min(FMAX, PW * torque(clamp(e, .42, 1.05)) / top) - (1 - c.gas) * Math.min(1, vf / 4) * 26e3 / top * Math.min(1, e);
  // road under each wheel
  const h0 = c.h, h1 = H1, wide = st.halfAt(Lc.s); const midRoad = 1 - clamp((Math.abs(Lc.off) - wide + .1) / 1.6, 0, 1); c.surf = midRoad; const slick = 1 - MUD * (c.wet = st.wetAt(Lc.s) * midRoad); heights(c, st, h1, ct, sT); for (let i = 0; i < 4; i++) { c.dh[i] = clamp((h1[i] - h0[i]) / dt, -9, 9); h0[i] = h1[i]; const o = Math.abs(Lc.off + WR[i] * ct - WF[i] * sT); RD[i] = 1 - clamp((o - wide + .1) / 1.6, 0, 1); MU[i] = (.69 + (.48 - .07 * LS[i]) * RD[i]) * c.grip * slick * (1 - .8 * Math.min(.2, WD[i])); } c.ford = Math.max(WD[0], WD[1], WD[2], WD[3]); // on loose stones a wheel holds less than in the ruts, and in water too; grip: 1 when dry; mud is slippery
  const sF = clamp((h0[0] + h0[1] - h0[2] - h0[3]) / 2 / L, -1.2, 1.2), sR = clamp((h0[1] + h0[3] - h0[0] - h0[2]) / 2 / (2 * WR[1]), -1.2, 1.2);
  const hd = dt / SUB, cs = Math.cos(c.steer), sn = Math.sin(c.steer), om = c.om, IW = 1.3 + (c.shift > 0 ? 0 : 720 / (top * top)), flew = c.air; let touch = 0, blow = 0, W0 = 0, U0 = 0, slide = 0;
  for (let n = 0; n < SUB; n++) {
    let FX = 0, FY = 0, FZ = 0, MP = 0, MR = 0, MY = 0, onG = 0;
    const lsd = 160, mf = (om[0] + om[1]) / 2, mr = (om[2] + om[3]) / 2, mid = ctl.hand ? 0 : clamp((mf - mr) * 150, -2200, 2200); // limited-slip differentials; the handbrake opens the middle one
    for (let i = 0; i < 4; i++) {
      const f = WF[i], a = WR[i], front = i < 2, yb = c.Y + c.P * f + c.Q * a, vb = c.vy + c.p * f + c.q * a, hg = h0[i] - c.dh[i] * hd * (SUB - 1 - n);
      // the tyre stands on the ground, the spring stands on the wheel, the body on the spring. x: how far the wheel has come up from its place at rest
      const x = c.hz[i] - yb, vs = c.hv[i] - vb, deep = x - SOFT, N = clamp(KT * (hg + SINK[i] - c.hz[i]) + CT * (c.dh[i] - c.hv[i]), 0, 30000) * (hg + SINK[i] > c.hz[i] ? 1 : 0);
      let S = RS[i] + KS * x + BAR[i] * (x - (c.hz[i ^ 1] - (yb - 2 * c.Q * a))) + damper(vs); if (deep > 0) S += 1e6 * deep * deep + (vs > 0 ? 32e4 * Math.min(deep, .07) * vs : 0) + (x > STOP ? 3e5 * (x - STOP) : 0); else if (x < -DROOP) S -= 2.5e5 * (-DROOP - x) - 2500 * vs;
      if (N > 0) { if (!onG && flew > .12) blow = Math.max(blow, c.dh[i] - vb); onG++; } c.load[i] = N; c.ext[i] = -x; c.hv[i] += ((N - S) / MW - G) * hd; c.hz[i] += c.hv[i] * hd;
      const lx = c.w + c.r * a, ly = c.u - c.r * f, va = front ? lx * cs - ly * sn : lx, vl = front ? ly * cs + lx * sn : ly, den = Math.max(Math.abs(va), 3), sy = -vl / den, sx0 = (om[i] * RW - va) / den, mu = MU[i] * (1 - .10 * clamp(N / REST[i] - 1, -1, 2)); // a heavily loaded tyre grips a little less for its load
      const k = mu * N * shape(Math.max(1e-3, Math.hypot(sx0, sy))) / den; // newtons per m/s of slip
      // wheel speed, solved together with the grip so that it stays calm
      const o2 = om[i ^ 1], T = (ctl.hand && !front ? 0 : drive * (front ? .21 : .29) * RW) + (o2 - om[i]) * lsd * .5 + (front ? -mid : mid) * .5, q = 1 + hd / IW * k * RW * RW; let w = (om[i] + hd / IW * (T + k * va * RW)) / q;
      const tb = (slow * BRK * (front ? .29 : .21) + (hold ? 900 : 0) + (ctl.hand && !front ? 5200 : 0)) * RW * hd / IW / q; w = w > 0 ? Math.max(0, w - tb) : Math.min(0, w + tb);
      if (!(ctl.hand && !front) && vf > 2.5 && N > 0) { const lo = assist ? .15 : .34, hi = assist ? .24 : .70, wr = va / RW, m = Math.abs(wr); if (slow) w = va > 0 ? Math.max(w, wr - m * lo) : Math.min(w, wr + m * lo); else if (drive > 0) w = Math.min(w, wr + Math.max(m, 6 / RW) * hi); } // the driver's feet: brakes just short of locking, limits wheelspin; more of both without the aid
      om[i] = w; const sx = (w * RW - va) / den; c.sx[i] = sx; const fa = k * den * sx, fl = k * den * sy, res = Math.min(1, N / REST[i]) * (1 - RD[i]) * (c.w * 19 + Math.sign(c.w) * Math.min(1, vf) * 275) + 13 * WD[i] * c.w * vf; // soft ground holds each wheel back, and so does the water it has to push aside
      const fx = (front ? fa * cs + fl * sn : fa) - res, fy = front ? fl * cs - fa * sn : fl;
      FX += fx - N * sF; FY += fy - N * sR; FZ += S + fx * sF + fy * sR; MP += S * f + fx * HC; MR += S * a + fy * HC; MY += fx * a - fy * f; if (!front) slide += Math.hypot(w * RW - va, vl) * Math.min(1, N / 1500) / 2 / SUB;
    }
    const drag = c.w * .62 * vf + Math.sign(c.w) * Math.min(1, vf) * 190 * onG / 4; FX -= drag;
    // help for the driver: a limited push of the nose towards where the wheel points, never more grip
    if (c.w > 4 && onG) { const wide = ctl.hand ? 0 : Math.max(0, Math.abs(beta) - (assist ? .28 : .5)), goal = c.inp * Math.min(v * .16, MU[0] * G * 1.02 / v) + along * (1 - Math.abs(c.inp)) - Math.sign(beta) * wide * (1.5 + 2.5 * assist), K = (.35 + 3.0 * assist) * (ctl.hand ? .12 : 1), lim = .45 + 2.0 * assist + wide * 6; MY += IZ * clamp((goal - c.r) * K, -lim, lim) * onG / 4; }
    const ax = FX / M, ay = FY / M; W0 += ax / SUB; U0 += ay / SUB;
    c.w += (ax - c.u * c.r) * hd; c.u += (ay + c.w * c.r) * hd; c.r += (MY / IZ - c.r * .25 * onG / 4) * hd;
    c.vy += (FZ / MS - G) * hd; c.p += (MP / IP - c.p * .35) * hd; c.q += (MR / IR - c.q * .5) * hd;
    const tip = c.Q - sR; if (Math.abs(tip) > .45) c.q -= Math.sign(tip) * (Math.abs(tip) - .45) * 90 * hd + c.q * 4 * hd; // no rolling over
    c.Y += c.vy * hd; c.P = clamp(c.P + c.p * hd, -1.1, 1.1); c.Q = clamp(c.Q + c.q * hd, -1.1, 1.1); if (onG) touch = 1;
    c.yaw += c.r * hd; const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw); c.x += (-sy * c.w + cy * c.u) * hd; c.z += (-cy * c.w - sy * c.u) * hd;
  }
  { // the belly never goes through the ground
    const low = (h0[0] + h0[1] + h0[2] + h0[3]) / 4 - .17; if (c.Y < low) { c.Y = low; c.vy = Math.max(c.vy, (c.dh[0] + c.dh[1] + c.dh[2] + c.dh[3]) / 4); } }
  if (hold) { c.w *= 1 - 6 * dt; c.u *= 1 - 6 * dt; c.r *= 1 - 6 * dt; }
  c.ax = W0; c.ay = U0; c.scrub = slide; const base = Math.max(Math.abs(c.w), 2.5); c.slipF = Math.atan2(c.u - WF[0] * c.r, base) + c.steer; c.slipR = Math.atan2(c.u - WF[2] * c.r, base);
  c.air = touch ? 0 : c.air + dt; c.land = touch ? Math.max(0, blow) : 0; c.s0 += om[0] * dt; c.s1 += om[1] * dt; c.s2 += om[2] * dt; c.s3 += om[3] * dt;
  c.hit = 0; if (trees) crash(c, trees);
  shown(c);
}
const H1 = new Float64Array(4), RD = new Float64Array(4), MU = new Float64Array(4), _L = { i: 0, a: 0, t: 0, s: 0, off: 0, d: 0, th: 0 }, BUMPERS = [1.35, .05, -1.25];
let _c = null, _sy = 0, _cy = 0, _f = 0, _px = 0, _pz = 0;
function hitTree(tx, tz, tr) {
  const c = _c, ex = _px - tx, ez = _pz - tz, R = tr + .88, d2 = ex * ex + ez * ez; if (d2 >= R * R || d2 < 1e-8) return;
  const d = Math.sqrt(d2), nx = ex / d, nz = ez / d; c.x += nx * (R - d); c.z += nz * (R - d);
  const nf = -_sy * nx - _cy * nz, nr = _cy * nx - _sy * nz, lf = _f - .88 * nf, lr = -.88 * nr;
  const vn = (c.w + c.r * lr) * nf + (c.u - c.r * lf) * nr; if (vn >= 0) return;
  const armN = nf * lr - nr * lf, J = -vn * (vn < -2 ? 1.22 : 1) / (1 / M + armN * armN / IZ);
  c.w += nf * J / M; c.u += nr * J / M; c.r += armN * J / IZ;
  const tf = -nr, tr_ = nf, armT = tf * lr - tr_ * lf, vt = (c.w + c.r * lr) * tf + (c.u - c.r * lf) * tr_, Jt = clamp(-vt / (1 / M + armT * armT / IZ), -.38 * J, .38 * J);
  c.w += tf * Jt / M; c.u += tr_ * Jt / M; c.r += armT * Jt / IZ;
  c.r = clamp(c.r, -4.5, 4.5); c.p -= nf * J * .22 / IP; c.q -= nr * J * .16 / IR; c.hit = Math.max(c.hit, -vn);
}

// Trees, rocks and posts: a push at the spot that was struck, so that a glancing blow turns the car and a square one stops it.
function crash(c, trees) {
  _c = c; _sy = Math.sin(c.yaw); _cy = Math.cos(c.yaw);
  for (let i = 0; i < 3; i++) { _f = BUMPERS[i]; _px = c.x - _sy * _f; _pz = c.z - _cy * _f; trees(_px, _pz, hitTree); }
}

// speed each metre can be taken at on the line of the cars, for the pace car and the medal times. After a crest the wheels hang in the air, and land: no brake helps there, so it has to be slow enough before
export function speedPlan(st, lat = 8.2, brk = 6.4, top = 47, K = st.LK) { const n = st.N, v = new Float32Array(n), fly = i => st.notes.some(q => q.jump && i * 2 > q.s + 12 && i * 2 < q.s + 46); for (let i = 0; i < n; i++) v[i] = Math.min(top, Math.sqrt(lat * (1 - MUD * st.wet[i]) / Math.max(1e-4, Math.abs(K[i])))); for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * brk * (1 - MUD * st.wet[i]) * (fly(i) ? .7 : 2))); return v; }
export function robot(c, st, plan) {
  const v = Math.max(0, c.w), la = 5 + v * .42, i = Math.min(st.N - 1, c.hint + Math.round(la / 2)), dx = st.X[i] - c.x, dz = st.Z[i] - c.z, want = Math.atan2(-dx, -dz), vel = Math.atan2(-(-Math.sin(c.yaw) * c.w + Math.cos(c.yaw) * c.u), -(-Math.cos(c.yaw) * c.w - Math.sin(c.yaw) * c.u));
  let e = want - (v > 5 ? vel * .6 + c.yaw * .4 : c.yaw); if (v > 5) { const q = Math.atan2(Math.sin(vel - c.yaw), Math.cos(vel - c.yaw)); e = want - (c.yaw + q * .6); } e = Math.atan2(Math.sin(e), Math.cos(e));
  const t = plan[Math.min(st.N - 1, c.hint + 3)]; return { steer: clamp(e * 3.4, -1, 1), gas: v < t ? clamp((t - v) * .5, .15, 1) : 0, brake: v > t + 1 ? clamp((v - t) * .22, 0, 1) : 0, hand: false };
}
