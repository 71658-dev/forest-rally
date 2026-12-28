# Puts the pictures from trees.py together as the files the game loads:  python tools/blender/pack.py <folder> [trees|near|shrubs]
import sys, os, json
import numpy as np
from PIL import Image
D = sys.argv[1]; todo = sys.argv[2:] or ['trees', 'near', 'shrubs']; SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src')
TREES = ['spruce', 'birch', 'larch', 'rowan']; SHRUBS = ['juniper', 'willow', 'dwarfbirch', 'bare']
GAIN = dict(spruce=(1.45, 1.75, 1.30), larch=(.78, .86, 1.1), birch=(.86, .92, 1.1), rowan=(.60, .80, 1.1), juniper=(1.25, 1.15, .55), willow=(.50, .60, .75), dwarfbirch=(.62, .72, 1.), bare=(.85, .85, .85))  # set by eye in the light of the game
fit = lambda a, w, h: np.dstack([np.asarray(Image.fromarray(a[..., k].astype(np.float32), 'F').resize((w, h), Image.BOX)) for k in range(a.shape[2])])
def load(name, w, h, kind=''):  # colour + cover, direction + openness, all weighted by the cover
    z = np.load(f'{D}/{name}.npz'); c = z['c'].astype(np.float32); a = np.dstack([c[..., :3] * np.asarray(GAIN.get(kind, (1, 1, 1)), np.float32), c[..., 3:], z['n'][..., :2], z['o'][..., None]]); return fit(a, w, h)
def spread(v, a):  # colours run on into the empty parts, so that small versions of the picture get no dark rims
    if min(a.shape) < 2: return v / np.maximum(a, 1e-6)[..., None]
    h, w = (a.shape[0] + 1) // 2, (a.shape[1] + 1) // 2; p = np.pad(np.dstack([v, a]), ((0, a.shape[0] % 2), (0, a.shape[1] % 2), (0, 0)), mode='edge'); q = (p[::2, ::2] + p[1::2, ::2] + p[::2, 1::2] + p[1::2, 1::2]) / 4; low = spread(q[..., :-1], q[..., -1]); low = np.repeat(np.repeat(low, 2, 0), 2, 1)[:a.shape[0], :a.shape[1]]; k = np.minimum(1, a * 4)[..., None]; return v / np.maximum(a, 1e-6)[..., None] * k + low * (1 - k)
def split(p): a = p[..., 3].clip(0, 1); c = spread(p[..., :3], a).clip(0, 1); n = spread(p[..., 4:], a).clip(0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055); return np.dstack([c, a]), n
def save(name, c, n, q=80, nq=68, half=1): im = Image.fromarray((c * 255 + .5).astype(np.uint8), 'RGBA'); im.save(f'{SRC}/{name}.webp', quality=q, alpha_quality=85, method=6, exact=True); m = Image.fromarray((n * 255 + .5).astype(np.uint8), 'RGB'); m = m.resize((m.width // half, m.height // half), Image.BOX) if half > 1 else m; m.save(f'{SRC}/{name.replace("_s", "")}_n{"_s" if name.endswith("_s") else ""}.webp', quality=nq, method=6); print(name, im.size, os.path.getsize(f'{SRC}/{name}.webp') >> 10, 'KB')
def sheet(names, views, cw, ch, cols):
    rows = -(-len(names) * views // cols); C = np.zeros((rows * ch, cols * cw, 4)); N = np.zeros((rows * ch, cols * cw, 3))
    for i, k in enumerate(names):
        for v in range(views): y, x = divmod(i * views + v, cols); c, n = split(load(f'{k}_{v}', cw, ch, k)); n[..., 2] **= .6 if views == 8 else .7; C[y * ch:(y + 1) * ch, x * cw:(x + 1) * cw] = c; N[y * ch:(y + 1) * ch, x * cw:(x + 1) * cw] = n
    return C, N
if 'trees' in todo: save('trees2', *sheet(TREES, 8, 288, 640, 16)); save('trees2_s', *sheet(TREES, 8, 216, 480, 16))
if 'shrubs' in todo: save('shrubs', *sheet(SHRUBS, 4, 384, 320, 8)); save('shrubs_s', *sheet(SHRUBS, 4, 192, 160, 8))
if 'near' in todo:  # the boughs as flat pictures, and where they hang
    W, CW = 2048, 512; col = [1024, 1024, 0, 0]; put = []; bark = {}
    for i, k in enumerate(TREES): bark[k] = [i * 256, 0, 256, 1024]
    J = {k: json.load(open(f'{D}/{k}.json')) for k in TREES}; pics = sorted(((k, p) for k in TREES for p in J[k]['pics']), key=lambda e: -e[1]['px'][1]); at = {}
    for k, p in pics: h = int(np.ceil((p['px'][1] * (CW - 8) / p['px'][0] + 8) / 4) * 4); c = int(np.argmin(col)); at[k, p['v'], p['side']] = (c * CW + 4, col[c] + 4, CW - 8, h - 8); col[c] += h
    Hh = -(-max(col) // 8) * 8; C = np.zeros((Hh, W, 4)); N = np.zeros((Hh, W, 3)); N[:] = (.5, .5, .8)
    for (k, v, sd), (x, y, w, h) in at.items():
        p = load(f'{k}_b{v}{sd}', w, h, k); p = np.pad(p, ((4, 4), (4, 4), (0, 0))); p[..., 3] = (p[..., 3] * 1.12).clip(0, 1) * (p[..., 3] > .02); c, n = split(p); C[y - 4:y + h + 4, x - 4:x + w + 4] = c; N[y - 4:y + h + 4, x - 4:x + w + 4] = n
    for k, (x, y, w, h) in bark.items():
        c = np.load(f'{D}/{k}_bark.npz')['c'].astype(np.float32).clip(0, 1); g = c.mean(-1) / c.mean(); gx = (np.roll(g, -1, 1) - np.roll(g, 1, 1)) * .35; gy = (np.roll(g, -1, 0) - np.roll(g, 1, 0)) * .35
        C[y:y + h, x:x + w] = np.dstack([np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055), np.ones((h, w))]); N[y:y + h, x:x + w] = np.dstack([(.5 - gx).clip(.15, .85), (.5 + gy).clip(.15, .85), (.62 + .25 * g).clip(.4, .95)])
    save('near2', C, N, 78, 70, 2); K = []; f3 = lambda v: [round(float(v[0]), 3), round(float(v[2]), 3), round(float(-v[1]), 3)]
    for k in TREES:
        j = J[k]; P = {(p['v'], p['side']): p for p in j['pics']}; cards = []
        for i, (v, m, s) in enumerate(j['put']):
            M = np.asarray(m).reshape(3, 4)
            for sd in (('top', 'side') if s > .5 else (('top', 'side')[i % 2],)): p = P[v, sd]; o = M[:, :3] @ p['mid'] + M[:, 3]; cards.append(f3(o) + f3(M[:, 0] * p['size'][0] / 2) + f3(M[:, 1 if sd == 'top' else 2] * p['size'][1] / 2) + list(at[k, v, sd]))
        K.append(dict(c=cards, s=j['stems'], b=bark[k])); print(k, len(cards), 'cards', len(j['stems']), 'stems')
    json.dump(dict(w=W, h=Hh, k=K), open(f'{SRC}/near2.json', 'w'), separators=(',', ':'))
