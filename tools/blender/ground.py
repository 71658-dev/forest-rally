# The two faces of the road, modelled in Blender and pressed into pictures the ground is drawn with (LAYER in src/world.js):
# dry earth, packed hard, cracked by the sun and strewn with stones, and wet mud, cut up by wheels and full of hollows for the water.
#   python tools/blender/ground.py [dry|wet|felt]      (needs bpy from pip, numpy and Pillow; about a minute each)      then: python tools/starters.py
# A picture is S metres wide and long, goes on without a seam along the road, and has the wheel tracks where the game has them.
import bpy, sys, os, functools
import numpy as np
from PIL import Image
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src'); S, PX, MID, TRACK = 4.16, 1024, .494 * 4.16, .86
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.view_settings.view_transform = 'Raw'; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.cycles.use_adaptive_sampling = False; sc.render.use_persistent_data = True; FEW = 3 if os.environ.get('DRAFT') else 1
sc.render.resolution_x = sc.render.resolution_y = PX; f = sc.render.image_settings; f.file_format = 'OPEN_EXR'; f.color_depth = '32'; f.color_mode = 'RGBA'; sc.render.filepath = f'/tmp/_ground{os.getpid()}.exr'
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); lin = lambda h: np.array([(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))])

# ---------- noise that comes round again after S metres ----------
@functools.lru_cache(None)
def ways(n, k): r = np.random.default_rng(1000 + k).random((n, n)) * 2 * np.pi; return np.cos(r) * 1.55, np.sin(r) * 1.55
def noise(x, y, n, k=0):  # n waves over the picture
    C, D = ways(n, k); x, y = x / S * n, y / S * n; i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - i, y - j; i %= n; j %= n; a, b = (i + 1) % n, (j + 1) % n; e = lambda t: t * t * t * (t * (t * 6 - 15) + 10); p, q = e(u), e(v)
    return ((C[j, i] * u + D[j, i] * v) * (1 - p) + (C[j, a] * (u - 1) + D[j, a] * v) * p) * (1 - q) + ((C[b, i] * u + D[b, i] * (v - 1)) * (1 - p) + (C[b, a] * (u - 1) + D[b, a] * (v - 1)) * p) * q
def fbm(x, y, n, o, k=0, fall=.5): return sum(noise(x, y, n * 2 ** e, k + e) * fall ** e for e in range(o))
@functools.lru_cache(None)
def scan(name, blur):  # the grain of a scanned ground (Poly Haven, CC0): how much brighter or darker than its surroundings each spot is
    i = Image.open(f'{SRC}/{name}.webp').convert('RGB'); a = (np.asarray(i, float) / 255) ** 2.2; g = np.fft.fft2(a, axes=(0, 1)); f = np.hypot(np.fft.fftfreq(len(a))[:, None], np.fft.fftfreq(len(a))[None]) * blur; return a / np.maximum(.01, np.fft.ifft2(g * np.exp(-f * f * 20)[..., None], axes=(0, 1)).real)
def grain(x, y, name, times, blur=40): a = scan(name, blur); n = len(a); return a[(y / S * times * n).astype(int) % n, (x / S * times * n).astype(int) % n]
def cells(x, y, n, k=0):  # way to the nearest crack in metres, and a number for the piece
    r = np.random.default_rng(2000 + k).random((n, n, 3)); x, y = x / S * n, y / S * n; i, j = np.floor(x).astype(int), np.floor(y).astype(int); best = np.full(x.shape, 9.); px = np.zeros(x.shape); py = px.copy(); who = px.copy(); P = []
    for a in (-1, 0, 1):
        for b in (-1, 0, 1): q = r[(j + b) % n, (i + a) % n]; ex, ey = i + a + .1 + .8 * q[..., 0] - x, j + b + .1 + .8 * q[..., 1] - y; d = np.hypot(ex, ey); near = d < best; best = np.where(near, d, best); px = np.where(near, ex, px); py = np.where(near, ey, py); who = np.where(near, q[..., 2], who); P.append((ex, ey))
    edge = np.full(x.shape, 9.)
    for ex, ey in P: w = np.hypot(ex - px, ey - py); edge = np.where(w > 1e-6, np.minimum(edge, ((ex + px) * (ex - px) + (ey + py) * (ey - py)) / 2 / np.maximum(w, 1e-6)), edge)
    return edge * S / n, who

