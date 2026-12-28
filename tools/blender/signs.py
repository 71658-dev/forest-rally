# Boards beside the road, made of sheet metal, screws, rails and mud, photographed from straight ahead and from behind; and the simple shapes for the game: boards, their stakes, the bendy marker posts.
#   blender -b --factory-startup -P tools/blender/signs.py -- <folder> [pictures ...]      FONT=<Saira Condensed Black as .ttf>  (or with the bpy module: python tools/blender/signs.py <folder>)      then: python tools/blender/pack.py <folder> signs
import sys, os, json, math
import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFont
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); from shapes import Thing, RX, at, lin
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]; out = a[0]; todo = a[1:]; os.makedirs(out, exist_ok=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; sc.render.image_settings.color_mode = 'RGBA'; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.cycles.use_adaptive_sampling = False; sc.cycles.pixel_filter_type = 'BOX'
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.location = (0, 0, 5)
def h2(i, k): v = np.sin(i[0] * 127.1 + i[1] * 311.7 + k * 74.7) * 43758.5453; return v - np.floor(v)
def noise(x, y, k=0): i, j = np.floor(x), np.floor(y); f, g = x - i, y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return ((h2((i, j), k) * (1 - f) + h2((i + 1, j), k) * f) * (1 - g) + (h2((i, j + 1), k) * (1 - f) + h2((i + 1, j + 1), k) * f) * g) * 2 - 1
def fbm(x, y, n, k=0): return sum(noise(x * 2.03 ** j + j * 7.7, y * 2.03 ** j + j * 3.1, k + j) * .5 ** j for j in range(n))
st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def mix(c, d, t): return c + (np.asarray(d) - c) * t[..., None]
def drawn(w, h, res, f, over=3):  # a mask from a drawing; f(d, k) draws with k points to the metre
    k = over / res; im = Image.new('L', (round(w * k), round(h * k)), 0); f(ImageDraw.Draw(im), k, im); im = im.resize((round(w / res) + 1, round(h / res) + 1), Image.LANCZOS); return np.asarray(im)[::-1] / 255.

# ---- pictures: a relief with a colour for each point, screws laid on it, and three photographs of that: colour, direction, shade ----
m = bpy.data.materials.new('relief'); m.use_nodes = True; t_ = m.node_tree; N, L = t_.nodes, t_.links; N.clear(); at_ = N.new('ShaderNodeAttribute'); at_.attribute_name = 'col'; g = N.new('ShaderNodeNewGeometry'); q = N.new('ShaderNodeVectorMath'); q.operation = 'MULTIPLY_ADD'; q.inputs[1].default_value = q.inputs[2].default_value = (.5, .5, .5); L.new(g.outputs['Normal'], q.inputs[0]); ao = N.new('ShaderNodeAmbientOcclusion'); ao.samples = 6; ao.inputs['Distance'].default_value = .045; e = N.new('ShaderNodeEmission'); o = N.new('ShaderNodeOutputMaterial'); L.new(e.outputs[0], o.inputs[0]); kinds = [at_.outputs['Color'], q.outputs[0], ao.outputs['AO']]
def add(name, V, F, C, smooth):
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel()); n = np.array([len(f) for f in F]) if isinstance(F, list) else np.full(len(F), F.shape[1]); I = np.concatenate([np.asarray(f) for f in F]) if isinstance(F, list) else F.ravel(); me.loops.add(len(I)); me.loops.foreach_set('vertex_index', I); me.polygons.add(len(n)); me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(n)[:-1]]); me.polygons.foreach_set('loop_total', n); me.polygons.foreach_set('use_smooth', np.full(len(n), smooth)); me.update()
    k = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); k.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype(np.float32).ravel()); me.materials.append(m); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob
