// Rally car dynamics: a two-axle model with loose-surface tyres. Units are SI.
import { W } from './stage.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const GEAR = [0, 13, 20, 28, 37, 49];                  // top speed of each gear, m/s
const M = 1250, IZ = 1900, A = 1.29, B = 1.26, L = A + B, HC = .48, G = 9.81, PW = 255e3, FMAX = 10200, BRK = 13500;

export function newCar(st) { const c = { x: 0, y: 0, z: 0, yaw: 0, w: 0, u: 0, r: 0, vy: 0, steer: 0, inp: 0, gear: 1, rpm: .2, shift: 0, air: 0, hint: 0, pitch: 0, roll: 0, gp: 0, gr: 0, ax: 0, ay: 0, sus: 0, susV: 0, slipR: 0, slipF: 0, spin: 0, off: 0, s: 0, surf: 1, hit: 0, land: 0, lastG: 0, grip: 1 }; place(c, st, st.start - 6); return c; }
export function place(c, st, s) { const i = clamp(Math.round(s / 2), 0, st.N - 2); c.x = st.X[i]; c.z = st.Z[i]; c.yaw = st.T[i]; c.hint = i; c.y = st.ground(c.x, c.z, i); c.lastG = c.y; c.w = c.u = c.r = c.vy = c.steer = c.inp = c.ax = c.ay = c.sus = c.susV = 0; c.air = 0; c.gear = 1; c.s = i * 2; c.off = 0; tilt(c, st, 1); }

function tilt(c, st, f) {
  const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), g = (f_, r_) => st.ground(c.x - sn * f_ + cs * r_, c.z - cs * f_ - sn * r_, c.hint);
  const F = g(1.28, 0), R = g(-1.27, 0), l = g(0, -.8), q = g(0, .8);
  c.gp += (Math.atan2(F - R, 2.55) - c.gp) * f; c.gr += (Math.atan2(l - q, 1.6) - c.gr) * f; return (F + R + l + q) / 4;
}

