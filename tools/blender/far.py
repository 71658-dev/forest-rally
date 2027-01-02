# The far pictures of the trees (src/trees.webp, trees2.webp), taken from their near models (src/near.json, near2.json), so that
# each bough has its own light and stands out from those behind it. The golden broadleaf (kind 7) is wider than high, so its
# 8 directions lie in the last quarter of trees.webp as 4 x 2 wide pictures; all others have 8 narrow ones side by side.
# It packs the old pictures again, so start from those of the last commit, from the root of the repository:
#   python3 tools/blender/far.py [folder for the results]
import json, os, sys
import numpy as np
from PIL import Image
SRC, OUT = 'src', sys.argv[1] if len(sys.argv) > 1 else 'src'
SIZE = {'near': [[19.13, 7.19], [14.18, 6.56], [14.64, 7.24], [8.87, 6.01], [20.6, 9.45], [17.71, 8.84], [9.04, 5.94], [4.6, 5.94]], 'near2': [[19, 7.4], [15.5, 7], [17.5, 7], [6.4, 6.6]]} # TREE and GROWN in src/plants.js
S = 4                                  # a picture is drawn S times as large
def pick(job):                         # what the functions below work with: one tree
    global H, W, K, TW, TH, D, C, N, NW, SET
    SET, K, _ = job; H, W = SIZE[SET][K]; TW, TH = (576, 320) if (SET, K) == ('near', 7) else (288, 640); J = json.load(open(f'{SRC}/{SET}.json')); D = J['k'][K]
    C = rd(f'{SET}.webp'); C = np.dstack([lin(C[..., :3]), C[..., 3]]); N = rd(f'{SET}_n.webp')[..., :3]; NW = N.shape[1] / C.shape[1]
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
rd = lambda f: np.asarray(Image.open(f'{SRC}/{f}').convert('RGBA'), np.float32) / 255

def quads():                           # middle, half axes, place in the picture; the stems as strips of short cards that face the viewer
    for c in D['c']: yield np.array(c[:3]), np.array(c[3:6]), np.array(c[6:9]), c[9:], 0
def blur(a, r):                        # running mean, twice, both ways
    for _ in range(2):
        for ax in (0, 1):
            p = np.concatenate([np.repeat(np.take(a, [0], ax), r + 1, ax), a, np.repeat(np.take(a, [-1], ax), r, ax)], ax); s = np.cumsum(p, ax, dtype=np.float64)
            n = a.shape[ax]; a = ((np.take(s, range(2 * r + 1, 2 * r + 1 + n), ax) - np.take(s, range(0, n), ax)) / (2 * r + 1)).astype(np.float32)
    return a