def shoot(name, w, h, hgt, c, things, px, py):
    ny, nx = hgt.shape; X, Y = np.meshgrid(np.linspace(-w / 2, w / 2, nx), np.linspace(-h / 2, h / 2, ny)); i = np.arange(ny * nx).reshape(ny, nx); obs = [add(name, np.stack([X, Y, hgt], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4), c.reshape(-1, 3), True)]
    for t in things:
        V, F, C = [], [], []
        for p, col, *_ in t.f: F.append(list(range(len(V), len(V) + len(p)))); V += p; C += [col[:3]] * len(p)
        obs.append(add('thing', V, F, np.array(C), False))
    cam.data.ortho_scale = max(w, h); sc.render.resolution_x, sc.render.resolution_y = px, py; r = []
    for j in range(3): L.new(kinds[j], e.inputs[0]); sc.cycles.samples = 16 if j < 2 else 40; sc.render.filepath = f'{out}/_{name}.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(sc.render.filepath, check_existing=False); im.colorspace_settings.name = 'Non-Color'; b = np.empty(px * py * 4, np.float32); im.pixels.foreach_get(b); bpy.data.images.remove(im); r.append(b.reshape(py, px, 4)[::-1])
    os.remove(sc.render.filepath); [bpy.data.objects.remove(o) for o in obs]; np.savez(f'{out}/sign_{name}.npz', c=r[0][..., :3].astype(np.float16), n=r[1][..., :3].astype(np.float16), o=r[2][..., 0].astype(np.float16)); print('SHOT', name, flush=True)
def bolt(x, y, z, rng, big=1.):  # washer and six-sided head, towards the viewer
    t = Thing(); col = np.array(lin('#8a8780')) * rng.uniform(.5, .9); rust = np.array(lin('#6b3a1e')) * rng.uniform(.7, 1.1); f = rng.uniform(.25, .8); c = tuple(col * (1 - f) + rust * f); T = Matrix.Translation((x, y, z)) @ RX @ Matrix.Rotation(rng.uniform(0, 6), 4, 'Y'); t.turn([(.0165 * big, -.002), (.0165 * big, .0016), (.0155 * big, .0026)], 18, T, c); t.turn([(.0095 * big, .002), (.0095 * big, .0078), (.0080 * big, .0092)], 6, T, tuple(np.array(c) * 1.15)); return t
