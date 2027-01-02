# The clouds of the four skies (src/sky_*.webp): light followed through them step by step, from the ground, all around. Everything here is its own arithmetic, without Blender; only the clear air behind comes from sky.py.
#   python tools/blender/clouds.py <folder> <dusk|night|fog|rain> [width] [samples] [dx=.. dy=.. thick=..]     needs numpy, numba and scipy; 6144 points and 4 samples take some minutes
#   python tools/blender/pack.py <folder> sky
# The large shapes lie ready in two grids, a fine one around the viewer and a coarse one as far as one can see. The small ones, down to ten metres, are worked out where a ray needs them: that is what makes the rims crisp.
# The sun lies in the middle of the picture, as sky() in src/world.js wants it. The disc of the sun and the stars are drawn by the game.
import math, os, sys, time
import numpy as np, numba as nb
from concurrent.futures import ThreadPoolExecutor
# base, top: km; cover: how much of the sky they fill; heap: how far apart, km; rise: how fast they get narrower towards the top; bud: how knobbly; seed, dx, dy: which part of the endless sky, and where in it one stands (so that the sun is free)
# thick: how much light a kilometre of cloud takes; rim: how soft; sheet: one closed cover, this thick where it is thinnest; scraps: how many torn ones hang below it; up, sun: height of the sun in degrees (LOOK.*.dir), its light; haze: what a kilometre of air takes of it; high: thin ice clouds far above
SHAPE = dict(dusk=dict(base=1.25, top=2.7, cover=.58, heap=1.15, rise=.75, bud=.40, seed=3, dx=-5.8, dy=.4, thick=60, rim=.05, fine=.9, up=19.8, sun=(5.5, 3.3, 1.87), haze=(.014, .018, .026), high=.34),
             night=dict(base=1.7, top=2.5, cover=.53, heap=1.3, rise=.6, bud=.30, seed=12, dx=.5, dy=-2, thick=34, rim=.13, fine=.75, up=39.7, sun=(2.34, 2.64, 3), haze=(.014, .018, .026), high=.10),
             fog=dict(base=.45, top=.95, cover=.5, heap=.9, rise=0, bud=.16, seed=23, dx=.45, dy=0, thick=34, rim=.10, sheet=.15, scraps=0, up=17.4, sun=(4, 3.2, 2.4), haze=(.05, .055, .06)),
             rain=dict(base=.75, top=1.55, cover=.5, heap=1.1, rise=0, bud=.42, seed=37, dx=.45, dy=0, thick=120, rim=.10, sheet=.11, scraps=.32, up=53.5, sun=(3, 2.91, 2.76), haze=(.12, .125, .13)))
DIR, KIND = sys.argv[1:3]; num = [int(a) for a in sys.argv[3:] if '=' not in a]; W, SPP = (num + [1536, 1][len(num):])[:2]; H = round(W * .2645 / 4) * 4; S = {**dict(sheet=0, scraps=0, fine=.9, high=0), **SHAPE[KIND], **{k: float(v) for k, v in (a.split('=') for a in sys.argv[3:] if '=' in a)}}
T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f} s]', *a, flush=True); z0, z1, e = S['base'], S['top'], math.radians(S['up']); cs, sn = math.cos(e), math.sin(e); J = dict(fastmath=True)

def noise(seed, cell, axes):           # soft random hills and hollows, about -1 to 1, cell km apart; the same at the same place whatever the grid. The finest repeat after 256 cells, or their numbers would fill the memory
    n = [min(256, int(128 / cell) + 24)] * 2 + [min(64, int(4 / cell) + 12)]; g = np.random.default_rng(seed).uniform(-1, 1, n).astype(np.float32)
    for ax, a in enumerate(axes):
        x = np.asarray(a) / cell + (64 / cell + 8.37 if ax < 2 else 5.19); i = np.floor(x).astype(int); f = (x - i).astype(np.float32); w = (((-.5 * f + 1) * f - .5) * f, (1.5 * f - 2.5) * f * f + 1, ((-1.5 * f + 2) * f + .5) * f, (.5 * f - .5) * f * f)
        g = np.moveaxis(g, ax, -1); g = sum(np.take(g, (i + d - 1) % n[ax], -1) * w[d] for d in range(4)); g = np.moveaxis(g, -1, ax)
    return g * 1.5
