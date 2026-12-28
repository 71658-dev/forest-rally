# Gives the car of the game the shade in its corners and the seams between its panels, both worked out in Blender:
#   node tools/car-model.mjs unpack <folder>
#   blender -b --factory-startup -P tools/blender/car.py -- <folder>        (or python with the bpy, scipy, shapely and Pillow packages)
#   node tools/car-model.mjs pack <folder>
# Every point of the model learns how much of its surroundings other parts of the car hide (occ, 0 open to 1 hidden). The painted
# shell has pictures instead: carpaint_r.webp holds how open a spot is in red beside its roughness in green, and carpaint_n.webp the
# rounded edges along the seams and the screws. The seams lie where rally_car_27/source/body.py cuts the panels.
import bpy, sys, os, json
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]; out = os.path.abspath(a[0]); here = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(here, '..', '..', 'src')
only = a[1:]; sys.argv = sys.argv[:1]; sys.dont_write_bytecode = True; sys.path.insert(0, os.path.join(here, '..', '..', 'rally_car_27', 'source'))
import body as B, field as F
from PIL import Image
from scipy.ndimage import gaussian_filter, distance_transform_edt

bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.world = bpy.data.worlds.new('w'); sc.view_settings.view_transform = 'Raw'
sc.cycles.use_denoising = False; bk = sc.render.bake; vl = bpy.context.view_layer
man = json.load(open(os.path.join(out, 'man.json'))); raw = lambda n, k: np.fromfile(os.path.join(out, f'{n}.{k}'), dict(Int16Array='<i2', Uint16Array='<u2', Int8Array='i1', Uint8Array='u1', Uint32Array='<u4')[man[n][k][0]]).reshape(-1, man[n][k][1])
T = lambda p: np.stack([p[:, 2], p[:, 0], p[:, 1]], 1)  # game to the axes of the original model: x to the rear, y to the right, z up
MID = np.array([1.29, 0, -.024])  # the game measures from the middle between the axles, and a little lower

def mesh(name, P, N, I, flip=False):
    me = bpy.data.meshes.new(name); me.from_pydata(P.tolist(), [], (I[:, ::-1] if flip else I).tolist()); me.polygons.foreach_set('use_smooth', [True] * len(I))
    me.normals_split_custom_set_from_vertices((-N if flip else N).tolist()); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
geo = {}
for n in man:
    if n not in ('t',): P = raw(n, 'POSITION') * 1e-4 + np.array(man[n].get('t') or (0, 0, 0)); N = raw(n, 'NORMAL') / 127.; N /= np.linalg.norm(N, axis=1)[:, None] + 1e-9; geo[n] = (T(P), T(N), raw(n, 'I').reshape(-1, 3).astype(int))
place = {}  # where each part stands; the wheels stand in the arches while those are baked
WHEEL = ('tyre', 'rim', 'hubF', 'hubR')
for n, (P, N, I) in geo.items():
    if n in WHEEL: continue
    place[n] = mesh(n, P + MID, N, I)
for x in (0, 2.58):
    for s in (-1, 1):
        for n in ('tyre', 'rim', 'hubF' if x == 0 else 'hubR'):
            P, N, I = geo[n]; k = np.array([1, 1, 1]) if s < 0 else np.array([-1, -1, 1]) if n in ('tyre', 'rim') else np.array([1, -1, 1]); place[f'{n}{x}{s}'] = mesh(n, P * k + (x, s * .815, .325), N * k, I, False)
THIN = ('vinyl', 'glass', 'lens', 'wtext')  # these let light through or lie flat on another part

def bake(o, dist, samples, kind='AO', image=None):
    for q in sc.objects: q.select_set(False)
    o.select_set(True); vl.objects.active = o; sc.cycles.samples = samples; sc.world.light_settings.distance = dist; bk.target = 'IMAGE_TEXTURES' if image else 'VERTEX_COLORS'; bk.margin = 16; bk.use_clear = True
    if not o.data.materials:
        m = bpy.data.materials.new('m'); m.use_nodes = True; o.data.materials.append(m)
    if image: t = o.data.materials[0].node_tree; i = t.nodes.get('to') or t.nodes.new('ShaderNodeTexImage'); i.name = 'to'; i.image = image; t.nodes.active = i
    bpy.ops.object.bake(type=kind)