// ctl: {steer -1..1 (+ left), gas 0..1, brake 0..1, hand bool}; assist 0..1
export function step(c, st, ctl, dt, assist = 1, trees = null) {
  const v = Math.hypot(c.w, c.u), dir = c.w >= -.3 ? 1 : -1;
  // steering: quick hands, less lock at speed, and a co-ordinated amount of opposite lock
  const rate = ctl.steer * c.inp < 0 ? 7 : Math.abs(ctl.steer) > Math.abs(c.inp) ? 3.4 / (1 + v * .022) : 6.5; c.inp += clamp(ctl.steer - c.inp, -rate * dt, rate * dt);
  const lock = .50 / (1 + Math.max(0, v - 6) * .055), beta = v > 4 && c.w > 1 ? Math.atan2(c.u, c.w) : 0;
  const want = clamp(c.inp * lock - beta * (.42 + .30 * assist) - c.r * .030 * assist, -.62, .62); c.steer += clamp(want - c.steer, -5.5 * dt, 5.5 * dt);
  // surface under the car
  const Lc = st.locate(c.x, c.z, c.hint); c.hint = Lc.i; c.off = Lc.off; c.s = Lc.s;
  const road = 1 - clamp((Math.abs(Lc.off) - W + .1) / 1.6, 0, 1); c.surf = road; const mu = (.66 + .42 * road) * c.grip; // grip: 1 when dry
  const load = c.air > 0 ? 0 : 1 + clamp(c.sus * .0, 0, 0);
  const nf = Math.max(500, M * G * B / L - M * c.ax * HC / L) * load, nr = Math.max(500, M * G * A / L + M * c.ax * HC / L) * load;
  // gearbox
  const vf = Math.abs(c.w); if (c.shift > 0) c.shift -= dt;
  else if (c.gear < 5 && vf > GEAR[c.gear] * .97 && ctl.gas > .1) { c.gear++; c.shift = .11; } else if (c.gear > 1 && vf < GEAR[c.gear - 1] * .70) { c.gear--; c.shift = .07; }
  const rt = clamp(vf / GEAR[c.gear] + (c.slipR > .35 ? .1 : 0), .16, 1.04); c.rpm += (Math.max(rt, ctl.gas * .30 + .14) - c.rpm) * Math.min(1, dt * 11);
  // longitudinal
  let drive = 0, brk = 0; const cut = c.shift > 0 ? .25 : 1;
  if (ctl.gas > 0) drive = ctl.gas * cut * Math.min(FMAX, PW / Math.max(vf, 9)) * clamp((50 - c.w) / 3, 0, 1);
  if (ctl.brake > 0) { if (c.w > .8) brk = ctl.brake * BRK * mu; else drive = -ctl.brake * 5200 * clamp((9 + c.w) / 3, 0, 1); }
  if (ctl.gas > 0 && c.w < -.8) { brk = ctl.gas * BRK * mu; drive = 0; }
  let fxf = drive * .36 - dir * brk * .58, fxr = drive * .64 - dir * brk * .42; const df = mu * nf, dr = mu * nr * .93;
  if (ctl.hand) fxr = -dir * Math.min(1, vf) * dr * .62;
  fxf = clamp(fxf, -df * .96, df * .96); fxr = clamp(fxr, -dr * .96, dr * .96);
  // lateral, magic-formula shape with a soft peak as on gravel
  const base = Math.max(Math.abs(c.w), 2.5), cs = Math.cos(c.steer), sn = Math.sin(c.steer);
  const latF = (c.u - A * c.r) * cs + c.w * sn, latR = c.u + B * c.r;
  const af = Math.atan2(latF, base), ar = Math.atan2(latR, base); c.slipF = af; c.slipR = ar;
  const sat = a => Math.sin(1.42 * Math.atan(7.6 * a));
  let fyf = -df * sat(af) * Math.sqrt(1 - Math.min(.86, (fxf / (df + 1)) ** 2 * .72)), fyr = -dr * sat(ar) * Math.sqrt(1 - Math.min(.80, (fxr / (dr + 1)) ** 2 * .95)); if (ctl.hand) fyr *= .42;
  const sl = Math.sin(c.gp) * G, sr = Math.sin(c.gr) * G, onG = c.air > 0 ? 0 : 1;
  const res = c.w * (.62 * vf + (road < 1 ? (1 - road) * 75 : 0)) + Math.sign(c.w) * Math.min(1, vf) * (190 + (1 - road) * 1100);
  const FX = (fxf * cs + fyf * sn) * onG + fxr * onG - res, FY = (fyf * cs - fxf * sn) * onG + fyr * onG;
  c.ax = FX / M - sl * onG; c.ay = FY / M;
  c.w += (c.ax + c.u * -c.r) * dt; c.u += (c.ay + c.w * c.r + sr * onG) * dt;
  c.r += ((-A * (fyf * cs - fxf * sn) + B * fyr) * onG / IZ - c.r * (.40 + .75 * assist * (ctl.hand ? .25 : 1)) * onG) * dt;
  // driver aid: yaw follows the wheel, wide slides are caught, and hands-off the car settles along the road
  const K = (.35 + 3.0 * assist) * (ctl.hand ? .12 : 1) * onG; if (c.w > 4) {
    let want = c.inp * Math.min(v * .16, mu * G * 1.02 / v); if (assist && Math.abs(c.inp) < .25) { const i = Math.min(st.N - 2, c.hint + 2 + (v * .16 | 0)), e = st.T[i] - (c.yaw - beta); want += clamp(Math.atan2(Math.sin(e), Math.cos(e)) * 1.1, -.35, .35) * assist * (1 - Math.abs(c.inp) * 4) * road; }
    c.r += (want - c.r) * Math.min(1, K * dt); const lim = .34 + .30 * (1 - assist); if (Math.abs(beta) > lim && !ctl.hand) c.u -= Math.sign(beta) * (Math.abs(beta) - lim) * v * (1.2 + 3 * assist) * dt; }
  if (v < 1.2 && !ctl.gas && !ctl.brake) { c.w *= 1 - 3 * dt; c.u *= 1 - 6 * dt; c.r *= 1 - 6 * dt; }
  if (v < 3) { c.u *= 1 - 4 * dt; }
  c.yaw += c.r * dt; const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), dx = -sy * c.w + cy * c.u, dz = -cy * c.w - sy * c.u; c.x += dx * dt; c.z += dz * dt;
  // vertical: leaves the ground when the road drops away faster than gravity
  const g = tilt(c, st, Math.min(1, dt * (c.air > 0 ? 1.5 : 16))), gv = (g - c.lastG) / dt; c.lastG = g; c.land = 0;
  if (c.air > 0) { c.vy -= G * dt; c.y += c.vy * dt; c.air += dt; if (c.y <= g) { const hit = Math.max(0, gv - c.vy); c.y = g; if (c.air > .12) c.land = hit; c.susV -= hit * .55; c.vy = gv; c.air = 0; } }
  else { c.vy -= G * dt; c.y += c.vy * dt; if (c.y > g + .07) c.air = dt; else if (c.y <= g) { c.y = g; c.vy = Math.max(c.vy, gv); } }
  c.susV += (-c.sus * 210 - c.susV * 17) * dt; c.sus = clamp(c.sus + c.susV * dt, -.055, .07);
  const lp = Math.min(1, dt * 9); c.pitch += (clamp(-c.ax * .0062, -.05, .05) - c.pitch) * lp; c.roll += (clamp(c.ay * .0085, -.07, .07) - c.roll) * lp;
  c.spin += (Math.abs(drive) > df + dr ? 1.25 : 1) * c.w / .325 * dt;
  // trees and posts
  c.hit = 0; if (trees) for (const f of [1.35, -1.25]) { const px = c.x - sy * f, pz = c.z - cy * f; trees(px, pz, (tx, tz, tr) => { const ex = px - tx, ez = pz - tz, q = Math.hypot(ex, ez), R = tr + .88; if (q < R && q > 1e-4) { const nx_ = ex / q, nz_ = ez / q, vx = -Math.sin(c.yaw) * c.w + Math.cos(c.yaw) * c.u, vz = -Math.cos(c.yaw) * c.w - Math.sin(c.yaw) * c.u, vn = vx * nx_ + vz * nz_; c.x += nx_ * (R - q); c.z += nz_ * (R - q); if (vn < 0) { const j = -vn * 1.25, ax = vx * .82 + nx_ * j, az = vz * .82 + nz_ * j; c.w = -Math.sin(c.yaw) * ax - Math.cos(c.yaw) * az; c.u = Math.cos(c.yaw) * ax - Math.sin(c.yaw) * az; c.r += clamp((nx_ * Math.cos(c.yaw) - nz_ * Math.sin(c.yaw)) * f * vn * .22, -2.2, 2.2); c.hit = Math.max(c.hit, -vn); } } }); }
}

