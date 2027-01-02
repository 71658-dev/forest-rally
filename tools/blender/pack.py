# Puts the pictures from trees.py together as the files the game loads:  python tools/blender/pack.py <folder> [trees|near|trees2|near2|shrubs|low|bale|rocks|houses|timber|cloth|signs|light|sky|hills|dust|water|hands]
import sys, os, json
import numpy as np
from PIL import Image
D = sys.argv[1]; todo = sys.argv[2:] or ['trees', 'near', 'trees2', 'near2', 'shrubs']; SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src')
WOOD = ['fir0', 'fir1', 'fir2', 'firy', 'pine0', 'pine1', 'piney', 'aspen']; OWN = dict(fir1='fir0', fir2='fir0', firy='fir0', pine1='pine0', piney='pine0')  # whose boughs a tree wears
TREES = ['spruce', 'birch', 'larch', 'rowan']; LOW = ['dry', 'mixed', 'turf', 'meadowsweet', 'nettle', 'tall', 'bilberry', 'heather', 'bracken', 'seeding']; SHRUBS = ['juniper', 'willow', 'dwarfbirch', 'bare']
GAIN = dict(spruce=(1.40, 1.48, 1.50), larch=(.78, .86, 1.1), birch=(.86, .92, 1.1), rowan=(.60, .80, 1.1), juniper=(1.25, 1.15, .55), willow=(.50, .60, .75), dwarfbirch=(.62, .72, 1.), bare=(.85, .85, .85), dry=(.80, .80, .80), mixed=(.95, 1.02, .95), turf=(.92, 1., .95), tall=(.95, 1.02, .95), seeding=(.90, .88, .85), meadowsweet=(.90, .92, .85), nettle=(.85, .85, .85), bilberry=(.75, .75, .75), heather=(.80, .72, .72), bracken=(.60, .55, .60), aspen=(.66, .56, .60), **{k: (1.10, 1.13, .92) for k in ('fir0', 'fir1', 'fir2', 'firy')}, **{k: (.90, .98, .95) for k in ('pine0', 'pine1', 'piney')})  # set by eye in the light of the game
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
def near(TREES, name, cols, CW=768):  # the boughs as flat pictures, and where they hang
    W = cols * CW; bark = {}; trunks = [k for k in TREES if k not in OWN]; free = [[0, 0, W]]  # the upper edge of what is still empty: from where, how deep, how wide
    def room(w, h):  # the highest place where a picture fits
        best = None
        for i, (x, _, _) in enumerate(free):
            if x + w > W: break
            y = e = 0; j = i
            while e < w: y = max(y, free[j][1]); e += free[j][2] - max(0, x - free[j][0]); j += 1
            if best is None or y < best[1]: best = (x, y)
        x, y = best; cut = []
        for a, d, l in free:
            if a < x: cut.append([a, d, min(l, x - a)])
            if a + l > x + w: q = max(a, x + w); cut.append([q, d, a + l - q])
        cut.append([x, y + h, w]); free[:] = sorted(cut); return x, y
    J = {k: json.load(open(f'{D}/{k}.json')) for k in TREES}; pics = sorted(((k, p) for k in TREES for p in J[k]['pics']), key=lambda e: -e[1]['px'][1]); at = {}
    for k in trunks: bark[k] = [*room(256, 1024), 256, 1024]
    for k, p in pics: f = (CW - 8) / 1016; w, h = (int(np.ceil((v * f + 8) / 4) * 4) for v in p['px']); x, y = room(w, h); at[k, p['v'], p['side']] = (x + 4, y + 4, w - 8, h - 8)
    Hh = -(-max(d for _, d, _ in free) // 8) * 8; C = np.zeros((Hh, W, 4)); N = np.zeros((Hh, W, 3)); N[:] = (.5, .5, .8)
    for (k, v, sd), (x, y, w, h) in at.items():
        p = load(f'{k}_b{v}{sd}', w, h, k); p = np.pad(p, ((4, 4), (4, 4), (0, 0))); p[..., 3] = (p[..., 3] * 1.12).clip(0, 1) * (p[..., 3] > .02); c, n = split(p); n[..., 2] **= .72 if k in ('fir0', 'spruce') else 1  # boughs this dense shade themselves so much that the whole tree would go dark
        C[y - 4:y + h + 4, x - 4:x + w + 4] = c; N[y - 4:y + h + 4, x - 4:x + w + 4] = n
    for k, (x, y, w, h) in bark.items():
        c = np.load(f"{D}/{dict(fir0='fir', pine0='pine').get(k, k)}_bark.npz")['c'].astype(np.float32).clip(0, 1); g = c.mean(-1) / c.mean(); gx = (np.roll(g, -1, 1) - np.roll(g, 1, 1)) * .35; gy = (np.roll(g, -1, 0) - np.roll(g, 1, 0)) * .35
        C[y:y + h, x:x + w] = np.dstack([np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055), np.ones((h, w))]); N[y:y + h, x:x + w] = np.dstack([(.5 - gx).clip(.15, .85), (.5 + gy).clip(.15, .85), (.62 + .25 * g).clip(.4, .95)])
    save(name, C, N, 78, 70, 2); K = []; f3 = lambda v: [round(float(v[0]), 3), round(float(v[2]), 3), round(float(-v[1]), 3)]
    for k in TREES:
        j = J[k]; o_ = OWN.get(k, k); P = {(p['v'], p['side']): p for p in J[o_]['pics']}; cards = []
        for i, (v, m, s) in enumerate(j['put']):
            M = np.asarray(m).reshape(3, 4)
            for sd in (('top', 'side', 'front') if s > .5 and (v, 'front') in P else ('top', 'side') if s > .5 else (('top', 'side')[i % 2],)): p = P[v, sd]; o = M[:, :3] @ p['mid'] + M[:, 3]; cards.append(f3(o) + f3(M[:, 1 if sd == 'front' else 0] * p['size'][0] / 2) + f3(M[:, 1 if sd == 'top' else 2] * p['size'][1] / 2) + list(at[o_, v, sd]))
        K.append(dict(c=cards, s=j['stems'], b=bark[o_])); print(k, len(cards), 'cards', len(j['stems']), 'stems')
    json.dump(dict(w=W, h=Hh, k=K), open(f'{SRC}/{name}.json', 'w'), separators=(',', ':'))