RED, WHITE, GREEN, METAL, MUD = (np.array(lin(x)) for x in ('#b8140f', '#d6d3c8', '#14513a', '#9a9d9f', '#6a4f35'))
def wear(w, h, res, c, hgt, seed, screws, mud=1., front=True):  # what weather, stones and the road do to a painted sheet
    rng = np.random.default_rng(seed); ny, nx = hgt.shape; X, Y = np.meshgrid(np.linspace(0, w, nx), np.linspace(0, h, ny)); U = rng.uniform; edge = np.minimum(np.minimum(X, w - X), np.minimum(Y, h - Y))
    c = c * (1 + .07 * fbm(X * 3, Y * 3, 4, seed) + .03 * fbm(X * 60, Y * 60, 2, seed + 5))[..., None]
    chip = st(.10, .16, fbm(X * 26, Y * 26, 4, seed + 9) * .5 + .60 * np.exp(-edge / .009) - .36); c = mix(c, METAL * .55, chip); hgt = hgt - .0007 * chip
    def scr(d, k, im):
        for _ in range(int(70 * w * h / 1.1) + 14): x, y = U(0, w), U(0, h); l = U(.03, .32) * U(.3, 1); an = U(-.5, .5) + (rng.random() < .3) * 1.5; d.line([(x * k, y * k), ((x + l * math.cos(an)) * k, (y + l * math.sin(an)) * k)], fill=int(U(60, 220)), width=max(1, round(k * U(.0004, .0013))))
    s = drawn(w, h, res, scr)[:ny, :nx]; c = mix(c, c * .45 + METAL * .22, s * .85); hgt = hgt - .0004 * s
    for _ in range(int(9 * w * h) + 2):  # hit by stones
        x, y, r, d = U(0, w), U(0, h), U(.018, .055), U(.0015, .006); hgt = hgt - d * np.exp(-((X - x) ** 2 + (Y - y) ** 2) / r ** 2) * (1 if front else -1)
    for _ in range(int(70 * w * h) + 6): x, y, r = U(0, w), U(0, h), U(.0015, .0045); k = st(r, r * .6, np.hypot(X - x, (Y - y)) * (1 + .3 * fbm(X * 200, Y * 200, 2, 3))); c = mix(c, np.array(lin('#4a2a18')), k); hgt = hgt - .0010 * k
    for x, y in screws:  # rust runs down from the screws, the sheet is drawn in around them
        d = np.hypot(X - x, Y - y); hgt = hgt - .0028 * np.exp(-(d / .032) ** 2) * (1 if front else -1); run = np.exp(-((X - x - .004 * fbm(Y * 20, Y * 0, 2, seed)) / (.0045 + .010 * np.clip(y - Y, 0, 1))) ** 2) * (Y < y) * np.exp(-np.clip(y - Y, 0, 9) / U(.06, .16)); c = mix(c, np.array(lin('#7a431f')), np.clip(run * .7 + .55 * np.exp(-(d / .022) ** 4), 0, 1) * (.75 + .25 * fbm(X * 90, Y * 40, 2, 4)))
    for _ in range(int(9 * w) + 3): x = U(0, w); k = np.exp(-((X - x) / U(.002, .009)) ** 2) * st(U(.2, .9) * h, h, Y) * U(.08, .28); c = c * (1 - k[..., None])  # dirty water from the upper edge
    f = np.clip(1 - Y / (h * .62), 0, 1) ** 1.7; dust = np.clip(f * .85 + .30 * fbm(X * 7, Y * 7, 4, seed + 20) * f, 0, 1) * .70 * mud; c = mix(c, MUD * 1.25, dust)
    n = int(1700 * w * h * mud); drop = np.zeros_like(X)
    for i in range(n):  # splashes: a few big ones with a tail, very many small ones, most of them low
        y = h * U(0, 1) ** 2.3; x = U(0, w); r = .0009 + U(0, 1) ** 14 * .011; i0, i1 = int(max(0, (x - 3 * r) / res)), int((x + 3 * r) / res) + 2; j0, j1 = int(max(0, (y - 6 * r) / res)), int((y + 3 * r) / res) + 2; x_, y_ = X[j0:j1, i0:i1], Y[j0:j1, i0:i1]
        if not x_.size: continue
        d = np.hypot(x_ - x, np.where(y_ < y, (y_ - y) * .55, y_ - y)) / r + .35 * noise(x_ * 160 + i, y_ * 160, 7); drop[j0:j1, i0:i1] = np.maximum(drop[j0:j1, i0:i1], st(1.05, .55, d) * (.55 + .45 * min(1, r / .004)))
    low = st(.05, .30, fbm(X * 16, Y * 16, 4, seed + 30) * .5 + 1.05 * np.clip(1 - Y / (.13 * h), 0, 1) - .48) * mud; k = np.clip(np.maximum(drop, low), 0, 1); tone = .72 + .35 * fbm(X * 45, Y * 45, 3, seed + 33); c = mix(c, MUD[None, None] * tone[..., None], k * .94); hgt = hgt + k * (.0011 + .0009 * fbm(X * 120, Y * 120, 2, seed + 31)) * (1 + low)
    return c.clip(.003, 1), hgt