NEAR, FAR = .09, .55  # two reaches: the crease itself, and the wide shade under a wing or in an arch
def corner(o):  # per point; the better side of a thin sheet counts, for the game shows both
    r = []
    for d, w in ((NEAR, .45), (FAR, .55)):
        c = o.data.color_attributes.get('ao') or o.data.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = c; bake(o, d, 96); v = np.empty(len(c.data) * 4, np.float32); c.data.foreach_get('color', v); r.append(w * v.reshape(-1, 4)[:, 0])
    return sum(r)
def alone(names):
    for k, q in place.items(): q.hide_render = k not in names
if not only or set(only) & {'points', *man}:
    body = [k for k in place if k not in THIN]; wheels = [k for k in place if k.startswith(WHEEL)]
    for n in man:
        if n == 'paint' or [k for k in only if k in man] and n not in only: continue
        P, N, I = geo[n]; w = n in WHEEL; near = ['tyre0-1', 'rim0-1', 'hubF0-1', 'hubR2.58-1', 'tyre2.58-1', 'rim2.58-1'] if w else body; move = np.array([2.58 if n == 'hubR' else 0, -.815, .325]) if w else MID; got = []
        if w: keep = {k: place[k] for k in near}
        for flip in (False, True):
            o = mesh('it', P + move, N, I, flip); o.visible_shadow = n not in THIN; alone([k for k in near if not (k == n or (w and k.startswith(n)))]); got.append(corner(o)); bpy.data.objects.remove(o)
        v = np.clip(np.maximum(*got), 0, 1); v = v * .8 + .2 if n in ('cabin', 'helm') else v ** .6 if n == 'dark' else v  # grille and ducts stay readable; the windows let more light in than counted here
        np.round((1 - v) * 255).astype('u1').tofile(os.path.join(out, n + '.occ')); print('LOG', n, 'open', v.mean().round(3), np.percentile(v, [5, 25, 50, 75]).round(2), flush=True)

# ---------- the painted shell ----------
W, H = 4096, 2048
P, N, I = geo['paint']; P = P + MID; uv = raw('paint', 'TEXCOORD_0') / 65535.; c = P[I].mean(1); fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); fn /= np.linalg.norm(fn, axis=1)[:, None] + 1e-12
g = F.grad(c); g /= np.linalg.norm(g, axis=1)[:, None] + 1e-9; skin = (np.abs(F.F(c)) < .0025) & (np.abs((fn * g).sum(1)) > .5); print('LOG off', np.percentile(F.F(c), [5, 25, 50, 75, 95]).round(4)); print('LOG skin', skin.sum(), 'of', len(I), 'above', (F.F(c) > .0025).sum())
def shell(I):
    o = mesh('shell', P, N, I); l = o.data.uv_layers.new(name='UVMap'); u = uv[I.ravel()].copy(); u[:, 1] = 1 - u[:, 1]; l.data.foreach_set('uv', u.ravel()); return o
