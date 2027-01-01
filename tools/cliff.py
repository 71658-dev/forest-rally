# Makes src/cliff.webp and src/cliff_n.webp: a face of broken rock, 6.4 m wide and high, that repeats without a seam, for the walls beside the mountain road.
# Blasted rock parts along planes. So the shape is made of flat faces of many sizes, each tilted its own way, with steps and cracks where they meet, worn by the weather. In the second picture red and green
# are the direction of the surface and blue its height, as in the other pictures of the ground. Needs numpy, scipy and Pillow: python3 tools/cliff.py, then python3 tools/starters.py cliff cliff_n
import numpy as np
from pathlib import Path
from PIL import Image
from scipy.ndimage import gaussian_filter, distance_transform_edt
from scipy.spatial import cKDTree
N = 1024; SIZE = 6.4; r = np.random.default_rng(12); yy, xx = np.mgrid[0:N, 0:N] / N; blur = lambda a, s: gaussian_filter(a, s, mode='wrap'); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(power, lo=1, seed=0):  # clouds that repeat; power: how much less the small parts have
    q = np.random.default_rng(seed); f = np.fft.fftfreq(N, 1 / N); k = np.hypot(f[:, None], f[None]); k[0, 0] = 1; a = np.fft.ifft2(np.fft.fft2(q.normal(size=(N, N))) * np.where(k < lo, 0, k ** -power)).real; return a / a.std()
def faces(n, tilt, jump, flat, seed, bend=.012):  # n cells, taller or wider by flat; each a plane with its own tilt and its own height
    q = np.random.default_rng(seed); p = q.random((n, 2)); t = np.concatenate([p + (a, b) for a in (-1, 0, 1) for b in (-1, 0, 1)]); x = xx + noise(1.7, 2, seed + 50) * bend; y = yy + noise(1.7, 2, seed + 51) * bend
    d, i = cKDTree(t * (1, flat)).query(np.stack([x, y * flat], -1).reshape(-1, 2), k=2); c = t[i[:, 0]]; k = i[:, 0] % n; g = q.normal(0, tilt, (n, 2)); h = q.normal(0, jump, n); u = np.stack([x, y], -1).reshape(-1, 2) - c
    return (h[k] + (g[k] * u).sum(1)).reshape(N, N), (d[:, 1] - d[:, 0]).reshape(N, N), k.reshape(N, N)
# big blocks, the pieces they broke into, small chips; heights in metres
h1, e1, k1 = faces(26, 1.5, .17, 1.35, 1); h2, e2, k2 = faces(150, 1.1, .055, 1.7, 2); h3, e3, k3 = faces(1100, .9, .014, 1.4, 3, .006); layers = .035 * np.sin((yy * 9 + xx * 2 + noise(1.8, 1, 9) * .16) * 2 * np.pi)
h = h1 + h2 + h3 * ss(-.6, .9, noise(1.5, 2, 5)) + layers + noise(1.55, 6, 6) * .011 + noise(.9, 40, 7) * .0022; h -= .05 * np.exp(-(e1 / .006) ** 2) + .022 * np.exp(-(e2 / .004) ** 2); h = blur(h, .7)
d = SIZE / N; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 / d; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 / d; soft = 1 / np.sqrt(1 + (gx ** 2 + gy ** 2) * .55); nx, ny = -gx * soft, -gy * soft; l = np.sqrt(1 + nx ** 2 + ny ** 2); nx, ny = nx / l, ny / l
hollow = sum(np.clip((blur(h, s) - h) / (s * d * k), -1, 1.6) * w for s, k, w in ((3, .5, .30), (9, .6, .34), (28, .7, .36))); open_ = np.clip(1 - .75 * np.clip(hollow, 0, 1.2), .16, 1); low = (h - h.min()) / (h.max() - h.min())
# grey rock with warmer and darker faces, rust that water has left below the cracks, pale lichen on what stands out
base = np.array([.255, .232, .200]); own = lambda k, a, s: np.random.default_rng(s).normal(0, a, 5000)[k]; tone = np.exp(own(k1, .16, 1) + own(k2, .13, 2) + own(k3, .07, 3) + noise(1.2, 8, 11) * .07 + noise(.5, 60, 12) * .06)
c = base * tone[..., None]; warm = ss(.2, 1.6, noise(1.6, 2, 13) + own(k1, .5, 4))[..., None]; c = c * (1 - warm) + c * np.array([1.22, 1.0, .74]) * warm
rust = blur(np.exp(-(e1 / .010) ** 2), 1); rust = np.max([np.roll(rust, s, 0) * (1 - s / 90) for s in range(0, 90, 6)], 0) * ss(.0, 1.3, noise(1.3, 4, 14)); c = c * (1 - .5 * rust[..., None]) + np.array([.20, .118, .062]) * .5 * rust[..., None]
lichen = ss(1.0, 1.7, noise(1.1, 14, 15) + (low - .5) * 1.5)[..., None] * .55; c = c * (1 - lichen) + np.array([.40, .41, .33]) * lichen; c = c * (.30 + .70 * open_[..., None] ** 1.2)
to = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.clip(v, 0, 1) ** (1 / 2.4) - .055); out = Path(__file__).resolve().parents[1] / 'src'; pic = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1'))
height = np.clip(.5 + (h - blur(h, 60)) / .55 - .18 * np.clip(hollow, 0, 1), 0, 1); A, B = pic(to(c)), pic(np.dstack([nx * .5 + .5, ny * .5 + .5, height]))
A.save(out / 'cliff.webp', quality=80, method=6); B.save(out / 'cliff_n.webp', quality=86, method=6)
print({p.name: p.stat().st_size // 1024 for p in sorted(out.glob('cliff*'))}, 'mean colour', c.reshape(-1, 3).mean(0).round(3))
