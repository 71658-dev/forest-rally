// How the car drives: the same arithmetic as src/sim.js. Units are SI; forward is -z, yaw + is to the left.
using System;

namespace Rally
{
    public struct Controls { public double steer, gas, brake; public bool hand; }
    public delegate void Struck(double x, double z, double r);
    public delegate void Obstacles(double x, double z, Struck found);

    public sealed class Car
    {
        public double x, y, z, yaw, w, u, r, vy, steer, inp, gas, brk, boost, rpm = .2, shift, air, Y, P, Q, p, q, gp, gr, sus, pitch, roll, slipR, slipF, scrub, off, s, surf = 1, hit, land, grip = 1; public int gear = 1, hint;
        public readonly double[] b = new double[4], turn = new double[4], h = new double[4], dh = new double[4], ext = new double[4], om = new double[4];
    }

    public sealed class Sim
    {
        static readonly double[] GEAR = { 0, 13, 20, 28, 37, 49 }; // top speed of each gear, m/s
        const double M = 1250, IZ = 1900, IP = 1750, IR = 560, G = 9.81, HC = .48, RW = .325, DROOP = .085, STOP = .155, CB = 5000, CR = 5600, KB = 2.6e5, PW = 372e3, FMAX = 12400, BRK = 16500; const int SUB = 4;
        static readonly double[] WF = { 1.29, 1.29, -1.26, -1.26 }, WR = { -.80, .80, -.80, .80 }; static readonly double L = WF[0] - WF[2]; static readonly double[] REST = new double[4], KS = new double[4];
        static Sim() { for (int i = 0; i < 4; i++) { REST[i] = M * G * (WF[i] > 0 ? -WF[2] : WF[0]) / L / 2; KS[i] = REST[i] / DROOP; } }
        readonly Stage st; readonly float[] plan; readonly double[] h1 = new double[4], rd = new double[4], mu = new double[4];
        public Sim(Stage st) { this.st = st; plan = st.SpeedPlan(7.2); }

        static double Clamp(double v, double a, double b) => v < a ? a : v > b ? b : v;
        static double Torque(double e) => e < .6 ? 1 - (.6 - e) * (.6 - e) * 3 : 1 - (e - .6) * (e - .6) * 1.1;
        static double Shape(double s) => Math.Sin(1.42 * Math.Atan(7.6 * s)) / s;

        public void Place(Car c, double s)
        {
            int i = (int)Clamp(Math.Floor(s / 2 + .5), 0, st.N - 2); c.x = st.X[i]; c.z = st.Z[i]; c.yaw = st.T[i]; c.hint = i; c.w = c.u = c.r = c.vy = c.p = c.q = c.steer = c.inp = c.gas = c.brk = c.boost = c.air = c.shift = c.slipR = c.slipF = c.scrub = 0; c.gear = 1; c.s = i * 2; c.off = 0; c.surf = 1;
            Array.Clear(c.dh, 0, 4); Array.Clear(c.om, 0, 4); Array.Clear(c.ext, 0, 4); Heights(c, c.h, 1); var h = c.h; c.P = (h[0] + h[1] - h[2] - h[3]) / 2 / L; c.Q = (h[1] + h[3] - h[0] - h[2]) / 2 / (2 * WR[1]); c.Y = (h[0] + h[1] + h[2] + h[3]) / 4 - c.P * (WF[0] + WF[2]) / 2; Shown(c);
        }
        void Heights(Car c, double[] o, double road) { double sn = Math.Sin(c.yaw), cs = Math.Cos(c.yaw); for (int i = 0; i < 4; i++) { double x = c.x - sn * WF[i] + cs * WR[i], z = c.z - cs * WF[i] - sn * WR[i]; o[i] = st.Ground(x, z, c.hint) + st.Fbm(x * .5, z * .5, 2) * (.016 + (1 - road) * .02); } }
        static void Shown(Car c)
        {
            for (int i = 0; i < 4; i++) c.b[i] = c.Y + c.P * WF[i] + c.Q * WR[i] - c.ext[i]; double a = c.b[0], d = c.b[1], e = c.b[2], f = c.b[3], gp = (a + d - e - f) / 2 / L, gr = (d + f - a - e) / 2 / (2 * WR[1]);
            c.gp = Math.Atan(gp); c.gr = Math.Atan(gr); c.y = (a + d + e + f) / 4 - gp * (WF[0] + WF[2]) / 2; c.sus = c.Y - c.y; c.pitch = c.gp - Math.Atan(c.P); c.roll = Math.Atan(c.Q) - c.gr;
        }