def view(i):
    w, h = TW * S, TH * S; sx, sy = w * .976 / W, h * .992 / H; X = lambda x: w / 2 + x * sx; Y = lambda y: h * .996 - y * sy
    a = i * np.pi / 4; to = np.array([np.sin(a), 0, np.cos(a)]); rt = np.array([np.cos(a), 0, -np.sin(a)])
    Z = np.full((h, w), -1e9, np.float32); col = np.zeros((h, w, 3), np.float32); nor = np.zeros((h, w, 3), np.float32); occ = np.zeros((h, w), np.float32); wood = np.zeros((h, w), np.float32)
    def put(o, r, u, box, stem):
        m = np.array([[r @ rt * sx, u @ rt * sx], [-r[1] * sy, -u[1] * sy]]); d = np.linalg.det(m)
        if abs(d) < 4: return
        cx, cy = X(o @ rt), Y(o[1]); ex = np.abs(m[0]).sum(); ey = np.abs(m[1]).sum(); x0, x1, y0, y1 = max(0, int(cx - ex)), min(w, int(cx + ex) + 2), max(0, int(cy - ey)), min(h, int(cy + ey) + 2)
        if x0 >= x1 or y0 >= y1: return
        gx, gy = np.meshgrid(np.arange(x0, x1) + .5 - cx, np.arange(y0, y1) + .5 - cy); inv = np.linalg.inv(m); s = inv[0, 0] * gx + inv[0, 1] * gy; t = inv[1, 0] * gx + inv[1, 1] * gy; ok = (np.abs(s) < 1) & (np.abs(t) < 1)
        px = np.clip((box[0] + box[2] * (s + 1) / 2), 0, C.shape[1] - 1).astype(int); py = np.clip(box[1] + box[3] * (1 - t) / 2, 0, C.shape[0] - 1).astype(int); c = C[py, px]; ok &= c[..., 3] > .45
        z = o @ to + s * (r @ to) + t * (u @ to); zz = Z[y0:y1, x0:x1]; ok &= z > zz
        rn, un = r / np.linalg.norm(r), u / np.linalg.norm(u); q = N[(py * NW).astype(int), (px * NW).astype(int)]
        if stem: nx, ny, nz = s * .95, 0 * s, np.sqrt(np.maximum(.05, 1 - (s * .95) ** 2)); n3 = nx[..., None] * rn + nz[..., None] * to
        else:
            nx, ny = q[..., 0] * 2 - 1, q[..., 1] * 2 - 1; f = np.cross(rn, un); f = f if f @ to > 0 else -f; n3 = nx[..., None] * rn + ny[..., None] * un + np.sqrt(np.maximum(.05, 1 - nx ** 2 - ny ** 2))[..., None] * f
        n3 = n3 / np.linalg.norm(n3, axis=-1, keepdims=True); p3 = o + s[..., None] * r + t[..., None] * u; rad = np.hypot(p3[..., 0], p3[..., 2]) / (W / 2); e = np.clip((rad - .05) / .7, 0, 1)
        zz[ok] = z[ok]; wood[y0:y1, x0:x1][ok] = stem; col[y0:y1, x0:x1][ok] = c[..., :3][ok]; nor[y0:y1, x0:x1][ok] = np.stack([n3 @ rt, n3[..., 1], n3 @ to], -1)[ok]; occ[y0:y1, x0:x1][ok] = ((.85 if stem else q[..., 2]) * (.6 + .4 * e * e * (3 - 2 * e)))[ok]
    for o, r, u, b, k in quads(): put(o, r, u, b, k)
    bx, by, bw, bh = D.get('b') or (0, 0, 1, 1)
    for st in D.get('s', []):
        far = 0
        for p, q in zip(st, st[1:]):
            p, q = np.array(p), np.array(q); ax = (q[:3] - p[:3]) / 2; L = np.linalg.norm(ax) * 2; side = np.cross(ax, to); nn = np.linalg.norm(side); v = (far / 4) % 1; far += L
            if nn > 1e-5: put((p[:3] + q[:3]) / 2, side / nn * max(.007, (p[3] + q[3]) / 2), ax * 1.04, (bx + 1, by + bh * v * .7, bw - 2, bh * min(.3, L / 4)), 1)
    hit = Z > -1e8; m = hit.astype(np.float32)
    # What lies behind the leaves around it gets less of the sky: compared with the mean depth within about 12 cm and within half a metre.
    z = np.where(hit, Z, 0).astype(np.float32); ao = np.ones_like(z)
    for r, k, a_ in ((int(.10 * sx), .16, .55), (int(.42 * sx), .55, .55)): b = blur(z, r) / np.maximum(blur(m, r), 1e-3); ao *= 1 - a_ * np.clip((b - z) / k, 0, 1)
    occ = occ * (.35 + .65 * ao); dn = lambda x: x.reshape(TH, S, TW, S, -1).mean((1, 3)); al = dn(m[..., None]); k = np.maximum(al, 1e-4)
    return dn(col * m[..., None]) / k, dn(nor * m[..., None]) / k, dn((occ * m)[..., None]) / k, al, dn((wood * m)[..., None]) / k

def spread(c, a):                      # colours run on under the empty parts, so that the smaller levels get no dark rims
    c, k = c * (a > .02), (a > .02).astype(np.float32); out, w = c.copy(), k.copy()
    for r in (1, 3, 9, 27): b = np.dstack([blur(c[..., j], r) for j in range(c.shape[2])]); q = blur(k[..., 0], r)[..., None]; f = (w < .5) & (q > 1e-3); out = np.where(f, b / np.maximum(q, 1e-3), out); w = np.where(f, 1, w)
    return out
def tile(job):
    pick(job); i = job[2]
    c, n, o, a, w = view(i); g = 1 - w * .85 # bark has contrast enough
    e = 3; edge = np.zeros_like(a); edge[e:, e:-e] = 1; a = a * edge; o = np.minimum(1, o * 1.25)
    # Single leaves look every way. Half of that is kept: the rest would only sparkle.
    soft = np.dstack([blur((n * a)[..., j], 5) for j in range(3)]) / np.maximum(blur(a[..., 0], 5)[..., None], 1e-3); n = n * .5 + soft * .8; n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-4)
    # Averaged to this size, the leaves lose most of what sets them apart from one another: give that back.
    k = np.maximum(blur(a[..., 0], 4)[..., None], 1e-3); m = np.dstack([blur((c * a)[..., j], 4) for j in range(3)]) / k; c = np.where(a > .02, np.clip(m + (c - m) * (1 + 1.2 * g), m * .35, 1), c); m = blur((o * a)[..., 0], 4)[..., None] / k; o = np.where(a > .02, np.clip(m + (o - m) * (1 + .8 * g), .05, 1), o)
    return np.dstack([enc(spread(c, a)), a]), spread(np.dstack([n[..., :2] * .5 + .5, o]), a)