def lumps(R, d, dz):                   # the large shapes in a square of 2 R km: above 0 there is cloud
    ax = np.arange(-R, R, d) + d / 2; az = np.arange(z0, z1 - 1e-6, dz) + dz / 2; up = ((az - z0) / (z1 - z0)).astype(np.float32); q = lambda k: S['seed'] * 100 + k
    def rows(i):
        row = ax[i:i + 32]; axes, flat = (row, ax, az), (row, ax, [0.]); n = noise(q(1), 9, flat) * .45 + noise(q(2), S['heap'] * 2.1, flat) * .42 + noise(q(3), S['heap'], flat) * .62 - up ** 1.3 * S['rise'] - (.5 - S['cover']) * 2.2 - .28; b = noise(q(4), S['heap'] * .5, axes) * .26; s = 1. # where they stand
        for k, c in enumerate((.50, .26)): b = b + (np.abs(noise(q(10 + k), c, axes)) - .33) * s * S['bud']; s *= .62 # the large buds: round outwards, with sharp creases between them
        if not S['sheet']: t = ((n + .48) / .36).clip(0, 1); b *= t * t * (3 - 2 * t) # only where there is something to carry them, or round balls float about alone
        return (n + b).astype(np.float32)
    with ThreadPoolExecutor(4) as pool: return np.concatenate(list(pool.map(rows, range(0, len(ax), 32))))
NEAR, FAR = (12.8, .032, .025), (51.2, .1, .05); G1, G2 = lumps(*NEAR), lumps(*FAR); say('lumps', G1.shape, G2.shape)

P = np.random.default_rng(5).permutation(256).astype(np.int32); P = np.concatenate([P, P])
@nb.njit(inline='always', **J)
def grad(h, x, y, z): h &= 15; u = x if h < 8 else y; v = y if h < 4 else (x if h == 12 or h == 14 else z); return (u if h & 1 == 0 else -u) + (v if h & 2 == 0 else -v)
@nb.njit(**J)
def perlin(x, y, z):                   # the same kind of hills and hollows, at any single place
    fx, fy, fz = math.floor(x), math.floor(y), math.floor(z); i, j, k = int(fx) & 255, int(fy) & 255, int(fz) & 255; x -= fx; y -= fy; z -= fz; u = x * x * x * (x * (x * 6 - 15) + 10); v = y * y * y * (y * (y * 6 - 15) + 10); w = z * z * z * (z * (z * 6 - 15) + 10); l = lambda t, p, q: p + t * (q - p)
    a = P[i] + j; aa = P[a & 255] + k; ab = P[(a + 1) & 255] + k; b = P[(i + 1) & 255] + j; ba = P[b & 255] + k; bb = P[(b + 1) & 255] + k
    return l(w, l(v, l(u, grad(P[aa & 255], x, y, z), grad(P[ba & 255], x - 1, y, z)), l(u, grad(P[ab & 255], x, y - 1, z), grad(P[bb & 255], x - 1, y - 1, z))), l(v, l(u, grad(P[(aa + 1) & 255], x, y, z - 1), grad(P[(ba + 1) & 255], x - 1, y, z - 1)), l(u, grad(P[(ab + 1) & 255], x, y - 1, z - 1), grad(P[(bb + 1) & 255], x - 1, y - 1, z - 1))))