        public void Step(Car c, in Controls ctl, double dt, double assist, Obstacles trees)
        {
            double v = Math.Sqrt(c.w * c.w + c.u * c.u), beta = v > 4 && c.w > 1 ? Math.Atan2(c.u, c.w) : 0; bool fwd = c.w >= -.3;
            var Lc = st.Locate(c.x, c.z, c.hint); c.hint = Lc.i; c.off = Lc.off; c.s = Lc.s; double turn = c.yaw - Lc.th, ct = Math.Cos(turn), sT = Math.Sin(turn);
            double rate = ctl.steer * c.inp < 0 ? 7 : Math.Abs(ctl.steer) > Math.Abs(c.inp) ? 3.4 / (1 + v * .022) : 6.5; c.inp += Clamp(ctl.steer - c.inp, -rate * dt, rate * dt);
            double lck = .50 / (1 + Math.Max(0, v - 6) * .055), along = 0;
            if (assist != 0 && Math.Abs(c.inp) < .25 && c.w > 4) { double e_ = st.T[Math.Min(st.N - 2, c.hint + 2 + (int)(v * .16))] - (c.yaw - beta); along = Clamp(Math.Atan2(Math.Sin(e_), Math.Cos(e_)) * 1.1, -.35, .35) * assist * (1 - Math.Abs(c.inp) * 4) * c.surf; }
            double want = Clamp(c.inp * lck + along * Math.Min(1, L / Math.Max(v, 4) + .12) - beta * .88 - c.r * .030, -.62, .62); c.steer += Clamp(want - c.steer, -5.5 * dt, 5.5 * dt);
            c.gas += Clamp(ctl.gas - c.gas, -14 * dt, 9 * dt); c.brk += Clamp(ctl.brake - c.brk, -14 * dt, 8 * dt); double slow = fwd && c.w > .8 ? c.brk : c.w < -.8 ? c.gas : 0; bool back = c.w <= .8 && ctl.brake > 0, hold = v < .6 && ctl.gas == 0 && ctl.brake == 0;
            var om = c.om; double vf = Math.Abs(c.w), spin = Math.Abs(om[0] + om[1] + om[2] + om[3]) / 4 * RW; if (c.shift > 0) c.shift -= dt;
            else if (c.gear < 5 && Math.Max(vf, spin * .85) > GEAR[c.gear] * .97 && ctl.gas > .1) { c.gear++; c.shift = .11; } else if (c.gear > 1 && vf < GEAR[c.gear - 1] * .70) { c.gear--; c.shift = .07; }
            double top = GEAR[c.gear], e = Math.Max(vf, spin) / top; c.rpm += (Math.Max(Clamp(e, .16, 1.04), ctl.gas * .30 + .14) - c.rpm) * Math.Min(1, dt * 14); c.boost += (c.gas - c.boost) * Math.Min(1, dt * (c.gas > c.boost ? 5 : 3));
            double drive = 0; if (back) drive = -c.brk * 5200 * Clamp((9 + c.w) / 3, 0, 1); else if (c.w > -.8) drive = c.gas * (.74 + .26 * c.boost) * (c.shift > 0 ? .2 : 1) * (e > 1.03 ? .1 : 1) * Math.Min(FMAX, PW * Torque(Clamp(e, .42, 1.05)) / top) - (1 - c.gas) * Math.Min(1, vf / 4) * 26e3 / top * Math.Min(1, e);
            var h0 = c.h; double midRoad = 1 - Clamp((Math.Abs(Lc.off) - Stage.W + .1) / 1.6, 0, 1); c.surf = midRoad; Heights(c, h1, midRoad);
            for (int i = 0; i < 4; i++) { c.dh[i] = Clamp((h1[i] - h0[i]) / dt, -9, 9); h0[i] = h1[i]; double o = Math.Abs(Lc.off + WR[i] * ct - WF[i] * sT); rd[i] = 1 - Clamp((o - Stage.W + .1) / 1.6, 0, 1); mu[i] = (.69 + .47 * rd[i] - .05 * Clamp((o - 2.6) / .8, 0, 1) * rd[i]) * c.grip; }
            double sF = Clamp((h0[0] + h0[1] - h0[2] - h0[3]) / 2 / L, -1.2, 1.2), sR = Clamp((h0[1] + h0[3] - h0[0] - h0[2]) / 2 / (2 * WR[1]), -1.2, 1.2);
            double hd = dt / SUB, cs = Math.Cos(c.steer), sn = Math.Sin(c.steer), IW = 1.3 + (c.shift > 0 ? 0 : 720 / (top * top)), flew = c.air, blow = 0, slide = 0; bool touch = false;
            for (int n = 0; n < SUB; n++)
            {
                double FX = 0, FY = 0, FZ = 0, MP = 0, MR = 0, MY = 0; int onG = 0; double mf = (om[0] + om[1]) / 2, mr = (om[2] + om[3]) / 2, mid = ctl.hand ? 0 : Clamp((mf - mr) * 150, -2200, 2200);
                for (int i = 0; i < 4; i++)
                {
                    double f = WF[i], a = WR[i], yb = c.Y + c.P * f + c.Q * a, vb = c.vy + c.p * f + c.q * a, hg = h0[i] + c.dh[i] * hd * (n + 1); bool front = i < 2; double x = Math.Min(DROOP, c.ext[i] + 3.2 * hd), Nn = 0;
                    if (hg >= yb - x) { x = yb - hg; double press = DROOP - x, vs = c.dh[i] - vb; Nn = Math.Max(0, KS[i] * press + (vs > 0 ? CB : CR) * vs + (press > STOP ? KB * (press - STOP) + 14000 * Math.Max(0, vs) : 0)); if (onG == 0 && flew > .12) blow = Math.Max(blow, vs); onG++; }
                    c.ext[i] = Math.Max(x, -.13); Nn = Math.Min(Nn, 26000);
                    double lx = c.w + c.r * a, ly = c.u - c.r * f, va = front ? lx * cs - ly * sn : lx, vl = front ? ly * cs + lx * sn : ly, den = Math.Max(Math.Abs(va), 3), sy = -vl / den, sx0 = (om[i] * RW - va) / den, m = mu[i] * (1 - .10 * Clamp(Nn / REST[i] - 1, -1, 2));
                    double k = m * Nn * Shape(Math.Max(1e-3, Math.Sqrt(sx0 * sx0 + sy * sy))) / den, o2 = om[i ^ 1], T = (ctl.hand && !front ? 0 : drive * (front ? .21 : .29) * RW) + (o2 - om[i]) * 160 * .5 + (front ? -mid : mid) * .5, q = 1 + hd / IW * k * RW * RW, w = (om[i] + hd / IW * (T + k * va * RW)) / q;
                    double tb = (slow * BRK * (front ? .29 : .21) + (hold ? 900 : 0) + (ctl.hand && !front ? 5200 : 0)) * RW * hd / IW / q; w = w > 0 ? Math.Max(0, w - tb) : Math.Min(0, w + tb);
                    if (!(ctl.hand && !front) && vf > 2.5 && Nn > 0) { double lo = assist != 0 ? .15 : .34, hi = assist != 0 ? .24 : .70, wr = va / RW, am = Math.Abs(wr); if (slow != 0) w = va > 0 ? Math.Max(w, wr - am * lo) : Math.Min(w, wr + am * lo); else if (drive > 0) w = Math.Min(w, wr + Math.Max(am, 6 / RW) * hi); }
                    om[i] = w; double sx = (w * RW - va) / den, fa = k * den * sx, fl = k * den * sy, res = Math.Min(1, Nn / REST[i]) * (1 - rd[i]) * (c.w * 19 + Math.Sign(c.w) * Math.Min(1, vf) * 275), fx = (front ? fa * cs + fl * sn : fa) - res, fy = front ? fl * cs - fa * sn : fl;
                    FX += fx - Nn * sF; FY += fy - Nn * sR; FZ += Nn + fx * sF + fy * sR; MP += Nn * f + fx * HC; MR += Nn * a + fy * HC; MY += fx * a - fy * f; if (!front) slide += Math.Sqrt((w * RW - va) * (w * RW - va) + vl * vl) * Math.Min(1, Nn / 1500) / 2 / SUB;
                }
                FX -= c.w * .62 * vf + Math.Sign(c.w) * Math.Min(1, vf) * 190 * onG / 4;
                if (c.w > 4 && onG > 0) { double wide = ctl.hand ? 0 : Math.Max(0, Math.Abs(beta) - (assist != 0 ? .28 : .5)), goal = c.inp * Math.Min(v * .16, mu[0] * G * 1.02 / v) + along * (1 - Math.Abs(c.inp)) - Math.Sign(beta) * wide * (1.5 + 2.5 * assist), K = (.35 + 3.0 * assist) * (ctl.hand ? .12 : 1), lim = .45 + 2.0 * assist + wide * 6; MY += IZ * Clamp((goal - c.r) * K, -lim, lim) * onG / 4; }
                double ax = FX / M, ay = FY / M; c.w += (ax - c.u * c.r) * hd; c.u += (ay + c.w * c.r) * hd; c.r += (MY / IZ - c.r * .25 * onG / 4) * hd; c.vy += (FZ / M - G) * hd; c.p += (MP / IP - c.p * .35) * hd; c.q += (MR / IR - c.q * .5) * hd;
                double tip = c.Q - sR; if (Math.Abs(tip) > .45) c.q -= Math.Sign(tip) * (Math.Abs(tip) - .45) * 90 * hd + c.q * 4 * hd;
                c.Y += c.vy * hd; c.P = Clamp(c.P + c.p * hd, -1.1, 1.1); c.Q = Clamp(c.Q + c.q * hd, -1.1, 1.1); if (onG > 0) touch = true;
                c.yaw += c.r * hd; double sy_ = Math.Sin(c.yaw), cy = Math.Cos(c.yaw); c.x += (-sy_ * c.w + cy * c.u) * hd; c.z += (-cy * c.w - sy_ * c.u) * hd;
            }
            double low = (h0[0] + h0[1] + h0[2] + h0[3]) / 4 - .13; if (c.Y < low) { c.Y = low; c.vy = Math.Max(c.vy, (c.dh[0] + c.dh[1] + c.dh[2] + c.dh[3]) / 4); }
            if (hold) { c.w *= 1 - 6 * dt; c.u *= 1 - 6 * dt; c.r *= 1 - 6 * dt; }
            c.scrub = slide; double bas = Math.Max(Math.Abs(c.w), 2.5); c.slipF = Math.Atan2(c.u - WF[0] * c.r, bas) + c.steer; c.slipR = Math.Atan2(c.u - WF[2] * c.r, bas); c.air = touch ? 0 : c.air + dt; c.land = touch ? Math.Max(0, blow) : 0; for (int i = 0; i < 4; i++) c.turn[i] += om[i] * dt;
            c.hit = 0; if (trees != null) Crash(c, trees); Shown(c);
        }

