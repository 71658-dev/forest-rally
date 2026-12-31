# The shape of the clouds for sky.py, as grids of small cubes: how thick they are at each place, 0 to 1. Only numpy, so that it can also be looked at on its own:
#   python tools/blender/clouds.py <picture.png> [dusk night fog rain]      the clouds seen from the ground, without any light, in some seconds
import sys
import numpy as np
# base, top: km; cover: how much of the sky they fill; heap: how far apart, km; rise: how fast they get narrower towards the top; edge: how soft their rims are; seed: which part of the endless sky
SHAPE = dict(dusk=dict(base=1.25, top=2.7, cover=.58, heap=1.15, rise=.75, edge=.10, bud=.40, seed=3), night=dict(base=1.7, top=2.5, cover=.53, heap=1.3, rise=.6, edge=.22, bud=.30, seed=12),
             fog=dict(base=.45, top=.95, cover=.5, heap=.9, rise=0, edge=.45, bud=.16, seed=23, sheet=.30), rain=dict(base=.75, top=1.55, cover=.5, heap=1.1, rise=0, edge=.30, bud=.42, seed=37, sheet=.22)) # sheet: one closed cover, so thick where it is thinnest
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def noise(seed, cell, axes):           # soft random hills and hollows, about -1 to 1, cell km apart; the same at the same place whatever the grid. The finest repeat after 256 cells, or their numbers would fill the memory
    n = [min(256, int(128 / cell) + 24)] * 2 + [min(64, int(4 / cell) + 12)]; g = np.random.default_rng(seed).uniform(-1, 1, n).astype(np.float32)
    for ax, a in enumerate(axes):
        x = np.asarray(a) / cell + (64 / cell + 8.37 if ax < 2 else 5.19); i = np.floor(x).astype(int); f = (x - i).astype(np.float32); w = (((-.5 * f + 1) * f - .5) * f, (1.5 * f - 2.5) * f * f + 1, ((-1.5 * f + 2) * f + .5) * f, (.5 * f - .5) * f * f)
        g = np.moveaxis(g, ax, -1); g = sum(np.take(g, (i + d - 1) % n[ax], -1) * w[d] for d in range(4)); g = np.moveaxis(g, -1, ax)
    return g

def cloud(kind, R, d, hole=0, part=slice(None)): # a square of 2 R km around the viewer, cubes of d km; hole: what the finer grid holds; part: only these rows. Returns the grid and the axes
    S = SHAPE[kind]; z0, z1 = S['base'], S['top']; dz = min(d, .03); ax = np.arange(-R, R, d) + d / 2; az = np.arange(z0, z1, dz) + dz / 2; row = ax[part]; axes, flat = (row, ax, az), (row, ax, [0.]); up = ((az - z0) / (z1 - z0)).astype(np.float32); q = lambda k: S['seed'] * 100 + k
    n = noise(q(1), 9, flat) * .45 + noise(q(2), S['heap'] * 2.1, flat) * .42 + noise(q(3), S['heap'], flat) * .62 + noise(q(4), S['heap'] * .5, axes) * .26   # where they stand
    s = 1.
    for k, c in enumerate((.50, .26, .135, .07, .036)):      # buds: round outwards, with sharp creases between them
        if c > d * 1.6: n = n + (np.abs(noise(q(10 + k), c, axes)) - .33) * s * S['bud']; s *= .62
    n = n - up ** 1.3 * S['rise'] - (.5 - S['cover']) * 2.2 - .28; D = ss(n, 0, S['edge']) * ss(up, 0, .05) * ss(1 - up, 0, .2)
    if 'sheet' in S: low = .20 + .30 * np.abs(noise(q(30), S['heap'] * .8, flat)) + .16 * np.abs(noise(q(31), S['heap'] * .33, flat)); D = ss(up - low, 0, .16) * ss(1 - up, 0, .3) * (S['sheet'] + (1 - S['sheet']) * ss(n, -.75, 1.1))
    if hole: D[np.ix_(np.abs(row) < hole, np.abs(ax) < hole, np.ones(len(az), bool))] = 0
    D[D < .004] = 0; return D.astype(np.float32), ax, az

if __name__ == '__main__':
    from PIL import Image
    W, H = 800, 212; az_ = (np.arange(W) + .5) / W * 2 * np.pi - np.pi; el = np.pi * (.5 - (np.arange(H) + .5) / H * .529); out = []
    for kind in sys.argv[2:] or SHAPE:
        T = np.zeros((H, W)); see = el > .03; e = el[see][:, None]
        for R, d, hole in ((9.6, .06, 0), (38.4, .16, 9.6)):
            D, ax, az = cloud(kind, R, d, hole)
            for z, k in zip(az, range(len(az))): r = z / np.tan(e); i = np.floor((r * np.sin(az_) + R) / d).astype(int); j = np.floor((r * np.cos(az_) + R) / d).astype(int); ok = (i >= 0) & (j >= 0) & (i < len(ax)) & (j < len(ax)); T[see] += np.where(ok, D[i.clip(0, len(ax) - 1), j.clip(0, len(ax) - 1), k], 0) * (az[1] - az[0]) / np.sin(e) * 6
        print(kind, 'covers %.2f of the sky' % ((1 - np.exp(-T[see])) * np.cos(e)).mean()); out.append((255 * (.25 + .7 * (1 - np.exp(-T)))).astype(np.uint8)); out[-1][-1] = 255
    Image.fromarray(np.vstack(out)).save(sys.argv[1])