def small(im, z):                      # colours weighted by how much is there
    if im.mode == 'RGB': return im.resize(z, Image.LANCZOS)
    q = np.asarray(im, np.float32) / 255; w = q[..., 3:]; f = lambda c: np.dstack([np.asarray(Image.fromarray(c[..., j]).resize(z, Image.BOX if im.width % z[0] == 0 else Image.HAMMING)) for j in range(c.shape[2])])
    t = f(w); u = f(q[..., :3] * w); v = f(q[..., :3]); return Image.fromarray((np.dstack([np.where(t > .02, u / np.maximum(t, .02), v), t]).clip(0, 1) * 255 + .5).astype(np.uint8), 'RGBA')
LIFT, OPENED = np.array((1.10, 1.03, 1.09)), .45 # far conifers: how much brighter than the needles on the near ones, and how open to the sky on the whole, to look the same in the light of the game
def needles(f, k):                     # mean colour of the boughs of a near model
    pick((f, k, 0)); t, w = np.zeros(3), 0
    for o, r, u, b, _ in quads(): p = C[int(b[1]):int(b[1] + b[3]), int(b[0]):int(b[0] + b[2])]; g = np.linalg.norm(r) * np.linalg.norm(u) / (b[2] * b[3]); t += (p[..., :3] * p[..., 3:]).sum((0, 1)) * g; w += p[..., 3].sum() * g
    return t / w
def like(c, n, oc, on, green):         # as bright and as open on the whole as the near model (conifers) or the old pictures (all others), so that the light of the wood stays as it was
    a, b = c[..., 3:], oc[..., 3:]; m = (lin(c[..., :3]) * a).sum((0, 1)) / a.sum(); o = (lin(oc[..., :3]) * b).sum((0, 1)) / b.sum() if green is None else green * LIFT; c = np.dstack([enc((lin(c[..., :3]) * (o / m).clip(.6, 1.6)).clip(0, 1)), a])
    x, y = (n[..., 2:] * a).sum() / a.sum(), (on[..., 2:] * b).sum() / b.sum() if green is None else np.float64(OPENED); print('  colour', o.round(3), 'by', (o / m).round(2), 'open', x.round(2), '->', y.round(2), 'cover', b.mean().round(3), '->', a.mean().round(3)); n = np.dstack([n[..., :2], (n[..., 2:] * min(1.5, y / x)).clip(0, 1)]); return c, n
if __name__ == '__main__':
    from multiprocessing import Pool
    only = [tuple(a.split(':')) for a in os.environ.get('ONLY', '').split()]; os.makedirs(OUT, exist_ok=True)
    for f, name, rows in (('near', 'trees', 4), ('near2', 'trees2', 2)):
        jobs = [(f, k, i) for k in range(len(SIZE[f])) for i in range(8) if not only or (f, str(k)) in only]
        if not jobs: continue
        im = Image.open(f'{SRC}/{name}.webp').convert('RGBA'); nm = Image.open(f'{SRC}/{name}_n.webp').convert('RGB').resize(im.size); BC, BN = (np.asarray(x, np.float32) / 255 for x in (im, nm)); BC, BN, done = BC.copy(), BN.copy(), {}
        with Pool(4) as p:
            for j, r in zip(jobs, p.imap(tile, jobs, 1)): done[j] = r
        for k in sorted({j[1] for j in jobs}):
            wide = (f, k) == ('near', 7); cat = lambda q: np.vstack([np.hstack([done[f, k, i][q] for i in range(r * 4, r * 4 + 4)]) for r in (0, 1)]) if wide else np.hstack([done[f, k, i][q] for i in range(8)])
            y, x = k // 2 * 640, k % 2 * 2304; at = np.s_[y:y + 640, x:x + 2304]; print(name, k); c, n = like(cat(0), cat(1), BC[at], BN[at], needles(f, k) if f == 'near' and k < 7 or f == 'near2' and k < 1 else None); BC[at], BN[at] = c, n
        a = Image.fromarray((BC.clip(0, 1) * 255 + .5).astype(np.uint8), 'RGBA'); b = Image.fromarray((BN.clip(0, 1) * 255 + .5).astype(np.uint8))
        for part, src, q in (('', a, 80), ('_s', a, 74), ('_0', a, 45), ('_n', b, 66), ('_n_s', b, 60), ('_n_0', b, 20)):
            u = f'{name}{part}.webp'; z = Image.open(f'{SRC}/{u}').size; was = os.path.getsize(f'{SRC}/{u}') >> 10; e = src if z == src.size else small(src, z)
            e.save(f'{OUT}/{u}', quality=q, method=6, **(dict(alpha_quality=60 if part == '_0' else 88, exact=True) if src is a else {})); print(' ', u, was, '->', os.path.getsize(f'{OUT}/{u}') >> 10, 'KB')
