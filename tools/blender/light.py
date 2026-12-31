# How the light falls through the wood (src/shade_*.webp): for every square metre of a stage, how much of the light of the sky gets
# down to the ground between the trees, and how much of it the low evening sun reaches. From the root of the repository:
#   node tools/stage-export.mjs <folder>
#   blender -b --factory-startup -P tools/blender/light.py -- <folder> <forest|forest_s|mountain|mountain_s> [samples] [metres a point]
#   python tools/blender/pack.py <folder> light
# Writes <folder>/<name>.npz. The trees are the near models of the game, cards with pictures, thousands of them from twelve.
import bpy, json, math, os, sys, time
import numpy as np

A = sys.argv[sys.argv.index('--') + 1:]; DIR, NAME = A[0], A[1]; SPP = int(A[2]) if len(A) > 2 else 96; M = int(A[3]) if len(A) > 3 else 1
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src'); ID = NAME.replace('_s', '')
SUN = (-.70, .30, -.45)              # LOOK.dusk.dir in src/world.js; that of the fog is nearly the same
T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f} s]', *a, flush=True)
S = json.load(open(f'{DIR}/stages.json'))[ID]; w, h, x0, z0 = S['w'], S['h'], S['x0'], S['z0']
V = lambda x, y, z: (x, -z, y)       # the game has y up

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = SPP; cy.use_denoising = False; cy.max_bounces = 3; cy.diffuse_bounces = 3; cy.transmission_bounces = 2; cy.transparent_max_bounces = 24; cy.caustics_reflective = cy.caustics_refractive = False; cy.sample_clamp_indirect = 0
sc.render.use_persistent_data = True; sc.view_settings.view_transform = 'Raw'

def stuff(name, make):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial'); make(t, out); return m
def leaves(file):                    # light goes through leaves and needles, too
    def make(t, out):
        i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(SRC, file)); i.interpolation = 'Linear'; i.extension = 'CLIP'
        d, r, mix, clear, cut, ge = (t.nodes.new('ShaderNode' + n) for n in ('BsdfDiffuse', 'BsdfTranslucent', 'MixShader', 'BsdfTransparent', 'MixShader', 'Math')); mix.inputs[0].default_value = .3; ge.operation = 'GREATER_THAN'; ge.inputs[1].default_value = .4
        L = t.links.new; L(i.outputs[0], d.inputs[0]); L(i.outputs[0], r.inputs[0]); L(d.outputs[0], mix.inputs[1]); L(r.outputs[0], mix.inputs[2]); L(i.outputs[1], ge.inputs[0]); L(ge.outputs[0], cut.inputs[0]); L(clear.outputs[0], cut.inputs[1]); L(mix.outputs[0], cut.inputs[2]); L(cut.outputs[0], out.inputs[0])
    return stuff(file, make)

def tree(k, W, H, mat):              # as nearGeometry() in src/plants.js builds it
    P, U, F = [], [], []
    for c in k['c']:
        o, r, u, (x, y, bw, bh) = np.array(c[:3]), np.array(c[3:6]), np.array(c[6:9]), c[9:]; n = len(P)
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)): P.append(V(*(o + r * a + u * b))); U.append(((x + bw * (a + 1) / 2) / W, 1 - (y + bh * (1 - b) / 2) / H))
        F.append((n, n + 1, n + 2, n + 3))
    if k.get('s'):
        x, y, bw, bh = k['b']
        for st in k['s']:
            st = np.array(st); q = 6 if st[0][3] > .04 else 3; n0 = len(P)
            for j, p in enumerate(st):
                d = st[min(len(st) - 1, j + 1)][:3] - st[max(0, j - 1)][:3]; d /= np.linalg.norm(d) + 1e-9; s = np.cross((0, 0, 1), d); s /= np.linalg.norm(s) + 1e-9; t = np.cross(d, s)
                for i in range(q + 1): e = i / q * math.tau; P.append(V(*(p[:3] + (s * math.cos(e) + t * math.sin(e)) * p[3]))); U.append(((x + 1 + (bw - 2) * i / q) / W, 1 - (y + bh * (.1 + .8 * (j % 2))) / H))
                if j: F += [(n0 + j * (q + 1) + i, n0 + j * (q + 1) + i + 1, n0 + (j - 1) * (q + 1) + i + 1, n0 + (j - 1) * (q + 1) + i) for i in range(q)]
    m = bpy.data.meshes.new('tree'); m.from_pydata(P, [], F); uv = m.uv_layers.new(); li = np.zeros(len(m.loops), np.int32); m.loops.foreach_get('vertex_index', li); uv.data.foreach_set('uv', np.array(U, np.float32)[li].ravel()); m.materials.append(mat); return m

