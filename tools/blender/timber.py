# Bark laid flat, sawn and broken ends, and the shapes of felled logs, fallen trunks and stumps:
#   blender -b --factory-startup -P tools/blender/timber.py -- <folder> [pictures ...]      then: python tools/blender/pack.py <folder> timber
# Every piece of bark is modelled as a relief, one turn of the trunk (1.2 m) wide and 4.2 m long, and photographed from straight above. Shapes are given as in the game: y is up.
import bpy, sys, os, json, math
import numpy as np
from mathutils import Matrix
a = sys.argv[sys.argv.index('--') + 1:]; out = a[0]; todo = a[1:]; os.makedirs(out, exist_ok=True); rng = np.random.default_rng(5); U = rng.uniform
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; sc.render.image_settings.color_mode = 'RGBA'; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.cycles.use_adaptive_sampling = False; sc.cycles.pixel_filter_type = 'BOX'
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.location = (0, 0, 20)
def h3(i, k): v = np.sin(i @ np.array([127.1, 311.7, 74.7]) + k * 53.3) * 43758.5453; return v - np.floor(v)
def noise(p, k=0):
    i = np.floor(p); f = p - i; f = f * f * (3 - 2 * f); r = 0
    for c in np.ndindex(2, 2, 2): c = np.array(c); r = r + h3(i + c, k) * np.prod(np.where(c, f, 1 - f), -1)
    return r * 2 - 1
def fbm(p, n, k=0): return sum(noise(p * 2.03 ** j + j * 7.7, k + j) * .5 ** j for j in range(n))
def cells(p, k=0):
    i = np.floor(p); d1 = np.full(len(p), 9.); d2 = d1.copy(); who = np.zeros(len(p))
    for c in np.ndindex(3, 3, 3): j = i + np.array(c) - 1; q = j + np.stack([h3(j, k + e) for e in (1, 2, 3)], -1); d = np.linalg.norm(p - q, axis=1); near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); who = np.where(near, h3(j, k + 4), who); d1 = np.where(near, d, d1)
    return d2 - d1, who
st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def mix(a, b, t): return a + (np.asarray(b) - a) * t[:, None]