@nb.njit(inline='always', **J)
def ss(x, a, b): t = min(1., max(0., (x - a) / (b - a))); return t * t * (3 - 2 * t)
@nb.njit(**J)
def at(G, R, d, dz, x, y, z):          # a grid, read between its points
    nx, nz = G.shape[0], G.shape[2]; u = min(max((x + R) / d - .5, 0.), nx - 1.001); v = min(max((y + R) / d - .5, 0.), nx - 1.001); w = min(max((z - z0) / dz - .5, 0.), nz - 1.001); i, j, k = int(u), int(v), int(w); u -= i; v -= j; w -= k
    a = (G[i, j, k] * (1 - w) + G[i, j, k + 1] * w) * (1 - v) + (G[i, j + 1, k] * (1 - w) + G[i, j + 1, k + 1] * w) * v; b = (G[i + 1, j, k] * (1 - w) + G[i + 1, j, k + 1] * w) * (1 - v) + (G[i + 1, j + 1, k] * (1 - w) + G[i + 1, j + 1, k + 1] * w) * v; return a * (1 - u) + b * u
@nb.njit(**J)
def lump(x, y, z, A, B): return at(A, 12.8, .032, .025, x, y, z) if max(abs(x), abs(y)) < 12.7 else at(B, 51.2, .1, .05, x, y, z)

SHEET, SCRAPS, THICK, RIM, HEAP, DX, DY = (float(S[k]) for k in ('sheet', 'scraps', 'thick', 'rim', 'heap', 'dx', 'dy')); CELLS = np.array((.135, .07, .036, .0185, .0096)); SIZES = np.array([.62 ** k for k in range(2, 7)]) * S['bud'] * S['fine']; LOSS = float(SIZES.sum() * .67) # so much can the small buds add at most
# How thick the cloud is at one place, 0 to 1, how far from it one is at least (below -LOSS: nothing near), and how open to the light the place is: on top of a bud 1, in the crease between two of them less. px: how large a point of the picture is there, km; what is smaller than that is left out.
@nb.njit(**J)
def single(x, y, z, px, A, B):
    up = (z - z0) / (z1 - z0)
    if up <= 0 or up >= 1: return 0., -1., 1.
    g = lump(x, y, z, A, B); b = 0.
    if g < -LOSS: return 0., g, 1.
    for k in range(5):
        c = CELLS[k]; w = ss(c / px, 1.2, 3.5)
        if w <= 0: break
        b += (abs(perlin(x / c + 31.7 * k, y / c + 11.3 * k, z / c)) * 1.5 - .33) * SIZES[k] * w
    b *= .75 + .25 * ss(up, .02, .15); n = g + (b * ss(g, -.14, .03) if b > 0 else b) # what buds out must hang on to the cloud, or crumbs float around it
    low = max(0., .05 + .09 * perlin(x * .9, y * .9, 3.3) + .05 * perlin(x * 3.1, y * 3.1, 8.1)); return ss(n, 0., RIM * (.5 + 1.6 * ss(perlin(x * 2.1, y * 2.1, z * 2.1 + 7.), -.1, .5))) * ss(up, low, low + .05) * ss(1 - up, 0., .2), g, 1 - (1 - ss(b, -.45 * LOSS, .45 * LOSS)) * ss(up, .12, .5) # hard rims here, torn ones there, and a floor that is almost flat