def sheet(w, h, res): ny, nx = round(h / res) + 1, round(w / res) + 1; X, Y = np.meshgrid(np.linspace(0, w, nx), np.linspace(0, h, ny)); d = np.minimum(np.minimum(X, w - X), np.minimum(Y, h - Y)); return X, Y, -.0035 * st(.007, 0, d)
want = lambda k: not todo or k in todo
font = lambda px: ImageFont.truetype(os.environ['FONT'], px)  # Saira Condensed Black, as a ttf file
CS = [(x, y) for x in (.35, 1.15) for y in (.135, .615)]; KS = [(.36, y) for y in (.075, .375)]
if want('corner'):
    w, h, res = 1.5, .75, .0016; X, Y, H = sheet(w, h, res); rng = np.random.default_rng(3)
    def chev(d, k, im):
        for i in range(-1, 4): x = .035 + i * .47; p = [(x, 0), (x + .235, 0), (x + .535, h / 2), (x + .235, h), (x, h), (x + .30, h / 2)]; d.polygon([(a * k, b * k) for a, b in p], fill=255)
    def rim(d, k, im): d.rounded_rectangle([.009 * k, .009 * k, (w - .009) * k, (h - .009) * k], .035 * k, outline=255, width=round(.013 * k))
    def inner(d, k, im): d.rounded_rectangle([.022 * k, .022 * k, (w - .022) * k, (h - .022) * k], .025 * k, fill=255)
    n = X.shape; M, B, I_ = (drawn(w, h, res, f)[:n[0], :n[1]] for f in (chev, rim, inner)); c = mix(np.broadcast_to(WHITE, (*n, 3)), RED, np.maximum(M * I_, B)); hx = np.cos(X * 2 * math.pi / .0125) * np.cos(Y * 2 * math.pi / .0125); c = c * (1 + .05 * hx)[..., None]; c, H = wear(w, h, res, c, H, 11, CS); shoot('corner', w, h, H, c, [bolt(x - w / 2, y - h / 2, 0, rng) for x, y in CS], 704, 352)
def rear(name, w, h, res, screws, rails, seed, px, py):  # bare metal, two rails that take the screws
    X, Y, H = sheet(w, h, res); rng = np.random.default_rng(seed); c = np.broadcast_to(METAL * .62, (*X.shape, 3)) * (1 + .10 * fbm(X * 2, Y * 240, 3, 1) + .14 * fbm(X * 5, Y * 5, 4, 2))[..., None]; spot = st(.15, .5, fbm(X * 11, Y * 11, 4, 6)); c = mix(c, METAL * .85, spot * .5); c, H = wear(w, h, res, c, H, seed, screws, .55, False); T = []
    for y in rails:
        t = Thing(); t.box(w * .94, .036, .018, Matrix.Translation((0, y - h / 2, .009)), tuple(METAL * .52), .004); t.box(w * .94, .012, .002, Matrix.Translation((0, y - h / 2, .0185)), tuple(METAL * .30)); T.append(t); T += [bolt(sx - w / 2, sy - h / 2, .018, rng, .9) for sx, sy in screws if sy == y]
    shoot(name, w, h, H, c, T, px, py)
if want('cornerback'): rear('cornerback', 1.5, .75, .002, CS, (.135, .615), 12, 512, 256)
if want('kmback'): rear('kmback', .72, .45, .0014, KS, (.075, .375), 13, 184, 115)
for i, word in enumerate(('0.5', '1.0', '1.5')):
    if not want('km'): break
    w, h, res = .72, .45, .0011; X, Y, H = sheet(w, h, res); rng = np.random.default_rng(20 + i); n = X.shape
    def rim(d, k, im): d.rounded_rectangle([.011 * k, .011 * k, (w - .011) * k, (h - .011) * k], .028 * k, outline=255, width=round(.013 * k))
    def text(d, k, im):
        f = font(round(.30 * k)); g_ = font(round(.17 * k)); a, b = d.textlength(word, font=f), d.textlength('km', font=g_); x = (w * k - a - b - .03 * k) / 2; T = Image.new('L', im.size, 0); e_ = ImageDraw.Draw(T); e_.text((x, h * k * .70), word, font=f, fill=255, anchor='ls'); e_.text((x + a + .03 * k, h * k * .70), 'km', font=g_, fill=255, anchor='ls'); im.paste(T.transform(T.size, Image.AFFINE, (1, .18, -.18 * h * k / 2, 0, 1, 0), Image.BICUBIC))
    M = np.maximum(drawn(w, h, res, rim), drawn(w, h, res, text))[:n[0], :n[1]]; c = mix(np.broadcast_to(GREEN, (*n, 3)), WHITE, M); c, H = wear(w, h, res, c, H, 21 + i, KS, .8); shoot(f'km{i}', w, h, H, c, [bolt(x - w / 2, y - h / 2, 0, rng, .9) for x, y in KS], 312, 195)