# ---- the reliefs: height in metres and colour ----
def skin(kind, th, y):
    R = 1.2 / 2 / math.pi; P = lambda s, l, o=0: np.stack([np.cos(th) * R * s + o, np.sin(th) * R * s + o * 1.7, y * l], -1); fine = fbm(P(60, 22), 3, 3); broad = fbm(P(5, 1.1, 4), 3, 9)
    if kind == 'pine':  # thick plates with deep furrows, here and there torn off by the harvester
        warp = P(11, 3.2) + np.stack([fbm(P(16, 6, 2), 2, 20 + i) for i in range(3)], -1) * .45; e, who = cells(warp, 1); e2, w2 = cells(P(34, 13, 3), 5); plate = st(.02, .22, e); h = .017 * plate + .004 * plate * w2 + .0022 * fine + .002 * st(0, .2, e2); c = mix(np.outer(.75 + .5 * who, (.185, .115, .078)), (.265, .150, .088), (w2 > .55) * .7 * plate); c = mix(np.outer(np.ones(len(y)), (.040, .029, .023)), c, plate); bare = st(.44, .50, fbm(P(7, .9, 9), 3, 31) + .10 * fine); wood = (.47, .315, .175)
    elif kind == 'spruce':  # thin round scales, grey lichen
        e, who = cells(P(27, 15) + .3 * fbm(P(20, 9, 1), 2, 12)[:, None], 2); s = st(.0, .22, e); h = .0065 * s * (.5 + who) + .003 * fbm(P(18, 5), 3, 7) + .0012 * fine; c = np.outer(.62 + .55 * who, (.170, .130, .104)); c = mix(np.outer(np.ones(len(y)), (.050, .038, .031)), c, .25 + .75 * s); l = st(.24, .48, fbm(P(26, 20, 6), 4, 41) + .25 * broad); c = mix(c, (.225, .225, .185), l * .55); bare = st(.36, .41, fbm(P(8, 1.0, 5), 3, 51) + .10 * fine); wood = (.44, .30, .175)
    else:  # an old trunk: bark gone in places, long cracks in grey wood, moss on top
        groove = fbm(P(46, 1.5), 4, 61); crack = st(.33, .16, np.abs(fbm(P(24, .8, 2), 3, 71)) * 3.2); wood_h = .003 * groove - .010 * crack; e, who = cells(P(21, 6.5) + np.stack([fbm(P(18, 7, 2), 2, 60 + i) for i in range(3)], -1) * .5, 6); bark = st(.02, .10, fbm(P(6, 1.6, 3), 3, 81) + .12 * fine); h = wood_h + bark * (.010 + .006 * st(0, .25, e) + .002 * fine); c = np.outer(.78 + .45 * groove, (.270, .200, .130)); c = mix(c, (.035, .026, .020), crack * .85); c = mix(c, np.outer(.7 + .6 * who, (.175, .118, .074)) * (.35 + .65 * st(0, .2, e))[:, None], bark)
        up = -np.sin(th); fuzz = fbm(P(95, 95), 3, 91); m = st(.10, .30, up * .62 - .18 + .75 * fbm(P(9, 4, 8), 4, 95) + .05 * fuzz); h = h * (1 - .6 * m) + m * (.016 + .006 * fuzz + .006 * fbm(P(30, 30), 2, 97)); c = mix(c, np.outer(.85 + .5 * fuzz, (.105, .125, .030)), m); return h, c.clip(.004, 1)
    strip = fbm(P(70, 1.2, 3), 3, 55); h = h * (1 - bare) + bare * (.001 * strip - .002); c = mix(c, np.outer(.92 + .20 * strip, wood), bare)
    for _ in range(9): t0, y0, r = U(0, 6.28), U(-2, 2), U(.016, .030); d = np.hypot(np.sin((th - t0) / 2) * 2 * R, (y - y0) * .8); k = st(r * 1.5, r * .8, d); h += .012 * st(r * 2.6, r, d) - .006 * k; c = mix(c, np.asarray((.36, .235, .13)) * 1., k * .9); c = mix(c, (.05, .035, .027), st(.35, 0, np.abs(d / r - 1.25)) * .7)  # where branches were cut
    return h, c.clip(.004, 1)
def end(kind, x, y):  # a cut through the trunk, 1 is its edge
    r = np.hypot(x, y); t = np.arctan2(y, x); P = np.stack([x, y, x * 0], -1); wob = r * (1 + .035 * np.sin(2 * t + 1) + .03 * np.sin(3 * t) + .02 * np.sin(5 * t + 2)); wob = wob + .012 * fbm(P * 3, 3, 3); old = kind == 'top'; n = 30 if old else 23; ring = (wob ** .82 * n) % 1; late = st(.45, .95, ring) * st(1., .97, ring); rad = fbm(np.stack([np.cos(t) * 26, np.sin(t) * 26, r * 2], -1), 3, 8); grain = fbm(P * 70, 2, 9)
    if kind == 'broken':  # long splinters
        e, who = cells(np.stack([x * 2.2, y * 24, x * 0], -1) + .3 * fbm(P * 5, 2, 2)[:, None], 3); e2, w2 = cells(np.stack([x * 5, y * 60, x * 0], -1), 7); h = .22 * who * st(0, .3, e) + .06 * w2 + .01 * grain; c = np.outer(.45 + .5 * who + .35 * w2, (.40, .265, .150)); return h, mix(c, (.045, .030, .020), st(.25, 0, e) * .7).clip(.004, 1)
    c = np.outer(1 + .10 * rad + .06 * grain, (.50, .355, .175)); c = mix(c, (.40, .225, .120), st(.60, .50, wob + .03 * rad)); c = mix(c, np.asarray(c) * (.62, .52, .42), late * .85); h = -.006 * late + .003 * grain + .005 * np.sin((x * .8 + y * .6) * 60 + 2 * np.sin(y * 3))
    for i in range(7 if not old else 9): a0 = U(0, 6.28); l = U(.35, .95) if i > 1 else .98; w = U(.010, .024) * (1.7 if old else 1); d = np.abs(np.sin(t - a0 - .10 * np.sin(r * 7 + i))) * r + (np.cos(t - a0) < 0) * 9; k = st(w, w * .3, d + .02 * st(l - .3, l, r)) * st(l, l - .12, r) * st(.02, .1, r); h -= .10 * k; c = mix(c, (.050, .030, .018), k * .92)
    if old: c = mix(c, np.outer(1 + .25 * rad, (.285, .225, .150)), .62 + .2 * st(-.3, .5, fbm(P * 2, 3, 5))); m = st(.05, .25, fbm(P * 2.6, 4, 15) + .55 * (r - .72)); fz = fbm(P * 40, 3, 17); h += m * (.05 + .03 * fz); c = mix(c, np.outer(.85 + .5 * fz, (.080, .098, .026)), m)
    else: c = mix(c, np.asarray(c) * (.72, .70, .68), st(.0, .5, fbm(P * 1.7, 3, 25 if kind == 'end0' else 35))); 
    if kind == 'end1': k = st(.02, -.02, np.hypot(x - .30, (y + .22) * 1.4) - .10 + .03 * grain); c = mix(c, (.55, .10, .02), k * .65)  # the forester's paint
    edge = .93 + .022 * fbm(np.stack([np.cos(t) * 7, np.sin(t) * 7, r * 0], -1), 3, 12); b = st(edge - .008, edge + .008, .3 * wob + .7 * r); bc = np.outer(.8 + .5 * fbm(np.stack([np.cos(t) * 12, np.sin(t) * 12, r * 9], -1), 3, 13), (.105, .070, .050)); h = h * (1 - b) + b * (-.02 + .02 * grain); return h, mix(c, bc, b).clip(.004, 1)

