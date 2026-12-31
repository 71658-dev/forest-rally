# The dust behind the car (src/dust.webp): three clouds of dust, each photographed 32 times while it rolls up and tears apart.
#   blender -b --factory-startup -P tools/blender/dust.py -- <folder> <kind 0-2> [cells] [pixels] [samples]
#   python tools/blender/pack.py <folder> dust
# Every moment is lit from six sides at once, each side kept apart, so that the game can put them together for any sun.
import bpy, math, os, sys, time
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from puffs import puffs, FRAMES
A = sys.argv[sys.argv.index('--') + 1:]; DIR, KIND = A[0], int(A[1]); N = int(A[2]) if len(A) > 2 else 128; PX = int(A[3]) if len(A) > 3 else 160; SPP = int(A[4]) if len(A) > 4 else 128
T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f} s]', *a, flush=True)

# ---------- the dust as grids, and where it is and how wide: it fills the picture at every moment, the game itself lets it grow ----------
import openvdb; files, box = [], []; os.makedirs(f'{DIR}/air', exist_ok=True); it = puffs(KIND, N); ax = next(it); d = ax[1] - ax[0]
for i, D in enumerate(it):
    g = openvdb.FloatGrid(); g.copyFromArray(D); g.name = 'density'; g.transform = openvdb.createLinearTransform([[d, 0, 0, 0], [0, d, 0, 0], [0, 0, d, 0], [ax[0], ax[0], ax[0], 1]]); f = f'{DIR}/air/{KIND}_{i:02d}.vdb'; openvdb.write(f, grids=[g]); files.append(f)
    w = D.sum(); p = [D.sum(tuple(q for q in range(3) if q != k)) / w for k in range(3)]; c = [float((q * ax).sum()) for q in p]; box.append((*c, max(math.sqrt((p[k] * (ax - c[k]) ** 2).sum()) for k in (0, 2)), float(w) * d ** 3))
B = np.array(box); smooth = lambda v: np.convolve(np.pad(v, 3, 'edge'), np.ones(7) / 7, 'valid'); B = np.stack([smooth(B[:, k]) for k in range(5)], 1); NAME = 'density'; say('middle, width', B[0].round(2), B[-1].round(2))

# ---------- the pictures ----------
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene
r = sc.render; r.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = SPP; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.volume_bounces = 3; cy.max_bounces = 4; cy.use_adaptive_sampling = False; cy.volume_biased = True; r.use_persistent_data = True
r.resolution_x = r.resolution_y = PX; r.resolution_percentage = 100; r.film_transparent = True; sc.view_settings.view_transform = 'Raw'
if hasattr(r.image_settings, 'media_type'): r.image_settings.media_type = 'MULTI_LAYER_IMAGE'
r.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; r.image_settings.color_depth = '16'
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; cam = bpy.data.objects.new('c', c); cam.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(cam); sc.camera = cam; vl = sc.view_layers[0]
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0
SIDE = dict(right=(1, 0, 0), left=(-1, 0, 0), up=(0, 0, 1), down=(0, 0, -1), front=(0, -1, 0), back=(0, 1, 0))   # as the camera sees it
for n, v in SIDE.items(): l = bpy.data.lights.new(n, 'SUN'); l.energy = math.pi; l.angle = .5; o = bpy.data.objects.new(n, l); o.rotation_euler = Vector(v).to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(o); vl.lightgroups.add(name=n); o.lightgroup = n
m = bpy.data.materials.new('dust'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); at, mul, v, out = (t.nodes.new('ShaderNode' + n) for n in ('Attribute', 'Math', 'VolumeScatter', 'OutputMaterial')); at.attribute_name = NAME; mul.operation = 'MULTIPLY'; v.inputs['Color'].default_value = (.91, .91, .91, 1); v.inputs['Anisotropy'].default_value = .35
for a_, b_ in ((at.outputs['Fac'], mul.inputs[0]), (mul.outputs[0], v.inputs['Density']), (v.outputs[0], out.inputs['Volume'])): t.links.new(a_, b_)
import OpenImageIO as oiio; P = np.zeros((FRAMES, PX, PX, 7), np.float32); ob = None; vol = []
for f in files: d_ = bpy.data.volumes.new('v'); d_.filepath = f; d_.materials.append(m); vol.append(d_)
for i in range(FRAMES):
    if ob: bpy.data.objects.remove(ob)
    ob = bpy.data.objects.new('v', vol[i]); sc.collection.objects.link(ob); x, y, z, w, k = B[i]; c.ortho_scale = w * 4.7; cam.location = (x, y - 8, z); mul.inputs[1].default_value = (7 - 4 * i / FRAMES) * math.tau * w * w / k   # as thick to the eye in all three, and a little thinner at the end; the game fades it as well
    r.filepath = f'{DIR}/d{KIND}.exr'; bpy.ops.render.render(write_still=True); ch = {}
    for j in range(oiio.ImageBuf(r.filepath).nsubimages): b = oiio.ImageBuf(r.filepath, j, 0); a = b.get_pixels(oiio.FLOAT); a = a.reshape(a.shape[0], a.shape[1], -1); ch.update({n_.split('.', 1)[-1]: a[..., q] for q, n_ in enumerate(b.spec().channelnames)})
    if not i: say(list(ch))
    for q, n in enumerate(SIDE): P[i, ..., q] = ch[f'Combined_{n}.G']
    P[i, ..., 6] = ch['Combined.A']
np.savez_compressed(f'{DIR}/dust_{KIND}.npz', p=P.astype(np.float16), names=list(SIDE)); say('done', P[..., 6].mean((1, 2)).round(2)[::6], P[..., :6].max((0, 1, 2)).round(2))
