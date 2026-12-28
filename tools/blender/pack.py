# Puts the pictures from trees.py together as the files the game loads:  python tools/blender/pack.py <folder> [trees|near|trees2|near2|shrubs|low|bale|rocks|houses|timber]
import sys, os, json
import numpy as np
from PIL import Image
D = sys.argv[1]; todo = sys.argv[2:] or ['trees', 'near', 'trees2', 'near2', 'shrubs']; SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src')
WOOD = ['fir0', 'fir1', 'fir2', 'firy', 'pine0', 'pine1', 'piney', 'aspen']; OWN = dict(fir1='fir0', fir2='fir0', firy='fir0', pine1='pine0', piney='pine0')  # whose boughs a tree wears
TREES = ['spruce', 'birch', 'larch', 'rowan']; LOW = ['dry', 'mixed', 'turf', 'meadowsweet', 'nettle', 'tall', 'bilberry', 'heather', 'bracken', 'seeding']; SHRUBS = ['juniper', 'willow', 'dwarfbirch', 'bare']
GAIN = dict(spruce=(1.45, 1.75, 1.30), larch=(.78, .86, 1.1), birch=(.86, .92, 1.1), rowan=(.60, .80, 1.1), juniper=(1.25, 1.15, .55), willow=(.50, .60, .75), dwarfbirch=(.62, .72, 1.), bare=(.85, .85, .85), dry=(.80, .80, .80), mixed=(.95, 1.02, .95), turf=(.92, 1., .95), tall=(.95, 1.02, .95), seeding=(.90, .88, .85), meadowsweet=(.90, .92, .85), nettle=(.85, .85, .85), bilberry=(.75, .75, .75), heather=(.80, .72, .72), bracken=(.60, .55, .60), aspen=(.66, .56, .60), **{k: (1.15, 1.36, .75) for k in ('fir0', 'fir1', 'fir2', 'firy')}, **{k: (.90, 1., .90) for k in ('pine0', 'pine1', 'piney')})  # set by eye in the light of the game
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
if 'trees' in todo: save('trees', *sheet(WOOD, 8, 288, 640, 16)); save('trees_s', *sheet(WOOD, 8, 216, 480, 16))
if 'trees2' in todo: save('trees2', *sheet(TREES, 8, 288, 640, 16)); save('trees2_s', *sheet(TREES, 8, 216, 480, 16))
if 'shrubs' in todo: save('shrubs', *sheet(SHRUBS, 4, 384, 320, 8)); save('shrubs_s', *sheet(SHRUBS, 4, 192, 160, 8))
if 'low' in todo: save('cards', *sheet(LOW, 4, 384, 256, 8), 80, 70); save('cards_s', *sheet(LOW, 4, 192, 128, 8), 80, 70)
def near(TREES, name, cols):  # the boughs as flat pictures, and where they hang
    CW = 512; W = cols * CW; put = []; bark = {}
    trunks = [k for k in TREES if k not in OWN]; col = [1024 if c * 2 < len(trunks) else 0 for c in range(cols)]
    for i, k in enumerate(trunks): bark[k] = [i * 256, 0, 256, 1024]
    J = {k: json.load(open(f'{D}/{k}.json')) for k in TREES}; pics = sorted(((k, p) for k in TREES for p in J[k]['pics']), key=lambda e: -e[1]['px'][1]); at = {}
    for k, p in pics: h = int(np.ceil((p['px'][1] * (CW - 8) / p['px'][0] + 8) / 4) * 4); c = int(np.argmin(col)); at[k, p['v'], p['side']] = (c * CW + 4, col[c] + 4, CW - 8, h - 8); col[c] += h
    Hh = -(-max(col) // 8) * 8; C = np.zeros((Hh, W, 4)); N = np.zeros((Hh, W, 3)); N[:] = (.5, .5, .8)
    for (k, v, sd), (x, y, w, h) in at.items():
        p = load(f'{k}_b{v}{sd}', w, h, k); p = np.pad(p, ((4, 4), (4, 4), (0, 0))); p[..., 3] = (p[..., 3] * 1.12).clip(0, 1) * (p[..., 3] > .02); c, n = split(p); C[y - 4:y + h + 4, x - 4:x + w + 4] = c; N[y - 4:y + h + 4, x - 4:x + w + 4] = n
    for k, (x, y, w, h) in bark.items():
        c = np.load(f"{D}/{dict(fir0='fir', pine0='pine').get(k, k)}_bark.npz")['c'].astype(np.float32).clip(0, 1); g = c.mean(-1) / c.mean(); gx = (np.roll(g, -1, 1) - np.roll(g, 1, 1)) * .35; gy = (np.roll(g, -1, 0) - np.roll(g, 1, 0)) * .35
        C[y:y + h, x:x + w] = np.dstack([np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055), np.ones((h, w))]); N[y:y + h, x:x + w] = np.dstack([(.5 - gx).clip(.15, .85), (.5 + gy).clip(.15, .85), (.62 + .25 * g).clip(.4, .95)])
    save(name, C, N, 78, 70, 2); K = []; f3 = lambda v: [round(float(v[0]), 3), round(float(v[2]), 3), round(float(-v[1]), 3)]
    for k in TREES:
        j = J[k]; o_ = OWN.get(k, k); P = {(p['v'], p['side']): p for p in J[o_]['pics']}; cards = []
        for i, (v, m, s) in enumerate(j['put']):
            M = np.asarray(m).reshape(3, 4)
            for sd in (('top', 'side') if s > .5 else (('top', 'side')[i % 2],)): p = P[v, sd]; o = M[:, :3] @ p['mid'] + M[:, 3]; cards.append(f3(o) + f3(M[:, 0] * p['size'][0] / 2) + f3(M[:, 1 if sd == 'top' else 2] * p['size'][1] / 2) + list(at[o_, v, sd]))
        K.append(dict(c=cards, s=j['stems'], b=bark[o_])); print(k, len(cards), 'cards', len(j['stems']), 'stems')
    json.dump(dict(w=W, h=Hh, k=K), open(f'{SRC}/{name}.json', 'w'), separators=(',', ':'))