kinds = []
for f in ('near', 'near2'):
    J = json.load(open(os.path.join(SRC, f + '.json'))); mat = leaves(f + '.webp'); kinds += [tree(k, J['w'], J['h'], mat) for k in J['k']]
wood = bpy.data.collections.new('wood'); sc.collection.children.link(wood); T = np.fromfile(f'{DIR}/{NAME}.trees.bin', np.float32).reshape(-1, 9)
for x, y, z, yaw, sy, sx, k, so, _ in T.tolist():
    o = bpy.data.objects.new('t', kinds[int(k)]); o.location = V(x, y, z); o.rotation_euler = (0, 0, yaw); o.scale = (sx, sx, sy); wood.objects.link(o)
say(len(T), 'trees')

# The ground, a point in the middle of every square metre. Its picture has one place for each of these squares.
H = np.fromfile(f'{DIR}/{ID}.bin', np.float32).reshape(h, w)[M // 2::M, M // 2::M]; gh, gw = H.shape; gx, gz = np.meshgrid(x0 + (np.arange(gw) + .5) * M, z0 + (np.arange(gh) + .5) * M)
P = np.stack([gx, -gz, H], -1).reshape(-1, 3); I = np.arange(gw * gh).reshape(gh, gw); Q = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4)
m = bpy.data.meshes.new('ground'); m.vertices.add(len(P)); m.vertices.foreach_set('co', P.ravel().astype(np.float32)); m.loops.add(Q.size); m.loops.foreach_set('vertex_index', Q.ravel().astype(np.int32)); m.polygons.add(len(Q)); m.polygons.foreach_set('loop_start', np.arange(0, Q.size, 4, dtype=np.int32)); m.update(calc_edges=True); m.validate()
uv = m.uv_layers.new(); iu = (Q % gw + .5) / gw; iv = (Q // gw + .5) / gh; uv.data.foreach_set('uv', np.stack([iu, iv], -1).ravel().astype(np.float32)); m.polygons.foreach_set('use_smooth', np.ones(len(Q), bool))
img = bpy.data.images.new('to', gw, gh, float_buffer=True, alpha=False); img.colorspace_settings.name = 'Non-Color'
def earth(t, out): d = t.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (.16, .13, .085, 1); t.links.new(d.outputs[0], out.inputs[0]); i = t.nodes.new('ShaderNodeTexImage'); i.image = img; t.nodes.active = i
m.materials.append(stuff('earth', earth)); g = bpy.data.objects.new('ground', m); sc.collection.objects.link(g); g.select_set(True); bpy.context.view_layer.objects.active = g
world = bpy.data.worlds.new('sky'); sc.world = world; world.use_nodes = True; bg = world.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1)
sun = bpy.data.lights.new('sun', 'SUN'); sun.angle = math.radians(1.2); so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
from mathutils import Vector
so.rotation_euler = Vector(V(*SUN)).to_track_quat('Z', 'Y').to_euler()
rb = sc.render.bake; rb.use_pass_color = False; rb.margin = 0; rb.use_clear = True

def bake(sky, light, passes):
    bg.inputs[1].default_value = sky; sun.energy = light; rb.use_pass_direct = 'DIRECT' in passes; rb.use_pass_indirect = 'INDIRECT' in passes
    bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes); a = np.zeros(gw * gh * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(gh, gw, 4)[..., :3].mean(-1)
say('ground', gw, 'x', gh)
sky = bake(1, 0, {'DIRECT', 'INDIRECT'}); say('sky', sky.mean(), np.percentile(sky, (1, 50, 99)))
cy.samples = max(16, SPP // 2); lit = bake(0, math.pi, {'DIRECT'}); say('sun', lit.mean(), np.percentile(lit, (1, 50, 99)))
np.savez_compressed(f'{DIR}/{NAME}.npz', sky=sky.astype(np.float16), sun=lit.astype(np.float16), m=M, w=w, h=h); say('done')