if 'near' in todo: near(WOOD, 'near', 4)
if 'near2' in todo: near(TREES, 'near2', 4)
if 'light' in todo:  # from light.py: the light of the sky, below it the same as the mean of some metres around, for what stands there and would else lie in its own shade, and below that the sunlight on the ground close by, which it throws back up
    from scipy.ndimage import gaussian_filter as soft
    for k in ('forest', 'forest_s', 'mountain', 'mountain_s'):
        z = np.load(f'{D}/{k}.npz'); m = float(z['m']); sky, sun = (z[n].astype(np.float32) for n in ('sky', 'sun')); sky /= 1.25; wide = soft(sky, 5 / m, mode='nearest'); sky = soft(sky, 1.6 / m, mode='nearest'); sun = soft(sun, 3.2 / m, mode='nearest') / .5
        i = Image.fromarray((np.vstack([sky, wide, sun]).clip(0, 1) * 255 + .5).astype(np.uint8), 'L').convert('RGB'); i.save(f'{SRC}/shade_{k}.webp', quality=60, method=6); print(k, i.size, os.path.getsize(f'{SRC}/shade_{k}.webp'))
if 'sky' in todo:    # from clouds.py, on the curve that sky() in src/world.js undoes. At night the alpha says how much of the stars gets through the clouds
    from scipy.ndimage import gaussian_filter as soft
    lum = np.float32([.2126, .7152, .0722]); curve, back = lambda c: (c / (1 + .86 * c)).clip(0, 1) ** (1 / 1.6), lambda p: (lambda q: q / (1 - q * .86))(p ** 1.6); n, w = 272, 1024; el = np.pi * (.5 - (np.arange(n) + .5) / n * .529); small = lambda c: np.dstack([np.asarray(Image.fromarray(c[..., k].astype(np.float32)).resize((w, n), Image.BOX)) for k in range(3)])
    def wide(c, d): # the broad light: blurred over d degrees, on the ball, so wider in the picture the higher up
        s = d / 180 * n / .529; c = np.maximum(c, 1e-4); c[el < .03] = c[int((el >= .03).sum()) - 1]; c = np.fft.irfft(np.fft.rfft(c, axis=1) * np.exp(-2 * (np.pi * np.fft.rfftfreq(w)[None, :, None] * s / np.maximum(np.cos(el), .05)[:, None, None]) ** 2), w, axis=1); return soft(c, (s, 0, 0), mode='nearest')
    for k, rise, d in (('dusk', .72, 16), ('night', .75, 20), ('fog', 1.5, 11), ('rain', 1.45, 14)): # rise: a real eye sees less of a difference between the lit and the dark side of a cloud, and more of it in a grey cover
        if not os.path.exists(f'{D}/sky_{k}.npz'): continue
        z = np.load(f'{D}/sky_{k}.npz'); c = z['c'].astype(np.float32); H, W = c.shape[:2]; l = c @ lum; c *= ((l / np.median(l)) ** (rise - 1))[..., None]
        # The broad light, where it is bright and which colour it has, stays as it is in the picture that stands in src. It came from Blender once, with all the light that goes on inside a cloud, and the light of the whole game was set for it.
        was = back(np.asarray(Image.open(f'{SRC}/sky_{k}.webp').convert('RGB').resize((w, n), Image.BOX), np.float32) / 255); c *= np.exp(np.median(np.log(was @ lum)) - np.median(np.log(l))); c = back(curve(c)); g = (wide(was, d) / wide(small(c), d)).astype(np.float32); large = lambda p: np.dstack([np.asarray(Image.fromarray(p[..., i]).resize((W, H), Image.BICUBIC)) for i in range(3)]); c *= large(g); t = ((90 - (np.arange(H) + .5) / H * .529 * 180 - .9) / 2.3).clip(0, 1)[:, None, None]; c += (soft(large(was), (0, W / 120, 0), mode='wrap') - c) * (1 - t * t * (3 - 2 * t)) # the last three degrees above the horizon and what lies below it are only light: the hills stand there
        print(k, 'was', was.mean((0, 1)).round(3), 'is', c.mean((0, 1)).round(3), 'brightest', float(np.percentile(c, 99.9)).__round__(2), 'of 7.1'); c = curve(c)
        a = 1 - z['a'].astype(np.float32) * .96 if 'a' in z.files else np.ones((H, W), np.float32)
        for s, x in (('', 6144), ('_s', 3072)): p = fit(np.dstack([c, a]), x, round(x * H / W / 4) * 4).clip(0, 1); p += (np.random.default_rng(1).random(p.shape[:2]) - .5)[..., None] / 255 * (1, 1, 1, 0); Image.fromarray((p.clip(0, 1) * 255 + .5).astype(np.uint8), 'RGBA').convert('RGBA' if 'a' in z.files else 'RGB').save(f'{SRC}/sky_{k}{s}.webp', quality=93, alpha_quality=90, method=6, exact=True); print(k + s, p.shape[:2], os.path.getsize(f'{SRC}/sky_{k}{s}.webp') >> 10, 'KB')
