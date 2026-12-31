# The hills on the horizon (src/hills_*.webp): a whole round of wooded ridges for each stage, with the game's own trees on them, none twice.
#   blender -b --factory-startup -P tools/blender/hills.py -- <folder> <forest|mountain> [width] [samples]
#   python tools/blender/pack.py <folder> hills
# Three pictures with the same view: lit by an even white sky, by the evening sun, and by the moon; with them how far away everything is.
# The game (ridges() in src/scenery.js) adds them up for each weather and lays its haze over them.
import bpy, json, math, os, sys, time
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from clouds import noise, ss
from near import kinds                 # the near models of the trees

A = sys.argv[sys.argv.index('--') + 1:]; DIR, ID = A[0], A[1]; W = int(A[2]) if len(A) > 2 else 2048; SPP = int(A[3]) if len(A) > 3 else 32
LOW, HIGH = -7., 13.                   # what is seen, in degrees above the horizon; the same in src/scenery.js
SUN, MOON = (-.70, .30, -.45), (.45, .50, -.4) # LOOK.*.dir in src/world.js
K = dict(forest=dict(steep=.105, near=1100, seed=5), mountain=dict(steep=.185, near=950, seed=8))[ID]; EYE = 36 # height of the eye, 48 m above the floor of the valley
T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f} s]', *a, flush=True); rnd = np.random.default_rng(K['seed'])

# ---------- the land: ridges behind ridges, the farther the higher ----------
R, D = 9000, 15; ax = np.arange(-R, R + 1, D, dtype=np.float32); X, Y = np.meshgrid(ax, ax, indexing='ij'); r = np.hypot(X, Y); n = lambda k, c: noise(K['seed'] * 50 + k, c / 1000, (ax / 1000, ax / 1000, [0.]))[..., 0]
worn = lambda v, k: np.sqrt(v * v + k * k) - k; fold = 1 - worn(n(1, 2300), .10) * 1.5; side = 1 - worn(n(2, 1100), .12) * 1.4;   # ridges, worn round
big = .5 + .5 * n(3, 4200)
H = np.minimum(r, 6500) * K['steep'] * ss(r, K['near'] * .55, K['near'] * 2.6) * (.10 + .52 * np.clip(fold, 0, 1) + .22 * np.clip(side, 0, 1) + .34 * big) + (n(4, 420) * 26 + n(5, 190) * 9) * ss(r, 600, 2000); H -= 12
def height(x, y): u = np.clip((x + R) / D, 0, len(ax) - 1.001); v = np.clip((y + R) / D, 0, len(ax) - 1.001); i, j = u.astype(int), v.astype(int); f, g = u - i, v - j; return (H[i, j] * (1 - f) + H[i + 1, j] * f) * (1 - g) + (H[i, j + 1] * (1 - f) + H[i + 1, j + 1] * f) * g
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; N = len(ax); m = bpy.data.meshes.new('land'); I = np.arange(N * N).reshape(N, N); q = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4)
m.vertices.add(N * N); m.vertices.foreach_set('co', np.stack([X, Y, H], -1).ravel()); m.loops.add(q.size); m.loops.foreach_set('vertex_index', q.ravel().astype(np.int32)); m.polygons.add(len(q)); m.polygons.foreach_set('loop_start', np.arange(0, q.size, 4, dtype=np.int32)); m.update(calc_edges=True)
e = bpy.data.materials.new('floor'); e.use_nodes = True; e.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.055, .060, .028, 1); e.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; m.materials.append(e); sc.collection.objects.link(bpy.data.objects.new('land', m)); say('land', N, 'highest', round(float(H.max())), 'm')

# ---------- the wood: only where it can be seen from the middle ----------
P = []
for a, b, s, big_ in ((370, 2100, 7.5, 1.), (2100, 4600, 11., 1.15), (4600, 8900, 19., 1.7)):
    g = np.arange(-b, b, s); x, y = (v.ravel() + rnd.uniform(-.42, .42, len(g) ** 2) * s for v in np.meshgrid(g, g)); d = np.hypot(x, y); ok = (d > a) & (d < b); x, y, d = x[ok], y[ok], d[ok]; z = height(x, y); top = (z + 17 * big_ - EYE) / d; see = np.ones(len(x), bool)
    for f in np.linspace(.12, .985, 46): see[see] = height(x[see] * f, y[see] * f) + 7 - EYE < top[see] * d[see] * f
    x, y, z, d = x[see], y[see], z[see], d[see]; P.append(np.stack([x, y, z - .3, np.full(len(x), big_)], -1))
