# The water that a wheel throws out of a puddle (src/water.webp): three handfuls of it, each 16 moments long, while the sheet tears into threads and the threads into drops.
#   python tools/blender/water.py <folder> [kind 0-2]        then: python tools/blender/pack.py <folder> water
# Only numpy, as no fluid solver gets down to single drops in any useful time. A handful is 130 000 drops. All fly with the middle of it, and each a little faster or slower than its neighbours:
# where fast ones overtake slow ones they crowd into threads and knots, as in a real splash. Small drops are held back by the air and stay behind as mist.
# To the right is where it flies; the game stretches the picture 1.6 times in that direction. As with the dust, each moment is lit from six sides, kept apart.
import math, os, sys, time
import numpy as np
from scipy.ndimage import gaussian_filter as soft
FRAMES, PX, DEEP, LONG = 16, 128, 40, 1.6
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# sheet: thin and wide, as from the side of a tyre; jet: narrow, thrown up behind it; burst: when a wheel falls into a deep hole
KIND = [dict(seed=5, flat=.10, wide=.27, long=.33, web=1., mist=.30), dict(seed=17, flat=.16, wide=.18, long=.36, web=.85, mist=.40), dict(seed=31, flat=.22, wide=.30, long=.30, web=1.15, mist=.34)]

def field(rng, q, cell, n=30):         # a smooth random push for every drop: the slope of many waves. 1: neighbours a quarter of a wave apart just meet
    v = np.zeros_like(q)
    for _ in range(n): d = rng.normal(size=3); d /= np.linalg.norm(d); k = d * 2 * math.pi / cell * np.array([.38, 1, .8]) * rng.uniform(.7, 1.4); v += np.cos(q @ k + rng.uniform(0, 2 * math.pi))[:, None] * d * cell / 2 / math.pi * math.sqrt(2 / n)
    return v

def handful(kind, moments=range(FRAMES)):   # yields for each moment the drops: places, how much water each has, and their sort. 0: the torn sheet, 1: mist, the finest, 2: the ones that can be seen one by one, 3: threads
    K = KIND[kind]; rng = np.random.default_rng(K['seed']); n = np.array([60000, 40000, 1900, 30000]); N = n.sum(); sort = np.repeat(np.arange(4), n); S = np.array([K['long'] * LONG, K['wide'], K['flat']]); q = rng.normal(size=(N, 3)) * S * np.where(sort == 1, 1.12, np.where(sort == 2, 1.25, 1))[:, None]
    T = 90; at = rng.normal(size=(T, 3)) * S * .8; way = np.stack([rng.uniform(.5, 1.2, T), rng.normal(size=T) * .16 + at[:, 1] * .9, rng.normal(size=T) * .15], 1); long = rng.uniform(.25, .95, T) * K['long'] / .4; h = rng.integers(0, T, n[3]); f = rng.random(n[3]); bead = rng.random((T, 9))   # a thread thins out towards its end, and gathers in beads on its way
    f = np.where(rng.random(n[3]) < .55, bead[h, rng.integers(0, 9, n[3])] + rng.normal(size=n[3]) * .02, f).clip(0, 1) ** 1.15; bow = rng.normal(size=(T, 3)) * [0, .10, .08]; q[sort == 3] = at[h] + (way * long[:, None])[h] * (f - .25)[:, None] + bow[h] * ((f - .5) ** 2)[:, None]
    q[:, 2] += .5 * q[:, 1] ** 2 - .12 * q[:, 0]; clot = np.exp(1.1 * field(rng, q, .5)[:, 1] / .055 * .7 + .9 * field(rng, q, .22)[:, 1] / .024 * .7).clip(.05, 6)                    # the sheet is bent, and here thick, there thin
    big, mid, fine = (field(rng, q, c) for c in (.95, .40, .17)); own = rng.normal(size=q.shape); u = rng.random(N); m = np.choose(sort, (rng.lognormal(-.3, .8, N) * clot, .75 * clot ** .4, rng.lognormal(0, .7, N) * 9, rng.lognormal(.3, .7, N)))
    for i in moments:
        t = i / (FRAMES - 1); far = K['web'] * (big * (.7 + 1.0 * t) + mid * (.8 + 1.5 * t) + fine * (.7 + 1.5 * t)); p = q * (.84 + .16 * t) + far * np.choose(sort, (1, 1, 1.25 + .3 * t, .55 + .5 * t))[:, None]; p += own * np.choose(sort, (.004 + .035 * t, .03 + .12 * t, .02 + .10 * t, .006 + .02 * t))[:, None]
        p[:, 0] += np.choose(sort, (0, -.45 * u * t, .16 * t * u, .12 * t)); yield t, p, m, sort             # the air holds the mist back; heavy drops run ahead