# ---------- shapes ----------
def tread(x, y, s=1):  # blocks of a gravel tyre, pressed in as slanting bars
    p = (y + s * np.abs(x) * .55) / S * 64; b = ss(.20, .32, np.abs(p - np.floor(p) - .5)); return b * (1 - ss(.10, .125, np.abs(x))) * ss(.006, .014, np.abs(np.abs(x) - .045))
def dry(x, y):
    a = x - MID; o = np.abs(np.abs(a) - TRACK - .02 * noise(x * 0, y, 3, 5)); broad = fbm(x, y, 3, 3, 10); rough = fbm(x, y, 24, 5, 20, .6); track = np.exp(-(o / .17) ** 2)
    h = .010 * broad - .020 * track + .009 * np.exp(-((o - .27) / .07) ** 2) + .0050 * rough * (1 - .75 * track); t = np.where(a > 0, a - TRACK, a + TRACK); h += .0030 * tread(t, y) * track * ss(-.3, .3, noise(x, y, 7, 31))
    wx, wy = x + .035 * fbm(x, y, 16, 3, 40), y + .035 * fbm(x, y, 16, 3, 50); e, who = cells(wx, wy, 22, 1); e2, w2 = cells(wx, wy, 58, 2); where = ss(-.12, .28, fbm(x, y, 4, 3, 60) + .12 * track - .30); fine = where * ss(-.1, .3, fbm(x, y, 7, 2, 70))
    crack = np.exp(-(e / .0042) ** 2) * where * ss(-.5, .2, fbm(x, y, 12, 2, 75)); c2 = np.exp(-(e2 / .0030) ** 2) * fine; h += -.013 * crack - .005 * c2 + where * (.003 * (who - .5) - .003 * np.exp(-e / .02)); k = grain(x, y, 'road', 3); h += .0035 * np.clip(k.mean(-1) - 1, -.7, 1) * (1 - .6 * track)  # the pieces have sunk rims
    dust = ss(-.5, .6, fbm(x, y, 9, 5, 80, .6)) * (1 - .4 * track); pale, earth, red, dark = lin('#c6a87f'), lin('#ae8a60'), lin('#a07a50'), lin('#6a4e33')
    c = earth + (pale - earth) * dust[..., None]; m = ss(0, .6, fbm(x, y, 4, 4, 90))[..., None] * .6; c = c * (1 - m) + red * m; c = c * (1 + .13 * (who - .5) * where + .10 * rough)[..., None]; c = c * (1 + (k - 1) * (.85 - .45 * track[..., None])); m = np.clip(.75 * crack + .4 * c2, 0, 1)[..., None]; c = c * (1 - m) + dark * m; c = c * (1 - .16 * track * (1 - tread(t, y)))[..., None]
    return h, c.clip(.01, 1)
