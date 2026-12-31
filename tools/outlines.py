# How little of a tree's card has to be drawn: most of it is empty, and each empty spot costs time all the same. For each kind of tree, rows of [height, left, right] (0 to 1)
# that enclose what any of its directions shows:   python tools/outlines.py      writes src/outlines.js
# A small picture has blurred edges that reach a little further; plants.js adds a point or two of the screen for them. Run this again when trees.webp or trees2.webp have changed.
import itertools, os
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy.optimize import linprog
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src'); ROWS = 5; H, W = 160, 100
def seen(name, rows, kinds, wide=None):  # 16 pictures in a row, 8 directions each; see VERT in plants.js. wide: this kind has them in two rows of four
    a = np.asarray(Image.open(f'{SRC}/{name}').convert('RGBA'))[..., 3].astype(np.float32) / 255; h, w = a.shape[0] // rows, a.shape[1] // 16; out = []
    for s in range(kinds):
        m = np.zeros((H, W), bool)
        for v in range(8):
            x, y, cw, ch = (s % 2 * 8 + v) * w, s // 2 * h, w, h
            if s == wide: x, y, cw, ch = (s % 2 * 8 + v % 4 * 2) * w, s // 2 * h + v // 4 * (h // 2), 2 * w, h // 2
            m |= np.asarray(Image.fromarray((a[y:y + ch, x:x + cw] > .30).astype(np.float32)).resize((W, H), Image.BOX)) > .02
        out.append(m[::-1])  # from the ground up
    return out
def fit(m):
    ys = np.arange(H); any_ = m.any(1); L = np.where(any_, m.argmax(1) / W, .5); R = np.where(any_, 1 - m[:, ::-1].argmax(1) / W, .5); lo, hi = ys / H, (ys + 1) / H; grid = np.linspace(0, 1, 21); best = None
    top = (np.nonzero(any_)[0].max() + 1) / H
    for mid in itertools.combinations(grid[1:-1], ROWS - 2):
        b = np.array([0, *mid, top])
        if mid[-1] >= top - .02: continue
        def weights(y): i = np.clip(np.searchsorted(b, y, 'right') - 1, 0, ROWS - 2); t = np.clip((y - b[i]) / (b[i + 1] - b[i]), 0, 1); w = np.zeros((len(y), ROWS)); w[np.arange(len(y)), i] = 1 - t; w[np.arange(len(y)), i + 1] += t; return w
        A = np.r_[weights(lo[any_]), weights(hi[any_])]; area = np.zeros(ROWS); d = np.diff(b); area[:-1] += d / 2; area[1:] += d / 2
        yield_ = []
        for side, lim in ((1, np.r_[R[any_], R[any_]]), (-1, np.r_[L[any_], L[any_]])):  # as narrow as it can be on each side
            q = linprog(area * side, A_ub=-A * side, b_ub=-lim * side, bounds=[(0, 1)] * ROWS, method='highs'); yield_.append(q)
        if any(q.status for q in yield_): continue
        a = yield_[0].fun + yield_[1].fun
        if best is None or a < best[0]: best = (a, b, yield_[1].x, yield_[0].x)
    a, b, l, r = best; e = .004; return a, [[round(float(y), 3), round(max(0, float(x) - e), 3), round(min(1, float(z) + e), 3)] for y, x, z in zip([0, *b[1:-1], min(1, b[-1] + .008)], l, r)]
if __name__ == '__main__':
    out = {}
    for key, name, rows, kinds, wide in (('SCANS', 'trees.webp', 4, 8, 7), ('GROWNS', 'trees2.webp', 2, 4, None)):
        ms = seen(name, rows, kinds, wide); r = list(ProcessPoolExecutor(4).map(fit, ms)); out[key] = [q for _, q in r]; print(name, 'part of the card that is drawn:', ' '.join(f'{a:.2f}' for a, _ in r), '| any direction shows:', ' '.join(f'{m.mean():.2f}' for m in ms))
    rows = lambda l: ',\n  '.join('[' + ', '.join('[' + ', '.join(f'{x:g}' for x in p) + ']' for p in q) + ']' for q in l)
    open(f'{SRC}/outlines.js', 'w', encoding='utf8', newline='\n').write('// Made by tools/outlines.py: for each kind of far tree, rows of [height, left, right] around what its pictures show.\n' + '\n'.join(f'export const {k} = [\n  {rows(v)}\n];' for k, v in out.items()) + '\n')
