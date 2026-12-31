# The driver's right glove (src/hands.json, src/glove*.webp); the left one is its mirror image.
#   blender -b --factory-startup -P tools/blender/hands.py -- <folder> [size of the pictures] [samples]
#   python tools/blender/pack.py <folder> hands
# glove.py gives the shape as a distance field. Here it becomes a light model with few faces, and pictures that hold what the light model
# leaves out: where the cloth faces, its colour, and how open it lies to the light with the rim in its place.
import bpy, bmesh, math, os, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import glove as G, openvdb
A = sys.argv[sys.argv.index('--') + 1:]; DIR = A[0]; PX = int(A[1]) if len(A) > 1 else 1024; SPP = int(A[2]) if len(A) > 2 else 64; T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f} s]', *a, flush=True); os.makedirs(DIR, exist_ok=True)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; LO = np.array([.075, -.005, -.075]); HI = np.array([.260, .165, .185])

def grid(cell, field):                  # the field on a grid; worked out finely only near the surface
    n = np.ceil((HI - LO) / cell).astype(int); ax = [LO[k] + cell * np.arange(n[k]) for k in range(3)]; F = np.full(tuple(n), .01, np.float32)
    for i in range(0, n[0], 16):
        P = np.stack(np.meshgrid(ax[0][i:i + 16], ax[1], ax[2], indexing='ij'), -1).astype(np.float32); f = G.glove(P, False); m = np.abs(f) < .0045
        if field and m.any(): f[m] = G.glove(P[m], True)
        F[i:i + 16] = f
    g = openvdb.FloatGrid(background=.01); g.copyFromArray(F); g.gridClass = openvdb.GridClass.LEVEL_SET; g.transform = openvdb.createLinearTransform([[cell, 0, 0, 0], [0, cell, 0, 0], [0, 0, cell, 0], [*LO, 1]]); p, t, q = g.convertToPolygons(0., 0.); return p, t, q
def mesh(name, p, t, q):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in p], [], [tuple(int(k) for k in f[::-1]) for f in t] + [tuple(int(k) for k in f[::-1]) for f in q]); m.update(); o = bpy.data.objects.new(name, m); sc.collection.objects.link(o); return o
def pick(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o

# ---------- the light model ----------
low = mesh('low', *grid(.0016, False)); say('smooth', len(low.data.polygons)); pick(low)
b = bmesh.new(); b.from_mesh(low.data); seen = set(); parts = []
for v in b.verts:                       # keep the largest piece only
    if v in seen: continue
    part, todo = [], [v]; seen.add(v)
    while todo:
        w = todo.pop(); part.append(w)
        for e in w.link_edges:
            x = e.other_vert(w)
            if x not in seen: seen.add(x); todo.append(x)
    parts.append(part)
parts.sort(key=len); [bmesh.ops.delete(b, geom=p, context='VERTS') for p in parts[:-1]]
c = np.array([f.calc_center_median() for f in b.faces]); r = G.rim(c); b.faces.ensure_lookup_table(); bmesh.ops.delete(b, geom=[b.faces[i] for i in np.where(r < .0009)[0]], context='FACES')   # nobody sees where it touches the rim
bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS'); b.to_mesh(low.data); b.free()
d = low.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, 7600 / (2 * len(low.data.polygons))); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
for f in low.data.polygons: f.use_smooth = True
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.006, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT'); say('light', len(low.data.vertices), 'corners', len(low.data.polygons), 'faces')