def wet(x, y):
    a = x - MID; h = .030 * fbm(x, y, 4, 3, 110); lump = fbm(x, y, 18, 5, 120, .62); ridged = 1 - 2 * np.abs(fbm(x, y, 13, 4, 130)); cut = np.zeros(x.shape); up = cut.copy(); bars = cut.copy(); r = np.random.default_rng(5)
    for i in range(7):  # wheels have gone through here again and again, never quite in the same place
        side = 1 if i % 2 else -1; main = i < 2; off = side * TRACK + (0 if main else r.uniform(-.30, .34)); way = .05 * noise(x * 0, y, 2 + i % 3, 140 + i) + (0 if main else .16 * noise(x * 0, y, 2, 150 + i)); t = a - off - way; o = np.abs(t); deep = (1. if main else .42) * (.75 + .35 * noise(x * 0, y, 5, 160 + i))
        k = np.exp(-(o / .135) ** 4) * deep; squeeze = np.exp(-((o - .205 - .02 * lump) / .055) ** 2) * deep * (.75 + .6 * noise(x, y, 26, 170 + i)); cut = np.maximum(cut, k); up = np.maximum(up, squeeze); bars = np.where(k > .3, tread(t, y, 1 if i % 3 else -1) * (.35 if main else .9) * ss(-.35, .2, noise(x, y, 8, 180 + i)), bars * (1 - np.clip(k * 3, 0, 1)))
    free = 1 - np.clip(cut * 1.2, 0, 1); h += -.062 * cut + .036 * up * (.6 + .4 * free) + .012 * bars + free * (.015 * lump + .010 * ridged) + (1 - free) * .0035 * lump
    pit = ss(.12, .55, fbm(x, y, 6, 2, 190)) * free; h -= .034 * pit; high = ss(-.02, .05, h + .012 * lump)
    deep_, mid_, top, clay = lin('#3d2a1a'), lin('#5c4229'), lin('#7d5f3f'), lin('#6b4a2c'); w = ss(-.07, .0, h)[..., None]; c = deep_ * (1 - w) + mid_ * w; c = c * (1 - .7 * high[..., None]) + top * .7 * high[..., None]; m = ss(0, .7, fbm(x, y, 5, 4, 200))[..., None] * .5; c = c * (1 - m) + clay * m; k = grain(x, y, 'road', 3); k2 = grain(x, y, 'stones', 2, 90); return h, (c * (1 + .22 * lump)[..., None] * (1 + .30 * (k - 1)) * (1 + .45 * (k2 - 1) * (1 - .7 * cut[..., None]))).clip(.004, 1)

def ball(n):  # a round of points and faces
    import bmesh
    b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=n, radius=1); p = np.array([v.co[:] for v in b.verts]); q = np.array([[v.index for v in t.verts] for t in b.faces]); b.free(); return p, q
def stones(kind, height):  # stones pressed into the ground, big ones and small, where wheels leave them; those at a seam lie on both sides of it
    r = np.random.default_rng(9 if kind == 'dry' else 11); P, F, C, at = [], [], [], 0; HUES = [lin(h) for h in (('#94866f', '#a8967a', '#7d7364', '#b8a482', '#957757', '#746757', '#a18d74') if kind == 'dry' else ('#5e5145', '#6d5a47', '#4d4540', '#725d46'))]
    for sub, n, lo, hi in ((3, 110, .018, .040), (2, 2200, .008, .018), (1, 26000, .0036, .008)) if kind == 'dry' else ((3, 60, .018, .045), (2, 700, .008, .018), (1, 7000, .004, .008)):
        p, q = ball(sub); done = 0
        while done < n:
            x, y = r.uniform(0, S, 2).tolist(); a = abs(x - MID); keep = (.10 + .9 * np.exp(-(a / .36) ** 2) + .95 * ss(1.18, 1.75, a)) * (.25 + .75 * ss(-.35, .35, float(noise(np.array(x), np.array(y), 6, 300)))) * (1 - .9 * np.exp(-((a - TRACK) / .19) ** 2))
            if r.random() > keep: continue
            done += 1; s = lo + (hi - lo) * r.random() ** 2; v = p * (1 + .20 * np.sin(p @ r.normal(0, 2.2, 3) + r.uniform(0, 6))[:, None])
            for _ in range(5 if sub > 1 else 2): d = r.normal(0, 1, 3); d /= np.linalg.norm(d); k = v @ d - r.uniform(.55, .85); v = v - np.maximum(0, k)[:, None] * d  # broken faces
            v = v * (s * r.uniform(.8, 1.3), s * r.uniform(.65, 1.), s * r.uniform(.5, .8)); t = r.uniform(0, 6.283); v = np.stack([v[:, 0] * np.cos(t) - v[:, 1] * np.sin(t), v[:, 0] * np.sin(t) + v[:, 1] * np.cos(t), v[:, 2]], 1); z = float(height(np.array([[x]]), np.array([[y]]))[0][0, 0]); c = HUES[r.integers(len(HUES))] * r.uniform(.75, 1.25)
            for dx in [0] + [S] * (x < .05) + [-S] * (x > S - .05):
                for dy in [0] + [S] * (y < .05) + [-S] * (y > S - .05): P.append(v + (x + dx, y + dy, z + s * (.16 if kind == 'dry' else .02))); F.append(q + at); C.append(np.tile(c, (len(v), 1))); at += len(v)
    return np.concatenate(P), np.concatenate(F), np.concatenate(C)

