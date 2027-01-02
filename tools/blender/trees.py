# Grows trees and shrubs out of single needles and leaves and takes the pictures the game shows of them.
#   blender -b --factory-startup -P tools/blender/trees.py -- <what> <folder>
# what: spruce birch larch rowan fir0 fir1 fir2 firy pine0 pine1 piney aspen (seen from 8 sides, and their boughs close up), shrubs (4 sides), low (grass and low plants, 4 sides; low:036 does numbers 0, 3 and 6) or bale (a straw bale, 5 sides); spruce:far or spruce:near does one half, spruce:v03 the sides 0 and 3. Then: python tools/blender/pack.py <folder>
# Every picture is taken three times: colour, direction of the surface, and how open the spot is to the sky.
import bpy, sys, os, math, json
import numpy as np
from mathutils import Matrix, Vector
what, out = sys.argv[sys.argv.index('--') + 1:][:2]; what, _, part = what.partition(':'); os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(dict(spruce=3, birch=8, larch=5, rowan=21, shrubs=13, bale=17, low=29, fir0=31, fir1=32, fir2=33, firy=34, pine0=41, pine1=42, piney=43, aspen=51)[what]); U = rng.uniform
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src')
nrm = lambda a: a / np.maximum(1e-9, np.linalg.norm(a, axis=-1, keepdims=True))

