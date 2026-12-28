# Builds the cabin and the raised hide board by board, photographs their sides, and writes the simple shapes the game puts those pictures on:
#   blender -b --factory-startup -P tools/blender/houses.py -- <folder> [pictures ...]      then: python tools/blender/pack.py <folder> houses
# All places are given as in the game: x to the right, y up, z towards the viewer who stands before the door.
import bpy, bmesh, sys, os, json, math
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; out = a[0]; todo = a[1:]; os.makedirs(out, exist_ok=True); rng = np.random.default_rng(12); U = rng.uniform
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; sc.render.image_settings.color_mode = 'RGBA'; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.cycles.use_adaptive_sampling = False; sc.cycles.pixel_filter_type = 'BOX'; sc.render.use_persistent_data = True
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.clip_end = 400
G = lambda p: (p[0], -p[2], p[1])  # game to Blender

# ---- one material: painted or bare wood, tiles, stone. col: colour, under: what shows where it is worn off, wear: how much of it is (0 to 1), gr: place along and across the grain, rough: how deep the grain is ----
m = bpy.data.materials.new('all'); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; N.clear()
def node(kind, **kw):
    n = N.new('ShaderNode' + kind)
    for k, v in kw.items(): setattr(n, k, v)
    return n
def math_(op, x, y=None, z=None):
    n = node('Math', operation=op)
    for i, v in enumerate((x, y, z)):
        if v is None: continue
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: L.new(v, n.inputs[i])
    return n.outputs[0]
def noise(v, scale, detail): n = node('TexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = .62; L.new(v, n.inputs['Vector']); return n.outputs[0]
attr = lambda k, o='Color': (lambda n: (setattr(n, 'attribute_name', k), n.outputs[o])[1])(node('Attribute'))
gr, geo = attr('gr', 'Vector'), node('NewGeometry'); grain = noise(gr, 1, 5); spots = noise(geo.outputs['Position'], 3.1, 9); big = noise(geo.outputs['Position'], .9, 3)
worn = math_('MULTIPLY', math_('SUBTRACT', math_('ADD', spots, math_('MULTIPLY', math_('SUBTRACT', grain, .5), .55)), math_('SUBTRACT', 1, attr('wear', 'Fac'))), 16); worn = math_('MINIMUM', math_('MAXIMUM', worn, 0), 1)
mix = node('Mix', data_type='RGBA'); L.new(worn, mix.inputs[0]); L.new(attr('col'), mix.inputs[6]); L.new(attr('under'), mix.inputs[7])
deep = attr('rough', 'Fac'); tone = math_('MULTIPLY', math_('ADD', 1, math_('MULTIPLY', math_('SUBTRACT', grain, .5), math_('MULTIPLY', deep, 2.6))), math_('ADD', .72, math_('MULTIPLY', big, .56)))
vm = node('VectorMath', operation='SCALE'); L.new(mix.outputs[2], vm.inputs[0]); L.new(tone, vm.inputs['Scale'])
bump = node('Bump'); bump.inputs['Distance'].default_value = .012; L.new(math_('SUBTRACT', math_('MULTIPLY', grain, deep), math_('MULTIPLY', worn, .10)), bump.inputs['Height'])
v = node('VectorTransform', vector_type='NORMAL', convert_from='WORLD', convert_to='CAMERA'); L.new(bump.outputs[0], v.inputs[0]); q = node('VectorMath', operation='MULTIPLY_ADD'); q.inputs[1].default_value = q.inputs[2].default_value = (.5, .5, .5); L.new(v.outputs[0], q.inputs[0])
ao = node('AmbientOcclusion', samples=4); ao.inputs['Distance'].default_value = .45; e = node('Emission'); o = node('OutputMaterial'); L.new(e.outputs[0], o.inputs[0]); kinds = [vm.outputs[0], q.outputs[0], ao.outputs['AO']]

# ---- the building blocks ----
class Part:  # many pieces in one mesh; a part is what one picture shows
    def __init__(s, name): s.name, s.V, s.F, s.A = name, [], [], dict(col=[], under=[], wear=[], gr=[], rough=[])
    def add(s, V, F, at, col, under, wear, rough, grain, across=(16, 16)):
        k = len(s.V); n = len(V); V = np.asarray(V, float); tint = U(.86, 1.14); off = U(0, 50, 3); x = [i for i in range(3) if i != grain]
        g = np.zeros((n, 3)); g[:, 0] = V[:, grain] * 1.3; g[:, 1] = V[:, x[0]] * across[0]; g[:, 2] = V[:, x[1]] * across[1]
        s.V += [G(at @ Vector(p)) for p in V]; s.F += [[i + k for i in f] for f in F]
        for key, val in (('col', [[*(np.asarray(col) * tint), 1]] * n), ('under', [[*under, 1]] * n), ('wear', [wear] * n), ('gr', (g + off).tolist()), ('rough', [rough] * n)): s.A[key] += val
    def done(s):
        me = bpy.data.meshes.new(s.name); me.from_pydata(s.V, [], s.F); me.materials.append(m)
        for k, kind in (('col', 'FLOAT_COLOR'), ('under', 'FLOAT_COLOR'), ('wear', 'FLOAT'), ('gr', 'FLOAT_VECTOR'), ('rough', 'FLOAT')):
            at = me.attributes.new(k, kind, 'POINT'); at.data.foreach_set({'FLOAT_COLOR': 'color', 'FLOAT': 'value', 'FLOAT_VECTOR': 'vector'}[kind], np.asarray(s.A[k], np.float32).ravel())
        o = bpy.data.objects.new(s.name, me); sc.collection.objects.link(o); return o
def block(w, h, d, bev):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1)
    for x in b.verts: x.co = Vector((x.co.x * w, x.co.y * h, x.co.z * d))
    if bev: bmesh.ops.bevel(b, geom=list(b.edges), offset=min(bev, .3 * min(w, h, d)), segments=1, affect='EDGES')
    b.verts.index_update(); r = [tuple(x.co) for x in b.verts], [[x.index for x in f.verts] for f in b.faces]; b.free(); return r
