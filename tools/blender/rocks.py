# Gives the scanned boulders sharp breaks, cracks and grain, makes stones for walls, and presses their detail into pictures:
#   blender -b --factory-startup -P tools/blender/rocks.py -- <folder> [numbers]      then: python tools/blender/pack.py <folder> rocks
# 0-5 are the boulders, made from the scans in tools/blender/scan (Poly Haven, CC0), which keep their shape and their place in the picture; 6-8 are blocks for the dry stone walls.
# With 'thin' in place of the folder: only works out anew how the stones of src/rocks.json look from afar, with a quarter and with a twelfth of the corners.
import bpy, bmesh, sys, os, json
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:]; out = a[0]; todo = [int(x) for x in a[1:]] or list(range(9)); out == 'thin' or os.makedirs(out, exist_ok=True)
SCAN = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'scan'); OLD = json.load(open(os.path.join(SCAN, 'rocks.json'))); PX = 1024
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.view_settings.view_transform = 'Raw'
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
nrm = lambda a: a / np.maximum(1e-9, np.linalg.norm(a, axis=-1, keepdims=True))
def h3(i, k): v = np.sin(i @ np.array([127.1, 311.7, 74.7]) + k * 53.3) * 43758.5453; return v - np.floor(v)
def noise(p, k=0):
    i = np.floor(p); f = p - i; f = f * f * (3 - 2 * f); r = 0
    for c in np.ndindex(2, 2, 2): c = np.array(c); r = r + h3(i + c, k) * np.prod(np.where(c, f, 1 - f), -1)
    return r * 2 - 1
def fbm(p, n, k=0): return sum(noise(p * 2.03 ** j + j * 7.7, k + j) * .5 ** j for j in range(n))
def cells(p, k=0):  # distance to the nearest edge between cells, and a number for the cell
    i = np.floor(p); d1 = np.full(len(p), 9.); d2 = d1.copy(); who = np.zeros(len(p))
    for c in np.ndindex(3, 3, 3): j = i + np.array(c) - 1; q = j + np.stack([h3(j, k + e) for e in (1, 2, 3)], -1); d = np.linalg.norm(p - q, axis=1); near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); who = np.where(near, h3(j, k + 4), who); d1 = np.where(near, d, d1)
    return d2 - d1, who
def active(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def mod(o, kind, **kw):
    active(o); m = o.modifiers.new('m', kind)
    for k, v in kw.items(): setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier='m')
def points(m): p = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('co', p); return p.reshape(-1, 3)
def normals(m): p = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('normal', p); return p.reshape(-1, 3)
def move(m, p): m.vertices.foreach_set('co', p.ravel()); m.update()

def sculpt(o, k, block):
    m = o.data; r = np.random.default_rng(100 + k); p = points(m); lo, hi = p.min(0), p.max(0); mid = (lo + hi) / 2; p = p - mid; size = (hi - lo).max() / 2
    for i in range(9 if block else 0):  # faces where the rock has split
        n = nrm(r.normal(0, 1, 3) * (1, 1, .75)); s = p @ n; d = np.quantile(s, r.uniform(.80, .95)); over = s - d - .035 * size * fbm(p / size * 1.7 + i * 3, 3, i); p -= np.where(over > 0, over * .93, 0)[:, None] * n
    if block: move(m, p); n = normals(m)
    else: n = np.empty(len(p) * 3); m.attributes['way'].data.foreach_get('vector', n); n = nrm(n.reshape(-1, 3))
    q = p / size
    tilt = nrm(np.array([r.normal(0, .3), r.normal(0, .3), 1.])); warp = q + .16 * np.stack([fbm(q * 1.6, 3, 20 + e) for e in range(3)], -1)
    e, who = cells(warp * ((1.3, 1.3, 1.9) if not block else (.9, .9, .9)), k); ledge = (who - .5) * (.035 if block else .022); crack = np.exp(-(e / .018) ** 2) * np.clip(-.1 + fbm(q * 1.3 + 9, 2, 31) * 2.2, 0, 1)
    e2, w2 = cells(warp * 3.7 + 5, k + 9); chip = (w2 - .5) * .022 * np.clip(.5 + fbm(q * 2 + 3, 2, 41) * 1.5, 0, 1); c2 = np.exp(-(e2 / .03) ** 2) * np.clip(fbm(q * 2.1, 2, 47) * 1.8 - .2, 0, 1)
    s = (warp @ tilt) * 6.5; lay = np.abs((s - np.floor(s)) * 2 - 1); bed = -.010 * np.exp(-(lay / .13) ** 2) * np.clip(fbm(q * 1.1 + 4, 2, 53) * 2.2 + .15, 0, 1)
    p += n * (size * (ledge + chip + bed - .045 * crack - .014 * c2 + (.030 if block else .014) * fbm(q * 3.1, 5, 60) + .008 * fbm(q * 14, 3, 70)))[:, None]
    if block: l2, h2 = p.min(0), p.max(0); p = (p - (l2 + h2) / 2) / (h2 - l2) * (hi - lo)
    move(m, p + mid); bpy.context.view_layer.update()
    at = m.attributes.new('crack', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.clip(crack + .5 * c2 - bed * 20, 0, 1).astype(np.float32))