class Shape:  # triangles with a colour at every corner
    def __init__(s): s.P, s.C = [], []
    def tris(s, p, c): s.P.append(np.asarray(p, float).reshape(-1, 3)); s.C.append(np.repeat(np.asarray(c, float).reshape(-1, 3), 3, 0))
    def blades(s, at, way, side, l, w, c, fold=0.):  # flat leaves with a point at both ends, widest a little before the middle
        at, way, side = map(np.asarray, (at, way, side)); l = np.broadcast_to(np.asarray(l, float), len(at))[:, None]; w = np.broadcast_to(np.asarray(w, float), len(at))[:, None]
        up = np.cross(way, side); m = at + way * l * .42; a, b, e = m + side * w / 2 + up * w * fold, m - side * w / 2 + up * w * fold, at + way * l
        s.tris(np.stack([at, a, e, at, e, b], 1), np.repeat(c, 2, 0))
    def tube(s, pts, r, c, n=4):
        pts = np.asarray(pts, float); r = np.asarray(r, float); d = nrm(np.gradient(pts, axis=0)); a = nrm(np.cross(d, np.where(np.abs(d[:, 2:]) > .9, [[1., 0, 0]], [[0, 0, 1.]]))); b = np.cross(d, a); t = np.arange(n) / n * 2 * np.pi
        ring = pts[:, None] + (a[:, None] * np.cos(t)[None, :, None] + b[:, None] * np.sin(t)[None, :, None]) * r[:, None, None]; nx = np.roll(ring, -1, 1); q = np.stack([ring[:-1], nx[:-1], nx[1:], ring[:-1], nx[1:], ring[1:]], 2).reshape(-1, 3); s.tris(q, np.broadcast_to(c, (len(q) // 3, 3)))
    def mesh(s, name):
        P = np.concatenate(s.P); C = np.concatenate(s.C); m = bpy.data.meshes.new(name); n = len(P); m.vertices.add(n); m.loops.add(n); m.polygons.add(n // 3); m.vertices.foreach_set('co', P.ravel()); m.loops.foreach_set('vertex_index', np.arange(n)); m.polygons.foreach_set('loop_start', np.arange(0, n, 3))
        a = m.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[C, np.ones(n)].ravel()); m.update(); m.validate(); m.materials.append(MAT); return m

def shade(c, n, spread=.22, warm=.08):  # no two leaves alike
    k = 1 + rng.normal(0, spread, (n, 1)).clip(-.6, .6); return (np.asarray(c, float) * k * (1 + rng.normal(0, warm, (n, 3)))).clip(.002, .95)
def curve(p, d, l, n, bend=(0, 0, 0), wig=.06):  # a twig: starts at p towards d, pulled by bend on its way
    d = nrm(np.asarray(d, float)); pts = [np.asarray(p, float)]; q = d.copy()
    for _ in range(n): q = nrm(q + np.asarray(bend) / n + rng.normal(0, wig, 3)); pts.append(pts[-1] + q * l / n)
    return np.array(pts)
def along(pts, step, start=0.):  # evenly spaced places on a curve and its direction there
    seg = np.diff(pts, axis=0); L = np.linalg.norm(seg, axis=1); cum = np.r_[0, np.cumsum(L)]; t = np.arange(start * cum[-1], cum[-1], step) + U(0, step); t = t[t < cum[-1]]; i = np.clip(np.searchsorted(cum, t) - 1, 0, len(L) - 1); f = (t - cum[i]) / L[i]; return pts[i] + seg[i] * f[:, None], nrm(seg[i]), t / cum[-1]

BARK = dict(spruce=(.10, .072, .055), birch=(.12, .075, .055), larch=(.16, .11, .075), rowan=(.17, .15, .125), fir=(.115, .095, .075), pine=(.17, .095, .055), aspen=(.20, .19, .14))
sort = what[:-1] if what[:3] in ('fir', 'pin') else what  # firs share their boughs, and so do pines
def needles(s, pts, step, l, w, c, flat=.75, start=0.):
    at, d, _ = along(pts, step, start); n = len(at)
    if not n: return
    a = U(0, 2 * np.pi, n); side = nrm(np.cross(d, [0, 0, 1.]) + 1e-6); up = np.cross(side, d); o = side * np.cos(a)[:, None] + up * (np.sin(a) * (1 - flat * .5) + .15)[:, None]; way = nrm(d * U(.45, .95, (n, 1)) + nrm(o)); s.blades(at, way, nrm(np.cross(way, rng.normal(0, 1, (n, 3)))), l * U(.7, 1.15, n), w, shade(c, n))
def needle_bough(L, c, tip, bark, dense=1., hang=.35, tufts=False, nl=.026, nw=.0050):
    s = Shape(); ax = curve((0, 0, 0), (1, 0, -.02), L, 12, (0, 0, .28 if not tufts else .2), .035); s.tube(ax, np.linspace(.017, .003, len(ax)) * (L / 2.4) ** .7, bark)
    at, d, t = along(ax, .052 / dense, .07); sgn = 1
    for p, q, f in zip(at, d, t):
        sgn = -sgn; l = (.62 * (1 - f) ** .75 * min(1, .35 + f * 3.2) + .07) * U(.65, 1.15) * L / 2.4; side = np.array([-q[1], q[0], 0]) * sgn; tw = curve(p, q * U(.55, .8) + side + np.array([0, 0, U(-.5, .15) * (1 + hang)]), l, 6, (0.25, 0, -hang * 1.3), .06); s.tube(tw, np.linspace(.0045, .0015, 7), bark, 3)
        subs = [(tw, 0.12)]; a2, d2, t2 = along(tw, .06 / dense, .18); g = 1
        for p2, q2, f2 in zip(a2, d2, t2): g = -g; sd = nrm(np.cross(q2, [0, 0, 1.])) * g; k = curve(p2, q2 * .8 + sd * .8 + np.array([0, 0, -U(0, max(0, .3 + hang * 2.2))]), (.30 * (1 - f2) + .07) * U(.6, 1.2) * min(1, l * 2.6), 4, (0, 0, -hang), .07); s.tube(k, np.linspace(.0022, .001, 5), bark, 3); subs.append((k, 0))
        for k, st in subs:
            if tufts:
                a3, d3, _ = along(k, .024, st); m = 16; n = len(a3) * m
                if not len(a3): continue
                way = nrm(np.repeat(d3, m, 0) * .25 + rng.normal(0, 1, (n, 3))); s.blades(np.repeat(a3, m, 0), way, nrm(np.cross(way, rng.normal(0, 1, (n, 3)))), nl * 1.35 * U(.7, 1.1, n), nw * .85, shade(np.asarray(c) * np.repeat(U(.7, 1.2, (len(a3), 1)), m, 0), n))
            else: needles(s, k, .0046, nl, nw, np.asarray(c) * (1 - .25 * U()) + np.asarray(tip) * .25 * U(), start=st)
    needles(s, ax, .004, nl, nw, tip, start=.55); return s
def spruce_bough(L, c, tip, bark, hang, dense=1., nl=.0205, nw=.0031):
    """A limb of a spruce: twigs to both sides, nearly in one plane; on them grow smaller ones, the lower of which hang down like a comb."""
    s = Shape(); ax = curve((0, 0, 0), (1, 0, -.06), L, 14, (0, 0, .34), .03); s.tube(ax, np.linspace(.015, .0026, len(ax)) * (L / 2.4) ** .7, bark, 5); tw = [(ax, .45, 1.)]; g = 1
    for p, q, f in zip(*along(ax, .044 / dense, .05)):
        g = -g; l = (.60 * (1 - f) ** .62 * min(1, .34 + f * 3.) + .09) * U(.66, 1.10) * L / 2.4; side = np.array([-q[1], q[0], 0]) * g
        k = curve(p, q * U(.60, 1.05) + side * U(.7, 1.0) + np.array([0, 0, U(-.30, .10)]), l, 7, (.30, 0, -hang * U(.3, .95)), .05); s.tube(k, np.linspace(.0036, .0014, 8) * (.5 + .5 * l / .6), bark, 3); tw.append((k, .05, f)); h = 1
        for p2, q2, f2 in zip(*along(k, .0235 / dense, .07)):
            h = -h; sd = nrm(np.cross(q2, [0, 0, 1.])) * h; down = U() < .30 + .35 * hang; m = (.17 * (1 - f2) ** .7 + .045) * U(.55, 1.15) * min(1, l * 2.6)
            if down: e = curve(p2, q2 * U(.15, .6) + sd * U(.1, .5) + np.array([0, 0, -U(.7, 1.4)]), m * U(.9, 1.5) * (.55 + 1.05 * hang), 5, (.1, 0, -hang * 1.2), .07)
            else: e = curve(p2, q2 * U(.6, 1.0) + sd * U(.6, .95) + np.array([0, 0, -hang * U(.0, .5)]), m, 4, (.1, 0, -hang * .6), .06)
            s.tube(e, np.linspace(.0016, .0009, len(e)), bark, 3); tw.append((e, .02, f))
    old, new = np.asarray(c, float), np.asarray(tip, float)
    for k, st, f in tw:
        at, d, t = along(k, .00085, st); n = len(at)
        if not n: continue
        a = U(0, 2 * np.pi, n); side = nrm(np.cross(d, [0, 0, 1.]) + 1e-6); up = np.cross(side, d); o = side * np.cos(a)[:, None] + up * (np.sin(a) * .8 + .12)[:, None]; way = nrm(d * U(.45, 1.0, (n, 1)) + nrm(o) * .85); own = U(.78, 1.22)
        col = old * own * (1 - t[:, None]) + (old * .5 + new * .5) * own * t[:, None]; s.blades(at, way, nrm(np.cross(way, rng.normal(0, 1, (n, 3)))), nl * U(.70, 1.12, n) * (1 - .30 * t), nw * U(.85, 1.15, n), shade(col, n, .16, .06))
    return s
def pine_bough(L, bark):  # a loose pad of twigs that turn up. Only the last two or three years of a twig carry needles, long ones in brushes, and what is older is bare
    s = Shape(); ax = curve((0, 0, 0), (1, 0, .05), L, 9, (0, 0, .5), .07); s.tube(ax, np.linspace(.012, .004, 10), bark); tw = [(ax, .74)]; g = 1
    for p, q, f in zip(*along(ax, .052, .14)):
        g = -g; sd = nrm(np.cross(q, [0, 0, 1.])) * g; l = L * .60 * (1 - f * .62) * U(.6, 1.1); k = curve(p, q * U(.45, .9) + sd * U(.6, 1.1) + [0, 0, U(-.05, .45)], l, 6, (0, 0, .75), .09); s.tube(k, np.linspace(.0052, .0022, 7), bark, 3); tw.append((k, max(.35, 1 - .16 / l)))
        for p2, q2, f2 in zip(*along(k, .058, .25)): e = nrm(rng.normal(0, .8, 3) + [0, 0, .45]); m = curve(p2, q2 * .8 + e * .9, U(.08, .19), 4, (0, 0, .8), .08); s.tube(m, np.linspace(.0030, .0016, 5), bark, 3); tw.append((m, .28))
    for k, st in tw:
        a, d, t = along(k, .0042, st); n = len(a) * 9
        if not n: continue
        way = nrm(np.repeat(d, 9, 0) * U(.45, 1.25, (n, 1)) + nrm(rng.normal(0, 1, (n, 3)))); own = U(.72, 1.30); t = np.repeat(t, 9); s.blades(np.repeat(a, 9, 0), way, nrm(np.cross(way, rng.normal(0, 1, (n, 3)))), .056 * U(.7, 1.15, n) * (1 - .25 * t), .0031 * U(.85, 1.15, n), shade((np.array((.056, .084, .042)) * own)[None] * (1 + .35 * t[:, None] * np.array((1.1, 1., .6))), n, .16, .06))
    return s
def leafy_bough(L, kind, bark, cols):
    s = Shape(); weep = kind == 'birch'; simple = kind != 'rowan'; ax = curve((0, 0, 0), (1, 0, .25 if weep else .1), L, 12, (0, 0, -.75 if weep else .15), .10); s.tube(ax, np.linspace(.013, .003, 13), bark); at, d, t = along(ax, .042 if weep or kind == 'aspen' else .05, .10); g = 1
    for p, q, f in zip(at, d, t):
        g = -g; sd = nrm(np.cross(q, [0, 0, 1.])) * g; l = ((.75 if weep else .50 if kind == 'rowan' else .82) * (1 - f * .55)) * U(.45, 1.15) * L / 1.6; tw = curve(p, q * .9 + sd * U(.3, 1.) + np.array([0, 0, U(-.3, .5)]), l, 8, (0, 0, -2.0 if weep else -.25), .10); s.tube(tw, np.linspace(.0035, .0012, 9), bark, 3); a2, d2, _ = along(tw, .017 if weep else .021 if simple else .052, .10); n = len(a2)
        if not n: continue
        if simple:  # small leaves on thin stalks, most of them hanging
            for rep in range(2):
                keep = U(0, 1, n) < .80; m = keep.sum(); w = nrm(rng.normal(0, .8, (m, 3)) + d2[keep] * .5 + [0, 0, -.75 if weep else -.35]); o = a2[keep] + w * .018 + rng.normal(0, .02, (m, 3)); s.blades(o, w, nrm(np.cross(w, rng.normal(0, 1, (m, 3)))), U(.034, .056, m) * (1 if weep else 1.35), U(.026, .040, m) * (1 if weep else 1.4), shade(np.asarray(cols)[rng.integers(0, len(cols), m)], m, .16, .06), .12)
        else:  # leaves of a rowan: about 6 pairs of leaflets and one at the end
            for p2, q2 in zip(a2, d2):
                w = nrm(q2 * .5 + rng.normal(0, .75, 3) + [0, 0, -.12]); sd2 = nrm(np.cross(w, [0, 0, 1.]) + rng.normal(0, .25, 3)); R = U(.13, .20); k = np.linspace(.22, 1, 7); c0 = np.asarray(cols)[rng.integers(0, len(cols))]; o = p2 + np.outer(k * R, w) + np.outer(-k ** 2 * R * .25, [0, 0, 1.])
                for e in (-1, 1): ww = nrm(w * .45 + sd2 * e + rng.normal(0, .10, (7, 3))); s.blades(o, ww, nrm(np.cross(ww, np.cross(w, sd2) + rng.normal(0, .15, (7, 3)))), R * .36 * U(.85, 1.1, 7), R * .125, shade(c0, 7, .12, .05), .1)
                s.blades(o[-1:], w[None], sd2[None], R * .36, R * .13, shade(c0, 1), .1)
            if U() < .07 and f > .3:  # berries
                b = tw[-1] + rng.normal(0, .028, (26, 3)) + [0, 0, -.03]; b = np.repeat(b, 3, 0); w = nrm(rng.normal(0, 1, (len(b), 3))); s.blades(b - w * .006, w, nrm(np.cross(w, rng.normal(0, 1, (len(b), 3)))), .012, .013, shade((.50, .035, .012), len(b), .15))
    return s

# ---- one material: 0 colour, 1 direction as the picture sees it, 2 open to the sky; bark comes as a picture wrapped around the stem ----
def material(name, bark=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; N.clear(); o = N.new('ShaderNodeOutputMaterial'); e = N.new('ShaderNodeEmission'); L.new(e.outputs[0], o.inputs[0])
    if bark: c = N.new('ShaderNodeTexImage'); c.image = bark; src = c.outputs[0]
    else: c = N.new('ShaderNodeAttribute'); c.attribute_name = 'col'; src = c.outputs[0]
    g = N.new('ShaderNodeNewGeometry'); v = N.new('ShaderNodeVectorTransform'); v.vector_type = 'NORMAL'; v.convert_from = 'WORLD'; v.convert_to = 'CAMERA'; L.new(g.outputs['Normal'], v.inputs[0]); q = N.new('ShaderNodeVectorMath'); q.operation = 'MULTIPLY_ADD'; q.inputs[1].default_value = (.5, .5, .5); q.inputs[2].default_value = (.5, .5, .5); L.new(v.outputs[0], q.inputs[0])
    ao = N.new('ShaderNodeAmbientOcclusion'); ao.samples = 3; ao.name = 'ao'; ao.inputs['Normal'].default_value = (0, 0, 1)
    sk = N.new('ShaderNodeVectorMath'); sk.operation = 'ADD'; L.new(g.outputs['Normal'], sk.inputs[0]); sk.inputs[1].default_value = (0, 0, .8); sn = N.new('ShaderNodeVectorMath'); sn.operation = 'NORMALIZE'; L.new(sk.outputs[0], sn.inputs[0]); L.new(sn.outputs[0], ao.inputs['Normal'])
    m['pick'] = 0; kinds = {0: src, 1: q.outputs[0], 2: ao.outputs['AO']}; return m, lambda k: L.new(kinds[k], e.inputs[0])
MAT, mode = material('leaf'); modes = [mode]
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; sc.render.image_settings.color_mode = 'RGBA'; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.cycles.use_adaptive_sampling = False; sc.cycles.pixel_filter_type = 'BOX'; sc.render.use_persistent_data = True
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.clip_end = 400

def add(mesh, mat, col): o = bpy.data.objects.new(mesh.name, mesh); o.matrix_world = mat; col.objects.link(o); return o
def stem(pts, r, img, col, turns, n=14):  # tube with bark; also what the near model is built from
    pts, r = np.asarray(pts, float), np.asarray(r, float); d = nrm(np.gradient(pts, axis=0)); a = nrm(np.cross(d, [0, 1., 0])); b = np.cross(d, a); t = np.arange(n + 1) / n * 2 * np.pi; V = pts[:, None] + (a[:, None] * np.cos(t)[None, :, None] + b[:, None] * np.sin(t)[None, :, None]) * r[:, None, None]; k = len(pts); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    F = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(k - 1) for i in range(n)]; m = bpy.data.meshes.new('stem'); m.from_pydata(V.reshape(-1, 3).tolist(), [], F); uv = m.uv_layers.new(); co = [(i / n * turns, L[j] / 4) for j in range(k) for i in range(n + 1)]
    for l in m.loops: uv.data[l.index].uv = co[l.vertex_index]
    m.polygons.foreach_set('use_smooth', [True] * len(F)); m.materials.append(img); m.update(); add(m, Matrix(), col); return [[round(float(x), 3) for x in (p[0], p[2], -p[1], q)] for p, q in zip(pts, r)]

def shoot(name, right, up, back, mid, w, h, px, py, reach, spp=20):
    M = Matrix((right, up, back)).transposed().to_4x4(); M.translation = Vector(mid) + Vector(back) * 100; cam.matrix_world = M; cam.data.ortho_scale = max(w, h); sc.render.resolution_x, sc.render.resolution_y = px, py; sc.cycles.samples = spp
    for mt in bpy.data.materials:
        if mt.node_tree and 'ao' in mt.node_tree.nodes: mt.node_tree.nodes['ao'].inputs['Distance'].default_value = reach
    r = []
    for k in range(3):
        for f in modes: f(k)
        sc.render.filepath = f'{out}/_{name}.exr'; bpy.ops.render.render(write_still=True); i = bpy.data.images.load(sc.render.filepath, check_existing=False); i.colorspace_settings.name = 'Non-Color'; a = np.empty(px * py * 4, np.float32); i.pixels.foreach_get(a); bpy.data.images.remove(i); r.append(a.reshape(py, px, 4)[::-1])
    os.remove(sc.render.filepath); np.savez(f'{out}/{name}.npz', c=r[0].astype(np.float16), n=r[1][..., :3].astype(np.float16), o=r[2][..., 0].astype(np.float16)); print('SHOT', name, flush=True)

def bark_picture(kind):  # one turn of the trunk wide, 4 m high
    H, W = 1024, 256; b = bpy.data.images.load(os.path.join(SRC, 'bark.webp')); w, h = b.size; a = np.empty(w * h * 4, np.float32); b.pixels.foreach_get(a); a = a.reshape(h, w, 4)[..., :3]; a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); a = np.tile(a, (4, 1, 1)); y = (np.arange(H) * (h * 4 / H)).astype(int) % len(a); x = (np.arange(W) * (w / W)).astype(int); g = a[y][:, x].mean(-1, keepdims=True); g = g / g.mean()
    if kind in ('fir', 'pine', 'aspen'):  # even out what is larger than a crack: a knot that comes back every metre shows from afar
        F = np.fft.rfft2(np.log(g[..., 0].clip(.05, 4))); fy, fx = np.fft.fftfreq(H)[:, None], np.fft.rfftfreq(W)[None]; F *= 1 - .92 * np.exp(-(fy ** 2 + fx ** 2) * (2 * np.pi * 7) ** 2 / 2); g = np.exp(np.fft.irfft2(F, (H, W)))[..., None].clip(.45, 1.7); g = g / g.mean(); r = np.random.default_rng(6); yy, xx = np.mgrid[0:H, 0:W]
        for _ in range(40): cy, cx, l, e = r.uniform(0, H), r.uniform(0, W), r.uniform(10, 34), r.uniform(-.16, .16); dx = (xx - cx + W / 2) % W - W / 2; dy = (yy - cy + H / 2) % H - H / 2; g = g * (1 + e * np.exp(-(dx / l) ** 2 - (dy / l / 2.5) ** 2))[..., None]
    if kind == 'birch':
        r = np.random.default_rng(4); yy, xx = np.mgrid[0:H, 0:W]; c = np.ones((H, W, 3)) * (.60, .56, .49); c *= 1 - .10 * (g.clip(0, 2) - 1); dark = np.zeros((H, W))
        for _ in range(420): cy, cx, l, t = r.uniform(0, H), r.uniform(0, W), r.uniform(4, 34), r.uniform(.6, 1.9); dx = (xx - cx + W / 2) % W - W / 2; dy = (yy - cy + H / 2) % H - H / 2; dark = np.maximum(dark, (1 - (dx / l) ** 2 - (dy / t) ** 2).clip(0, 1) ** .5 * r.uniform(.3, .85))
        for _ in range(26): cy, cx, l = r.uniform(0, H), r.uniform(0, W), r.uniform(10, 34); dx = (xx - cx + W / 2) % W - W / 2; dy = (yy - cy + H / 2) % H - H / 2; dark = np.maximum(dark, ((1.15 - np.abs(dx) / l - np.abs(dy) / (l * .45) + .25 * (g[..., 0] - 1)) * 3).clip(0, 1))
        c = c * (1 - dark[..., None]) + np.array((.035, .028, .024)) * dark[..., None]
    else: c = np.asarray(dict(spruce=(.150, .112, .088), fir=(.128, .106, .086), pine=(.165, .108, .074), aspen=(.225, .210, .160), larch=(.175, .115, .080), rowan=(.235, .215, .180))[kind]) * g.clip(.25, 2.2) ** (1.1 if kind not in ('rowan', 'aspen') else .6)
    i = bpy.data.images.new('bark', W, H, float_buffer=True); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(np.dstack([c, np.ones((H, W))]).astype(np.float32).ravel()); m, f = material('bark', i); modes.append(f); np.savez(f'{out}/{kind}_bark.npz', c=c[::-1].astype(np.float16)); return m

def basis(at, yaw, pitch, roll, s): return Matrix.Translation(at) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(-pitch, 4, 'Y') @ Matrix.Rotation(roll, 4, 'X') @ Matrix.Scale(s, 4)
def hide(c, on): bpy.context.view_layer.layer_collection.children[c.name].exclude = on

if what == 'bale':  # 1.05 m long, .46 high and .52 deep: slices of pressed straw, two strings around them, loose ends at the edges
    L, D, Hb = 1.05, .52, .46; EDGE = .07; s = Shape(); half = np.array([L, D, Hb]) / 2; cut = np.sort(np.r_[-half[0], np.linspace(-half[0], half[0], 13)[1:-1] + U(-.018, .018, 11), half[0]]); lay = U(-.45, .45, (6, 13)); out_by = U(-.012, .010, (6, 13)); STR = (-.27, .27)
    def straws(at, way, up, l, w, c, sag):  # three-sided stalks in two pieces, a little bent
        side = nrm(np.cross(way, up)); m = at + up * sag[:, None]; a, b = at - way * l[:, None] / 2, at + way * l[:, None] / 2; w = w[:, None] / 2; top = up * w * 1.1
        for p, q in ((a, m), (m, b)):
            for e in (-1, 1): s.tris(np.stack([p + side * w * e, q + side * w * e, q + top, p + side * w * e, q + top, p + top], 1), np.repeat(c, 2, 0))
    COL = np.array([(.52, .36, .13), (.62, .46, .19), (.42, .27, .085), (.70, .56, .28), (.33, .20, .06)])
    for f, (ax, sg) in enumerate(((1, -1), (1, 1), (2, 1), (2, -1), (0, -1), (0, 1))):
        u, v = [i for i in (0, 1, 2) if i != ax]; n = int(15500 * half[u] * half[v] * 4); at = np.zeros((n, 3)); at[:, u] = U(-half[u], half[u], n); at[:, v] = U(-half[v], half[v], n); up = np.zeros((n, 3)); up[:, ax] = sg; k = np.clip(np.searchsorted(cut, at[:, 0]) - 1, 0, 11) if ax else rng.integers(0, 12, n)
        gap = np.minimum(at[:, 0] - cut[k], cut[k + 1] - at[:, 0]) if ax else np.full(n, .05); deep = U(0, 1, n) ** .8; clump = np.sin(at[:, u] * 23 + f * 2.1 + 2 * np.sin(at[:, v] * 17)) * .010
        pinch = sum(np.exp(-((at[:, 0] - x) / .035) ** 2) for x in STR) * .026 if ax else 0; near = np.minimum(half[u] - np.abs(at[:, u]), half[v] - np.abs(at[:, v])); at[:, ax] = sg * (half[ax] - .004 - .032 * deep + out_by[f, k] + clump - pinch - .014 * np.exp(-(gap / .010) ** 2) - .030 * np.exp(-near / .022))
        a = lay[f, k] + rng.normal(0, .38, n) + (np.pi / 2 if ax else U(0, 3.14, n)) + np.where(U(0, 1, n) < .22, U(-1.4, 1.4, n), 0); way = np.zeros((n, 3)); way[:, u] = np.cos(a); way[:, v] = np.sin(a); way[:, ax] = sg * rng.normal(0, .07, n); way = nrm(way); l = U(.05, .20, n); reach = near + U(0, .02, n); l = np.minimum(l, np.maximum(.035, 2 * reach + np.where(U(0, 1, n) < .10, U(0, .07, n), 0)))
        straws(at, way, up, l, U(.0028, .0058, n), shade(COL[rng.choice(5, n, p=(.30, .28, .20, .14, .08))] * (1 - .45 * deep[:, None]), n, .14, .04), rng.normal(0, .004, n))
        m = 150 if ax else 90; at = np.zeros((m, 3)); at[:, u] = U(-1, 1, m) * half[u]; at[:, v] = U(-1, 1, m) * half[v]; e = U(0, 1, m) < .6; at[e, v] = np.sign(at[e, v]) * half[v] * U(.9, 1, e.sum()); at[:, ax] = sg * half[ax] * .985; way = rng.normal(0, 1, (m, 3)); way[:, ax] = sg * np.abs(way[:, ax]) * .5; way = nrm(way); up = nrm(np.cross(way, rng.normal(0, 1, (m, 3)))); l = U(.05, .13, m); straws(at + way * l[:, None] * .3, way, up, l, U(.003, .0055, m), shade(COL[rng.integers(0, 4, m)], m, .12), rng.normal(0, .009, m))
    for x in STR:  # string
        a, b = half[1] - .012, half[2] - .012; pts = [(x, y, z) for y, z in ((-a, -b), (-a, 0), (-a, b), (0, b + .002), (a, b), (a, 0), (a, -b), (0, -b), (-a, -b))]; pts = np.concatenate([np.linspace(p, q, 9)[:-1] for p, q in zip(pts, pts[1:])] + [np.array(pts[-1:])]); pts[:, 0] += .004 * np.sin(np.arange(len(pts)) * .9); s.tube(pts, np.full(len(pts), .0045), (.62, .13, .035), 6)
    i = half - .040; c = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]) * i; q = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]; s.tris(np.array([c[[a_, b_, c_, a_, c_, d_]] for a_, b_, c_, d_ in q]), np.tile((.13, .085, .03), (12, 1)))
    add(s.mesh('bale'), Matrix(), sc.collection); print('GROWN bale', sum(map(len, s.P)) // 3, 'triangles', flush=True); E2 = 2 * EDGE
    for name, right, up, back, w, h in (('front', (1, 0, 0), (0, 0, 1), (0, -1, 0), L, Hb), ('back', (-1, 0, 0), (0, 0, 1), (0, 1, 0), L, Hb), ('top', (1, 0, 0), (0, 1, 0), (0, 0, 1), L, D), ('left', (0, -1, 0), (0, 0, 1), (-1, 0, 0), D, Hb), ('right', (0, 1, 0), (0, 0, 1), (1, 0, 0), D, Hb)):
        shoot(f'bale_{name}', right, up, back, (0, 0, 0), w + E2, h + E2, int(round((w + E2) * 1200)), int(round((h + E2) * 1200)), .05, 24)
    print('DONE bale'); sys.exit()
if what == 'low':  # what stands beside the road, in the sizes that src/plants.js gives them (CARD)
    KIND = [('dry', .79, 1.65), ('mixed', .72, 1.65), ('turf', .34, 1.2), ('meadowsweet', .87, .96), ('nettle', .61, 1.06), ('tall', .92, 1.62), ('bilberry', .40, .70), ('heather', .46, .60), ('bracken', .72, .92), ('seeding', .95, .80)]
    GREEN, OLIVE, STRAW, PALE = (.085, .135, .030), (.15, .17, .045), (.40, .30, .115), (.52, .43, .21)
    def ribbon(s, at, way, l, w, droop, c0, c1, seg=5):  # blades of grass: start upright, bend over by their own weight, end in a point
        n = len(at); l = l[:, None]; out = nrm(way * (1, 1, 0) + 1e-6); roll = nrm(np.cross(way, [0, 0, 1.]) + rng.normal(0, .55, (n, 3)) + 1e-6); P = []
        for k in range(seg + 1): t = k / seg; P.append(at + way * l * t + out * l * droop[:, None] * t * t * .55 - np.array([0, 0, 1.]) * l * droop[:, None] * t ** 2.6 * .55)
        for k in range(seg):
            a, b = P[k], P[k + 1]; wa, wb = (w * (1 - (k / seg) ** 2.2) / 2)[:, None], (w * (1 - ((k + 1) / seg) ** 2.2) / 2)[:, None]; f = (k + .5) / seg; c = c0 * (1 - f) + c1 * f
            s.tris(np.stack([a - roll * wa, a + roll * wa, b + roll * wb, a - roll * wa, b + roll * wb, b - roll * wb], 1), np.repeat(c, 2, 0))
        return P
    def clump(n, W, spread=.30, lean=.5):  # feet close together, tops apart; a few smaller tufts rather than one round bush
        m = max(3, int(W * 7)); c = np.c_[U(-1, 1, m), U(-1, 1, m), np.zeros(m)] * W * spread; k = rng.integers(0, m, n); o = rng.normal(0, 1, (n, 3)) * (1, 1, 0); at = c[k] + o * .045; h = U(.62, 1.05, m)[k]; way = nrm(o * lean * .42 + c[k] / W * lean + [0, 0, 1.]); return at, way, h
    def inside(at, way, l, W): return np.minimum(l, np.maximum(.05, (W * .49 - np.abs(at[:, :2]).max(1)) / np.maximum(.05, np.abs(way[:, :2]).max(1) + .12)))
    pick = lambda cols, n, p=None: np.asarray(cols, float)[rng.choice(len(cols), n, p=p)]
    def culms(s, n, W, H, spread, lean, col, head, seeds, size, wide):  # stalks with a head of seeds
        at, way, h = clump(n, W, spread, lean); l = inside(at, way, H * h * U(.80, .98, n), W); c = shade(pick([col], n), n, .15); P = ribbon(s, at, way, l, np.full(n, .0050), U(.05, .25, n), c, c, 6)
        for i in range(n):
            pts = np.array([p[i] for p in P]); a, d, t = along(pts, head / seeds, 1 - head / max(.1, l[i])); m = len(a) * 3
            if not m: continue
            a = np.repeat(a, 3, 0); d = np.repeat(d, 3, 0); f = np.repeat(np.linspace(1, .35, len(a) // 3), 3)[:, None]; o = nrm(rng.normal(0, 1, (m, 3))); e = a + (o * wide + d * wide * .9) * f * U(.3, 1, (m, 1)); s.blades(e, nrm(d + o * .45), nrm(np.cross(d, o)), size * U(.8, 1.3, m), size * .34, shade(pick([head_c], m), m, .2), .2)
    def low(name, H, W):
        global head_c
        s = Shape(); head_c = (.36, .24, .11)
        if name in ('dry', 'mixed', 'turf', 'tall', 'seeding'):
            n, lo, hi, wid, spread, lean, cols, p, droop = dict(dry=(620, .30, 1.0, .0085, .27, .30, (PALE, STRAW, OLIVE), (.40, .42, .18), .34), mixed=(520, .30, 1.0, .0115, .27, .30, (GREEN, OLIVE, STRAW), (.48, .30, .22), .36), turf=(850, .30, 1.0, .0075, .36, .40, (GREEN, OLIVE, STRAW), (.55, .32, .13), .36), tall=(400, .35, .98, .0150, .27, .26, (GREEN, OLIVE, STRAW), (.52, .28, .20), .34), seeding=(700, .25, .62, .0065, .10, 1.5, (OLIVE, GREEN, STRAW), (.38, .27, .35), .80))[name]
            at, way, h = clump(n, W, spread, lean); c = shade(pick(cols, n, p), n, .38); tip = c * .55 + np.asarray(PALE) * .45 * U(.4, 1, (n, 1)); l = inside(at, way, H * h * U(lo, hi, n), W); ribbon(s, at, way, l, wid * U(.6, 1.25, n), droop * U(.3, 1.5, n), c * .8, tip)
            k = n // 3; at, way, h = clump(k, W, spread * 1.1, lean * 2.2); c = shade(pick((STRAW, PALE, (.22, .15, .06)), k), k, .25); ribbon(s, at, way, inside(at, way, H * U(.15, .42, k), W), np.full(k, wid * .9), U(.6, 1.6, k), c, c)  # last year's
            if name == 'dry': head_c = (.44, .33, .17); culms(s, 60, W, H, .30, .45, STRAW, .15, 12, .011, .012)
            if name == 'mixed': culms(s, 26, W, H, .30, .4, OLIVE, .13, 11, .011, .010)
            if name == 'tall': head_c = (.30, .215, .13); culms(s, 44, W, H, .28, .3, STRAW, .21, 26, .012, .024)
            if name == 'seeding': head_c = (.42, .27, .13); culms(s, 64, W, H, .09, 1.05, STRAW, .17, 15, .013, .011)
        elif name in ('meadowsweet', 'nettle'):
            sweet = name == 'meadowsweet'; n = 20 if sweet else 38
            for i in range(n):
                a, d = U(0, 6.28), U() ** .55; b = np.array([math.cos(a), math.sin(a), 0]) * d; l = H * U(.72, .97) * (1 - .15 * d); p = curve(b * W * .29, b * .20 + [0, 0, 1.], l, 9, (0, 0, .15), .035); st = (.26, .15, .055) if sweet else (.13, .15, .05); s.tube(p, np.linspace(.0042, .002, 10), st); at, q, t = along(p, .058 if sweet else .052, .10); e = U(0, 3.14)
                for x, y, f in zip(at, q, t):
                    if sweet and f > .72: break
                    e += 1.57; col = pick([(.27, .23, .045), (.36, .24, .05), (.17, .19, .045), (.30, .13, .04)] if sweet else [(.055, .115, .026), (.075, .135, .03), (.13, .155, .035), (.19, .16, .04)], 1, (.35, .25, .25, .15) if sweet else (.42, .33, .17, .08))[0]
                    for g in (0, math.pi): o = np.array([math.cos(e + g), math.sin(e + g), 0]); L = (.115 if sweet else .088) * (1.1 - .55 * f) * U(.8, 1.15); w0 = nrm(o + [0, 0, U(-.55, .25)]); sd = nrm(np.cross(w0, [0, 0, 1.])); k = np.linspace(.0, 1, 8); mid = x + o * .012 + np.outer(k * L, w0) - np.outer(k ** 2 * L * .35, [0, 0, 1.]); hw = L * (.24 if sweet else .30) * np.sin(np.pi * (k * .93 + .07) ** .62) * (1 + .16 * (np.arange(8) % 2)); hw[-1] = 0; A, B_ = mid + np.outer(hw, sd) + np.outer(hw * .35, [0, 0, 1.]), mid - np.outer(hw, sd) + np.outer(hw * .35, [0, 0, 1.]); s.tris(np.stack([mid[:-1], A[:-1], A[1:], mid[:-1], A[1:], mid[1:], mid[:-1], B_[:-1], B_[1:], mid[:-1], B_[1:], mid[1:]], 1), np.repeat(shade(col, 7, .06, .03), 4, 0))
                m = 420 if sweet else 60; f = U(0, 1, m); top = p[-1] - np.outer(f * (.17 if sweet else .30) * U(.8, 1.2), nrm(p[-1] - p[-4])); o = nrm(rng.normal(0, 1, (m, 3))) * (1, 1, .5); rad = (.004 + .040 * np.sin(np.pi * (f * .85 + .1)) if sweet else np.full(m, .017))[:, None]; s.blades(top + o * rad * U(.2, 1, (m, 1)), nrm(o + [0, 0, .4 if sweet else -.6]), nrm(rng.normal(0, 1, (m, 3))), .011 * U(.7, 1.2, m), .006, shade(pick([(.24, .125, .05), (.33, .19, .08), (.15, .075, .03)] if sweet else [(.16, .17, .06), (.22, .19, .07)], m), m, .2), .2)
        elif name in ('bilberry', 'heather'):
            hea = name == 'heather'
            for i in range(120 if hea else 74):
                a, d = U(0, 6.28), U() ** .55; b = np.array([math.cos(a), math.sin(a), 0]) * d; l = H * U(.40 if hea else .62, .98) * (1 - .30 * d ** 2); p = curve(b * W * .17, b * (.62 if hea else .52) + [0, 0, 1.], l, 7, (0, 0, .45), .10); s.tube(p, np.linspace(.0021, .0010, 8), (.10, .062, .04), 3); tw = [p[1:]]
                for x, y, f in zip(*along(p, .045 if hea else .040, .22)): e = U(0, 6.28); tw.append(curve(x, y + np.array([math.cos(e), math.sin(e), .3]) * .7, U(.05, .13) * (1.2 - .6 * f), 4, (0, 0, .5), .10)); s.tube(tw[-1], np.linspace(.0016, .0008, 5), (.13, .075, .04), 3)
                for k in tw:
                    x, y, f = along(k, .0030 if hea else .0115, .05); m = len(x)
                    if not m: continue
                    w = nrm(y * .7 + rng.normal(0, .7, (m, 3)))
                    if not hea: s.blades(x, w, nrm(np.cross(w, rng.normal(0, 1, (m, 3)))), .021 * U(.7, 1.2, m), .0125 * U(.8, 1.1, m), shade(pick([(.30, .045, .018), (.42, .13, .025), (.13, .15, .035), (.36, .21, .035), (.17, .03, .02)], 1, (.27, .20, .27, .14, .12))[0], m, .20, .06), .15); continue
                    s.blades(x, w, nrm(np.cross(w, rng.normal(0, 1, (m, 3)))), .0068, .0021, shade((.075, .095, .035), m, .3)); fl = (f > .35) & (U(0, 1, m) < .62) & (x[:, 2] > H * U(.06, .50, m)); q = int(fl.sum())
                    if q: o = nrm(rng.normal(0, 1, (q, 3)) + [0, 0, -.2]); s.blades(x[fl] + o * .002, o, nrm(np.cross(o, rng.normal(0, 1, (q, 3)))), .0075, .0056, shade(pick([(.40, .13, .22), (.52, .22, .30), (.30, .10, .10), (.33, .17, .10)], q, (.36, .26, .2, .18)), q, .18), .3)
        else:  # bracken: fronds on bare stalks, twice divided
            for i in range(21):
                a = i * 2.4 + U(-.3, .3); o = np.array([math.cos(a), math.sin(a), 0]); L = U(.62, .92) * H * 1.12; el = U(.9, 3.2); p = curve(o * U(0, .06), o * .75 + [0, 0, el], L, 12, tuple(o * .55 + [0, 0, -1.15]), .03); p[:, :2] = np.clip(p[:, :2], -W * .47, W * .47); col = pick([(.40, .165, .035), (.50, .27, .05), (.25, .085, .025), (.17, .18, .045)], 1, (.38, .27, .19, .16))[0]; s.tube(p, np.linspace(.0042, .0012, 13), col * .7); at, q, t = along(p, .021, .26); sd0 = nrm(np.cross(o, [0, 0, 1.]))
                for x, y, f in zip(at, q, t):
                    for g in (-1, 1):
                        l = .235 * (1 - f) ** .8 * min(1, .5 + (f - .26) * 4) * U(.85, 1.1) + .012; w = nrm(sd0 * g + y * .42 + [0, 0, U(-.35, .05)]); pn = curve(x, w, l, 6, (0, 0, -.45), .03); a2, d2, t2 = along(pn, .0105, .03); m = len(a2)
                        if not m: continue
                        c = col * U(.75, 1.25) * (1 - .25 * f); nn = nrm(np.cross(w, y)); s.tube(pn, np.linspace(.0013, .0006, 7), c * .7, 3)
                        for h in (-1, 1): v = nrm(np.cross(d2, nn) * h + d2 * .45 + rng.normal(0, .08, (m, 3))); s.blades(a2, v, nrm(np.cross(v, nn + rng.normal(0, .2, (m, 3)))), (.036 * (1 - t2) ** .7 * min(1, l / .16) + .006) * U(.85, 1.1, m), .0098, shade(c, m, .14, .05), .12)
        return s
    col = bpy.data.collections.new('low'); sc.collection.children.link(col)
    for i in ([int(x) for x in part] or range(10)):
        name, H, W = KIND[i]; rng = np.random.default_rng(290 + i); U = rng.uniform
        for o in list(col.objects): bpy.data.objects.remove(o)
        s = low(name, H, W); add(s.mesh(name), Matrix(), col); print('GROWN', name, sum(map(len, s.P)) // 3, 'triangles', flush=True)
        for v in range(4): a = v * math.pi / 2; shoot(f'{name}_{v}', (math.cos(a), math.sin(a), 0), (0, 0, 1), (math.sin(a), -math.cos(a), 0), (0, 0, H / 2), W, H, 1152, int(round(1152 * H / W)), .18, 12)
    print('DONE low'); sys.exit()
if what != 'shrubs':
    H, Wd = dict(spruce=(19., 7.4), birch=(15.5, 7.0), larch=(17.5, 7.0), rowan=(6.4, 6.6), fir0=(19.13, 7.19), fir1=(14.18, 6.56), fir2=(14.64, 7.24), firy=(8.87, 6.01), pine0=(20.6, 9.45), pine1=(17.71, 8.84), piney=(9.04, 5.94), aspen=(4.6, 5.94))[what]; bk = BARK[sort]; img = bark_picture(sort); tree = bpy.data.collections.new('tree'); sc.collection.children.link(tree)
    if what == 'spruce': L0 = 2.4; bough = [spruce_bough(L0, (.040, .066, .024), (.090, .122, .036), bk, h) for h in (.45, .80, 1.15)]
    if what == 'larch': L0 = 2.2; bough = [needle_bough(L0, (.50, .285, .040), (.58, .36, .06), bk, .80, h, True) for h in (.35, .60, .85)]
    if what == 'birch': L0 = 1.6; bough = [leafy_bough(L0, 'birch', bk, [(.56, .37, .045), (.62, .43, .06), (.47, .36, .06), (.36, .33, .06), (.50, .27, .04)]) for _ in range(3)]
    if what == 'rowan': L0 = 1.3; bough = [leafy_bough(L0, 'rowan', bk, [(.42, .085, .022), (.50, .15, .028), (.33, .055, .022), (.52, .24, .04), (.24, .19, .045)]) for _ in range(3)]
    if sort == 'fir': rng = np.random.default_rng(30); U = rng.uniform; L0 = 2.4; bough = [spruce_bough(L0, (.036, .066, .030), (.085, .125, .042), bk, h) for h in (.35, .65, 1.)]
    if sort == 'pine': rng = np.random.default_rng(40); U = rng.uniform; L0 = 1.; bough = [pine_bough(L0, bk) for _ in range(3)]
    if what == 'aspen': L0 = 1.4; bough = [leafy_bough(L0, 'aspen', bk, [(.56, .36, .04), (.62, .42, .05), (.46, .33, .05), (.36, .32, .06), (.52, .27, .035)]) for _ in range(3)]
    if sort in ('fir', 'pine'): rng = np.random.default_rng(300 + ord(what[-1])); U = rng.uniform
    mesh = [b.mesh(f'bough{i}') for i, b in enumerate(bough)]; stems, put = [], []
    def hang(p, yaw, pitch, s, roll=0., v=None):
        v = int(rng.integers(0, 3)) if v is None else v; M = basis(p, yaw, pitch, roll, s); put.append((v, M, s)); add(mesh[v], M, tree)
    lean = np.cumsum(rng.normal(0, .045 if what in ('birch', 'rowan') else .012, (40, 2)), 0)
    if what in ('spruce', 'larch'):
        h = np.arange(0, H - .1, 1.); tr = np.c_[lean[:len(h)], h]; tr[-1, 2] = H - .25; r0 = .21; rad = r0 * (1 - tr[:, 2] / H) ** .85 + .012; rad[0] *= 1.35; stems.append(stem(tr, rad, img, tree, 1)); y = 1.1 if what == 'spruce' else 2.6; a0 = 0.
        while y < H - .25:
            f = y / H; at = np.array([np.interp(y, tr[:, 2], tr[:, 0]), np.interp(y, tr[:, 2], tr[:, 1]), y]); R = (3.35 * (1 - f) ** .78 * min(1, .62 + f * 1.6) if what == 'spruce' else 3.05 * (1 - f) ** .68 * min(1, .5 + f * 1.8)) + .10; n = 6 if what == 'spruce' else 5; a0 += 2.4
            for i in range(n):
                if what == 'spruce' and f < .16 and U() < .35: continue
                pitch = (-.42 + .95 * f ** 1.4 if what == 'spruce' else -.12 + .75 * f ** 1.5) + rng.normal(0, .08); hang(at + [0, 0, U(-.12, .12)], a0 + i * 2 * np.pi / n + rng.normal(0, .16), pitch, R / L0 * U(.70, 1.10), rng.normal(0, .14), None if what == 'larch' else int(rng.choice(3, p=(.05, .30, .65) if f < .35 else (.20, .50, .30) if f < .7 else (.80, .20, 0))))
            if what == 'spruce' and f < .88:
                for _ in range(3): hang(at + [0, 0, U(.10, .34)], U(0, 6.28), U(-.55, .05), U(.24, .42) * (1.1 - .5 * f), rng.normal(0, .3))  # between the whorls
            y += (.44 if what == 'spruce' else .48) * (1 - .55 * f) * U(.85, 1.15)
        for _ in range(3): hang(tr[-1] - [0, 0, .35], U(0, 6.28), 1.35, .24)
    elif sort == 'fir':  # base: where the green begins; gap: part of the boughs that are missing
        base, R0, gap, ring, step = dict(fir0=(.29, 3.35, .06, 6, .46), fir1=(.27, 3.05, .16, 5, .48), fir2=(.42, 3.35, .26, 5, .50), firy=(.06, 2.80, .08, 5, .40))[what]; young = what == 'firy'; h = np.r_[np.arange(0, H - .4, 1.), H - .2]; tr = np.c_[lean[:len(h)] * 1.6, h]; rad = (.070 if young else .165) * (1 - h / H) ** .8 + .010; rad[0] *= 1.35; stems.append(stem(tr, rad, img, tree, 1)); y = base * H; a0 = 0.
        while y < H - .25:
            f = min(1, max(0, (y / H - base) / (1 - base))); at = np.array([np.interp(y, h, tr[:, 0]), np.interp(y, h, tr[:, 1]), y]); R = R0 * (1 - f) ** (.85 if young else .62) * min(1, .62 + f * 2.2) + .12; a0 += 2.4
            for i in range(ring):
                if U() < gap * (1 - f * .8): continue
                hang(at + [0, 0, U(-.16, .16)], a0 + i * 2 * np.pi / ring + rng.normal(0, .22), (-.10 if young else -.27) + (.95 if young else 1.02) * f ** 1.4 + rng.normal(0, .11), R / L0 * U(.62, 1.06), rng.normal(0, .18), int(rng.choice(3, p=(.08, .32, .60) if f < .35 else (.25, .45, .30) if f < .7 else (.80, .20, 0))) if not young else int(rng.choice(3, p=(.6, .4, 0))))
            y += step * (1 - .45 * f) * U(.8, 1.2)
        for _ in range(4): hang(tr[-1] - [0, 0, .4], U(0, 6.28), 1.3, .26)
        if not young:  # dead twigs below the green
            for _ in range(16): y = U(.14, base + .06) * H; a = U(0, 6.28); at = np.array([np.interp(y, h, tr[:, 0]), np.interp(y, h, tr[:, 1]), y]); stems.append(stem(curve(at, (math.cos(a), math.sin(a), U(-.4, .1)), U(.4, 1.5), 4, (0, 0, -.2), .10), np.linspace(.014, .003, 5), img, tree, .25, 4))
    elif sort == 'pine':  # limbs that are bare inside and carry their needles towards the end
        base, R0, lim = dict(pine0=(.44, 4.25, 52), pine1=(.38, 4.0, 44), piney=(.07, 2.65, 36))[what]; young = what == 'piney'; h = np.r_[np.arange(0, H - 1.4, 1.), H - 1.05]; tr = np.c_[lean[:len(h)] * 2.6, h]; rad = (.060 if young else .165) * (1 - h / H) ** .7 + .014; rad[0] *= 1.3; stems.append(stem(tr, rad, img, tree, 1))
        for i in range(lim):
            if not young and U() < .12: continue
            f = (i + U(0, .8)) / lim; y = H * (base + (1 - base) * f ** (.95 if young else .88)) - .9 * (.3 + .7 * f); at = np.array([np.interp(y, h, tr[:, 0]), np.interp(y, h, tr[:, 1]), y]); a = i * 2.4 + rng.normal(0, .35); L = max(.35, R0 * (1 - f ** 2.2) ** .75 * min(1, .55 + f * 2.2) * U(.50 if not young else .62, 1.06) - .55); p = curve(at, (math.cos(a), math.sin(a), -.12 + .85 * f ** 1.6 + rng.normal(0, .10)), L, 6, (0, 0, .30), .10); r0 = min(.036, np.interp(y, h, rad) * .30 + .004); stems.append(stem(p, np.linspace(r0, .007, 7), img, tree, .5, 6))
            q, d, t = along(p, .20, .30 if f < .8 else .05)
            for a_, b_, c_ in zip(q, d, t): hang(a_, math.atan2(b_[1], b_[0]) + rng.choice((-1, 1)) * U(.25, 1.25), rng.normal(.18, .20), U(.62, 1.05) * (1.05 - .25 * c_), rng.normal(0, .25))
            hang(p[-1], a, .25 + .4 * f, U(.65, .90)); hang(p[-1], a + U(-.7, .7), .5, U(.55, .75))
        for _ in range(5): hang(tr[-1] - [0, 0, .25], U(0, 6.28), U(.7, 1.3), .62)
    elif what == 'birch':
        h = np.arange(0, 14.6, 1.); tr = np.c_[lean[:len(h)] * 1.5, h]; rad = .135 * (1 - h / 15.2) ** .8 + .008; rad[0] *= 1.3; stems.append(stem(tr, rad, img, tree, 1)); lim = []
        for i in range(30):
            y = 3.0 + 11. * (i / 30) ** .92; f = y / 15.5; at = np.array([np.interp(y, h, tr[:, 0]), np.interp(y, h, tr[:, 1]), y]); a = i * 2.4 + rng.normal(0, .25); L = (3.0 * (1 - f) ** .6 * min(1, .55 + f * 1.4) + .25) * U(.75, 1.1); p = curve(at, (math.cos(a), math.sin(a), 1.25), L, 6, (0, 0, -.35), .09); r = np.interp(y, h, rad) * .42 + .004; lim.append((p, r)); stems.append(stem(p, np.linspace(r, .005, 7), img, tree, .5, 7))
            q, d, t = along(p, .29, .24)
            for a_, b_, c_ in zip(q, d, t): yaw = math.atan2(b_[1], b_[0]) + rng.normal(0, .95); hang(a_, yaw, rng.normal(.25, .22), U(.55, .98) * (1.05 - .25 * f), rng.normal(0, .2))
            hang(p[-1], a, .35, U(.6, .95))
        for _ in range(4): hang(tr[-1] - [0, 0, .3], U(0, 6.28), .9, .55)
    else:
        for j in range(4 if what == 'rowan' else 3):
            a = j * (1.57 if what == 'rowan' else 2.094) + U(-.4, .4); wide = .32 if what == 'rowan' else .17; foot = .10 if what == 'rowan' else .05; p = curve((foot * math.cos(a), foot * math.sin(a), 0), (math.cos(a) * wide, math.sin(a) * wide, 1), U(4.3, 5.4) * (1 if what == 'rowan' else .70), 8, (0, 0, .15), .07); r = np.linspace(U(.050, .075) * (1 if what == 'rowan' else .8), .010, 9); stems.append(stem(p, r, img, tree, .5, 8)); q, d, t = along(p, .42 if what == 'rowan' else .22, .30 if what == 'rowan' else .18)
            for a_, b_, c_ in zip(q, d, t):
                e = U(0, 6.28); l = curve(a_, (math.cos(e), math.sin(e), .95), U(.7, 1.5) * (1 if what == 'rowan' else 1.35) * (1.15 - .6 * c_), 5, (0, 0, -.1), .10); stems.append(stem(l, np.linspace(.016, .004, 6), img, tree, .25, 5)); u, v, w = along(l, .40, .25)
                for g, k in zip(u, v): hang(g, math.atan2(k[1], k[0]) + rng.normal(0, .8), rng.normal(.25, .3), U(.55, .92), rng.normal(0, .3))
                hang(l[-1], e, .4, U(.6, .9))
            hang(p[-1], a, 1.0, .8); hang(p[-1], a + 2.5, .7, .7)
    print('GROWN', what, len(put), 'boughs', sum(len(m.polygons) for m in mesh), 'triangles in 3 boughs', flush=True)
    ph = 1280 if H > 10 else 960; pw = int(round(ph * Wd / H / 2)) * 2
    for v in map(int, part[1:]) if part[:1] == 'v' else range(8) if part != 'near' else ():
        a = v * math.pi / 4; b = (math.sin(a), -math.cos(a), 0); shoot(f'{what}_{v}', (math.cos(a), math.sin(a), 0), (0, 0, 1), b, (0, 0, H / 2), Wd, H, pw, ph, 1.6 if H > 10 else .8, 16)
    # the boughs alone: from above and from the side; the near model hangs them up as flat pictures
    if part == 'far' or part[:1] == 'v': print('DONE', what); sys.exit()
    if what in ('fir1', 'fir2', 'firy', 'pine1', 'piney'): json.dump(dict(h=H, w=Wd, stems=stems, put=[[v, [round(x, 4) for r in M for x in r][:12], s] for v, M, s in put], pics=[]), open(f'{out}/{what}.json', 'w')); print('DONE', what); sys.exit()  # its boughs are those of the first of its sort
    PX = 1016; hide(tree, True); one = bpy.data.collections.new('one'); sc.collection.children.link(one); pics = []
    for i, m in enumerate(mesh):
        for o in list(one.objects): bpy.data.objects.remove(o)
        add(m, Matrix(), one); P = np.concatenate(bough[i].P); lo, hi = np.percentile(P, .1, 0) - .01, np.percentile(P, 99.9, 0) + .01; c = (lo + hi) / 2; s = hi - lo
        for name, right, up, back, h in (('top', (1, 0, 0), (0, 1, 0), (0, 0, 1), s[1]), ('side', (1, 0, 0), (0, 0, 1), (0, -1, 0), s[2]), *((('front', (0, 1, 0), (0, 0, 1), (1, 0, 0), s[2]),) if sort in ('fir', 'spruce') else ())):
            w = s[1] if name == 'front' else s[0]; px = int(round(PX * w / s[0])); py = max(64, int(round(px * h / w))); shoot(f'{what}_b{i}{name}', right, up, back, tuple(c), w, h, px, py, .30, 24); pics.append(dict(v=i, side=name, mid=c.tolist(), size=[float(w), float(h)], px=[px, py]))
    B = [[v, [round(x, 4) for r in M for x in r][:12], s] for v, M, s in put]; json.dump(dict(h=H, w=Wd, stems=stems, put=B, pics=pics), open(f'{out}/{what}.json', 'w'))
else:
    KIND = ['juniper', 'willow', 'dwarfbirch', 'bare']; SIZE = dict(juniper=(1.75, 1.75), willow=(1.65, 2.2), dwarfbirch=(.95, 1.55), bare=(1.25, 1.75))
    def bush(name):
        s = Shape(); H, Wd = SIZE[name]
        if name == 'juniper':  # many stiff leaders of uneven height
            for i in range(34):
                a = U(0, 6.28); d = U() ** .7; l = H * U(.45, 1.) * (1 - .45 * d); p = curve((math.cos(a) * d * .22, math.sin(a) * d * .22, 0), (math.cos(a) * d * .62, math.sin(a) * d * .62, 1), l, 9, (0, 0, .25), .05); s.tube(p, np.linspace(.007, .002, 10), (.13, .085, .06)); at, q, t = along(p, .017, .05)
                for x, y, f in zip(at, q, t): e = U(0, 6.28); k = curve(x, y * .85 + np.array([math.cos(e), math.sin(e), .1]) * .75, U(.10, .26) * (1.1 - .7 * f), 4, (0, 0, .35), .08); needles(s, k, .0040, .021, .0052, np.array((.055, .083, .046)) * U(.7, 1.35), 0.)
        else:
            n, bark, sub, leaf, step, cols = dict(willow=(34, (.15, .10, .05), .085, (.060, .017), .019, [(.30, .27, .055), (.42, .33, .06), (.20, .23, .06), (.50, .36, .06)]), dwarfbirch=(60, (.11, .06, .045), .05, (.021, .019), .013, [(.40, .10, .025), (.50, .19, .03), (.30, .05, .02), (.45, .28, .05)]), bare=(30, (.17, .125, .095), .075, (.034, .022), .13, [(.24, .12, .045), (.32, .18, .06)]))[name]
            for i in range(n):
                a = U(0, 6.28); d = U() ** .6; l = H * U(.60, 1.06) * (1 - .22 * d); p = curve((math.cos(a) * d * .16, math.sin(a) * d * .16, 0), (math.cos(a) * d * .85, math.sin(a) * d * .85, 1), l, 9, (0, 0, .12 if name != 'willow' else -.12), .10); s.tube(p, np.linspace(.0052, .0016, 10), bark); at, q, t = along(p, sub, .22 if name != 'bare' else .15); tw = [p[3:]]
                for x, y, f in zip(at, q, t): e = U(0, 6.28); k = curve(x, y + np.array([math.cos(e), math.sin(e), .15]) * .8, U(.14, .40) * (1.15 - .6 * f) * H / 1.6, 5, (0, 0, .3), .13); s.tube(k, np.linspace(.0034, .0012, 6), bark, 3); tw.append(k)
                if name == 'bare':
                    for k in list(tw[1:]):
                        for x, y, _ in zip(*along(k, .06, .3)): e = curve(x, y + rng.normal(0, .5, 3), U(.05, .13), 3, (0, 0, .2), .12); s.tube(e, np.linspace(.0018, .0009, 4), bark, 3)
                for k in tw:
                    x, y, _ = along(k, step, .12); m = len(x)
                    if not m: continue
                    w = nrm(y * .6 + rng.normal(0, .6, (m, 3)) + [0, 0, .1]); s.blades(x, w, nrm(np.cross(w, rng.normal(0, 1, (m, 3)))), leaf[0] * U(.7, 1.2, m), leaf[1] * U(.8, 1.15, m), shade(np.asarray(cols)[rng.integers(0, len(cols), m)] * U(.8, 1.15), m, .16, .06), .12)
        return s
    col = bpy.data.collections.new('bush'); sc.collection.children.link(col)
    for name in KIND:
        for o in list(col.objects): bpy.data.objects.remove(o)
        s = bush(name); add(s.mesh(name), Matrix(), col); H, Wd = SIZE[name]
        for v in range(4): a = v * math.pi / 2; shoot(f'{name}_{v}', (math.cos(a), math.sin(a), 0), (0, 0, 1), (math.sin(a), -math.cos(a), 0), (0, 0, H / 2), Wd, H, 768, int(round(768 * H / Wd)), .35, 16)
    json.dump({k: SIZE[k] for k in KIND}, open(f'{out}/shrubs.json', 'w'))
print('DONE', what)
