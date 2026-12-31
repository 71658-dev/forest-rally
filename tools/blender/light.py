# How the light falls through the wood (src/shade_*.webp): for every square metre of a stage, how much of the light of the sky gets
# down to the ground between the trees, and how much of it the low evening sun reaches. From the root of the repository:
#   node tools/stage-export.mjs <folder>
#   blender -b --factory-startup -P tools/blender/light.py -- <folder> <forest|forest_s|mountain|mountain_s> [samples] [metres a point]
#   python tools/blender/pack.py <folder> light
# Writes <folder>/<name>.npz. The trees are the near models of the game, cards with pictures, thousands of them from twelve.
import bpy, json, math, os, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from near import V, stuff, kinds as models  # the near models of the trees

A = sys.argv[sys.argv.index('--') + 1:]; DIR, NAME = A[0], A[1]; SPP = int(A[2]) if len(A) > 2 else 96; M = int(A[3]) if len(A) > 3 else 1
ID = NAME.replace('_s', '')
SUN = (-.70, .30, -.45)              # LOOK.dusk.dir in src/world.js; that of the fog is nearly the same
T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f} s]', *a, flush=True)
S = json.load(open(f'{DIR}/stages.json'))[ID]; w, h, x0, z0 = S['w'], S['h'], S['x0'], S['z0']

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = SPP; cy.use_denoising = False; cy.max_bounces = 3; cy.diffuse_bounces = 3; cy.transmission_bounces = 2; cy.transparent_max_bounces = 24; cy.caustics_reflective = cy.caustics_refractive = False; cy.sample_clamp_indirect = 0
sc.render.use_persistent_data = True; sc.view_settings.view_transform = 'Raw'

kinds = models(); wood = bpy.data.collections.new('wood'); sc.collection.children.link(wood); T = np.fromfile(f'{DIR}/{NAME}.trees.bin', np.float32).reshape(-1, 9)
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