if 'near' in todo: near(WOOD, 'near', 4)
if 'near2' in todo: near(TREES, 'near2', 4)
if 'bale' in todo:  # front, back and top below each other, the two ends beside them; straw in the shade is darker
    C = np.zeros((1024, 1024, 4)); N = np.zeros((1024, 1024, 3)); N[:] = (.5, .5, 1)
    for k, x, y, w, h in (('front', 0, 0, 640, 320), ('back', 0, 336, 640, 320), ('top', 0, 672, 640, 352), ('left', 660, 0, 352, 320), ('right', 660, 336, 352, 320)):
        p = load(f'bale_{k}', w, h); p[..., :3] *= (.42 + .58 * p[..., 6:].clip(0, 1)) * (1.32, 1.15, .92); c, n = split(p); n = n * 2 - 1; n[..., 1] *= -1; n[..., 2] = np.sqrt(np.maximum(.05, 1 - n[..., 0] ** 2 - n[..., 1] ** 2)); C[y:y + h, x:x + w] = c; N[y:y + h, x:x + w] = n * .5 + .5
    save('bale', C, N, 78, 66, 2)
if 'rocks' in todo:  # boulders in 3 x 2 squares, the three wall stones in a column beside them; the shade of the hollows goes into the colour
    C = np.zeros((1280, 2432, 3)); N = np.zeros((1280, 2432, 3)); G = []
    SC, SN = (np.asarray(Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'scan', f)).convert('RGB').resize((1920, 1280), Image.LANCZOS)).astype(np.float32) / 255 for f in ('rock.webp', 'rock_n.webp')); SC = np.where(SC <= .04045, SC / 12.92, ((SC + .055) / 1.055) ** 2.4)
    for k in range(9):
        z = np.load(f'{D}/rock{k}.npz'); x, y, w, h = (k % 3 * 640, k // 3 * 640, 640, 640) if k < 6 else (1920, (k - 6) * 424, 512, 432 if k == 8 else 424); o = fit(z['o'].astype(np.float32), w, h)[..., :1]; c = fit(z['c'].astype(np.float32), w, h) * (SC[y:y + h, x:x + w] * 2 * (.6 + .4 * o.clip(0, 1)) if k < 6 else (.30 + .70 * o.clip(0, 1)) * (.56, .47, .36)); n = fit(z['n'].astype(np.float32), w, h) * 2 - 1; n[..., 1] *= -1; n[..., :2] += SN[y:y + h, x:x + w, :2] * 2 - 1 if k < 6 else 0; n /= np.maximum(1e-6, np.linalg.norm(n, axis=-1, keepdims=True))  # the game counts rows from the top
        c = c.clip(0, 1); C[y:y + h, x:x + w] = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055); N[y:y + h, x:x + w] = n * .5 + .5; r = lambda v, q: [round(float(e) * q) for t in v for e in t] # whole numbers are shorter to write
        G.append([dict(P=r(g['P'], 1000), N=r(g['N'], 99), U=r([((x + u * w) / 2432, (y + v * h) / 1280) for u, v in g['U']], 4096), I=g['I']) for g in json.load(open(f'{D}/rock{k}.json'))])
    Image.fromarray((C * 255 + .5).astype(np.uint8)).save(f'{SRC}/rock.webp', quality=80, method=6); Image.fromarray((N * 255 + .5).astype(np.uint8)).save(f'{SRC}/rock_n.webp', quality=66, method=6); json.dump(G, open(f'{SRC}/rocks.json', 'w'), separators=(',', ':')); print('rocks', *(os.path.getsize(f'{SRC}/{f}') >> 10 for f in ('rock.webp', 'rock_n.webp', 'rocks.json')), 'KB', C.reshape(-1, 3).mean(0) * 255)
    # grain for a look from close by: a small picture that repeats without a seam, slope in red and green, height in blue
    M = 512; g = np.random.default_rng(6); fy, fx = np.meshgrid(np.fft.fftfreq(M) * M, np.fft.fftfreq(M) * M, indexing='ij'); f = np.hypot(fx, fy); band = lambda lo, hi, p: (lambda a: a / a.std())(np.fft.ifft2(np.fft.fft2(g.normal(0, 1, (M, M))) * np.where((f >= lo) & (f < hi), np.maximum(f, 1) ** -p, 0)).real)
    yy, xx = np.mgrid[0:M, 0:M]; d1 = np.full((M, M), 1e9); d2 = d1.copy(); who = np.zeros((M, M))
    for x, y, v in np.c_[g.uniform(0, M, (1500, 2)), g.uniform(0, 1, 1500)]:  # crystals
        R = 34; ix = (np.arange(int(x) - R, int(x) + R)) % M; iy = (np.arange(int(y) - R, int(y) + R)) % M; q = np.ix_(iy, ix); dx = (xx[q] - x + M / 2) % M - M / 2; dy = (yy[q] - y + M / 2) % M - M / 2; d = np.hypot(dx, dy); a, b = d1[q], d2[q]; near = d < a; d2[q] = np.where(near, a, np.minimum(b, d)); who[q] = np.where(near, v, who[q]); d1[q] = np.where(near, d, a)
    e = np.clip((d2 - d1) / 3, 0, 1); pits = np.clip(band(6, 60, 1.) - 1.1, 0, 2); hgt = .30 * band(20, 240, .6) + 1.1 * (who - .5) * e - .5 * (1 - e) - .9 * pits; hgt = hgt / hgt.std(); gx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * .30; gy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * .30; k = 1 / np.sqrt(1 + gx ** 2 + gy ** 2); tone = np.clip(.5 + .13 * hgt + .16 * (who - .5) * (who > .85) * 3, 0, 1); tone += .5 - tone.mean()
    Image.fromarray((np.dstack([.5 - gx * k * .5, .5 - gy * k * .5, tone]).clip(0, 1) * 255 + .5).astype(np.uint8)).save(f'{SRC}/grain.webp', quality=78, method=6); print('grain', os.path.getsize(f'{SRC}/grain.webp') >> 10, 'KB')