def surface(scan):  # granite: grains of three minerals, broad stains, lichen in rings, dark cracks
    m = bpy.data.materials.new('stone'); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; N.clear(); out_ = N.new('ShaderNodeOutputMaterial'); em = N.new('ShaderNodeEmission'); df = N.new('ShaderNodeBsdfDiffuse'); co = N.new('ShaderNodeTexCoord').outputs['Object']
    def tex(kind, scale, detail=4, out='Fac', **kw): n = N.new(kind); n.inputs['Scale'].default_value = scale; L.new(co, n.inputs['Vector']); [setattr(n, a, b) for a, b in kw.items()]; ('Detail' in n.inputs) and setattr(n.inputs['Detail'], 'default_value', detail); return n.outputs[out]
    def ramp(v, *stops):
        n = N.new('ShaderNodeValToRGB'); L.new(v, n.inputs[0]); e = n.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for x, (p, c) in zip(e, stops): x.position = p; x.color = (*((c,) * 3 if not isinstance(c, tuple) else c), 1)
        return n.outputs[0]
    def mix(f, a, b, kind='MIX'): n = N.new('ShaderNodeMixRGB'); n.blend_type = kind; [L.new(v, n.inputs[i]) if hasattr(v, 'links') else setattr(n.inputs[i], 'default_value', v if i == 0 else (*v, 1)) for i, v in enumerate((f, a, b))]; return n.outputs[0]
    base = ramp(tex('ShaderNodeTexNoise', 2.3, 6), (.32, (.145, .135, .125)), (.50, (.215, .200, .182)), (.68, (.290, .262, .228)))
    grain = ramp(tex('ShaderNodeTexVoronoi', 95, out='Color'), (.0, .55), (.45, .98), (.8, 1.12), (1., 1.55)); c = mix(1., base, grain, 'MULTIPLY'); c = mix(1., c, ramp(tex('ShaderNodeTexNoise', 24, 8), (.30, .62), (.5, 1.), (.72, 1.30)), 'MULTIPLY')
    c = mix(ramp(tex('ShaderNodeTexNoise', 1.4, 5), (.55, 0.), (.72, .55)), c, (.215, .135, .075))  # rust where water runs
    li = mix(1., ramp(tex('ShaderNodeTexNoise', 5.2, 9), (.56, 0.), (.60, 1.)), ramp(tex('ShaderNodeTexNoise', 40, 6), (.38, .15), (.55, 1.)), 'MULTIPLY'); c = mix(li, c, (.36, .37, .30)); yl = ramp(tex('ShaderNodeTexNoise', 7.7, 10), (.665, 0.), (.69, .8)); c = mix(yl, c, (.42, .27, .055))
    if scan: c = mix(1., (.5, .5, .5), mix(1., ramp(tex('ShaderNodeTexVoronoi', 90, out='Color'), (0., .62), (.45, .98), (.8, 1.10), (1., 1.45)), ramp(tex('ShaderNodeTexNoise', 34, 9), (.32, .70), (.5, 1.), (.70, 1.28)), 'MULTIPLY'), 'MULTIPLY')  # half grey: this is laid over the colours of the scan
    at = N.new('ShaderNodeAttribute'); at.attribute_name = 'crack'; c = mix(ramp(at.outputs['Fac'], (.15, 0.), (.9, .80)), c, (.13, .12, .11) if scan else (.045, .040, .034)); L.new(c, em.inputs[0])
    b1 = N.new('ShaderNodeBump'); b1.inputs['Strength'].default_value = .55; b1.inputs['Distance'].default_value = .012; L.new(tex('ShaderNodeTexNoise', 30, 9), b1.inputs['Height']); b2 = N.new('ShaderNodeBump'); b2.inputs['Strength'].default_value = .35; b2.inputs['Distance'].default_value = .005; L.new(li, b2.inputs['Height']); L.new(b1.outputs[0], b2.inputs['Normal']); L.new(b2.outputs[0], df.inputs['Normal'])
    return m, lambda k: L.new((em if k else df).outputs[0], out_.inputs[0])