# ---- photographs: colour, direction, shade ----
m = bpy.data.materials.new('relief'); m.use_nodes = True; t_ = m.node_tree; N, L = t_.nodes, t_.links; N.clear(); at = N.new('ShaderNodeAttribute'); at.attribute_name = 'col'; g = N.new('ShaderNodeNewGeometry'); q = N.new('ShaderNodeVectorMath'); q.operation = 'MULTIPLY_ADD'; q.inputs[1].default_value = q.inputs[2].default_value = (.5, .5, .5); L.new(g.outputs['Normal'], q.inputs[0]); ao = N.new('ShaderNodeAmbientOcclusion'); ao.samples = 4; e = N.new('ShaderNodeEmission'); o = N.new('ShaderNodeOutputMaterial'); L.new(e.outputs[0], o.inputs[0]); kinds = [at.outputs['Color'], q.outputs[0], ao.outputs['AO']]
def shoot(name, X, Y, h, c, W, H, px, py, reach):
    ny, nx = X.shape; V = np.stack([X, Y, h.reshape(ny, nx)], -1).reshape(-1, 3); i = np.arange(ny * nx).reshape(ny, nx); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(len(F)) * 4); me.polygons.foreach_set('loop_total', np.full(len(F), 4)); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.update()
    k = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); k.data.foreach_set('color', np.c_[c, np.ones(len(c))].astype(np.float32).ravel()); me.materials.append(m); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); cam.data.ortho_scale = max(W, H); sc.render.resolution_x, sc.render.resolution_y = px, py; ao.inputs['Distance'].default_value = reach; r = []
    for j in range(3): L.new(kinds[j], e.inputs[0]); sc.cycles.samples = 16 if j < 2 else 32; sc.render.filepath = f'{out}/_{name}.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(sc.render.filepath, check_existing=False); im.colorspace_settings.name = 'Non-Color'; b = np.empty(px * py * 4, np.float32); im.pixels.foreach_get(b); bpy.data.images.remove(im); r.append(b.reshape(py, px, 4)[::-1])
    os.remove(sc.render.filepath); bpy.data.objects.remove(ob); np.savez(f'{out}/timber_{name}.npz', c=r[0].astype(np.float16), n=r[1][..., :3].astype(np.float16), o=r[2][..., 0].astype(np.float16)); print('SHOT', name, flush=True)