@nb.njit(inline='always', **J)
def belly(x, y, c, k): return 1 - min(1., abs(perlin(x / c + 7.3 * k, y / c - 3.1 * k, 1.7 * k)) * 1.9) # round downwards, with creases between
@nb.njit(**J)
def sheet(x, y, z, px, A, B):          # one closed cover: round bellies below, thick and thin places, torn scraps under it
    if z >= z1: return 0., -1., 1.
    if z < z0:
        if SCRAPS <= 0 or z < z0 - .34: return 0., -LOSS - 2 * max(.02, z0 - z if SCRAPS <= 0 else z0 - .34 - z), 1.
        n = perlin(x * .8, y * .8, 5.) * .9 + perlin(x * 2.3, y * 1.9, z * 3.) * .75 - .62 + SCRAPS * .5 - 1.3 * ((z - z0) / .34 + .45) ** 2; f = 1.; a = .55
        if n < -.5: return 0., -LOSS - .08, 1.
        for k in range(5):
            w = ss(.16 / f / px, 1.2, 3.5)
            if w <= 0: break
            n += (abs(perlin(x * 6.3 * f + 3.1 * k, y * 6.3 * f, z * 7.5 * f + k)) * 1.6 - .36) * a * w; f *= 1.95; a *= .62
        return .17 * ss(n, 0., .6), 0., 1.
    up = (z - z0) / (z1 - z0); wx = x + .16 * perlin(x * 1.3, y * 1.3, 2.2); wy = y + .16 * perlin(x * 1.3, y * 1.3, 6.4); low = .46 - .26 * belly(wx, wy * .75, HEAP * .8, 1) - .13 * belly(wx, wy * .85, HEAP * .36, 2) * (.4 + .6 * belly(wx, wy, HEAP * 1.9, 9)); c = HEAP * .17; a = .1275
    if up < low - .16: return 0., -LOSS - max(.02, (low - .16 - up) * (z1 - z0)), 1.
    for k in range(4 if up < low + .30 else 0):
        w = ss(c / px, 1.2, 3.5)
        if w <= 0: break
        low -= a * (abs(perlin(wx / c + 5.1 * k, wy / c, z / c * .7 + k)) * 1.6 - .36) * w; c *= .5; a *= .60
    return ss(up - low, 0., RIM) * ss(1 - up, 0., .3) * (SHEET + (1 - SHEET) * ss(lump(x, y, z, A, B), -.8, 1.3) ** 1.3), 0., 1.
cloud, LOW, DONE, STEP, STEPS = (sheet, z0 - (.34 if SCRAPS else 0), .02, .013, 2) if SHEET else (single, z0, .004, .008, 5)

@nb.njit(parallel=True, **J)
def shade(G, R, d, dz):                # for each cube of a grid: how much cloud lies towards the sun (0), above (1) and below (2)
    nx, nz = G.shape[0], G.shape[2]; D = np.zeros((nx, nx, nz), np.float32); O = np.zeros((nx, nx, nz, 3), np.float32); sh = dz * cs / sn / d; ds = dz / sn
    for i in nb.prange(nx):
        for j in range(nx):
            for k in range(nz): up = (k + .5) / nz; D[i, j, k] = THICK * (ss(G[i, j, k], -.02, .10) * ss(up, 0., .05) * ss(1 - up, 0., .2) if SHEET <= 0 else sheet((i + .5) * d - R, (j + .5) * d - R, z0 + (k + .5) * dz, d, G, G)[0])
    for i in nb.prange(nx):
        for k in range(nz - 2, -1, -1):
            for j in range(nx):
                v = j + sh; a = int(v); f = v - a; O[i, j, k, 1] = O[i, j, k + 1, 1] + .5 * dz * (D[i, j, k] + D[i, j, k + 1])
                if a + 1 < nx: O[i, j, k, 0] = (O[i, a, k + 1, 0] + .5 * ds * D[i, a, k + 1]) * (1 - f) + (O[i, a + 1, k + 1, 0] + .5 * ds * D[i, a + 1, k + 1]) * f + .5 * ds * D[i, j, k]
        for j in range(nx):
            for k in range(1, nz): O[i, j, k, 2] = O[i, j, k - 1, 2] + .5 * dz * (D[i, j, k] + D[i, j, k - 1])
    return O
