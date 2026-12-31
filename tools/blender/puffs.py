# The clouds of dust for dust.py: how thick the dust is at each place, 32 moments of three kinds. Only numpy, so that it can also be looked at on its own:
#   python tools/blender/puffs.py <picture.png> [cells]      every fourth moment of all three, without light
# The dust starts as a heap of balls and is carried along by whirls of several sizes. Every place looks back along the way of the air to where its dust came from, so that nothing gets blurred on the way.
import math, sys
import numpy as np
from clouds import noise, ss
FRAMES = 32
# what throws it up: a wheel that rolls, a wheel that slides, a car that lands. ball: x y z r; roll: how strongly the middle rises and the rim falls
KIND = [dict(balls=((0, 0, 0, .34), (.27, .1, .20, .21), (-.25, -.1, .12, .24), (.05, .2, .32, .18), (-.12, -.2, -.2, .22), (.24, -.12, -.16, .20)), roll=1., lean=0, seed=3),
        dict(balls=((-.46, 0, -.16, .20), (-.20, .06, -.08, .27), (.10, -.05, .02, .27), (.36, .04, .12, .22), (.56, -.04, .22, .14), (-.06, .1, .22, .16)), roll=.7, lean=.5, seed=11),
        dict(balls=((0, 0, -.06, .27), (.36, 0, -.10, .23), (-.38, .06, -.12, .24), (.08, .36, -.1, .22), (0, -.38, -.08, .22), (.24, -.2, .12, .17), (-.2, .16, .16, .18)), roll=1.3, lean=0, seed=29)]

def puffs(kind, N):                    # yields the grid of each moment; and before that the places of its cells
    K = KIND[kind]; R = 1.1; ax = (np.arange(N) + .5) / N * 2 * R - R; d = ax[1] - ax[0]; yield ax; X = np.stack(np.meshgrid(ax, ax, ax, indexing='ij'), -1).astype(np.float32); x, y, z = (X[..., k] for k in range(3))
    def curl(cell, seed):              # a flow without sources: the turn of a random field
        p = [noise(seed + i, cell, (ax + 9 * i, ax, ax + 1.5)) for i in range(3)]; g = [np.gradient(q, d) for q in p]; return np.stack([g[2][1] - g[1][2], g[0][2] - g[2][0], g[1][0] - g[0][1]], -1) * cell
    def at(F, P):                      # the value of a grid at any place
        u = np.clip((P + R) / d - .5, 0, N - 1.001); i = u.astype(np.int32); f = u - i; G = F.reshape(N ** 3, -1); q = (i[..., 0] * N + i[..., 1]) * N + i[..., 2]; w = [(1 - f[..., k], f[..., k]) for k in range(3)]
        return sum(G[q + (a * N + b) * N + c] * (w[0][a] * w[1][b] * w[2][c])[..., None] for a in (0, 1) for b in (0, 1) for c in (0, 1))
    V = [(curl(c, 100 * K['seed'] + 10 * k), curl(c, 100 * K['seed'] + 10 * k + 5), w) for k, (c, w) in enumerate(((.60, .7), (.33, 1.3), (.18, 2.2)))]; power = (.0060, .0066, .0046)
    rho = np.hypot(x, y) + 1e-6; e = np.exp(-(rho ** 2 + (z * 1.1) ** 2) / .60 ** 2); up = (2 - 2 * rho ** 2 / .60 ** 2) * e; out = 2 * z * 1.21 / .60 ** 2 * rho * e; ring = np.stack([out * x / rho, out * y / rho, up], -1) * .013 * K['roll']; ring[..., 0] += .010 * K['lean'] * z
    lump = sum(noise(900 + K['seed'] * 10 + k, c, (ax, ax, ax + 1.5)) * a for k, (c, a) in enumerate(((.30, .15), (.15, .11), (.075, .07), (.04, .035)))); full = np.full(X.shape[:3], 9., np.float32)
    for a, b, c, r in np.array(K['balls']) * 1.45: q = np.sqrt((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) - r; h = np.clip(.5 + .5 * (full - q) / .12, 0, 1); full = full * (1 - h) + q * h - .12 * h * (1 - h)
    full = (full + lump)[..., None]; FROM = X.copy(); rim = ss(R - np.abs(X).max(-1), 0, .12)
    for i in range(FRAMES):
        t = i / (FRAMES - 1)
        if i: slow = 1 / (1 + 1.6 * t); FROM = at(FROM, X - (sum((a * math.cos(w * t * 3) + b * math.sin(w * t * 3)) * k for (a, b, w), k in zip(V, power)) * 1.6 + ring * 1.2) * slow)
        b = -at(full, FROM)[..., 0]; D = (ss(b - .05 * t, -.02, .24 + .10 * t) * (1 - .35 * t) + .16 * ss(b, -.26, .16)) * rim; D[D < .004] = 0; yield D.astype(np.float32)   # it thins out from the rim inwards

if __name__ == '__main__':
    from PIL import Image
    rows = []; N = int(sys.argv[2]) if len(sys.argv) > 2 else 72
    for k in range(3): g = puffs(k, N); ax = next(g); rows.append(np.hstack([np.kron((1 - np.exp(-D.sum(1) * (ax[1] - ax[0]) * 9)).T[::-1], np.ones((2, 2))) for i, D in enumerate(g) if i % 6 == 0]))
    Image.fromarray((np.vstack(rows) * 255).astype(np.uint8)).save(sys.argv[1])