for name in ('pine', 'spruce', 'old'):
    if todo and name not in todo: continue
    rng = np.random.default_rng(len(name)); U = rng.uniform; X, Y = np.meshgrid(np.linspace(-.64, .64, 420), np.linspace(-2.12, 2.12, 1300)); h, c = skin(name, X.ravel() / 1.2 * 2 * math.pi, Y.ravel()); shoot(name, X, Y, h, c, 1.2, 4.2, 244, 1012, .035)
for name in ('end0', 'end1', 'top', 'broken'):
    if todo and name not in todo: continue
    rng = np.random.default_rng(sum(map(ord, name))); U = rng.uniform; X, Y = np.meshgrid(np.linspace(-1.02, 1.02, 640), np.linspace(-1.02, 1.02, 640)); h, c = end(name, X.ravel(), Y.ravel()); shoot(name, X, Y, h, c, 2, 2, 244, 244, .12)

# ---- shapes ----
rng = np.random.default_rng(8); U = rng.uniform; nrm = lambda a: a / np.maximum(1e-9, np.linalg.norm(a, axis=-1, keepdims=True))
class Low:
    def __init__(s): s.f = []
    def face(s, pts, uv, pic, away=None):  # away: a point the face looks away from
        p = np.asarray(pts, float); back = away is not None and np.dot(np.cross(p[1] - p[0], p[2] - p[0]), p.mean(0) - away) < 0; s.f.append((p[::-1], uv[::-1], pic) if back else (p, uv, pic))
    def tube(s, c, r, skin, n, v0=0, reps=1, wobble=0, turn=0):  # rings around the points c; returns them. Between them the bark runs on without a break
        c = np.asarray(c, float); d = nrm(np.gradient(c, axis=0)); e1 = nrm(np.cross(d, np.cross([0, 1., 0], d) if abs(d[0][1]) < .9 else [0, 0, 1.])); e1 = nrm(np.cross(np.cross(d, [0, 1., 0]) if abs(d[0][1]) < .9 else np.tile([1., 0, 0], (len(d), 1)), d)); e2 = np.cross(d, e1); T = np.arange(n) / n * 2 * math.pi + turn; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))] / 4.2 + v0
        rr = np.asarray(r)[:, None] * (1 + wobble * U(-1, 1, (len(c), n))); G = c[:, None] + (e2[:, None] * np.cos(T)[None, :, None] + e1[:, None] * np.sin(T)[None, :, None]) * rr[..., None]
        for j in range(len(c) - 1):
            for i in range(n): u0 = (i * reps / n) % 1; u1 = u0 + reps / n; k = (i + 1) % n; s.face([G[j, i], G[j, k], G[j + 1, k], G[j + 1, i]], [(u0, l[j]), (u1, l[j]), (u1, l[j + 1]), (u0, l[j + 1])], skin, (c[j] + c[j + 1]) / 2)
        return G, d
    def cap(s, ring, out, pic, size=1.):  # a flat end; out: which way it looks
        ring = np.asarray(ring); mid = ring.mean(0); n = len(ring); out = nrm(np.asarray(out, float)); e1 = nrm(ring[0] - mid); e2 = np.cross(out, e1); R = np.linalg.norm(ring - mid, axis=1); f = lambda p, r: (.5 + .5 * size * (p @ e1) / r, .5 - .5 * size * (p @ e2) / r)
        for i in range(n): k = (i + 1) % n; s.face([mid, ring[i], ring[k]], [(.5, .5), f(ring[i] - mid, R[i]), f(ring[k] - mid, R[k])], pic, ) if np.dot(np.cross(ring[i] - mid, ring[k] - mid), out) > 0 else s.face([mid, ring[k], ring[i]], [(.5, .5), f(ring[k] - mid, R[k]), f(ring[i] - mid, R[i])], pic)
    def torn(s, ring, out, skin, len_, inner=.55):  # splinters standing around a hollow
        ring = np.asarray(ring); mid = ring.mean(0); n = len(ring); out = nrm(np.asarray(out, float)); tip = [ring[i] * .93 + mid * .07 + out * len_ * U(.1, 1) for i in range(n)]; low = mid - out * len_ * .15
        for i in range(n):
            k = (i + 1) % n; m0 = (ring[i] + ring[k]) / 2 * .97 + mid * .03 + out * len_ * U(0, .35)
            s.face([ring[i], ring[k], tip[i]], [(i / n, .5), ((i + 1) / n, .5), (i / n, .5 + len_ / 5)], skin, mid); p_ = np.array([tip[i], ring[k], ring[i]]); w_ = [(.1 + .8 * i / n, .1), (.1 + .8 * (i + 1) / n, .4), (.1 + .8 * i / n, .4)]; o_ = s.f[-1][0]; same = np.dot(np.cross(p_[1] - p_[0], p_[2] - p_[0]), np.cross(o_[1] - o_[0], o_[2] - o_[0])) > 0; s.face(p_[::-1] if same else p_, w_[::-1] if same else w_, 'broken'); s.face([ring[i], ring[k], low], [(.5 + .48 * math.cos(6.283 * i / n), .5 + .48 * math.sin(6.283 * i / n)), (.5 + .48 * math.cos(6.283 * (i + 1) / n), .5 + .48 * math.sin(6.283 * (i + 1) / n)), (.5, .5)], 'broken') if np.dot(np.cross(ring[k] - ring[i], low - ring[i]), out) > 0 else s.face([ring[k], ring[i], low], [(.5 + .48 * math.cos(6.283 * (i + 1) / n), .5 + .48 * math.sin(6.283 * (i + 1) / n)), (.5 + .48 * math.cos(6.283 * i / n), .5 + .48 * math.sin(6.283 * i / n)), (.5, .5)], 'broken')
    def stub(s, base, way, l, r, skin, n=5, sawn=False):  # what is left of a branch
        way = nrm(np.asarray(way, float)); c = [np.asarray(base) + way * l * t + np.array([0, 1., 0]) * (.12 * l * t * t) for t in (0, .5, 1)]; G, d = s.tube(c, [r * 1.25, r, r * .8], skin, n, U(.1, .7)); s.cap(G[-1], d[-1], 'end0' if sawn else 'broken')
    def data(s, sharp=50):  # corners that meet at less than this angle are drawn as one round surface
        P = []; T = []; I = []; fn = [nrm(np.cross(p[1] - p[0], p[2] - p[0])) * np.linalg.norm(np.cross(p[1] - p[0], p[-1] - p[0])) for p, _, _ in s.f]; at_ = {}; lim = math.cos(math.radians(sharp)); Nn = []; seen = {}
        for i, (p, _, _) in enumerate(s.f):
            for v in p: at_.setdefault(tuple(np.round(v, 4)), []).append(i)
        for i, (p, uv, pic) in enumerate(s.f):
            ids = []
            for v, w in zip(p, uv):
                n = nrm(sum(fn[j] for j in at_[tuple(np.round(v, 4))] if np.dot(nrm(fn[j]), nrm(fn[i])) > lim)); key = (*np.round(v, 4), *np.round(n, 2), *np.round(w, 4), pic)
                if key not in seen: seen[key] = len(P); P.append([round(float(x), 4) for x in v]); Nn.append([round(float(x) * 99) for x in n]); T.append((pic, float(w[0]), float(w[1])))
                ids.append(seen[key])
            I += ids[:3] + ([ids[0], ids[2], ids[3]] if len(ids) == 4 else [])
        return dict(P=P, N=Nn, T=T, I=I)