def thin():
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'rocks.json'); G = json.load(open(path))
    for k, lv in enumerate(G):
        d = lv[0]; P = np.array(d['P'], float).reshape(-1, 3); N = nrm(np.array(d['N'], float).reshape(-1, 3)); U = np.array(d['U'], float).reshape(-1, 2); I = np.array(d['I']).reshape(-1, 3); made = [d, lv[1]] if k > 5 else [d]
        q, w = np.unique(np.round(P / 2), axis=0, return_inverse=True); w = w.ravel(); at = np.array([P[w == i].mean(0) for i in range(len(q))]); way = nrm(np.array([N[w == i].sum(0) for i in range(len(q))])); T = np.array([t for t in I if len(set(w[t])) == 3])  # corners that lie on each other become one, so that no cracks open
        for want in ((14,) if k > 5 else (140, 46)):
            me = bpy.data.meshes.new('t'); me.from_pydata((at / 1000).tolist(), [], w[T].tolist()); lay = me.uv_layers.new(name='u'); lay.data.foreach_set('uv', (U[T].reshape(-1, 2) / 4096).ravel()); o = bpy.data.objects.new('t', me); sc.collection.objects.link(o)
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len(e.link_faces) > 2]); bm.to_mesh(me); bm.free()  # one of them is folded into itself, which the modifier would not touch
            bpy.context.view_layer.update(); active(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.seams_from_islands(); bpy.ops.object.mode_set(mode='OBJECT')
            r = want / len(T)
            for go in range(8):  # the modifier stops early where pictures meet, so ask for less until it is there
                t = o.copy(); t.data = o.data.copy(); sc.collection.objects.link(t); mod(t, 'DECIMATE', ratio=max(.004, r), use_collapse_triangulate=True); n = len(t.data.polygons)
                if n <= want * 1.12 or go == 7: break
                r *= .8 * want / n + .1; bpy.data.objects.remove(t)
            m = t.data; p = points(m) * 1000; vi = np.empty(len(m.loops), int); m.loops.foreach_get('vertex_index', vi); uv = np.empty(len(m.loops) * 2); m.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) * 4096
            big = np.abs(P).max(0); p *= np.minimum(1.06, big / np.maximum(1, np.abs(p).max(0)))  # what was cut off made it a little smaller
            near = ((p[:, None] - at[None]) ** 2).sum(2).argmin(1); nn = way[near]; key, first, inv = np.unique(np.round(np.c_[vi, uv]), axis=0, return_index=True, return_inverse=True); v = vi[first]
            made.append(dict(P=np.round(p[v]).astype(int).ravel().tolist(), N=np.round(nn[v] * 99).astype(int).ravel().tolist(), U=np.round(uv[first]).astype(int).ravel().tolist(), I=inv.ravel().tolist())); print('ROCK', k, want, '->', n, 'triangles,', len(v), 'corners', flush=True)
            for x in (t, o): bpy.data.objects.remove(x)
        G[k] = made
    json.dump(G, open(path, 'w'), separators=(',', ':')); print('KB', os.path.getsize(path) >> 10)
if out == 'thin': thin(); sys.exit()
skins = [surface(True), surface(False)]