# ---- shapes. The pictures are laid on by pack.py: here a corner says which one it wants (pic) and where on it ----
rng = np.random.default_rng(4); U = rng.uniform
def board(w, h, corner, bend, rails, front, back):  # bend(x, y): how far a place has been pushed back or forth. Returns points, places in the picture, triangles
    T = []; xs = np.unique(np.r_[-w / 2, -w / 2 + corner, np.linspace(-w / 2, w / 2, 9)[1:-1], w / 2 - corner, w / 2]); ys = np.unique(np.r_[-h / 2, -h / 2 + corner, np.linspace(-h / 2, h / 2, 5)[1:-1], h / 2 - corner, h / 2]); nx, ny = len(xs), len(ys); P = np.zeros((ny, nx, 3))
    for j, y in enumerate(ys):
        for i, x in enumerate(xs): cx = abs(x) > w / 2 - 1e-6 and abs(y) > h / 2 - 1e-6; k = corner * .293 if cx else 0; P[j, i] = (x - np.sign(x) * k, y - np.sign(y) * k, 0)
    P[..., 2] = bend(P[..., 0], P[..., 1]); uv = lambda p, s: (.5 + s * p[0] / w, .5 - p[1] / h); R = P - (0, 0, .004)
    for j in range(ny - 1):
        for i in range(nx - 1): a, b, c, d = P[j, i], P[j, i + 1], P[j + 1, i + 1], P[j + 1, i]; T.append(([a, b, c, d], [uv(p, 1) for p in (a, b, c, d)], front)); a, b, c, d = R[j, i + 1], R[j, i], R[j + 1, i], R[j + 1, i + 1]; T.append(([a, b, c, d], [uv(p, -1) for p in (a, b, c, d)], back))
    rim = [(0, i) for i in range(nx)] + [(j, nx - 1) for j in range(1, ny)] + [(ny - 1, i) for i in range(nx - 2, -1, -1)] + [(j, 0) for j in range(ny - 2, 0, -1)]
    for a, b in zip(rim, rim[1:] + rim[:1]): p = [R[a], R[b], P[b], P[a]]; T.append((p, [uv(P[a], -1), uv(P[b], -1), uv(P[b], -1), uv(P[a], -1)], back))
    for y in rails:  # the rails behind
        l = np.linspace(-w * .47, w * .47, 5); z = bend(l, 0 * l + y) * .5 - .004; d = .018; H_ = .018
        for i in range(4):
            c = [[(l[i + e], y + s * H_, z[i + e] - f * d) for e in (0, 1)] for s, f in ((-1, 0), (-1, 1), (1, 1), (1, 0))]
            for k in range(3): a, b = c[k], c[k + 1]; p = [np.array(v) for v in (a[0], b[0], b[1], a[1])]; T.append((p, [uv(v, -1) for v in p], back))
    return T
def pushed(k):  # one corner bent back, the other one a little, and a slight bow
    s = [(1, 1, .075, .30), (-1, -1, .055, .24), (-1, 1, .10, .34)][k]
    def f(x, y): d = np.maximum(0, (x * s[0] / .75 + y * s[1] / .375 - (2 - s[3] * 3.6)) / (s[3] * 3.6)); e = np.maximum(0, (-x * s[0] / .75 + y * s[1] / .375 - 1.5) / .5); return -s[2] * d ** 1.4 + .022 * e ** 1.3 + (.010, -.012, .006)[k] * np.cos(x * 2.1) + .005 * np.sin(x * 5 + k)
    return f