GREY = (.145, .125, .100); RED, TRIM, DARK, RAW, GREEN = (.245, .036, .022), (.60, .56, .47), (.070, .056, .044), (.250, .195, .130), (.040, .085, .062)
def at(x, y, z, rx=0, ry=0, rz=0): return Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')
def board(p, w, h, d, M, col, wear=.30, under=GREY, rough=.55, bev=.006, loose=.004):  # a little out of line, as nailed by hand
    grain = int(np.argmax((w, h, d))); p.add(*block(w, h, d, bev), M @ at(*U(-loose, loose, 3), *(U(-loose, loose, 3) * 1.2)), col, under, wear, rough, grain)
parts = {}
def part(n): return parts.setdefault(n, Part(n))

# ---- the cabin: 5.2 x 4.2 m, walls 2.35 high, the roof rises 1.35 m ----
w, d, h, rise = 5.2, 4.2, 2.35, 1.35; sl = math.atan2(rise, d / 2); LR = math.hypot(rise, d / 2) + .5; WIN = ((-1.7, 1.45, .95, .85), (1.45, 1.45, .95, .85)); DOOR = (-.2, 1.02, .95, 1.95)
def wall(p, W, H, M, top=None, holes=()):  # upright boards with battens over the joints
    n = round(W / .21); s = W / n
    for i in range(n + 1):
        for k, x, ww, z, dd in ((0, (i + .5) * s - W / 2, s - .012, 0, .03), (1, i * s - W / 2, .048, .026, .028)):
            if k == 0 and i == n: continue
            Hh = H if top is None else H + top(x); cut = [(0, Hh)]
            for hx, hy, hw, hh in holes:
                if abs(x - hx) < hw / 2 + ww / 2: cut = [c for a_, b_ in cut for c in ((a_, min(b_, hy - hh / 2)), (max(a_, hy + hh / 2), b_)) if c[1] - c[0] > .02]
            for a_, b_ in cut: board(p, ww, b_ - a_, dd, M @ at(x, (a_ + b_) / 2, z), RED, .25 + (.05 if a_ < .1 else 0) + U(-.03, .03), rough=.42)
F = part('front'); Mf = at(0, .1, d / 2 + .045); wall(F, w, h, Mf, holes=[(DOOR[0], DOOR[1] - .1, DOOR[2], DOOR[3] + .1)] + [(x, y - .1, a_, b_) for x, y, a_, b_ in WIN])
board(F, w - .02, h, .05, at(0, h / 2 + .1, d / 2 - .06), DARK)
for s in (-1, 1): board(F, .15, h, .05, at(s * (w / 2 - .02), h / 2 + .1, d / 2 + .085), TRIM, .36)
for x, y, a_, b_ in WIN:
    z = d / 2 + .09; board(F, a_ + .24, .11, .05, at(x, y + b_ / 2 + .05, z), TRIM, .36); board(F, a_ + .28, .06, .11, at(x, y - b_ / 2 - .03, z + .02), TRIM, .40)
    for s in (-1, 1): board(F, .11, b_, .05, at(x + s * (a_ / 2 + .05), y, z), TRIM, .37)