if 'hands' in todo:  # from hands.py and sleeve.py: the glove with its pictures, and the sleeve at nine places of the wheel
    import base64; Z = np.load(f'{D}/glove.npz'); S = np.load(f'{D}/sleeve.npz'); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import glove as G; rng = np.random.default_rng(3); b64 = lambda *a: base64.b64encode(b''.join(np.ascontiguousarray(x).tobytes() for x in a)).decode()
    hit = Z['hit']; kind = Z['kind'].round().astype(int); q = Z['place']; h = Z['hollow'][..., None]; n = Z['normal']
    C = np.array([[37, 39, 45], [25, 25, 28], [150, 26, 22], [178, 178, 174], [158, 27, 22], [24, 25, 30]], np.float32)[kind] / 255        # knitted back, suede, panel, piping, strap, hem
    knit = np.sin(q[..., 0] * 5200 + q[..., 2] * 2600) * np.sin(q[..., 1] * 5200 - q[..., 2] * 2600); rough = np.sin(q @ np.array([9100, 7300, 4100])) * np.sin(q @ np.array([-5300, 8800, 6700])); c = C * (1 + .13 * np.where(kind == 1, rough, knit)[..., None]) * (.42 + .72 * h); c = spread(c.clip(0, 1), hit.astype(np.float32)); n = spread(n * .5 + .5, hit.astype(np.float32))
    for name, v in (('glove', c), ('glove_n', n)): Image.fromarray((v.clip(0, 1)[::-1] * 255 + .5).astype(np.uint8)).save(f'{SRC}/{name}.webp', quality=88, method=6); print(name, os.path.getsize(f'{SRC}/{name}.webp') >> 10, 'KB')
    nv = len(Z['v']); m = np.zeros((nv, 3)); m[:, 0] = 225; m[:, 2] = Z['ao'].clip(0, 1) * 255; glove = dict(nv=nv, ni=int(Z['tri'].size), data=b64((Z['v'] * 1e4).round().astype(np.int16), Z['tri'].astype(np.uint16), (Z['n'] * 127).round().astype(np.int8), np.full((nv, 3), 255, np.uint8), m.round().astype(np.uint8), (Z['uv'] * 65535).round().astype(np.uint16)))
    P = S['p'].astype(np.float64); k, rows, cols, _ = P.shape; P = P * .5 + .125 * (np.roll(P, 1, 2) + np.roll(P, -1, 2)) + .125 * (np.concatenate([P[:, :1], P[:, :-1]], 1) + np.concatenate([P[:, 1:], P[:, -1:]], 1)); P = np.stack([G.tuck(q, S['lock'] * (2 * i / (k - 1) - 1)) for i, q in enumerate(P)]); lo = P.min((0, 1, 2)); size = float((P.max((0, 1, 2)) - lo).max())
    glove.update(pivot=G.PIVOT.round(5).tolist(), out=G._d.round(5).tolist(), bend=G.BEND)
    json.dump(dict(glove=glove, sleeve=dict(k=k, rows=rows, cols=cols, lock=float(S['lock']), lo=[round(float(v), 5) for v in lo], size=round(size, 5), data=b64(((P - lo) / size * 65535).round().astype(np.uint16)))), open(f'{SRC}/hands.json', 'w'), separators=(',', ':')); print('hands', nv, 'corners', Z['tri'].size // 3, 'faces; sleeve', k, rows, cols, os.path.getsize(f'{SRC}/hands.json') >> 10, 'KB')
def film(name, frames, quality, blur):   # from dust.py and water.py: three kinds one after the other, 12 moments in a row. Three sheets below each other: lit from the right, above and the left; from below, the front and the back; and how much it covers
    from scipy.ndimage import gaussian_filter as soft
    n = 128; rows = 3 * frames // 12; A = np.zeros((3 * rows * n, 12 * n, 3), np.float32)
    for k in range(3):
        P = np.load(f'{D}/{name}_{k}.npz')['p'].astype(np.float32)
        for i in range(frames):
            q = soft(P[i], (blur, blur, 0)) if blur else P[i]; p = q if len(q) == n else fit(q, n, n) if len(q) > n else np.dstack([np.asarray(Image.fromarray(q[..., c]).resize((n, n), Image.BICUBIC)) for c in range(7)]); a = p[..., 6].clip(0, 1); c = np.sqrt((spread(p[..., :6], a) / 1.25).clip(0, 1)); y, x = divmod(k * frames + i, 12)
            for s, v in enumerate((c[..., [0, 2, 1]], c[..., [3, 4, 5]], np.repeat(a[..., None], 3, 2))): A[(s * rows + y) * n:(s * rows + y + 1) * n, x * n:(x + 1) * n] = v
        print(name, k, 'cover', P[..., 6].mean((1, 2))[::frames // 4].round(2), 'lit', np.median(P[..., 2][P[..., 6] > .5] / P[..., 6][P[..., 6] > .5]).round(2))
    Image.fromarray((A * 255 + .5).astype(np.uint8)).save(f'{SRC}/{name}.webp', quality=quality, method=6); print(name, os.path.getsize(f'{SRC}/{name}.webp') >> 10, 'KB')
if 'dust' in todo: film('dust', 32, 72, .7)
if 'water' in todo: film('water', 16, 84, 0)
if 'hills' in todo:  # from hills.py. Colour under an even white sky, with cover; and how much the evening sun (red) and the moon (green) add to that, and how far away it is (blue)
    from scipy.ndimage import gaussian_filter as soft
    for k in ('forest', 'mountain'):
        if not os.path.exists(f'{D}/hills_{k}.npz'): continue
        z = np.load(f'{D}/hills_{k}.npz'); f = {n: z[n].astype(np.float32) for n in z.files}; a = f['c'][..., 3].clip(0, 1); lum = lambda v: v @ np.float32([.2126, .7152, .0722]); near = lambda v: soft(v, (1.2, 1.2), mode=('nearest', 'wrap')); sky = near(lum(f['c'][..., :3])) + 1e-3 * a   # deep between the trees there is hardly any light, only the noise of the calculation
        d = np.dstack([f['c'][..., :3] * 3, a, near(lum(f['sun'])), near(lum(f['moon'])), sky, f['far'] * a])
        for s, w in (('', 8192), ('_s', 4096)):
            w = min(w, a.shape[1]); p = fit(d, w, round(w * a.shape[0] / a.shape[1] / 4) * 4); A = p[..., 3].clip(0, 1); q = spread(p[..., [0, 1, 2, 4, 5, 6, 7]], A); c = q[..., :3].clip(0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
            m = np.dstack([np.sqrt((q[..., 3:5] / np.maximum(q[..., 5:6], 1e-4) / 4).clip(0, 1)), np.sqrt(q[..., 6:7].clip(0, 1))]); Image.fromarray((np.dstack([c, A]) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{SRC}/hills_{k}{s}.webp', quality=78, alpha_quality=80, method=6, exact=True); Image.fromarray((m * 255 + .5).astype(np.uint8), 'RGB').save(f'{SRC}/hills_{k}_d{s}.webp', quality=70, method=6)
            print(k + s, A.shape, [os.path.getsize(f'{SRC}/hills_{k}{t}{s}.webp') >> 10 for t in ('', '_d')], 'KB; sun', np.percentile((q[..., 3] / np.maximum(q[..., 5], 1e-4))[A > .5], [5, 50, 95, 99]).round(2))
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
if 'cloth' in todo:  # folds of the arch (one half, the other is its mirror image), a banner and a flag: a simple shape each, and what it lacks as directions and openness in one picture
    W_, H_ = 2048, 1024; N = np.zeros((H_, W_, 3)) + (.5, .5, 1.); unit = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True)); J = {}
    def facing(P, ring): a = np.gradient(P, axis=0); b = np.roll(P, -1, 1) - np.roll(P, 1, 1) if ring else np.gradient(P, axis=1); return unit(np.cross(a, b))
    def blur(P, s, ring, ax): r = int(3 * s); k = np.exp(-.5 * (np.arange(-r, r + 1) / max(s, 1e-3)) ** 2); k /= k.sum(); pad = [(0, 0)] * P.ndim; pad[ax] = (r, r); return np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), ax, np.pad(P, pad, mode='wrap' if ring else 'edge'))
    def grid(V, i, j, ring):  # reads a table of points at broken rows i and columns j
        n, m = V.shape[:2]; i = np.clip(i, 0, n - 1); i0 = np.minimum(np.floor(i).astype(int), n - 2); fi = (i - i0)[..., None]; j0 = np.floor(j).astype(int); fj = (j - j0)[..., None]; j0, j1 = (j0 % m, (j0 + 1) % m) if ring else (np.clip(j0, 0, m - 1), np.clip(j0 + 1, 0, m - 1)); return (V[i0, j0] * (1 - fj) + V[i0, j1] * fj) * (1 - fi) + (V[i0 + 1, j0] * (1 - fj) + V[i0 + 1, j1] * fj) * fi
    def open_(P, n, ring, reach):  # how much of the sky the neighbours leave free
        o = np.zeros(P.shape[:2]); c = 0
        for d in (2, 4, 7, 11, 16):
            for a, b in ((d, 0), (-d, 0), (0, d), (0, -d), (d, d), (-d, -d), (d, -d), (-d, d)):
                q = np.roll(P, (-a, -b), (0, 1)); v = q - P; l = np.linalg.norm(v, axis=-1); h = np.clip((v * n).sum(-1) / np.maximum(l, 1e-6), 0, 1) * np.clip(1 - l / reach, 0, 1)
                if a > 0: h[-a:] = 0
                if a < 0: h[:-a] = 0
                if b > 0 and not ring: h[:, -b:] = 0
                if b < 0 and not ring: h[:, :-b] = 0
                o += h; c += 1
        return np.clip(1 - o / c * 5.5, 0, 1)
    def picture(hi, rows, cols, ring, box, soft):  # rows, cols: which rows and columns of the fine shape hi the simple one keeps. Returns the corners of the simple one
        x, y, w, h = box; n, m = hi.shape[:2]; hn = facing(hi, ring); o = open_(hi, hn, ring, .30); low = blur(blur(hi, soft, ring, 1), soft * .5, False, 0) if ring else hi; low = grid(low, *np.meshgrid(rows, cols, indexing='ij'), ring); L = low[:, :-1] if ring else low
        fn = np.zeros(L.shape); nr, nc = L.shape[:2]  # directions of its corners, worked out as the game does
        for a in range(nr - 1):
            for b in range(nc if ring else nc - 1): e = (b + 1) % nc; p, q, r, s = L[a, b], L[a, e], L[a + 1, e], L[a + 1, b]; f = np.cross(q - p, r - p); g = np.cross(r - p, s - p); fn[a, b] -= f + g; fn[a, e] -= f; fn[a + 1, e] -= f + g; fn[a + 1, b] -= g
        fn = unit(fn); fn = np.concatenate([fn, fn[:, :1]], 1) if ring else fn; u = (np.arange(w) + .5) / w * (n - 1); v = (np.arange(h) + .5) / h * (m if ring else m - 1); iu = np.interp(u, rows, np.arange(len(rows))); iv = np.interp(v, cols, np.arange(len(cols))); I_, K_ = np.meshgrid(iu, iv); base = unit(grid(fn, I_, K_, False)); a, b = np.meshgrid(u, v)
        T = grid(low, np.minimum(I_ + .5, len(rows) - 1), K_, False) - grid(low, np.maximum(I_ - .5, 0), K_, False); T = unit(T - base * (T * base).sum(-1, keepdims=True)); B_ = grid(low, I_, np.minimum(K_ + .5, len(cols) - 1), False) - grid(low, I_, np.maximum(K_ - .5, 0), False); B_ = unit(B_ - base * (B_ * base).sum(-1, keepdims=True)); fine = unit(grid(hn, a, b, ring))
        if (fine * base).sum(-1).mean() < 0: fine = -fine
        t = np.stack([(fine * T).sum(-1), (fine * B_).sum(-1)], -1); k = np.linalg.norm(t, axis=-1, keepdims=True); t = t * np.minimum(1, .92 / np.maximum(k, 1e-6)); N[y:y + h, x:x + w] = np.dstack([t * .5 + .5, grid(o[..., None], a, b, ring)]); return low, fn
    three = lambda A, k: [round(float(e) * k) for e in np.asarray(A).ravel()]
    # the arch: the straight tube is laid along the way up, around the cut corner and over the road
    z = np.load(f'{D}/cloth_arch.npz')['P']; n, m = z.shape[:2]; R = .56; WA, HA, CA = 3.7 + 1.7, 5.2, 1.05; pts = np.array([[-WA, -.5], [-WA, HA - CA], [-WA + CA, HA], [0, HA]]); d = np.diff(pts, axis=0); ln = np.linalg.norm(d, axis=1); d /= ln[:, None]; S = np.arange(n) / (n - 1) * 11; keep = S <= 10.5 + 1e-6; z, S = z[keep], S[keep]
    way = np.interp(S, [0, 5, 6, 10.5], [0, ln[0], ln[0] + ln[1], ln.sum()]); mid = z.mean(1, keepdims=True); q = z - mid; along = q[..., 1] ; pc = np.digitize(S, [5, 6]); at_ = way - np.r_[0, ln[0], ln[0] + ln[1]][pc]; P = np.zeros(z.shape)
    for i in range(len(S)):
        c = pc[i]; e = d[c]; nr = np.array([-e[1], e[0]]); off = q[i][:, :1] * nr; s_ = along[i].copy()
        for k, dist in ((c, at_[i]), (c + 1, ln[c] - at_[i])):  # near a joint the cut runs at a slant
            if 0 < k < 3: cut = d[k - 1] + d[k]; s_ += -(off @ cut) / (e @ cut) * max(0, 1 - dist / (.95 if c != 1 else .75))
        P[i, :, :2] = pts[c] + e * at_[i] + off + s_[:, None] * e; P[i, :, 2] = q[i][:, 2]
    rows = np.unique(np.clip([(k + f) / 10.5 * (len(S) - 1) for k in range(11) for f in (0, .035, .11, .26, .5, .74, .89, .965)], 0, len(S) - 1)); cols = np.linspace(0, m, 29); low, fn = picture(P, rows, cols, True, (0, 0, 2048, 704), 3.2); fn = fn * (1 if fn[5, 0, 0] < 0 else -1); nr, nc = low.shape[:2]
    J['arch'] = dict(P=three(low, 1000), N=three(fn, 99), S=three(np.interp(rows, np.arange(len(S)), way), 1000), n=nc, L=round(float(ln.sum() * 2), 3), seams=three([way[np.argmin(abs(S - k))] for k in range(11)], 1000))
    # a banner, as the way each point of it is from where a flat one would be
    z = np.load(f'{D}/cloth_banner.npz'); P = z['P']; n, m = P.shape[:2]; cols = np.linspace(0, m - 1, 8); rows = np.unique(np.r_[0, n - 1, [e * (n - 1) + f for e in z['eyes'] for f in (0,)], [(a + b) / 2 * (n - 1) + f * (b - a) * (n - 1) for a, b in zip(z['eyes'], z['eyes'][1:]) for f in (-.25, 0, .25)]]); low, _ = picture(P, rows, cols, False, (0, 712, 1360, 304), 0); J['banner'] = dict(P=three(low, 1000), U=three(rows / (n - 1), 1000), n=len(cols), eyes=three(z['eyes'], 1000))
    z = np.load(f'{D}/cloth_flag.npz'); P, cut = z['P'], z['pattern']; n, m = P.shape[:2]; rows, cols = np.linspace(0, n - 1, 23), np.linspace(0, m - 1, 8); low, _ = picture(P, rows, cols, False, (1368, 712, 680, 304), 0); J['flag'] = dict(P=three(low, 1000), C=three(grid(cut, *np.meshgrid(rows, cols, indexing='ij'), False)[..., :2], 1000), n=len(cols))
    for a, b, c, d_ in ((0, 0, 2048, 704), (0, 712, 1360, 304), (1368, 712, 680, 304)):  # colours run on beyond the edges
        if b: N[b - 4:b, a:a + c] = N[b, a:a + c]; N[b + d_:, a:a + c] = N[b + d_ - 1, a:a + c]
        else: N[704:708] = N[0]
        if a: N[b:b + d_, a - 4:a] = N[b:b + d_, a:a + 1]
        elif b: N[b:b + d_, c:c + 4] = N[b:b + d_, c - 1:c]
    J.update(json.load(open(f'{D}/gear.json'))); Image.fromarray((N * 255 + .5).clip(0, 255).astype(np.uint8)).save(f'{SRC}/cloth_n.webp', quality=78, method=6); json.dump(J, open(f'{SRC}/cloth.json', 'w'), separators=(',', ':')); print('cloth', *(os.path.getsize(f'{SRC}/{f}') >> 10 for f in ('cloth_n.webp', 'cloth.json')), 'KB', {k: len(v['P']) // 3 for k, v in J.items()})
if 'signs' in todo:  # boards beside the road, front and back, and their shapes
    J = json.load(open(f'{D}/signs.json')); W_, H_ = 1040, 640; at = dict(corner=(4, 4, 704, 352), cornerback=(4, 370, 512, 256), kmback=(530, 370, 184, 115), **{f'km{i}': (722, 4 + i * 205, 312, 195) for i in range(3)}); C = np.zeros((H_, W_, 3)); N = np.zeros((H_, W_, 3)) + (.5, .5, 1.)
    for k, (x, y, w, h) in at.items():
        z = np.load(f'{D}/sign_{k}.npz'); o = z['o'].astype(float).clip(0, 1)[..., None]; c = (z['c'].astype(float) * (.35 + .65 * o)).clip(0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055); n = z['n'].astype(float).clip(0, 1); n[..., 1] = 1 - n[..., 1]; n[..., 2] = o[..., 0]
        for A, v in ((C, c), (N, n)): A[y - 4:y + h + 4, x - 4:x + w + 4] = np.pad(v, ((4, 4), (4, 4), (0, 0)), 'edge')
    Image.fromarray((C * 255 + .5).clip(0, 255).astype(np.uint8)).save(f'{SRC}/signs.webp', quality=82, method=6); Image.fromarray((N * 255 + .5).clip(0, 255).astype(np.uint8)).save(f'{SRC}/signs_n.webp', quality=66, method=6); out = {k: J[k] for k in ('stake', 'marker')}
    def shape(T, pic=lambda k: k):  # corners where the sheet bends gently share one direction, an edge does not
        n_ = [np.cross(np.subtract(t['p'][1], t['p'][0]), np.subtract(t['p'][2], t['p'][0])) for t in T]; u_ = lambda v: v / max(1e-12, np.linalg.norm(v)); by = {}; P, V, U, I, seen = [], [], [], [], {}; key = lambda p: tuple(np.round(p, 3))
        for i, t in enumerate(T): [by.setdefault(key(p), []).append(i) for p in t['p']]
        for i, t in enumerate(T):
            x, y, w, h = at[pic(t['pic'])]; ids = []
            for p, u in zip(t['p'], t['u']):
                n = u_(sum(n_[j] for j in by[key(p)] if u_(n_[j]) @ u_(n_[i]) > .8)); q = ((x + .5 + min(1, max(0, u[0])) * (w - 1)) / W_, (y + .5 + min(1, max(0, u[1])) * (h - 1)) / H_); k = (*key(p), *np.round(n, 2), *np.round(q, 5))
                if k not in seen: seen[k] = len(P) // 3; P += [round(e * 1000) for e in p]; V += [round(e * 99) for e in n]; U += [round(e * 8192) for e in q]
                ids.append(seen[k])
            I += ids[:3] + [ids[0], ids[2], ids[3]]
        return dict(P=P, N=V, U=U, I=I)
    out['corner'] = [shape(t) for t in J['corner']]; out['km'] = [shape(J['km'][0], lambda k, i=i: f'km{i}' if k == 'km' else k) for i in range(3)]; json.dump(out, open(f'{SRC}/signs.json', 'w'), separators=(',', ':')); print('signs', *(os.path.getsize(f'{SRC}/{f}') >> 10 for f in ('signs.webp', 'signs_n.webp', 'signs.json')), 'KB')