@nb.njit(inline='always', **J)
def phase(c, g): return (1 - g * g) / (4 * math.pi * (1 + g * g - 2 * g * c) ** 1.5) # how much light goes on in which direction
@nb.njit(parallel=True, **J)
def picture(W, H, rows, spp, A, B, OA, OB, out, clear, far): # out: light of the sun (0), from above (1) and from below (2); clear: what is seen through the clouds; far: how far away they are
    for q in nb.prange(len(rows)):
        j = rows[q]; pw = 2 * math.pi / W
        for i in range(W):
            l0 = l1 = l2 = tt = dd = ww = 0.
            for s in range(spp):
                r1 = (i * .7548776662 + j * .5698402910 + s * .6180339887) % 1.; r2 = (i * .5698402910 + j * .7548776662 + s * .3819660113 + .5) % 1.; r3 = (52.9829189 * ((i * .06711056 + j * .00583715 + s * .317) % 1.)) % 1.; el = math.pi * (.5 - (j + r1) / H * .529); az = ((i + r2) / W * 2 - 1) * math.pi
                if el < .012: tt += 1; continue
                dx, dy, dz = math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el); c = dy * cs + dz * sn; t, end, T = LOW / dz, min(z1 / dz, 50.), 1.; t += r3 * max(STEP, t * pw * 1.5); ph = (phase(c, .85) * .8 + phase(c, -.1) * .2, phase(c, .51), phase(c, .306), phase(c, .18), phase(c, .11))
                while t < end and T > DONE:
                    px = t * pw; st = max(STEP, px * 1.5); x, y, z = dx * t + DX, dy * t + DY, dz * t; D, g, free = cloud(x, y, z, px, A, B)
                    if g < -LOSS: t += max(st, (-LOSS - g) * .25); continue
                    if D <= 0: t += st; continue
                    near = max(abs(x), abs(y)) < 12.3; tau = 0.; h = .010; e = h * .5
                    for k in range(STEPS): tau += cloud(x, y + cs * e, z + sn * e, max(px, h * .8), A, B)[0] * THICK * h; e += h * .5; h *= 1.6; e += h * .5 # the first hundred metres towards the sun with all their buds, the rest from the grid
                    e -= h * .5; yy, zz = y + cs * e, z + sn * e; f = lambda y, z, k: at(OA[..., k], 12.8, .032, .025, x, y, z) if near else at(OB[..., k], 51.2, .1, .05, x, y, z)
                    if zz < z1: tau += f(yy, zz, 0)
                    sun = 0.; a = 1.
                    for o in range(5): sun += ph[o] * math.exp(-a * tau) * (1 if o == 0 else .55 + .45 * free); a *= .45 # light that was turned around often gets deeper into a cloud and comes from all sides
                    a = 1 - math.exp(-D * THICK * st); w = T * a; k = .11 if SHEET > 0 else .16; crease = 1. if SHEET > 0 else (.35 + .65 * math.exp(-max(0., g) * 7)) * (.5 + .5 * free); l0 += w * sun; l1 += w / (1 + k * f(y, z, 1)) * crease; l2 += w / (1 + k * f(y, z, 2)) * (.6 if z < z0 else crease); dd += w * t; ww += w; T *= 1 - a; t += st
                tt += T
            out[j, i, 0] = l0 / spp; out[j, i, 1] = l1 / spp; out[j, i, 2] = l2 / spp; clear[j, i] = tt / spp; far[j, i] = dd / ww if ww > 0 else 50.