z = d / 2 + .09; board(F, DOOR[2] + .26, .12, .055, at(DOOR[0], 2.06, z), TRIM, .34)
for s in (-1, 1): board(F, .12, 1.95, .05, at(DOOR[0] + s * (DOOR[2] / 2 + .05), 1.025, z), TRIM, .38)
for i in range(6): board(F, DOOR[2] / 6 - .006, 1.93, .04, at(DOOR[0] + (i - 2.5) * DOOR[2] / 6, 1.03, d / 2 + .005), GREEN, .31, rough=.4)
for y in (.42, 1.65): board(F, .86, .13, .03, at(DOOR[0], y, d / 2 + .04), GREEN, .33, rough=.4); board(F, .60, .035, .012, at(DOOR[0] - .14, y, d / 2 + .062), (.03, .027, .025), .35, (.12, .055, .028), .3)
board(F, .035, .17, .02, at(DOOR[0] + .37, 1.08, d / 2 + .035), (.03, .028, .026), .3, (.12, .055, .028), .3); board(F, .12, .022, .03, at(DOOR[0] + .33, 1.12, d / 2 + .06), (.045, .042, .038), .2, (.12, .055, .028), .2)
B = part('back'); wall(B, w, h, at(0, .1, -d / 2 - .045, 0, math.pi)); board(B, w, h, .05, at(0, h / 2 + .1, -d / 2 + .06), DARK)
for s in (-1, 1): board(B, .15, h, .05, at(s * (w / 2 - .02), h / 2 + .1, -d / 2 - .085), TRIM, .37)
for c, n in ((1, 'side'), (-1, 'far')):
    S = part(n); wall(S, d, h, at(c * (w / 2 + .045), .1, 0, 0, c * math.pi / 2), top=lambda x: rise * (1 - abs(x) / (d / 2)) + .06); board(S, .05, h, d - .02, at(c * (w / 2 - .06), h / 2 + .1, 0), DARK)
    for s in (-1, 1): board(S, .05, h, .15, at(c * (w / 2 + .085), h / 2 + .1, s * (d / 2 - .02)), TRIM, .37)