// speed each metre can be taken at, for the pace car and the medal times
export function speedPlan(st, lat = 8.2, brk = 6.4, top = 47) { const n = st.N, v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = Math.min(top, Math.sqrt(lat / Math.max(1e-4, Math.abs(st.K[i])))); for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * brk * 2)); return v; }
export function robot(c, st, plan) {
  const v = Math.max(0, c.w), la = 5 + v * .42, i = Math.min(st.N - 1, c.hint + Math.round(la / 2)), dx = st.X[i] - c.x, dz = st.Z[i] - c.z, want = Math.atan2(-dx, -dz), vel = Math.atan2(-(-Math.sin(c.yaw) * c.w + Math.cos(c.yaw) * c.u), -(-Math.cos(c.yaw) * c.w - Math.sin(c.yaw) * c.u));
  let e = want - (v > 5 ? vel * .6 + c.yaw * .4 : c.yaw); if (v > 5) { const q = Math.atan2(Math.sin(vel - c.yaw), Math.cos(vel - c.yaw)); e = want - (c.yaw + q * .6); } e = Math.atan2(Math.sin(e), Math.cos(e));
  const t = plan[Math.min(st.N - 1, c.hint + 3)]; return { steer: clamp(e * 3.4, -1, 1), gas: v < t ? clamp((t - v) * .5, .15, 1) : 0, brake: v > t + 1 ? clamp((v - t) * .22, 0, 1) : 0, hand: false };
}