# ---------- pictures ----------
def add(name, p, f, c, smooth):  # y runs down the picture, so it is turned over for Blender
    m = bpy.data.meshes.new(name); m.vertices.add(len(p)); m.vertices.foreach_set('co', (p * (1, -1, 1)).astype(np.float32).ravel()); f = f[:, ::-1]; k = f.shape[1]; m.loops.add(f.size); m.loops.foreach_set('vertex_index', f.ravel().astype(np.int32)); m.polygons.add(len(f)); m.polygons.foreach_set('loop_start', np.arange(len(f), dtype=np.int32) * k); m.polygons.foreach_set('use_smooth', np.full(len(f), smooth))
    m.attributes.new('tint', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.hstack([c, np.ones((len(c), 1))]).astype(np.float32).ravel()); m.update(calc_edges=True); o = bpy.data.objects.new(name, m); sc.collection.objects.link(o); return o
def look(kind):  # a material that shows one thing: colour, direction, height or how open to the sky a spot is
    m = bpy.data.materials.new(kind); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); e = N.new('ShaderNodeEmission'); L.new(e.outputs[0], N.new('ShaderNodeOutputMaterial').inputs[0]); link = lambda s: L.new(s, e.inputs[0]); g = N.new('ShaderNodeNewGeometry')
    if kind == 'tint':
        a = N.new('ShaderNodeAttribute'); a.attribute_name = 'tint'; link(a.outputs['Color'])
    elif kind == 'open': a = N.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = .09; a.samples = 1; link(a.outputs['AO'])
    else: link(g.outputs['Normal' if kind == 'way' else 'Position'])
    return m