out_ = {}
def pile(skin, e0, e1, k):  # 4.2 m along z, thickness 1; the game makes it as thick as it needs
    s = Low(); z = np.linspace(2.1, -2.1, 8); c = np.stack([.10 * np.sin(z * .9 + k), .07 * np.sin(z * 1.3 + 2 * k), z], -1); G, d = s.tube(c, np.linspace(1.0, .92, 8), skin, 13, 0, 1, .022); s.cap(G[0], (0, 0, 1), e0); s.cap(G[-1], (0, 0, -1), e1)
    for _ in range(3): j = int(rng.integers(1, 7)); a_ = U(0, 6.28); w = np.array([math.cos(a_), math.sin(a_), 0]); s.stub(c[j] + w * .86, w + [0, 0, -.25], U(.28, .42), .15, skin, 5, True)
    return s.data()
out_['pile'] = [pile('pine', 'end0', 'end1', 0), pile('spruce', 'end1', 'end0', 1)]
def fallen(thick):
    s = Low()
    if not thick:  # a thin trunk blown over and snapped
        x = np.linspace(-1.42, 1.40, 9); c = np.stack([x, .125 + .035 * np.sin(x * 1.4 + .6), .07 * np.sin(x * 1.1)], -1); r = np.linspace(.128, .075, 9); G, d = s.tube(c, r, 'old', 9, .05, 1, .05); s.cap(G[0], -d[0], 'top'); s.torn(G[-1], d[-1], 'old', .20)
        for f, a_, l in ((.18, .9, .22), (.35, -.7, .16), (.52, .5, .42), (.66, 2.4, .20), (.78, -.3, .30), (.9, 1.6, .24)): j = min(7, int(f * 8)); s.stub(c[j] + [0, math.sin(a_) * r[j] * .7, math.cos(a_) * r[j] * .7], (.55, math.sin(a_), math.cos(a_)), l, .017, 'old', 5)
    else:  # an old one that has sunk into the ground, with long broken branches
        x = np.linspace(-1.80, 1.78, 11); c = np.stack([x, .16 + .05 * np.sin(x * 1.1), .10 * np.sin(x * .8 + 1)], -1); r = np.linspace(.285, .185, 11); G, d = s.tube(c, r, 'old', 12, .1, 1, .05); s.cap(G[0], -d[0], 'top'); s.torn(G[-1], d[-1], 'old', .34)
        for f, a_, l, w in ((.30, 1.1, .20, .045), (.45, .35, .55, .040), (.58, 1.9, .72, .036), (.70, .8, .30, .032), (.82, 2.6, .50, .028), (.90, 1.3, .62, .026)):
            j = min(9, int(f * 10)); b = c[j] + [0, math.sin(a_) * r[j] * .8, math.cos(a_) * r[j] * .8]; w_ = nrm(np.array((.45, math.sin(a_), math.cos(a_)))); q_ = [b + w_ * l * t + np.array([.10, .16, 0]) * l * t * t for t in (0, .33, .66, 1)]; G, d = s.tube(q_, [w * 1.25, w, w * .8, w * .55], 'old', 6, U(0, .6)); s.cap(G[-1], d[-1], 'broken')
            if l > .5: s.stub(q_[2], np.array((.6, .3, -.6)), l * .4, w * .45, 'old', 4)
    return s.data()