if 'houses' in todo:  # the sides of the cabin and the raised hide, and lengths of timber, laid out in rows; the lit window is painted here
    J = json.load(open(f'{D}/houses.json')); S = {k: v for k, v in J['size'].items()}; S['window'] = [208, 184]; W, H = 2048, 1024; C = np.zeros((H, W, 3)); N = np.zeros((H, W, 3)) + (.5, .5, 1.); at = {}; B = 6
    for k, (w, h) in sorted(S.items(), key=lambda e: -e[1][1]):
        w2, h2 = w + 2 * B, h + 2 * B; free = lambda x, y: x + w2 <= W and y + h2 <= H and all(x + w2 <= a - B or a + c + B <= x or y + h2 <= b - B or b + d + B <= y for a, b, c, d in at.values())
        y, x = min((y, x) for x in {0, *(a + c + B for a, b, c, d in at.values())} for y in {0, *(b + d + B for a, b, c, d in at.values())} if free(x, y)); at[k] = (x + B, y + B, w, h)
        if k == 'window':  # curtains to both sides, a lamp behind, a plant on the sill, bars across
            v, u = np.mgrid[0:h, 0:w]; u = u / w; v = v / h; r = np.random.default_rng(3); glow = .30 + .95 * np.exp(-((u - .56) ** 2 + (v - .36) ** 2 * .8) / .07); fold = .80 + .20 * np.sin(u * 70 + 2 * np.sin(v * 4)); edge = .24 - .10 * v ** 2; cur = np.minimum(1, np.maximum(0, np.maximum(edge - u, u - 1 + edge) * 60)); val = np.minimum(1, np.maximum(0, (.13 + .02 * np.sin(u * 44) - v) * 60)); cur = np.maximum(cur, val); c = glow[..., None] * (1, .60, .25); c = c * (1 - cur[..., None]) + cur[..., None] * fold[..., None] * (.35 + .55 * glow[..., None]) * (1, .72, .42)
            for _ in range(46): a = r.uniform(-1.3, 1.3); l = r.uniform(.05, .2); t = np.linspace(0, 1, 40); px = .36 + np.sin(a) * l * t; py = .90 - np.cos(a) * l * t * 1.15; [c.__setitem__(((v - q) ** 2 + ((u - p) * 1.13) ** 2) < (.012 * (1 - e) + .003) ** 2, (.030, .035, .010)) for p, q, e in zip(px, py, t)]
            c[(v > .88) & (np.abs(u - .36) < .05 - (v - .88) * .12)] = (.14, .05, .02)
            for m in (np.abs(u - .5) < .026, np.abs(v - .5) < .026, u < .022, u > .978, v < .022, v > .978): c[m] = (.42, .36, .28)
            n = np.zeros((h, w, 3)) + (.5, .5, 1.)
        else:
            z = np.load(f'{D}/house_{k}.npz'); a = z['c'][..., 3].astype(float).clip(0, 1); shade = np.clip(z['o'].astype(float), 0, 1)[..., None]; shade = shade * (1 - .9 * np.abs(z['n'][..., :1].astype(float) * 2 - 1)) if k in ('roof', 'ridge') else shade; c = spread(z['c'][..., :3].astype(float) * (.30 + .70 * shade), a) * 1.12; n = spread(z['n'].astype(float), a) * 2 - 1; n[..., 1] *= -1; n[..., 2] = np.sqrt(np.maximum(.05, 1 - n[..., 0] ** 2 - n[..., 1] ** 2)); n = n * .5 + .5
        c = c.clip(0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055); p = ((B, B), (B, B), (0, 0)); y0, x0 = at[k][1] - B, at[k][0] - B; C[y0:y0 + h + 2 * B, x0:x0 + w + 2 * B] = np.pad(c, p, 'edge'); N[y0:y0 + h + 2 * B, x0:x0 + w + 2 * B] = np.pad(n, p, 'edge')
    used = max(b + d + B for a, b, c, d in at.values()); Image.fromarray((C * 255 + .5).astype(np.uint8)).save(f'{SRC}/house.webp', quality=80, method=6); Image.fromarray((N * 255 + .5).astype(np.uint8)).save(f'{SRC}/house_n.webp', quality=72, method=6); out = {}
    for k in ('cabin', 'tower'):
        g = J[k]; out[k] = dict(P=[round(e * 1000) for p in g['P'] for e in p], N=[e for n in g['N'] for e in n], U=[round(e) for p, u, v in g['T'] for e in ((at[p][0] + .5 + u * (at[p][2] - 1)) * 2, (at[p][1] + .5 + v * (at[p][3] - 1)) * 2)], K=[round(e * 99) for e in g['K']], I=g['I'])
    out['panes'] = J['panes']; out['window'] = at['window']; json.dump(out, open(f'{SRC}/homes.json', 'w'), separators=(',', ':')); print('houses', used, 'rows of', H, *(os.path.getsize(f'{SRC}/{f}') >> 10 for f in ('house.webp', 'house_n.webp', 'homes.json')), 'KB')