# ---------- where each spot of the picture lies on the glove, and from there on to the sewn surface ----------
me = low.data; me.calc_loop_triangles(); V = np.array([v.co for v in me.vertices]); N = np.array([v.normal for v in me.vertices]); UV = np.array([u.uv for u in me.uv_layers.active.data]); T = np.array([t.vertices for t in me.loop_triangles]); L = np.array([t.loops for t in me.loop_triangles])
pos = np.zeros((PX, PX, 3)); nor = np.zeros((PX, PX, 3)); hit = np.zeros((PX, PX), bool)
for grow in (.75, 0):                   # first a little beyond the edge of each face, then exactly
    for t, l in zip(T, L):
        u = UV[l] * PX - .5; x0, y0 = np.maximum(np.floor(u.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(u.max(0) + 2).astype(int), PX); X, Y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1)); e1, e2 = u[1] - u[0], u[2] - u[0]; D = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(D) < 1e-9: continue
        px, py = X - u[0][0], Y - u[0][1]; b1 = (px * e2[1] - py * e2[0]) / D; b2 = (e1[0] * py - e1[1] * px) / D; b0 = 1 - b1 - b2; g = grow * np.array([np.linalg.norm(u[1] - u[2]), np.linalg.norm(e2), np.linalg.norm(e1)]) / abs(D); m = (b0 >= -g[0] - 1e-6) & (b1 >= -g[1] - 1e-6) & (b2 >= -g[2] - 1e-6)
        if grow: m &= ~hit[Y, X]
        B = np.stack([b0, b1, b2], -1)[m]; pos[Y[m], X[m]] = B @ V[t]; nor[Y[m], X[m]] = B @ N[t]; hit[Y[m], X[m]] = True
P = pos[hit]; n = nor[hit]; n /= np.linalg.norm(n, axis=1, keepdims=True); say('spots', len(P)); step = 65536
def far(F, P): return np.concatenate([F(P[i:i + step]) for i in range(0, len(P), step)])
for k in range(4): P = P - n * np.clip(far(G.glove, P), -.0015, .0015)[:, None]
e = 2.2e-4; g = np.stack([far(G.glove, P + v) - far(G.glove, P - v) for v in np.eye(3) * e], -1); g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-12; g = np.where(((g * n).sum(1) > .15)[:, None], g, n); kind = np.concatenate([G.sewn(P[i:i + step])[1] for i in range(0, len(P), step)])
hollow = np.clip(np.stack([far(G.glove, P + g * h) / h for h in (.0008, .002, .005)], 1), 0, 1).mean(1); say('sewn')

# ---------- how open the corners lie to the light: worked out by Cycles, the rim being there ----------
hp = mesh('high', *grid(.0011, True)); tor = bpy.ops.mesh.primitive_torus_add(major_radius=G.RIM, minor_radius=G.THICK, major_segments=96, minor_segments=24, location=tuple(G.MID), rotation=(math.atan2(.407, .914) * -1, 0, 0)); low.hide_render = True; sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP * 4; sc.cycles.device = 'CPU'
w = sc.world = bpy.data.worlds.new('w'); w.light_settings.distance = .12; hp.data.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); hp.data.materials.append(bpy.data.materials.new('m')); pick(hp); sc.render.bake.target = 'VERTEX_COLORS'; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); ao = np.zeros(len(hp.data.vertices) * 4, np.float32); hp.data.color_attributes['ao'].data.foreach_get('color', ao); ao = ao.reshape(-1, 4)[:, 0]
from mathutils.kdtree import KDTree
kd = KDTree(len(ao)); [kd.insert(v.co, i) for i, v in enumerate(hp.data.vertices)]; kd.balance(); open_ = np.array([np.mean([ao[i] for _, i, _ in kd.find_n(v.co, 14)]) for v in me.vertices]); say('open', open_.min().round(2), open_.mean().round(2))

# ---------- a corner for every pair of place and spot in the picture ----------
key = {}; idx = np.zeros(len(me.loops), int); rows = []
for i, l in enumerate(me.loops):
    k = (l.vertex_index, *np.round(UV[i] * 65535).astype(int)); idx[i] = key.setdefault(k, len(key))
    if len(key) > len(rows): rows.append(k)
rows = np.array(rows); img = lambda v: (lambda o: (o.__setitem__(hit, v), o)[1])(np.zeros((PX, PX, *v.shape[1:]), np.float32))
np.savez_compressed(f'{DIR}/glove.npz', v=V[rows[:, 0]], n=N[rows[:, 0]], uv=rows[:, 1:] / 65535, ao=open_[rows[:, 0]], tri=idx[L], hit=hit, normal=img(g), kind=img(kind.astype(np.float32)), hollow=img(hollow), place=img(P), cuff=G._a, end=G.END); say('done', len(rows), 'corners')