out_['fallen'] = [fallen(False), fallen(True)]
def stump(high):
    s = Low(); n = 20; T = np.arange(n) / n * 2 * math.pi; root = np.maximum(0, np.cos(T * 2.5 + .4 + .3 * np.sin(T))) ** 2.2 * U(.7, 1.2, n); y = np.array([-.24, -.12, -.03, .06, .17, .30] if not high else [-.24, -.12, -.03, .07, .20, .36]); Rt = .37 if not high else .34; G = []
    for yy in y: f = math.exp(-(yy + .10) / .13); r = Rt * (1 + .10 * f) + root * .30 * min(1.5, f) + .012 * np.sin(T * 3 + yy * 9); G.append(np.stack([np.cos(T) * r, np.full(n, yy) + (.030 * np.cos(T - .6) if yy == y[-1] else 0) - root * .03 * f, np.sin(T) * r], -1))
    if high: G[-1][:, 1] += np.abs(np.sin(T * 1.5 + .5)) * .10 - .05 + U(-.03, .03, n)
    for j in range(len(y) - 1):
        for i in range(n): k = (i + 1) % n; u0 = (i % 10) / 10; v = lambda q: .30 + q / 4.2; s.face([G[j][i], G[j + 1][i], G[j + 1][k], G[j][k]], [(u0, v(y[j])), (u0, v(y[j + 1])), (u0 + .1, v(y[j + 1])), (u0 + .1, v(y[j]))], 'old', np.array([0, y[j], 0]))
    if not high: s.cap(G[-1], (0, 1, 0), 'top')
    else: s.torn(G[-1], (0, 1, 0), 'old', .20)
    return s.data()
out_['stump'] = [stump(False), stump(True)]
json.dump(out_, open(f'{out}/timber.json', 'w')); print('BUILT', {k: [len(e['I']) // 3 for e in v] for k, v in out_.items()})