if 'timber' in todo:  # three kinds of bark side by side, the ends in a column beside them
    J = json.load(open(f'{D}/timber.json')); H = W = 1024; C = np.zeros((H, W, 3)); N = np.zeros((H, W, 3)); at = {}; B = 6
    for k, x, y, w, h in [(k, i * 256, 0, 244, 1012) for i, k in enumerate(('pine', 'spruce', 'old'))] + [(k, 768, i * 256, 244, 244) for i, k in enumerate(('end0', 'end1', 'top', 'broken'))]:
        z = np.load(f'{D}/timber_{k}.npz'); shade = z['o'].astype(float).clip(0, 1)[..., None]; c = (z['c'][..., :3].astype(float) * (.25 + .75 * shade) * 1.15).clip(0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055); n = z['n'].astype(float) * 2 - 1; n[..., 1] *= -1; n = n * .5 + .5; at[k] = (x + B, y + B, w, h); wrap = h > w
        for A, v in ((C, c), (N, n)): v = np.pad(v, ((0, 0), (B, B), (0, 0)), 'wrap' if wrap else 'edge'); A[y:y + h + 2 * B, x:x + w + 2 * B] = np.pad(v, ((B, B), (0, 0), (0, 0)), 'edge')
    Image.fromarray((C * 255 + .5).astype(np.uint8)).save(f'{SRC}/timber.webp', quality=76, method=6); Image.fromarray((N * 255 + .5).clip(0, 255).astype(np.uint8)).save(f'{SRC}/timber_n.webp', quality=60, method=6)
    json.dump({k: [dict(P=[round(e * 1000) for p in g['P'] for e in p], N=[e for n in g['N'] for e in n], U=[round(e) for p, u, v in g['T'] for e in ((at[p][0] + min(1, max(0, u)) * at[p][2]) * 4, (at[p][1] + .5 + min(1, max(0, v)) * (at[p][3] - 1)) * 4)], I=g['I']) for g in l] for k, l in J.items()}, open(f'{SRC}/timber.json', 'w'), separators=(',', ':')); print('timber', *(os.path.getsize(f'{SRC}/{f}') >> 10 for f in ('timber.webp', 'timber_n.webp', 'timber.json')), 'KB')
