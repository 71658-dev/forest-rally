# The clear air behind the clouds of the four skies (src/sky_*.webp), with the sun of the game's own weather, seen all around from the ground. It is so smooth that a small picture is enough. Then:
#   blender -b --factory-startup -P tools/blender/sky.py -- <folder> <dusk|night|fog|rain> [width] [samples]
#   python tools/blender/clouds.py <folder> <dusk|night|fog|rain> 6144 3
#   python tools/blender/pack.py <folder> sky
# The sun lies in the middle of the picture, as sky() in src/world.js wants it. The disc of the sun and the stars are drawn by the game.
# The top 52.9 % of a picture of the whole ball are kept, which is a little less than what lies below the horizon.
import bpy, math, os, sys, time
import numpy as np
from mathutils import Vector

A = sys.argv[sys.argv.index('--') + 1:]; DIR, KIND = A[0], A[1]; W = int(A[2]) if len(A) > 2 else 1024; SPP = int(A[3]) if len(A) > 3 else 16
T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f} s]', *a, flush=True); H = round(W * .2645 / 4) * 4
# up: height of the sun in degrees (LOOK.*.dir); low: the same for the colours of the air; sun: its colour and strength
K = dict(dusk=dict(up=19.8, low=4.5, sun=(1, .60, .34, 5.5)), night=dict(up=39.7, low=40, sun=(.78, .88, 1, 3.0)),
         fog=dict(up=17.4, low=10, sun=(1, .80, .60, 4.0)), rain=dict(up=53.5, low=50, sun=(1, .97, .92, 3.0)))[KIND]

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = SPP; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.use_denoising = True; cy.diffuse_bounces = 1
r = sc.render; r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100; sc.view_settings.view_transform = 'Raw'
r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'
c = bpy.data.cameras.new('eye'); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; c.latitude_max = math.pi / 2; c.latitude_min = math.pi * (.5 - .529); c.longitude_min, c.longitude_max = -math.pi, math.pi; c.clip_start, c.clip_end = 1e-4, 1000
eye = bpy.data.objects.new('eye', c); eye.location = (0, 0, .02); eye.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(eye); sc.camera = eye  # looks along +y, and there the sun is. One unit is one kilometre.

w = bpy.data.worlds.new('air'); sc.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes['Background']; s = t.nodes.new('ShaderNodeTexSky'); s.sky_type = 'MULTIPLE_SCATTERING'; s.sun_disc = False; s.sun_elevation = math.radians(K['low']); s.sun_rotation = 0; s.altitude = 300
s.aerosol_density = {'dusk': 1.6, 'fog': 3, 'rain': 1, 'night': .7}[KIND]; t.links.new(s.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .1
sun = bpy.data.lights.new('sun', 'SUN'); *col, sun.energy = K['sun']; sun.color = col; sun.angle = math.radians(1); so = bpy.data.objects.new('sun', sun); e = math.radians(K['up']); so.rotation_euler = Vector((0, math.cos(e), math.sin(e))).to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(so)
g = bpy.data.meshes.new('land'); g.from_pydata([(-400, -400, 0), (400, -400, 0), (400, 400, 0), (-400, 400, 0)], [], [(0, 1, 2, 3)]); m = bpy.data.materials.new('land'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.07, .075, .04, 1); g.materials.append(m); sc.collection.objects.link(bpy.data.objects.new('land', g))

name = f'{DIR}/air_{KIND}'; r.filepath = name + '.exr'; bpy.ops.render.render(write_still=True); say(KIND, W, H, SPP)
i = bpy.data.images.load(name + '.exr'); a = np.zeros(i.size[0] * i.size[1] * i.channels, np.float32); i.pixels.foreach_get(a); a = a.reshape(i.size[1], i.size[0], i.channels)[::-1, :, :3]
np.savez_compressed(name + '.npz', c=a.astype(np.float16)); say('mean', a.mean((0, 1)))