        static readonly double[] BODY = { 1.35, .05, -1.25 };
        static void Crash(Car c, Obstacles trees)
        {
            foreach (double f in BODY)
            {
                double sy = Math.Sin(c.yaw), cy = Math.Cos(c.yaw), px = c.x - sy * f, pz = c.z - cy * f; trees(px, pz, (tx, tz, tr) =>
                {
                    double ex = px - tx, ez = pz - tz, d = Math.Sqrt(ex * ex + ez * ez), R = tr + .88; if (d >= R || d < 1e-4) return; double nx = ex / d, nz = ez / d; c.x += nx * (R - d); c.z += nz * (R - d);
                    double nf = -sy * nx - cy * nz, nr = cy * nx - sy * nz, lf = f - .88 * nf, lr = -.88 * nr;
                    void Push(double af, double ar, double J) { c.w += af * J / M; c.u += ar * J / M; c.r += (af * lr - ar * lf) * J / IZ; }
                    double Give(double af, double ar) => 1 / M + (af * lr - ar * lf) * (af * lr - ar * lf) / IZ; double Speed(double af, double ar) => (c.w + c.r * lr) * af + (c.u - c.r * lf) * ar;
                    double vn = Speed(nf, nr); if (vn >= 0) return; double Jn = -vn * (vn < -2 ? 1.22 : 1) / Give(nf, nr); Push(nf, nr, Jn); double vt = Speed(-nr, nf); Push(-nr, nf, Clamp(-vt / Give(-nr, nf), -.38 * Jn, .38 * Jn));
                    c.r = Clamp(c.r, -4.5, 4.5); c.p -= nf * Jn * .22 / IP; c.q -= nr * Jn * .16 / IR; c.hit = Math.Max(c.hit, -vn);
                });
            }
        }

        // the car that drives by itself
        public Controls Robot(Car c)
        {
            double v = Math.Max(0, c.w), la = 5 + v * .42; int i = Math.Min(st.N - 1, c.hint + (int)Math.Floor(la / 2 + .5)); double dx = st.X[i] - c.x, dz = st.Z[i] - c.z, want = Math.Atan2(-dx, -dz), vel = Math.Atan2(-(-Math.Sin(c.yaw) * c.w + Math.Cos(c.yaw) * c.u), -(-Math.Cos(c.yaw) * c.w - Math.Sin(c.yaw) * c.u));
            double e = want - c.yaw; if (v > 5) { double q = Math.Atan2(Math.Sin(vel - c.yaw), Math.Cos(vel - c.yaw)); e = want - (c.yaw + q * .6); } e = Math.Atan2(Math.Sin(e), Math.Cos(e)); double t = plan[Math.Min(st.N - 1, c.hint + 3)];
            return new Controls { steer = Clamp(e * 3.4, -1, 1), gas = v < t ? Clamp((t - v) * .5, .15, 1) : 0, brake = v > t + 1 ? Clamp((v - t) * .22, 0, 1) : 0 };
        }
    }
}
