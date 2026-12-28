// The road and the ground of the stage: the same arithmetic as src/stage.js, in the same coordinates (metres; forward is -z).
// tools/unity/check holds its numbers against those of the browser game.
using System;
using System.Collections.Generic;

namespace Rally
{
    public struct Spot { public int i, a; public double t, s, off, d, th; }

    public sealed class Stage
    {
        public const double W = 3.7, STEP = 2;
        const int SEED = 11, HILLS = 9;
        static readonly double[][] SEC = { // length m, turn in degrees (+ left), grade %, crest height m
            new double[]{110,0,0}, new double[]{60,35,1}, new double[]{80,0,2}, new double[]{70,-60,1}, new double[]{100,0,0,1.0}, new double[]{45,72,-2}, new double[]{60,0,-2}, new double[]{50,-45,0}, new double[]{120,0,2}, new double[]{36,-95,1},
            new double[]{70,0,0}, new double[]{40,80,-1}, new double[]{60,20,-2}, new double[]{140,0,0,1.15}, new double[]{60,-40,1}, new double[]{50,0,2}, new double[]{40,132,1}, new double[]{90,0,0}, new double[]{70,-72,-2}, new double[]{60,0,-2},
            new double[]{50,-50,0}, new double[]{110,0,1,1.05}, new double[]{55,62,1}, new double[]{40,0,0}, new double[]{45,-78,-1}, new double[]{90,42,-1}, new double[]{160,0,0} };

        public readonly int N; public readonly double[] X, Y, Z, T, K; public readonly double len, start = 60, finish;
        readonly float[] noise = new float[65536], HH; readonly int nx, nz; readonly double x0, z0; const double D = 5, EDGE = W + 5.5;
        readonly Dictionary<int, List<int>> grid = new Dictionary<int, List<int>>(); const double C = 20;