O = dict(corner=[board(1.5, .75, .040, pushed(k), (-.24, .24), 'corner', 'cornerback') for k in range(3)], km=[[(p, u, 'km' if f == 'km' else f) for p, u, f in board(.72, .45, .030, lambda x, y: -.030 * np.maximum(0, (x / .36 + y / .225 - 1.1) / .9) ** 1.4 + .006 * np.cos(x * 4), (-.15, .15), 'km', 'kmback')]])
flat = lambda T: [dict(p=[[round(float(e), 4) for e in v] for v in p], u=[[round(float(e), 4) for e in v] for v in u], pic=f) for p, u, f in T]
grey = lambda: tuple(np.array((.98, .96, .92)) * U(.86, 1.02))
def stake(k):  # sawn, pointed, driven in with a hammer: 1.25 m, the ground is at 0
    t = Thing(); W_, D_ = .0225, .0175; ys = [-.24, 0, .25, .55, .80, .985, 1.02]; warp = lambda y: (.006 * math.sin(y * 3 + k), .005 * math.sin(y * 2.4 + 2 * k)); ch = .005; sec = [(-W_ + ch, D_), (W_ - ch, D_), (W_, D_ - ch), (W_, -D_ + ch), (W_ - ch, -D_), (-W_ + ch, -D_), (-W_, -D_ + ch), (-W_, D_ - ch)]; R = []
    for i, y in enumerate(ys): s = (.62, 1, 1, 1, 1, 1.0, 1.10)[i]; o_ = warp(y); R.append([np.array((x * s + o_[0], y + (.010 * x / W_ * (1 if k else -1) + U(-.003, .003) if i == 6 else 0), z * s + o_[1])) for x, z in sec])
    way = [0, .035, .040, .068, .073, .108, .113, .141, .146]; row = (.210, .362)[k]; vu = lambda d, y: (y / .62 + .13 * k, row + d * 1.05)  # along the grain of planks.webp
    for i in range(len(ys) - 1): t.f += [([tuple(R[i][j]), tuple(R[i][(j + 1) % 8]), tuple(R[i + 1][(j + 1) % 8]), tuple(R[i + 1][j])], grey(), [vu(way[j], ys[i]), vu(way[j + 1], ys[i]), vu(way[j + 1], ys[i + 1]), vu(way[j], ys[i + 1])]) for j in range(8)]
    t.f.append(([tuple(p) for p in R[-1]], (.80, .74, .64), [(.3 + p[0], row + p[2]) for p in R[-1]])); return t.data(mud=.40)
O['stake'] = [stake(k) for k in range(2)]
def marker():  # a tube that gives way to a car: wider and flat at the upper end, with a reflector on both sides, in a rubber foot
    t = Thing(); white, black, rubber = (.88, .86, .80), (.030, .030, .034), (.045, .042, .040); n = 10; T = np.arange(n) / n * 2 * math.pi
    def ring(y, a, b): return [np.array((a * math.cos(s), y, -b * math.sin(s))) for s in T]
    prof = [(.05, .036, .036), (.16, .034, .034), (.30, .034, .033), (.45, .036, .031), (.60, .040, .027), (.62, .040, .027), (.88, .047, .021), (.90, .047, .021), (.97, .047, .020), (.992, .042, .016), (1.0, .030, .009)]; R = [ring(*p) for p in prof]
    for i in range(len(R) - 1): col = black if 5 <= i < 6 else white; t.f += [([tuple(R[i][j]), tuple(R[i][(j + 1) % n]), tuple(R[i + 1][(j + 1) % n]), tuple(R[i + 1][j])], col) for j in range(n)]
    t.f.append(([tuple(p) for p in R[-1]], white)); t.turn([(.085, .0), (.085, .035), (.070, .055), (.044, .070), (.038, .10)], 10, Matrix.Identity(4), rubber, (False, True))
    for s in (1, -1):  # amber plates in a frame
        y0, y1, w_, z0, z1 = .665, .835, .023, .0275, .0245
        for dw, dz, col in ((.006, .002, (.02, .02, .022)), (0, .0045, (1., .30, .04, 1))): p = [(-w_ - dw, y0 - dw, s * (z0 + dz)), (w_ + dw, y0 - dw, s * (z0 + dz)), (w_ + dw, y1 + dw, s * (z1 + dz)), (-w_ - dw, y1 + dw, s * (z1 + dz))]; t.f.append((p if s > 0 else p[::-1], col))
    return t.data(mud=.42)
O['marker'] = marker(); O['corner'] = [flat(t) for t in O['corner']]; O['km'] = [flat(t) for t in O['km']]
json.dump(O, open(f'{out}/signs.json', 'w')); print('BUILT', {k: ([len(e) for e in v] if isinstance(v, list) else len(v['I']) // 3) for k, v in O.items()})