@nb.njit(parallel=True, **J)
def wisps(H, W):                       # thin ice clouds nine kilometres up, drawn out by the wind: how much of the sky behind they hide
    o = np.zeros((H, W), np.float32)
    def h(i, j, k): n = (i * 374761393 + j * 668265263 + k * 974711 + 483483) & 0x7fffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0x7fffffff; return ((n ^ (n >> 16)) & 0xffff) / 65535.
    def v(x, y, k): i, j = math.floor(x), math.floor(y); x -= i; y -= j; i, j = int(i), int(j); x = x * x * x * (x * (x * 6 - 15) + 10); y = y * y * y * (y * (y * 6 - 15) + 10); return (h(i, j, k) * (1 - x) + h(i + 1, j, k) * x) * (1 - y) + (h(i, j + 1, k) * (1 - x) + h(i + 1, j + 1, k) * x) * y
    for r in nb.prange(H):
        el = math.pi * (.5 - (r + .5) / H * .529)
        for q in range(W if el > .05 else 0):
            az = ((q + .5) / W * 2 - 1) * math.pi; d = 9. / math.tan(el); x, y = math.sin(az) * d, math.cos(az) * d; a = x * .87 + y * .5; b = -x * .5 + y * .87; wx = v(a * .05, b * .05, 1) * 9; wy = v(a * .05, b * .05, 2) * 9; s = 0.; m = .5; f = 1.
            for k in range(6): s += m * v((a + wx) * .045 * f, (b + wy) * .22 * f, 3 + k); m *= .55; f *= 2.05
            o[r, q] = ss(s * .9 + (v(a * .018, b * .03, 20) * .6 + v(a * .05, b * .07, 21) * .4) * .55, .76, 1.10) * min(1., max(0., (el - .06) / .25))
    return o

if __name__ == '__main__':
    from PIL import Image
    OA, OB = shade(G1, *NEAR), shade(G2, *FAR); say('shade'); out, clear, far = np.zeros((H, W, 3), np.float32), np.ones((H, W), np.float32), np.zeros((H, W), np.float32); picture(W, H, np.random.default_rng(1).permutation(H), SPP, G1, G2, OA, OB, out, clear, far); say(KIND, W, H, SPP, 'clear %.2f' % clear.mean())
    air = np.load(f'{DIR}/air_{KIND}.npz')['c'].astype(np.float32); h = len(air); up = 90 - (np.arange(h) + .5) / h * .529 * 180; w = np.cos(np.radians(up)); mean = lambda s: (air[s] * w[s][:, None, None]).sum((0, 1)) / (w[s].sum() * air.shape[1]); above, side = mean(up > 25), mean((up > 2) & (up <= 25)); sun = np.float32(S['sun']); lum = np.float32([.2126, .7152, .0722])
    A = haze = np.dstack([np.asarray(Image.fromarray(air[..., k]).resize((W, H), Image.BICUBIC)) for k in range(3)]); top = above * .55 + side * .25; below = side * .30 + (above * .6 + side * .4 + sun * .17 / math.pi) * np.float32((.07, .075, .04))
    if SHEET: grey = lambda c, *t: np.float32(t) * float(c @ lum); k = KIND == 'rain'; top = grey(top + sun * sn / math.pi * (1.1 if k else .6), *((.97, 1, 1.05) if k else (1, 1, 1.02))); below = top * (.22 if k else .34); haze = top * (.34 if k else .5); sun = grey(sun, *((1.02, 1, .96) if k else (1.06, 1, .90))) # under a closed cover everything is grey: what comes through it, what the ground sends back, and the haze
    if S['high']: j, i = np.mgrid[0:H, 0:W].astype(np.float32); el = np.pi * (.5 - (j + .5) / H * .529); c = np.cos(el) * np.cos(((i + .5) / W * 2 - 1) * np.pi) * cs + np.sin(el) * sn; k = wisps(H, W)[..., None] * S['high']; A = A * (1 - k) + k * (sun * (.10 + .35 * phase(c, .55)[..., None]) + side * .5)
    light = out[..., :1] * sun + out[..., 1:2] * top + out[..., 2:3] * below; keep = np.exp(-far[..., None] * np.float32(S['haze'])); c = A * clear[..., None] + light * keep + haze * (1 - keep) * (1 - clear[..., None])
    np.savez(f'{DIR}/sky_{KIND}.npz', c=c.astype(np.float16), **({'a': (1 - clear).astype(np.float16)} if KIND == 'night' else {})); say('mean', c.mean((0, 1))) # a: how much of the stars the clouds hide