        public static double Smooth(double a, double b, double x) { double t = Math.Min(1, Math.Max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
        static double Clamp(double v, double a, double b) => v < a ? a : v > b ? b : v;
        static Func<double> Rng(uint seed) { uint s = seed; return () => { unchecked { s += 0x6D2B79F5; uint t = (s ^ s >> 15) * (1 | s); t = (t + (t ^ t >> 7) * (61 | t)) ^ t; return (t ^ t >> 14) / 4294967296.0; } }; }

        double Cell(int x, int y) => noise[((x & 255) << 8) | (y & 255)];
        double Noise(double x, double y)
        {
            double xf = Math.Floor(x), yf = Math.Floor(y); int xi = (int)xf, yi = (int)yf; double fx = x - xf, fy = y - yf; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
            return (Cell(xi, yi) * (1 - fx) + Cell(xi + 1, yi) * fx) * (1 - fy) + (Cell(xi, yi + 1) * (1 - fx) + Cell(xi + 1, yi + 1) * fx) * fy;
        }
        public double Fbm(double x, double y, int o) { double v = 0, a = .5; for (int i = 0; i < o; i++) { v += a * Noise(x, y); x = x * 2 + 17.3; y = y * 2 + 9.1; a *= .5; } return v; }
        static double[] BoxBlur(double[] a, int r) { int n = a.Length; var o = new double[n]; double s = 0; for (int i = -r; i <= r; i++) s += a[Math.Min(n - 1, Math.Max(0, i))]; for (int i = 0; i < n; i++) { o[i] = s / (2 * r + 1); s += a[Math.Min(n - 1, i + r + 1)] - a[Math.Max(0, i - r)]; } return o; }

        public Stage()
        {
            var r = Rng(SEED); for (int i = 0; i < 65536; i++) noise[i] = (float)(r() * 2 - 1);
            var k = new List<double>(); var g = new List<double>(); var crest = new List<double[]>(); double s = 0; var sec = new List<double[]> { new double[] { 60, 0, 0 } }; sec.AddRange(SEC); sec.Add(new double[] { 130, 0, 0 });
            foreach (var e in sec) { int n = (int)Math.Floor(e[0] / STEP + .5); double kk = e[1] * Math.PI / 180 / (n * STEP); if (e.Length > 3) crest.Add(new[] { s + e[0] * .5, e[3] }); for (int i = 0; i < n; i++) { k.Add(kk); g.Add(e[2] / 100); } s += n * STEP; }
            K = BoxBlur(BoxBlur(k.ToArray(), 4), 3); var gr = BoxBlur(BoxBlur(g.ToArray(), 22), 14);
            N = K.Length; X = new double[N]; Y = new double[N]; Z = new double[N]; T = new double[N]; double x = 0, z = 0, h = 0, y = 0;
            for (int i = 0; i < N; i++) { X[i] = x; Z[i] = z; Y[i] = y; T[i] = h; h += K[i] * STEP; x -= Math.Sin(h) * STEP; z -= Math.Cos(h) * STEP; y += gr[i] * STEP; }
            for (int i = 0; i < N; i++) { double q = i * STEP; Y[i] += Fbm(q * .012, 3.3, 2) * 2.2 + Fbm(q * .05, 8.1, 2) * .30; foreach (var c in crest) { double u = (q - c[0]) / (q < c[0] ? 11 : 9); Y[i] += c[1] * Math.Exp(-u * u); } }
            len = N * STEP; finish = len - 130;
            for (int i = 0; i < N; i++) { int q = Key((int)Math.Floor(X[i] / C), (int)Math.Floor(Z[i] / C)); if (!grid.TryGetValue(q, out var l)) grid[q] = l = new List<int>(); l.Add(i); }
            double ax = 1e9, bx = -1e9, az = 1e9, bz = -1e9; for (int i = 0; i < N; i++) { ax = Math.Min(ax, X[i]); bx = Math.Max(bx, X[i]); az = Math.Min(az, Z[i]); bz = Math.Max(bz, Z[i]); }
            const double M = 190; x0 = ax - M; z0 = az - M; nx = (int)Math.Ceiling((bx + M - x0) / D) + 1; nz = (int)Math.Ceiling((bz + M - z0) / D) + 1; HH = new float[nx * nz];
            for (int j = 0; j < nz; j++) for (int i = 0; i < nx; i++) { double px = x0 + i * D, pz = z0 + j * D; HH[j * nx + i] = (float)Surface(px, pz, Locate(px, pz)); }
        }
        static int Key(int a, int b) { unchecked { return a * 73856093 ^ b * 19349663; } }

        // nearest point on the middle of the road; off: metres to the right of it
        public Spot Locate(double px, double pz, int hint = -1)
        {
            int bi = -1; double bd = 1e18;
            if (hint >= 0) { for (int i = Math.Max(0, hint - 14); i <= Math.Min(N - 1, hint + 14); i++) Try(i, px, pz, ref bi, ref bd); }
            else
            {
                int m = 2, cx = (int)Math.Floor(px / C), cz = (int)Math.Floor(pz / C);
                for (int a = -m; a <= m; a++) for (int b = -m; b <= m; b++) if (grid.TryGetValue(Key(cx + a, cz + b), out var l)) foreach (int i in l) Try(i, px, pz, ref bi, ref bd);
                if (bi < 0) for (int i = 0; i < N; i += 3) Try(i, px, pz, ref bi, ref bd);
            }
            int j = Math.Min(N - 2, Math.Max(0, bi)), at = j; double t = Along(at, px, pz); if (t < 0 && j > 0) { at = j - 1; t = Along(at, px, pz); }
            t = Math.Min(1, Math.Max(0, t)); double qx = X[at] + (X[at + 1] - X[at]) * t, qz = Z[at] + (Z[at + 1] - Z[at]) * t, th = T[at] + (T[at + 1] - T[at]) * t, off = (px - qx) * Math.Cos(th) - (pz - qz) * Math.Sin(th);
            return new Spot { i = bi, a = at, t = t, s = (at + t) * STEP, off = off, d = Math.Sqrt((px - qx) * (px - qx) + (pz - qz) * (pz - qz)), th = th };
        }
        void Try(int i, double px, double pz, ref int bi, ref double bd) { double dx = px - X[i], dz = pz - Z[i], q = dx * dx + dz * dz; if (q < bd) { bd = q; bi = i; } }
        double Along(int a, double px, double pz) { double dx = X[a + 1] - X[a], dz = Z[a + 1] - Z[a]; return ((px - X[a]) * dx + (pz - Z[a]) * dz) / (dx * dx + dz * dz); }
        double Bank(int i) => Clamp(K[i] * 2.2, -.075, .075);
        double RoadY(int a, double t, double off) { double y0 = Y[a] + (Y[a + 1] - Y[a]) * t, b = Bank(a) + (Bank(a + 1) - Bank(a)) * t, o = Clamp(off, -W - 1, W + 1); return y0 + b * o - .045 * (o / W) * (o / W); }
        double Far(double px, double pz) { double a = 0, w = 0; for (int i = 0; i < N; i += 18) { double dx = px - X[i], dz = pz - Z[i], q = 1 / Math.Pow(dx * dx + dz * dz + 900, 1.6); a += q * Y[i]; w += q; } return a / w; }
        double Surface(double px, double pz, in Spot L)
        {
            double ao = Math.Abs(L.off), dd = L.d > ao + .5 ? L.d : ao; if (dd < W + .5) return RoadY(L.a, L.t, L.off);
            double sy = 0, sw = 0; if (L.d < 42) { int cx = (int)Math.Floor(px / C), cz = (int)Math.Floor(pz / C); for (int a = -2; a <= 2; a++) for (int b = -2; b <= 2; b++) if (grid.TryGetValue(Key(cx + a, cz + b), out var l)) foreach (int i in l) { double dx = px - X[i], dz = pz - Z[i], q = dx * dx + dz * dz + .5, w = 1 / (q * q); sy += w * Y[i]; sw += w; } }
            double near = dd < W + 3 ? RoadY(L.a, L.t, L.off) : 0, fh = Far(px, pz), idw = sw != 0 ? sy / sw : fh, yr = dd < W + 3 ? near + (idw - near) * Smooth(W + .5, W + 3, dd) : idw;
            double o = dd - W, e = (o - 1.7) / .75, ditch = -.34 * Math.Exp(-(e * e)), bumps = Fbm(px * .16, pz * .16, 3) * 1.1 * Smooth(1, 7, o), side = Smooth(2, 9, o) * (.5 + 1.6 * Fbm(px * .02 + 40, pz * .02, 2));
            double bas = fh + Fbm(px * .0075, pz * .0075, 4) * HILLS * 2.4 * Smooth(18, 120, dd);
            return yr + (bas - yr) * Smooth(5, 40, dd) + ditch + bumps + side;
        }
        double GridY(double px, double pz)
        {
            double u = Math.Max(0, Math.Min(nx - 1.001, (px - x0) / D)), v = Math.Max(0, Math.Min(nz - 1.001, (pz - z0) / D)); int i = (int)u, j = (int)v; double a = u - i, b = v - j; int q = j * nx + i;
            return a + b <= 1 ? HH[q] + ((double)HH[q + 1] - HH[q]) * a + ((double)HH[q + nx] - HH[q]) * b : HH[q + nx + 1] + ((double)HH[q + nx] - HH[q + nx + 1]) * (1 - a) + ((double)HH[q + 1] - HH[q + nx + 1]) * (1 - b);
        }
        public double Ground(double px, double pz, int hint = -1) { var L = Locate(px, pz, hint); if (L.d > EDGE) return GridY(px, pz); if (L.d < W + 3.5) return Surface(px, pz, L); double f = Smooth(W + 3.5, EDGE, L.d); return Surface(px, pz, L) * (1 - f) + GridY(px, pz) * f; }

        // the speed each part of the road can be taken at, for the car that drives by itself
        public float[] SpeedPlan(double lat, double brk = 6.4, double top = 47) { var v = new float[N]; for (int i = 0; i < N; i++) v[i] = (float)Math.Min(top, Math.Sqrt(lat / Math.Max(1e-4, Math.Abs(K[i])))); for (int i = N - 2; i >= 0; i--) v[i] = (float)Math.Min(v[i], Math.Sqrt((double)v[i + 1] * v[i + 1] + 2 * brk * 2)); return v; }
    }
}