for k in todo:
    block = k > 5; stone, look = skins[block]
    if block: bpy.ops.mesh.primitive_cube_add(size=2); o = bpy.context.object; mod(o, 'BEVEL', width=.35, segments=3); s = [(1., .92, 1.), (.95, 1., .92), (1.05, .88, .95)][k - 6]; move(o.data, points(o.data) * s)
    else:
        P = np.array(OLD[k]['P']).reshape(-1, 3)[:, [0, 2, 1]] * (1, -1, 1); me = bpy.data.meshes.new('old'); me.from_pydata(P.tolist(), [], np.array(OLD[k]['I']).reshape(-1, 3).tolist()); u = np.array(OLD[k]['U']).reshape(-1, 2); lay = me.uv_layers.new(name='scan'); [setattr(lay.data[l.index], 'uv', (u[l.vertex_index][0], 1 - u[l.vertex_index][1])) for l in me.loops]; o = bpy.data.objects.new('old', me); sc.collection.objects.link(o)
        N = normals(me); _, g = np.unique(np.round(P / .002), axis=0, return_inverse=True); g = g.ravel(); N = nrm(np.array([(N[g == a] * ((N[g == a] @ b) > .2)[:, None]).sum(0) for a, b in zip(g, N)]))  # the scans are cut open along the edges of their pictures: both sides of a cut get one direction, folds keep theirs
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); at = me.attributes.new('way', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', N.ravel()); me.normals_split_custom_set_from_vertices(N.tolist()); low = o; o = low.copy(); o.data = low.data.copy(); sc.collection.objects.link(o); mod(o, 'SUBSURF', levels=4, render_levels=4, subdivision_type='SIMPLE')
    if block: mod(o, 'REMESH', mode='VOXEL', voxel_size=.055); mod(o, 'SMOOTH', factor=.5, iterations=4); mod(o, 'SUBSURF', levels=2, render_levels=2)
    hi = o; sculpt(hi, k, block)
    hi.data.polygons.foreach_set('use_smooth', [True] * len(hi.data.polygons)); hi.data.materials.clear(); hi.data.materials.append(stone); n = len(hi.data.polygons) * 2
    if block:
        low = hi.copy(); low.data = hi.data.copy(); sc.collection.objects.link(low); mod(low, 'DECIMATE', ratio=130 / n); mod(low, 'TRIANGULATE'); low.data.materials.clear(); low.data.polygons.foreach_set('use_smooth', [True] * len(low.data.polygons))
        active(low); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.30, island_margin=.012, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
    else:  # its part of the picture of the scans, blown up to a whole picture
        lay = low.data.uv_layers['scan']; w = np.empty(len(low.data.loops) * 2); lay.data.foreach_get('uv', w); w = w.reshape(-1, 2); lay.data.foreach_set('uv', np.c_[w[:, 0] * 3 - k % 3, w[:, 1] * 2 - (1 - k // 3)].ravel())
    mt = bpy.data.materials.new('bake'); mt.use_nodes = True; low.data.materials.append(mt); im = mt.node_tree.nodes.new('ShaderNodeTexImage'); mt.node_tree.nodes.active = im; r = {}
    for name, kind, spp in (('c', 'EMIT', 6), ('n', 'NORMAL', 6), ('o', 'AO', 40)):
        look(kind == 'EMIT'); img = bpy.data.images.new(name, PX, PX, float_buffer=True); img.colorspace_settings.name = 'Non-Color'; im.image = img; sc.cycles.samples = spp; sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = .7
        bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); low.select_set(True); bpy.context.view_layer.objects.active = low; bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.05, max_ray_distance=.12, margin=24, margin_type='EXTEND')
        b = np.empty(PX * PX * 4, np.float32); img.pixels.foreach_get(b); r[name] = b.reshape(PX, PX, 4)[::-1, :, :3].astype(np.float16)
    np.savez(f'{out}/rock{k}.npz', **r)
    def dump(ob):
        m = ob.data; uv = np.empty(len(m.loops) * 2); m.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); cn = np.empty(len(m.loops) * 3); m.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3); vi = np.empty(len(m.loops), int); m.loops.foreach_get('vertex_index', vi); p = points(m)[vi]
        key, first, inv = np.unique(np.round(np.c_[vi, uv * 4096]), axis=0, return_index=True, return_inverse=True); T = lambda a: a[first][:, [0, 2, 1]] * (1, 1, -1); return dict(P=T(p).tolist(), N=T(cn).tolist(), U=np.c_[uv[first][:, 0], 1 - uv[first][:, 1]].tolist(), I=inv.ravel().tolist())
    full = dump(low)
    if block: mod(low, 'DECIMATE', ratio=.33, delimit={'UV'}); mod(low, 'TRIANGULATE')
    json.dump([full, dump(low)], open(f'{out}/rock{k}.json', 'w')); print('ROCK', k, n, 'triangles ->', len(full['I']) // 3, len(low.data.polygons), flush=True)
    for x in (hi, low): bpy.data.objects.remove(x)