P = np.concatenate(P); u, v = ((P[:, i] + R) / D for i in (0, 1)); iu, iv = u.astype(int), v.astype(int); mixed = lambda: rnd.normal(0, .17, len(P)); kind1, kind2 = n(6, 620)[iu, iv] + n(8, 150)[iu, iv] * .35 + mixed(), n(7, 260)[iu, iv] + mixed();   # the woods run into each other
a = rnd.random(len(P)); b = rnd.random(len(P))
# 0-2 firs, 4-5 pines, 7 golden broadleaf; 8 spruce, 9 birch, 10 larch, 11 rowan
kind = np.where(kind1 > .28, np.where(a < .7, 10, 8), np.where(kind2 > .32, np.where(a < .55, 9, np.where(a < .7, 7, 0)), np.where(a < .55, 8, np.where(a < .93, (b * 3).astype(int), 5)))); size = P[:, 3] * (.72 + .45 * b)
wood = bpy.data.collections.new('kinds'); 
for i, k in enumerate(kinds()): wood.objects.link(bpy.data.objects.new(f't{i:02d}', k))
m = bpy.data.meshes.new('places'); m.vertices.add(len(P)); m.vertices.foreach_set('co', P[:, :3].ravel().astype(np.float32))
for name, typ, val in (('kind', 'INT', kind.astype(np.int32)), ('turn', 'FLOAT', (rnd.random(len(P)) * math.tau).astype(np.float32)), ('size', 'FLOAT', size.astype(np.float32))): m.attributes.new(name, typ, 'POINT').data.foreach_set('value', val)
o = bpy.data.objects.new('wood', m); sc.collection.objects.link(o); g = bpy.data.node_groups.new('plant', 'GeometryNodeTree'); g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry'); new = g.nodes.new; L = g.links.new
gi, go, put, ci, xyz = new('NodeGroupInput'), new('NodeGroupOutput'), new('GeometryNodeInstanceOnPoints'), new('GeometryNodeCollectionInfo'), new('ShaderNodeCombineXYZ'); ci.inputs['Collection'].default_value = wood; ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True; put.inputs['Pick Instance'].default_value = True
def attr(n, t): a = new('GeometryNodeInputNamedAttribute'); a.data_type = t; a.inputs['Name'].default_value = n; return a.outputs['Attribute']
L(gi.outputs[0], put.inputs['Points']); L(ci.outputs[0], put.inputs['Instance']); L(attr('kind', 'INT'), put.inputs['Instance Index']); L(attr('turn', 'FLOAT'), xyz.inputs[2]); L(xyz.outputs[0], put.inputs['Rotation']); L(attr('size', 'FLOAT'), put.inputs['Scale']); L(put.outputs[0], go.inputs[0]); o.modifiers.new('plant', 'NODES').node_group = g; say(len(P), 'trees')

# ---------- the view: all around, the middle of the picture is north (-z in the game) ----------
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = SPP; cy.use_denoising = False; cy.max_bounces = 3; cy.diffuse_bounces = 2; cy.transmission_bounces = 2; cy.transparent_max_bounces = 32; cy.use_adaptive_sampling = False
r_ = sc.render; r_.resolution_x, r_.resolution_y, r_.resolution_percentage = W, round(W * (HIGH - LOW) / 360 / 4) * 4, 100; r_.film_transparent = True; sc.view_settings.view_transform = 'Raw'; r_.image_settings.media_type = 'MULTI_LAYER_IMAGE' if hasattr(r_.image_settings, 'media_type') else 'IMAGE'; r_.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; r_.image_settings.color_depth = '32'
c = bpy.data.cameras.new('eye'); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; c.latitude_min, c.latitude_max = math.radians(LOW), math.radians(HIGH); c.longitude_min, c.longitude_max = -math.pi, math.pi; c.clip_start, c.clip_end = 1, 30000; eye = bpy.data.objects.new('eye', c); eye.location = (0, 0, EYE); eye.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(eye); sc.camera = eye
w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); sun = bpy.data.lights.new('sun', 'SUN'); sun.angle = math.radians(1); so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); vl = sc.view_layers[0]; vl.use_pass_mist = True; w.mist_settings.start, w.mist_settings.depth, w.mist_settings.falloff = 0, 10000, 'LINEAR'
def shoot(name, sky, light, d=(0, 1, 0)):
    bg.inputs[1].default_value = sky; sun.energy = light; so.rotation_euler = Vector((d[0], -d[2], d[1])).to_track_quat('Z', 'Y').to_euler(); r_.filepath = f'{DIR}/{ID}_{name}.exr'; bpy.ops.render.render(write_still=True); say(name)
    import OpenImageIO as oiio; out, ch = [], {}
    for i in range(oiio.ImageBuf(r_.filepath).nsubimages):   # each kind of data is a part of its own
        b = oiio.ImageBuf(r_.filepath, i, 0); a = b.get_pixels(oiio.FLOAT); names = list(b.spec().channelnames); ch.update({n_.split('.', 1)[-1]: len(ch) + j for j, n_ in enumerate(names)}); out.append(a.reshape(a.shape[0], a.shape[1], -1))
    return np.concatenate(out, -1), ch
a, ch = shoot('sky', 1, 0); out = dict(c=a[..., [ch['Combined.' + k] for k in 'RGBA']], far=a[..., [i for n_, i in ch.items() if 'Mist' in n_][0]])
cy.samples = max(16, SPP * 2 // 3)
for k, d in (('sun', SUN), ('moon', MOON)): a, ch = shoot(k, 0, math.pi, d); out[k] = a[..., [ch['Combined.' + q] for q in 'RGB']]
np.savez_compressed(f'{DIR}/hills_{ID}.npz', **{k: v.astype(np.float16) for k, v in out.items()}); say('done', out['c'].shape)
