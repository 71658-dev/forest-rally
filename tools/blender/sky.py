# The four skies (src/sky_*.webp): air and clouds as real volumes, lit by the sun of the game's own weather, seen all around from the ground.
#   blender -b --factory-startup -P tools/blender/sky.py -- <folder> <dusk|night|fog|rain> [width] [samples] [strip/strips]
#   python tools/blender/pack.py <folder> sky
# The sun lies in the middle of the picture, as sky() in src/world.js wants it. The disc of the sun and the stars are drawn by the game.
# The top 52.9 % of a picture of the whole ball are kept, which is a little less than what lies below the horizon.
import bpy, math, os, sys, time
import numpy as np
from mathutils import Vector

A = sys.argv[sys.argv.index('--') + 1:]; DIR, KIND = A[0], A[1]; W = int(A[2]) if len(A) > 2 else 768; SPP = int(A[3]) if len(A) > 3 else 64; PART, PARTS = map(int, A[4].split('/')) if len(A) > 4 else (0, 1)
T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f} s]', *a, flush=True); H = round(W * .2645 / 4) * 4
# up: height of the sun in degrees (LOOK.*.dir); low: the same for the colours of the air; thick: how much light a kilometre of cloud takes; sun: its colour and strength. The shape of the clouds: clouds.py
K = dict(dusk=dict(up=19.8, low=4.5, thick=24, sun=(1, .60, .34, 5.5)), night=dict(up=39.7, low=40, thick=9, sun=(.78, .88, 1, 3.0)),
         fog=dict(up=17.4, low=10, thick=7, sun=(1, .80, .60, 4.0)), rain=dict(up=53.5, low=50, thick=30, sun=(1, .97, .92, 3.0)))[KIND]

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = SPP; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.use_denoising = PARTS == 1; cy.max_bounces = 16; cy.volume_bounces = 10; cy.diffuse_bounces = 1; cy.transparent_max_bounces = 8
r = sc.render; r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100; sc.view_settings.view_transform = 'Raw'
r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'
if PARTS > 1: r.use_border = True; r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = PART / PARTS, (PART + 1) / PARTS, 0, 1
c = bpy.data.cameras.new('eye'); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; c.latitude_max = math.pi / 2; c.latitude_min = math.pi * (.5 - .529); c.longitude_min, c.longitude_max = -math.pi, math.pi; c.clip_start, c.clip_end = 1e-4, 1000
eye = bpy.data.objects.new('eye', c); eye.location = (0, 0, .02); eye.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(eye); sc.camera = eye  # looks along +y, and there the sun is. One unit is one kilometre.

w = bpy.data.worlds.new('air'); sc.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes['Background']; s = t.nodes.new('ShaderNodeTexSky'); s.sky_type = 'MULTIPLE_SCATTERING'; s.sun_disc = False; s.sun_elevation = math.radians(K['low']); s.sun_rotation = 0; s.altitude = 300
s.aerosol_density = {'dusk': 1.6, 'fog': 3, 'rain': 1, 'night': .7}[KIND]; t.links.new(s.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .1
sun = bpy.data.lights.new('sun', 'SUN'); *col, sun.energy = K['sun']; sun.color = col; sun.angle = math.radians(1); so = bpy.data.objects.new('sun', sun); e = math.radians(K['up']); so.rotation_euler = Vector((0, math.cos(e), math.sin(e))).to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(so)
g = bpy.data.meshes.new('land'); g.from_pydata([(-400, -400, 0), (400, -400, 0), (400, 400, 0), (-400, 400, 0)], [], [(0, 1, 2, 3)]); m = bpy.data.materials.new('land'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.07, .075, .04, 1); g.materials.append(m); sc.collection.objects.link(bpy.data.objects.new('land', g))

# The clouds as two grids of small cubes, a fine one around the viewer and a coarse one as far as one can see: light finds its way through empty cubes at once.
import openvdb
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from clouds import cloud
def grid(R, d, hole):                  # some rows at a time: all at once would need many gigabytes
    n, g, full = len(np.arange(-R, R, d)), openvdb.FloatGrid(), 0
    with ThreadPoolExecutor(4) as pool:
        for i, (D, ax, az) in zip(range(0, n, 48), pool.map(lambda i: cloud(KIND, R, d, hole, slice(i, i + 48)), range(0, n, 48))): g.copyFromArray(D, ijk=(i, 0, 0)); full += (D > 0).sum()
    g.name = 'density'; g.transform = openvdb.createLinearTransform([[d, 0, 0, 0], [0, d, 0, 0], [0, 0, float(az[1] - az[0]), 0], [ax[0], ax[0], az[0], 1]]); f = f'{DIR}/{KIND}_{int(R)}.vdb'; openvdb.write(f, grids=[g]); say('grid', (n, n, len(az)), 'filled %.2f' % (full / n / n / len(az))); return f
m = bpy.data.materials.new('cloud'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); at, mul, v, out = (t.nodes.new('ShaderNode' + n) for n in ('Attribute', 'Math', 'VolumeScatter', 'OutputMaterial'))
at.attribute_name = 'density'; mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = K['thick']; v.inputs['Color'].default_value = (.997, .998, 1, 1) if KIND != 'rain' else (.985, .988, .992, 1); v.inputs['Anisotropy'].default_value = .62
for a, b in ((at.outputs['Fac'], mul.inputs[0]), (mul.outputs[0], v.inputs['Density']), (v.outputs[0], out.inputs['Volume'])): t.links.new(a, b)
FINE = max(.02, 25 / W)                # smaller than a point of the picture is no use
for f in (grid(9.6, FINE, 0), grid(38.4, max(.06, FINE * 2), 9.6)): d = bpy.data.volumes.new('cloud'); d.filepath = f; d.materials.append(m); sc.collection.objects.link(bpy.data.objects.new('cloud', d))
name = f'{DIR}/sky_{KIND}' + (f'_{PART}' if PARTS > 1 else ''); r.filepath = name + '.exr'; bpy.ops.render.render(write_still=True); say(KIND, W, H, SPP)
i = bpy.data.images.load(name + '.exr'); a = np.zeros(i.size[0] * i.size[1] * i.channels, np.float32); i.pixels.foreach_get(a); a = a.reshape(i.size[1], i.size[0], i.channels)[::-1, :, :3]; cover = {}
if KIND == 'night':                    # how much of the stars the clouds hide
    r.film_transparent = True; r.image_settings.color_mode = 'RGBA'; cy.samples = 32; cy.volume_bounces = 0; r.filepath = name + '_a.exr'; bpy.ops.render.render(write_still=True); i = bpy.data.images.load(r.filepath); b = np.zeros(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(b); cover['a'] = b.reshape(i.size[1], i.size[0], 4)[::-1, :, 3].astype(np.float16); say('cover', cover['a'].mean())
np.savez_compressed(name + '.npz', c=a.astype(np.float16), **cover); say('mean', a.mean((0, 1)))