def grids(kind, moments=range(FRAMES)):    # how much water there is in each cell
    X = np.array([LONG, 1, .8]); N = np.array([PX, PX, DEEP])
    for t, p, m, sort in handful(kind, moments):
        def put(s):
            q, w0 = p[sort == s], m[sort == s]; u = (q / X + 1) / 2 * N - .5; i = np.floor(u).astype(int); f = u - i; D = np.zeros(N.prod())
            for a in range(8): o = np.array([a & 1, a >> 1 & 1, a >> 2]); j = i + o; ok = ((j >= 0) & (j < N)).all(1); w = np.prod(np.where(o, f, 1 - f), 1) * w0; D += np.bincount(np.ravel_multi_index(j[ok].T, N), w[ok], N.prod())
            return D.reshape(N)
        ax = (np.arange(PX) + .5) / PX * 2 - 1; rim = ss(1 - np.abs(ax), 0, .35); rim = (rim[:, None] * rim[None])[..., None]     # nothing may reach the edge of the picture
        k = 1 - .62 * t; yield t, (soft(put(0), (1.1, .45, .5)) * k + soft(put(3), (1.2, .42, .4)) * k + soft(put(1), (2.0 + 2.5 * t, 1.3 + 2.0 * t, 1.5))) * rim, soft(put(2), (1.5, .50, .5)) * rim

def pictures(kind, moments=range(FRAMES)):
    out = np.zeros((len(moments), PX, PX, 7), np.float32)
    for i, (t, body, big) in enumerate(grids(kind, moments)):
        D = (body * .055 + big * .20) * (1 - .45 * t); near = np.cumsum(D[:, :, ::-1], 2)[:, :, ::-1]                 # +z looks at the viewer
        part = np.exp(-(near - D)) * (1 - np.exp(-D)); S = soft(D, 1.5) * .55                                          # water throws the light on rather than back: it gets deep into the cloud
        turn = lambda ax, up: tuple(slice(None, None, -1) if k == ax and up else slice(None) for k in range(3)); reach = lambda ax, up: np.exp(-np.cumsum(S[turn(ax, up)], ax)[turn(ax, up)])
        side = [reach(0, True), reach(0, False), reach(1, True), reach(1, False), reach(2, True), reach(2, False)]      # right, left, up, down, front, back
        glint = big / (np.percentile(big[big > 0], 99) + 1e-9) if (big > 0).any() else big; glint = np.minimum(glint, 1.5)
        for s, L in enumerate(side): out[i, ..., s] = ((L * (.80 if s != 5 else 1.35) + (.5 if s in (0, 1, 2, 5) else .15) * glint) * part).sum(2)
        out[i, ..., 6] = 1 - np.exp(-D.sum(2))
    return out.transpose(0, 2, 1, 3)[:, ::-1]                     # rows from the top down

if __name__ == '__main__':
    d = sys.argv[1]; os.makedirs(d, exist_ok=True); t0 = time.time()
    for k in [int(sys.argv[2])] if len(sys.argv) > 2 else range(3): P = pictures(k); np.savez_compressed(f'{d}/water_{k}.npz', p=P.astype(np.float16)); print(k, f'{time.time() - t0:.0f} s, cover', P[..., 6].mean((1, 2))[::6].round(2), 'brightest', P[..., :6].max((0, 1, 2)).round(2), flush=True)