def shoot(kind, spp):
    m = look(kind)
    for o in sc.objects:
        if o.type == 'MESH': o.data.materials.clear(); o.data.materials.append(m)
    sc.cycles.samples = -(-spp // FEW); bpy.ops.render.render(write_still=True); i = bpy.data.images.load(sc.render.filepath, check_existing=False); i.colorspace_settings.name = 'Non-Color'; a = np.empty(PX * PX * 4, np.float32); i.pixels.foreach_get(a); bpy.data.images.remove(i); os.remove(sc.render.filepath); return a.reshape(PX, PX, 4)[::-1, :, :3].astype(float)
def make(kind):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    shape = dict(dry=dry, wet=wet)[kind]; n = 1600; edge = 40; t = np.arange(-edge, n + edge + 1) * S / n; x, y = np.meshgrid(t, t); h, c = shape(x, y); w = len(t); i = np.arange((w - 1) * w).reshape(w - 1, w)[:, :-1].ravel()
    add('ground', np.stack([x, y, h], -1).reshape(-1, 3), np.stack([i, i + 1, i + 1 + w, i + w], 1), c.reshape(-1, 3), True); add('stones', *stones(kind, shape), False)
    cam = bpy.data.objects.new('eye', bpy.data.cameras.new('eye')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = S; cam.location = (S / 2, -S / 2, 5); sc.collection.objects.link(cam); sc.camera = cam
    c, way, z, ao = shoot('tint', 12), shoot('way', 12), shoot('place', 8)[..., 2], shoot('open', 48)[..., 0]
    g = c @ (.3, .6, .1); lo, hi = np.quantile(z, (.01, .99)); z = ((z - lo) / (hi - lo)).clip(0, 1); c = c * (.35 + .65 * ao ** 1.3)[..., None]; c = np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - .055).clip(0, 1)
    way = way / np.maximum(1e-6, np.linalg.norm(way, axis=-1, keepdims=True)); b = (z ** .8 * (.45 + .55 * ao)); b = b if kind == 'wet' else .30 + .62 * b
    to8 = lambda a: Image.fromarray((a.clip(0, 1) * 255 + .5).astype(np.uint8), 'RGB'); name = dict(dry='dry', wet='wetmud')[kind]; to8(c).save(f'{SRC}/{name}.webp', quality=82, method=6); to8(np.dstack([way[..., 0] * .5 + .5, -way[..., 1] * .5 + .5, b])).save(f'{SRC}/{name}_n.webp', quality=78, method=6); print(name, 'mean colour', (c.mean((0, 1)) * 255).round(), 'height', b.mean().round(2), np.quantile(b, (.1, .5, .9)).round(2), flush=True)
def felt():  # the same shapes as the wheels feel them (src/bumps.js): 64 x 64 heights, spread over the patch where a tyre touches the ground
    import base64
    t = (np.arange(256) + .5) * S / 256; x, y = np.meshgrid(t, t); fx = np.fft.fftfreq(256, S / 256); soft = np.exp(-2 * (np.pi * .075) ** 2 * (fx[:, None] ** 2 + fx[None] ** 2)); o = []
    for shape in (dry, wet): h = np.fft.ifft2(np.fft.fft2(shape(x, y)[0]) * soft).real.reshape(64, 4, 64, 4).mean((1, 3)); h -= h.mean(); lo, hi = h.min(), h.max(); print('felt', shape.__name__, lo.round(3), hi.round(3)); o.append(f"[{lo:.4f}, {hi:.4f}, '{base64.b64encode(((h - lo) / (hi - lo) * 255 + .5).astype(np.uint8).tobytes()).decode()}']")
    open(f'{SRC}/bumps.js', 'w').write(f"""// Made by tools/blender/ground.py: how high the dry and the muddy road stand, {S} m wide and long, 64 x 64 spots each, as the wheels feel them.
const S = {S}, N = 64, MID = .494, load = ([lo, hi, s]) => Float32Array.from(atob(s), c => lo + (hi - lo) * c.charCodeAt(0) / 255);
const DRY = load({o[0]}), MUD = load({o[1]});
const at = (H, u, v) => {{ u = (u - Math.floor(u)) * N - .5; v = (v - Math.floor(v)) * N - .5; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, i0 = i & 63, i1 = i + 1 & 63, j0 = (j & 63) * N, j1 = (j + 1 & 63) * N; return (H[j0 + i0] * (1 - a) + H[j0 + i1] * a) * (1 - b) + (H[j1 + i0] * (1 - a) + H[j1 + i1] * a) * b; }};
// off: metres to the right of the middle of the road, s: metres along it, wet: 0 dry to 1 mud
export const bump = (off, s, wet) => {{ const u = MID + off / S, v = s / S; return (wet < 1 ? at(DRY, u, v) * (1 - wet) : 0) + (wet > 0 ? at(MUD, u, v) * wet : 0); }};
// the same height as the ground pictures have it, 0 to 1 (their blue channel): water stands where it is low
const low = (H, u, v) => {{ const [a, b] = H === MUD ? [{o[1].split(',')[0][1:]}, {o[1].split(',')[1]}] : [{o[0].split(',')[0][1:]}, {o[0].split(',')[1]}]; return Math.max(0, (at(H, u, v) - a) / (b - a)); }};
export const lowness = (off, s, wet) => {{ const u = MID + off / S, v = s / S; return (.30 + .56 * low(DRY, u, v) ** .8) * (1 - wet) + .92 * low(MUD, u, v) ** .8 * wet; }};
""")
felt()
for kind in sys.argv[1:] or ['dry', 'wet']: kind == 'felt' or make(kind)