# firewood along one wall: split logs with their light ends towards the viewer
W_ = part('stack')
for r in range(8):
    for k in range(13):
        R = U(.074, .096); y = .05 + r * .118 + U(-.012, .012); zz = -.80 + k * .134 + (r % 2) * .06 + U(-.012, .012); n = int(rng.integers(3, 7)); ang = np.sort(U(0, .55, n) + np.arange(n)) * 2 * math.pi / n; rr = R * U(.85, 1.15, n); x0, x1 = w / 2 + .12, w / 2 + .53 + U(-.03, .03)
        V = [(x, y + math.sin(a_) * r_, zz + math.cos(a_) * r_) for x in (x0, x1) for a_, r_ in zip(ang, rr)]; Fc = [list(range(n))[::-1], list(range(n, 2 * n))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
        W_.add(V, Fc, Matrix(), np.array([(.42, .29, .155), (.34, .24, .135), (.28, .215, .14)][int(rng.integers(0, 3))]) * U(.8, 1.1), (.10, .075, .05), .37, .5, 1, (22, 9))
board(W_, .04, 1.0, 1.9, at(w / 2 + .10, .45, 0), (.03, .02, .015))
# roof: clay tiles with a wave, moss where it stays wet
def tiles(p, W, Len, M, px=.225, py=.345):
    nx, ny = round(W / px), round(Len / py); px, py = W / nx, Len / ny; k = 9; prof = lambda u: .020 * math.sin(u * 2 * math.pi) + (.014 * math.exp(-((u - .06) / .07) ** 2))
    for j in range(ny):
        for i in range(nx):
            V = []; ln = py * 1.16; j0 = U(-.007, .007); tl = U(-.012, .012); lift = U(0, .006)
            for t_ in (0, 1):
                for b_ in (0, 1):
                    for e_ in range(k): u = e_ / (k - 1) * 1.07; V.append(((i - nx / 2 + u) * px + tl * t_, .040 * (1 - t_) + prof(u) + lift - .016 * b_ + .02, Len / 2 - j * py - ln * t_ + py * .0 + j0))
            q_ = lambda t_, b_, e_: (t_ * 2 + b_) * k + e_; Fc = []
            for e_ in range(k - 1): Fc += [[q_(0, 0, e_), q_(0, 0, e_ + 1), q_(1, 0, e_ + 1), q_(1, 0, e_)], [q_(0, 1, e_), q_(0, 1, e_ + 1), q_(0, 0, e_ + 1), q_(0, 0, e_)]]
            Fc += [[q_(0, 0, 0), q_(1, 0, 0), q_(1, 1, 0), q_(0, 1, 0)], [q_(0, 0, k - 1), q_(0, 1, k - 1), q_(1, 1, k - 1), q_(1, 0, k - 1)]]
            c = np.array((.150, .062, .038)) * U(.84, 1.12) * (1, U(.95, 1.08), U(.95, 1.08)); p.add(V, Fc, M, c, (.060, .072, .026), .33 + .13 * (j / ny < .3) + U(-.06, .06), .30, 0, (7, 7))
Rf = part('roof'); my = h + .17 + rise / 2 - .1; roofM = lambda c: at(0, my, c * (d / 4 + .13), 0, 0 if c > 0 else math.pi) @ Matrix.Rotation(sl, 4, 'X')
tiles(Rf, w + .8, LR, roofM(1)); board(Rf, w + .78, .04, LR, roofM(1) @ at(0, -.035, 0), (.035, .016, .010), 0)
R2 = part('roof2'); board(R2, w + .78, .09, LR, roofM(-1), DARK)
for i in range(18): u = np.linspace(0, math.pi, 7); x0 = (i - 9) * 6.0 / 18; V = [(x0 + (0 if t_ == 0 else .36), my + rise / 2 + .13 + .085 * math.sin(a_) + .012 * (1 - t_), .115 * math.cos(a_)) for t_ in (0, 1) for a_ in u]; part('ridge').add(V, [[e_, e_ + 7, e_ + 8, e_ + 1] for e_ in range(6)], Matrix(), np.array((.150, .062, .038)) * U(.84, 1.12), (.060, .072, .026), .40, .3, 0, (7, 7))
# chimney of bricks
Ch = part('chimney'); cy = h + rise + .15
for r in range(20):
    for i in range(3): y = cy - .75 + (r + .5) * .075; x = (i - 1) * .205 + (.05 if r % 2 else -.05); board(Ch, .19, .062, .1, at(1.3 + max(-.215, min(.215, x)), y, -.5 + .25), np.array((.215, .090, .058)) * U(.7, 1.25) * (1, U(.9, 1.2), U(.9, 1.3)), .34, (.10, .10, .085), .25, .008, .005)
board(Ch, .58, 1.5, .5, at(1.3, cy, -.5 + .02), (.24, .225, .20), .3, (.12, .12, .10), .2); board(Ch, .74, .10, .74, at(1.3, h + rise + .92, -.5), (.20, .19, .175), .38, (.09, .10, .06), .3, .012)
De = part('deck')
for i in range(9): board(De, 2.6, .035, .135, at(-.2, .01, d / 2 + .11 + .145 * (i + .5)), RAW, .40, rough=.7)
board(De, 2.5, .02, 1.25, at(-.2, -.05, d / 2 + .75), DARK)
# ---- the raised hide ----
H = 3.6; T_ = part('rail')
for i in range(6): board(T_, 2.08, .153, .03, at(20, H + .10 + i * .160, 1.0), np.array(RAW) * U(.8, 1.15), .36, rough=.75, loose=.006)
for x in (-.55, .5): board(T_, .08, .95, .04, at(20 + x, H + .5, .96), RAW, .3)
board(T_, 2.0, .9, .01, at(20, H + .5, .93), DARK)
Tr = part('felt'); tiltM = at(20, H + 1.98, 0, .12)
for i in range(13): j = i - 6; board(Tr, .188, .03, 2.62, tiltM @ at(j * .1925, .02, 0), np.array((.150, .130, .102)) * U(.75, 1.2), .42 + U(-.05, .05), (.058, .070, .026), .75, loose=.005)
for i in range(12): board(Tr, .06, .022, 2.62, tiltM @ at((i - 5.5) * .1925, .044, 0), np.array((.135, .118, .095)) * U(.8, 1.2), .42, (.058, .070, .026), .75, loose=.004)
# ---- lengths of timber for the narrow sides of things, 4 m each ----
STRIPS = dict(red=(RED, .33, GREY, .38), trim=(TRIM, .37, GREY, .4), dark=(DARK, .30, GREY, .6), raw=(RAW, .38, GREY, .75), pole=((.215, .160, .105), .43, (.115, .085, .060), .8), stone=((.23, .22, .20), .42, (.10, .11, .07), .5))
for i, (k, (c, wr, un, ro)) in enumerate(STRIPS.items()): board(part('strip_' + k), 4.1, .30, .1, at(0, 20 + i, 0), c, wr, un, ro, 0, 0) if k != 'stone' else part('strip_' + k).add(*block(4.1, .30, .1, 0), at(0, 20 + i, 0), c, un, wr, .5, 0, (5, 5))
obj = {k: p.done() for k, p in parts.items()}

# ---- pictures: name: (parts seen, right, up, towards the camera, middle, width, height, pixels per metre) ----
X, Y, Z = np.eye(3); s_, c_ = math.sin(sl), math.cos(sl); up_r, n_r = (0, s_, -c_), (0, c_, s_); PIC = dict(
    front=(('front',), X, Y, Z, (0, 1.275, d / 2), 5.36, 2.40, 150), back=(('back',), -X, Y, -Z, (0, 1.275, -d / 2), 5.36, 2.40, 96), side=(('side',), -Z, Y, X, (w / 2, 1.96, 0), 4.36, 3.80, 118), far=(('far',), Z, Y, -X, (-w / 2, 1.96, 0), 4.36, 3.80, 80),
    roof=(('roof',), X, up_r, n_r, tuple(roofM(1) @ Vector((0, 0, 0))), 6.0, LR, 132), chimney=(('chimney',), X, Y, Z, (1.3, cy + .06, 0), .74, 1.64, 150), stack=(('stack',), -Z, Y, X, (w / 2 + .5, .47, 0), 1.80, .98, 200), deck=(('deck',), X, -Z, Y, (-.2, 0, d / 2 + .76), 2.6, 1.30, 130),
    ridge=(('ridge',), X, -Z, Y, (0, 5, 0), 6.0, .24, 84), rail=(('rail',), X, Y, Z, (20, H + .50, 1), 2.08, .97, 180), felt=(('felt',), X, (0, math.sin(.12), -math.cos(.12)), (0, math.cos(.12), math.sin(.12)), tuple(tiltM @ Vector((0, .02, 0))), 2.5, 2.62, 130), **{'strip_' + k: (('strip_' + k,), X, Y, Z, (0, 20 + i, 0), 4.0, .26, 128) for i, k in enumerate(STRIPS)})
size = {k: (round(p[5] * p[7]), round(p[6] * p[7])) for k, p in PIC.items()}
for name, (seen, right, up, back, mid, W, Hh, ppm) in PIC.items():
    if todo and name not in todo: continue
    for k, o_ in obj.items(): o_.visible_camera = k in seen
    r3 = [Vector(G(tuple(float(e_) for e_ in v_))) for v_ in (right, up, back)]; M = Matrix(r3).transposed().to_4x4(); M.translation = Vector(G(mid)) + r3[2] * 50; cam.matrix_world = M; px, py = size[name]; cam.data.ortho_scale = max(W, Hh); sc.render.resolution_x, sc.render.resolution_y = px, py; r = []
    ao.inputs['Distance'].default_value = dict(roof=.07, ridge=.07, rail=.12, stack=.2, felt=.1, deck=.12).get(name, .45)
    for k in range(3):
        L.new(kinds[k], e.inputs[0]); sc.cycles.samples = 24 if k < 2 else 40; sc.render.filepath = f'{out}/_{name}.exr'; bpy.ops.render.render(write_still=True); i = bpy.data.images.load(sc.render.filepath, check_existing=False); i.colorspace_settings.name = 'Non-Color'; b = np.empty(px * py * 4, np.float32); i.pixels.foreach_get(b); bpy.data.images.remove(i); r.append(b.reshape(py, px, 4)[::-1])
    os.remove(sc.render.filepath); np.savez(f'{out}/house_{name}.npz', c=r[0].astype(np.float16), n=r[1][..., :3].astype(np.float16), o=r[2][..., 0].astype(np.float16)); print('SHOT', name, px, py, flush=True)

# ---- what the game draws: faces that lie in a picture take their part of it, all others a piece of timber; each corner knows how much sky it sees ----
trees = {k: BVHTree.FromPolygons([tuple(p_) for p_ in parts[k].V], parts[k].F) for k in parts if not k.startswith('strip')}
dirs = [Vector(v_).normalized() for v_ in rng.normal(size=(40, 3))]
class Low:
    def __init__(s, solid): s.P, s.N, s.T, s.K, s.I, s.solid = [], [], [], [], [], solid
    def shade(s, p, n):
        o_, n_ = Vector(G(p)) + Vector(G(n)) * .03, Vector(G(n)); hit = tot = 0
        for v_ in dirs:
            v_ = v_ if v_.dot(n_) > 0 else -v_; c = v_.dot(n_); tot += c; hit += c * any(trees[k].ray_cast(o_, v_, .8)[0] is not None for k in s.solid)
        return 1 - .75 * hit / tot
    def quad(s, pts, uv, pic, n=None, lit=None):
        pts = [np.asarray(p, float) for p in pts]; nn = np.cross(pts[1] - pts[0], pts[2] - pts[0]); nn = nn / np.linalg.norm(nn); ns = n if n is not None else [nn] * len(pts); k = len(s.P)
        for p, t_, n_ in zip(pts, uv, ns): s.P.append([round(float(x), 3) for x in p]); s.N.append([round(float(x) * 99) for x in n_]); s.T.append((pic, float(t_[0]), float(t_[1]))); s.K.append(lit if lit is not None else round(s.shade(p, n_), 2))
        s.I += [k, k + 1, k + 2] + ([k, k + 2, k + 3] if len(pts) == 4 else [])
    def flat(s, pic, pts):  # the part of a picture that lies behind these points
        _, right, up, _, mid, W, Hh, _ = PIC[pic]; f = lambda p: (.5 + np.dot(np.asarray(p) - mid, right) / W, .5 - np.dot(np.asarray(p) - mid, up) / Hh); s.quad(pts, [np.clip(f(p), .002, .998) for p in pts], pic, lit=1)
    def relief(s, pic, xs, ys, depth, strip):  # a wall with things that stand out from it or lie deeper; depth(x, y) gives distance along the normal, None: nothing there
        _, right, up, back, mid, *_ = PIC[pic]; right, up, back = map(np.asarray, (right, up, back)); at_ = lambda x, y, z_: np.asarray(mid) + right * x + up * y + back * z_; D = [[depth((x0 + x1) / 2, (y0 + y1) / 2) for y0, y1 in zip(ys, ys[1:])] for x0, x1 in zip(xs, xs[1:])]; kind = lambda z_: strip(z_)
        for i, (x0, x1) in enumerate(zip(xs, xs[1:])):
            for j, (y0, y1) in enumerate(zip(ys, ys[1:])):
                z_ = D[i][j]
                if z_ is None: continue
                s.flat(pic, [at_(x0, y0, z_), at_(x1, y0, z_), at_(x1, y1, z_), at_(x0, y1, z_)])
                for ni, nj, a_, b_ in ((i + 1, j, (x1, y0), (x1, y1)), (i - 1, j, (x0, y1), (x0, y0)), (i, j + 1, (x1, y1), (x0, y1)), (i, j - 1, (x0, y0), (x1, y0))):
                    o_ = D[ni][nj] if 0 <= ni < len(D) and 0 <= nj < len(D[0]) else None; o_ = -.05 if o_ is None else o_
                    if o_ >= z_ - 1e-6: continue
                    l_ = math.hypot(b_[0] - a_[0], b_[1] - a_[1]); s.quad([at_(*a_, z_), at_(*a_, o_), at_(*b_, o_), at_(*b_, z_)], [(0, .3), (0, .3 + (z_ - o_) / .26), (l_ / 4, .3 + (z_ - o_) / .26), (l_ / 4, .3)], 'strip_' + kind(z_))
    def box(s, W, Hh, D_, M, strip, skip='', pic=None):  # skip: faces nobody sees, of xXyYzZ
        q_ = [W, Hh, D_]; long = int(np.argmax(q_)); off = U(0, .5)
        for ax in range(3):
            for sg in (-1, 1):
                if 'xyz'[ax] in skip and sg < 0 or 'XYZ'[ax] in skip and sg > 0: continue
                o1, o2 = [i for i in range(3) if i != ax]; u_, v_ = (o1, o2) if q_[o1] >= q_[o2] else (o2, o1); c = [(-1, -1), (1, -1), (1, 1), (-1, 1)]; pts = []
                for e1, e2 in c: p = [0, 0, 0]; p[ax] = sg * q_[ax] / 2; p[u_] = e1 * q_[u_] / 2; p[v_] = e2 * q_[v_] / 2; pts.append(p)
                uv = [(min(1, off * max(0, 1 - q_[u_] / 4) + (e1 + 1) / 2 * q_[u_] / 4), .06 + (e2 + 1) / 2 * min(.88, q_[v_] / .26)) for e1, e2 in c]; nn = np.cross(np.subtract(pts[1], pts[0]), np.subtract(pts[2], pts[0]))
                if nn[ax] * sg < 0: pts, uv = pts[::-1], uv[::-1]
                s.quad([tuple(M @ Vector(p)) for p in pts], uv, 'strip_' + strip)
    def pole(s, a_, b_, r0, r1, n=7):  # a round post, thinner towards b
        a_, b_ = np.asarray(a_, float), np.asarray(b_, float); d_ = (b_ - a_) / np.linalg.norm(b_ - a_); e1 = np.cross(d_, [0, 0, 1.] if abs(d_[2]) < .8 else [1., 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(d_, e1); l_ = np.linalg.norm(b_ - a_); off = U(0, max(0, 1 - l_ / 4)); T = [(e1 * math.cos(t_) + e2 * math.sin(t_)) for t_ in np.arange(n + 1) / n * 2 * math.pi]
        for i in range(n): f = (i / n, (i + 1) / n); s.quad([a_ + T[i] * r0, a_ + T[i + 1] * r0, b_ + T[i + 1] * r1, b_ + T[i] * r1], [(off, .05 + .9 * f[0]), (off, .05 + .9 * f[1]), (min(1, off + l_ / 4), .05 + .9 * f[1]), (min(1, off + l_ / 4), .05 + .9 * f[0])], 'strip_pole', [T[i], T[i + 1], T[i + 1], T[i]])
        s.quad([b_ + T[i] * r1 for i in (0, 2, 4, 5)] if n > 5 else [b_ + T[i] * r1 for i in range(4)], [(.1, .2), (.12, .2), (.12, .7), (.1, .7)], 'strip_raw')
    def data(s): return dict(P=s.P, N=s.N, T=s.T, K=s.K, I=s.I)

c = Low([k for k in parts if not k.startswith('strip') and k not in ('rail', 'felt', 'stack')]); yy = lambda y: y - 1.275
xs = sorted({-2.68, 2.68, -2.505, 2.505, *(e_ for x, _, a_, _ in WIN for e_ in (x - a_ / 2 - .105, x - a_ / 2, x + a_ / 2, x + a_ / 2 + .105)), DOOR[0] - .585, DOOR[0] - .475, DOOR[0] + .475, DOOR[0] + .585}); ys = sorted({yy(.08), yy(2.45), yy(.965), yy(1.025), yy(1.875), yy(1.98), yy(2.0), yy(2.12)})
def fdepth(x, y):
    y += 1.275
    if abs(x) > 2.505: return .110
    for wx, wy, a_, b_ in WIN:
        if abs(x - wx) < a_ / 2 and abs(y - wy) < b_ / 2: return None
        if abs(x - wx) < a_ / 2 + .105 and .965 < y < 1.98: return .135 if y < 1.025 else .115
    if abs(x - DOOR[0]) < .475 and y < 2.0: return .025
    if abs(x - DOOR[0]) < .585 and y < 2.12: return .116
    return .062
c.relief('front', xs, ys, fdepth, lambda z_: 'trim' if z_ > .08 else 'red')
c.relief('back', [-2.68, -2.505, 2.505, 2.68], [yy(.08), yy(2.45)], lambda x, y: .110 if abs(x) > 2.505 else .062, lambda z_: 'trim')
_, r_, u_, b_, mid_, *_ = PIC['side']; 
for pic, sg in (('side', 1), ('far', -1)):
    c.relief(pic, [-2.18, -2.005, 2.005, 2.18], [.08 - 1.96, 2.45 - 1.96], lambda x, y: .110 if abs(x) > 2.005 else .062, lambda z_: 'trim'); X_ = sg * (w / 2 + .062); c.flat(pic, [(X_, 2.45, sg * 2.1), (X_, 2.45, -sg * 2.1), (X_, 2.45 + rise + .02, 0)])
def slab(low, pic, M, W, Hh, Len, edge, under):  # a roof: tiles above, boards below, light boards along the edges
    P_ = lambda x, y, z_: np.asarray(tuple(M @ Vector((x, y, z_)))); a_, b_ = W / 2, Len / 2; low.quad([P_(-a_, Hh, b_), P_(a_, Hh, b_), P_(a_, Hh, -b_), P_(-a_, Hh, -b_)], [(.002, .998), (.998, .998), (.998, .002), (.002, .002)], pic, lit=1); low.quad([P_(-a_, -.05, -b_), P_(a_, -.05, -b_), P_(a_, -.05, b_), P_(-a_, -.05, b_)], [(0, .1), (1, .1), (1, .9), (0, .9)], 'strip_' + under)
    low.quad([P_(-a_, -.05, b_), P_(a_, -.05, b_), P_(a_, Hh, b_), P_(-a_, Hh, b_)], [(0, .6), (1, .6), (1, .2), (0, .2)], 'strip_dark')
for e_ in (1, -1):
    slab(c, 'roof', roofM(e_), 6.0, .055, LR, 'trim', 'dark')
    for g_ in (-1, 1): c.box(.05, .20, LR + .03, roofM(e_) @ at(g_ * 3.02, -.03, .01), 'trim')
for x0, x1 in [(-3.02, 3.02)]:
    ry = my + rise / 2 + .13; A_ = [math.pi * i / 4 for i in range(5)]; pr = [(ry + .09 * math.sin(t_), .118 * math.cos(t_)) for t_ in A_]
    for i in range(4): c.quad([(x0, *pr[i]), (x1, *pr[i]), (x1, *pr[i + 1]), (x0, *pr[i + 1])], [(0, .98 - .24 * i), (1, .98 - .24 * i), (1, .98 - .24 * (i + 1)), (0, .98 - .24 * (i + 1))], 'ridge', [(0, math.sin(A_[j]), math.cos(A_[j])) for j in (i, i, i + 1, i + 1)], 1)
for ry_ in range(4):  # chimney: the same picture on all four sides
    Mc = at(1.3, cy + .06, -.5, 0, ry_ * math.pi / 2); P_ = lambda x, y, z_: tuple(Mc @ Vector((x, y, z_)))
    c.quad([P_(-.31, -.81, .305), P_(.31, -.81, .305), P_(.31, .66, .305), P_(-.31, .66, .305)], [(.08, .99), (.92, .99), (.92, .10), (.08, .10)], 'chimney', lit=1); c.quad([P_(-.37, .66, .37), P_(.37, .66, .37), P_(.37, .76, .37), P_(-.37, .76, .37)], [(.01, .09), (.99, .09), (.99, .035), (.01, .035)], 'chimney', lit=1)
c.box(.74, .02, .74, at(1.3, cy + .82, -.5), 'stone', 'y')
for a_ in (-1, 0, 1):
    for e_ in (-1, 1): c.box(.36, 2.0, .36, at(a_ * (w / 2 - .25), -.98, e_ * (d / 2 - .25)), 'stone', 'yY')
for e_ in (-1, 1): c.box(w + .06, .17, .1, at(0, .0, e_ * (d / 2 - .0)), 'dark'); c.box(.1, .17, d, at(e_ * w / 2, .0, 0), 'dark')
c.box(w, .02, d, at(0, -.02, 0), 'dark', 'Y')
z0 = d / 2 + .11; c.flat('deck', [(-1.5, .03, z0 + 1.3), (1.1, .03, z0 + 1.3), (1.1, .03, z0), (-1.5, .03, z0)]); c.box(2.6, .10, .05, at(-.2, -.022, z0 + 1.28), 'raw', 'z')
for e_ in (-1, 1): c.box(.05, .10, 1.28, at(-.2 + e_ * 1.28, -.022, z0 + .64), 'raw')
for x in (-1.35, .95): c.box(.1, 2.0, .1, at(x, -1.05, z0 + 1.2), 'raw', 'yY')
c.box(1.5, .06, .30, at(-.2, -.24, z0 + 1.5), 'raw'); c.box(1.4, 1.6, .05, at(-.2, -1.08, z0 + 1.5), 'dark', 'yY')
x1 = w / 2 + .52; c.flat('stack', [(x1, .0, .86), (x1, .0, -.86), (x1, .94, -.86), (x1, .94, .86)]); 
x0 = w / 2 + .10; c.quad([(x0, .94, .86), (x1, .94, .86), (x1, .94, -.86), (x0, .94, -.86)], [(.02, .30), (.02, .12), (.98, .12), (.98, .30)], 'stack', lit=1)
for e_ in (-1, 1): p_ = [(x0, 0, e_ * .86), (x1, 0, e_ * .86), (x1, .94, e_ * .86), (x0, .94, e_ * .86)]; uv = [(.30, .97), (.53, .97), (.53, .03), (.30, .03)]; c.quad(p_ if e_ > 0 else p_[::-1], uv if e_ > 0 else uv[::-1], 'stack', lit=1)
c.box(.42, 1.5, 1.6, at(w / 2 + .30, -.76, 0), 'stone', 'xyY')

t = Low([]); s = .85
for a_ in (-1, 1):
    for e_ in (-1, 1): t.pole((a_ * (s + .12 + .14), -1.6, e_ * (s + .12 + .14)), (a_ * (s + .10), H - .04, e_ * (s + .10)), .078, .062, 8)
    for e_ in (-1, 1): t.pole((a_ * (s + .19), 1.70 - 1.02, -e_ * .92), (a_ * (s + .19), 1.70 + 1.02, e_ * .92), .036, .032, 5); t.pole((-e_ * .92, 1.70 - 1.02, a_ * -(s + .19)), (e_ * .92, 1.70 + 1.02, a_ * -(s + .19)), .036, .032, 5) if a_ > 0 else None
    for z_ in (a_ * (s + .02),): t.pole((-1.15, H - .10, z_), (1.15, H - .10, z_), .06, .055, 7)
for i in range(4):
    My = at(0, 0, 0, 0, i * math.pi / 2); F_ = lambda x, y, z_: tuple(My @ Vector((x, y, z_))); y0, y1 = H + .02, H + .985
    t.quad([F_(-1.02, y0, 1.02), F_(1.02, y0, 1.02), F_(1.02, y1, 1.02), F_(-1.02, y1, 1.02)], [(.01, .985), (.99, .985), (.99, .012), (.01, .012)], 'rail', lit=1); t.quad([F_(1.0, y0, .985), F_(-1.0, y0, .985), F_(-1.0, y1, .985), F_(1.0, y1, .985)], [(.99, .985), (.01, .985), (.01, .012), (.99, .012)], 'rail', lit=.5)
    t.quad([F_(-1.02, y1, 1.02), F_(1.02, y1, 1.02), F_(1.02, y1, .985), F_(-1.02, y1, .985)], [(0, .2), (.5, .2), (.5, .35), (0, .35)], 'strip_raw', lit=1); t.box(2.12, .045, .13, My @ at(0, H + 1.0, 1.0), 'raw'); t.box(2.06, .20, .035, My @ at(0, H + 1.74, .985), 'raw')
    t.box(.09, 1.88, .09, My @ at(.945, H + .95, .945), 'raw', 'yY')
t.box(2.08, .09, 2.08, at(0, H - .01, 0), 'dark')
slab(t, 'felt', at(0, H + 1.98, 0, .12), 2.5, .035, 2.62, 'raw', 'raw')
for g_ in (-1, 1): t.box(.035, .10, 2.64, at(0, H + 1.98, 0, .12) @ at(g_ * 1.265, .005, 0), 'raw')
ph = .17; foot = -1.5; zl = lambda y: s + .75 - (y - (H + .3) / 2) * math.tan(ph)
for x in (-.27, .27): t.pole((x, foot, zl(foot)), (x, H + .62, zl(H + .62)), .040, .034, 7)
for k in range(12): y = .15 + k * .32; t.pole((-.33, y, zl(y) + .035), (.33, y, zl(y) + .035), .024, .022, 6)
json.dump(dict(size=size, cabin=c.data(), tower=t.data(), panes=[[x, y, d / 2 + .02, a_ + .02, b_ + .02] for x, y, a_, b_ in WIN]), open(f'{out}/houses.json', 'w')); print('BUILT', len(c.I) // 3, len(t.I) // 3, 'triangles', sum(len(p.F) for p in parts.values()), 'faces in the models')