def picture(name, w, h): return bpy.data.images.new(name, w, h, alpha=False, float_buffer=True, is_data=True)
def pixels(i): v = np.empty(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(v); return v.reshape(i.size[1], i.size[0], 4)[::-1]
if not only or 'paint' in only:
    place['paint'].hide_render = True; alone([k for k in place if k not in THIN + ('paint',)]); o = shell(I[skin]); r = 0
    deep = mesh('deep', P, N, I[~skin])  # the edges that turn in
    for d, w in ((NEAR, .45), (FAR, .55)): i = picture(f'ao{d}', W // 2, H // 2); bake(o, d, 160, image=i); r = r + w * pixels(i)[..., 0]
    np.save(os.path.join(out, 'shell_ao.npy'), r.astype(np.float32)); i = picture('pos', W, H); bake(o, 1, 1, 'POSITION', i); np.save(os.path.join(out, 'shell_pos.npy'), pixels(i)[..., :3].astype(np.float32)); print('LOG shell', r[r > 0].mean())
# ---- where the seams run, by distance in metres; rows of screws hold the wide arches and the bumpers ----
def slope(f, p, ok):  # turns the values of f into true distances along the surface
    h, w = ok.shape; gx, gy = np.zeros((h, w)), np.zeros((h, w)); v = np.where(ok, f, np.nan)
    up = lambda q, ax: (np.roll(q, -1, ax) - np.roll(q, 1, ax)) / 2
    du, dv = up(p, 1), up(p, 0); fu, fv = up(v, 1), up(v, 0); E_, F_, G_ = (du * du).sum(2), (du * dv).sum(2), (dv * dv).sum(2); det = E_ * G_ - F_ * F_
    with np.errstate(all='ignore'): g = np.sqrt((G_ * fu * fu - 2 * F_ * fu * fv + E_ * fv * fv) / det)
    return np.where(np.isfinite(g), np.clip(g, .35, 3), 1)
if not only or 'seams' in only:
    from scipy.spatial import cKDTree
    pos = np.load(os.path.join(out, 'shell_pos.npy')).astype(float); ok = np.abs(pos).sum(2) > 0; p = pos[ok]; x, y, z = p[:, 0], np.abs(p[:, 1]), p[:, 2]; full = lambda v, fill=9.: (lambda q: (q.__setitem__(ok, v), q)[1])(np.full(ok.shape, fill))
    door, hood = B.door(p), B.hood_r(p); none = np.full(len(p), 9.); d = np.full(ok.shape, 9.); soft = d.copy()
    for f, where in ((door, y > .5), (B.dsplit(p), door < 0), (hood, z > .6), (B.tgate(p), x > 2.72), (B.bseam(p), (z < .80) & (y > .6) & (hood > 0)), (B.rbump(p), x > 2.92)):
        q = full(f); d = np.minimum(d, np.where(full(where, 0) > 0, np.abs(q) / slope(q, pos, ok), 9))
    for f, where in ((B.headl(p), x < .1), (B.gframe(p), x < -.5), (B.lamp(p), x > 2.6)): q = full(f); soft = np.minimum(soft, np.where(full(where, 0) > 0, np.abs(q) / slope(q, pos, ok), 9))
    # screws: x and z as seen from the side, for both sides of the car
    pts = []; arc = lambda cx, r, a0, a1, step: [(cx + r * np.cos(t), .33 + r * np.sin(t)) for t in np.radians(np.linspace(a0, a1, int(round(np.radians(a1 - a0) * r / step)) + 1))]
    side = arc(.02, .405 + .024, 12, 168, .10) + arc(2.58, .395 + .024, 10, 170, .10) + [(-.315 - .017, v) for v in (.50, .58, .66)]
    tree = cKDTree(np.c_[x, z]); out_ = y > .62
    for q in side:
        for s in (-1, 1):
            i = np.array(tree.query_ball_point(q, .003), int); i = i[out_[i] & (np.sign(p[i, 1]) == s)] if len(i) else i
            if len(i): pts.append(p[i[np.argmax(y[i])]])
    back = [(v, .605 - .020) for v in np.linspace(-.80, .80, 13) if abs(v) > .1]; tree = cKDTree(np.c_[p[:, 1], z])
    for q in back:
        i = np.array(tree.query_ball_point(q, .003), int); i = i[x[i] > 3.0] if len(i) else i
        if len(i): pts.append(p[i[np.argmax(x[i])]])
    pts = np.array(pts); r = full(cKDTree(pts).query(p, distance_upper_bound=.03)[0].clip(0, 9)); print('LOG screws', len(pts))
    # the shape: edges rolled in over 4 mm, a flat dish under each screw and its round head
    GAP, ROLL = .0016, .0042; e = np.clip((GAP + ROLL - d) / ROLL, 0, 1); height = -.0032 * (1 - np.sqrt(1 - .96 * e * e)); e = np.clip((ROLL * .8 - soft) / (ROLL * .8), 0, 1); height -= .0014 * e * e
    HEAD = .0062; height += np.where(r < HEAD, .0022 * np.sqrt(np.clip(1 - (r / HEAD) ** 2, 0, 1)), 0) - .0007 * np.clip((.0105 - r) / .002, 0, 1)
    dark = np.maximum(np.exp(-(d / .0029) ** 2), .5 * np.exp(-(soft / .004) ** 2)); dark = np.maximum(dark, .75 * np.exp(-((r - HEAD - .0008) / .0017) ** 2)); wide = np.maximum(.15 * np.exp(-(d / .012) ** 2), .10 * np.exp(-(soft / .012) ** 2)); wide = np.maximum(wide, .12 * np.exp(-(r / .013) ** 2))
    dark = np.clip(np.maximum(dark, wide), 0, 1) # a thin line and the dirt beside it
    # outside of the panels the pictures go on as at their edge, so that nothing shines through at small sizes
    far = distance_transform_edt(~ok, return_distances=True, return_indices=True); near = far[0] < 24; grow = lambda v: np.where(near, v[tuple(far[1])], 0); hole = near & ~ok
    height, dark = grow(height), grow(dark)
    # Blender turns the heights into directions, as it knows how each picture lies on the shell
    i = picture('height', W, H); v = np.ones((H, W, 4), np.float32); v[..., :3] = (height * 100)[..., None]; i.pixels.foreach_set(v[::-1].ravel()); i.update()
    if 'shell' not in bpy.data.objects: shell(I[skin])
    o = bpy.data.objects['shell']; alone([]); m = bpy.data.materials.new('bump'); m.use_nodes = True; o.data.materials.clear(); o.data.materials.append(m); t = m.node_tree; tex = t.nodes.new('ShaderNodeTexImage'); tex.image = i; tex.interpolation = 'Cubic'; b = t.nodes.new('ShaderNodeBump'); b.inputs['Distance'].default_value = .01; b.inputs['Strength'].default_value = 1
    bs = next(q for q in t.nodes if q.type == 'BSDF_PRINCIPLED'); t.links.new(tex.outputs[0], b.inputs['Height']); t.links.new(b.outputs[0], bs.inputs['Normal']); q = picture('n', W, H); bk.normal_space = 'TANGENT'; bake(o, 1, 4, 'NORMAL', q); nm = pixels(q)[..., :3] * 2 - 1; nm[..., :2] /= np.maximum(1, np.hypot(nm[..., 0], nm[..., 1]) / .8)[..., None]
    flat = (d > .009) & (soft > .009) & (r > .013) | hole; nm[flat | ~near] = (0, 0, 1); print('LOG normal', np.abs(nm[..., :2]).max(), (~flat & ok).mean())
    pic = np.zeros((H, W, 3), 'u1'); pic[..., 0] = np.round(127 + nm[..., 0] * 127); pic[..., 1] = np.round(127 + nm[..., 1] * 127); pic[..., 2] = np.round(255 * dark); Image.fromarray(pic).save(os.path.join(out, 'carpaint_n.png'))
    # how open each spot is, in the red of the picture that holds its roughness
    ao = np.load(os.path.join(out, 'shell_ao.npy')); ok2 = ok[::2, ::2] & ok[1::2, 1::2]; ao[~ok2] = 0; f = distance_transform_edt(~ok2, return_indices=True)[1]; ao = np.clip(ao[tuple(f)], 0, 1); line = dark.reshape(H // 2, 2, W // 2, 2).mean((1, 3)); ao = ao * (1 - .45 * line); np.save(os.path.join(out, 'open.npy'), ao.astype(np.float32))
    old = os.path.join(out, 'carpaint_r_before.webp'); now = os.path.join(SRC, 'carpaint_r.webp')
    if not os.path.exists(old): open(old, 'wb').write(open(now, 'rb').read())
    v = np.array(Image.open(old).convert('RGB')); v[..., 0] = np.round(ao * 255); Image.fromarray(v).save(now, 'webp', quality=82, method=6)
    Image.fromarray(pic).save(os.path.join(SRC, 'carpaint_n.webp'), 'webp', quality=92, method=6)
    for k in ('carpaint_n', 'carpaint_r'): print('LOG', k, os.path.getsize(os.path.join(SRC, k + '.webp')))
