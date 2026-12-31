# The right sleeve of the driver's suit (part of src/hands.json): cloth over an arm that follows the wheel from one lock to the other.
#   blender -b --factory-startup -P tools/blender/sleeve.py -- <folder> [around] [along] [look]
#   python tools/blender/pack.py <folder> hands
# One long simulation: the wheel is turned slowly, and the cloth is kept at nine places. The game blends between these, so the folds move
# with the arm. The left sleeve is the mirror image with the wheel turned the other way. Places are those of glove.py.
import bpy, math, os, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import glove as G
A = sys.argv[sys.argv.index('--') + 1:]; DIR = A[0]; NA = int(A[1]) if len(A) > 1 else 64; NL = int(A[2]) if len(A) > 2 else 120; T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f} s]', *a, flush=True); os.makedirs(DIR, exist_ok=True)
LOCK = math.radians(150); POSES = 9; SETTLE, MOVE = 40, 22        # pictures of the simulation at the start, and from one place to the next
from glove import joints, turn, unit, UPPER, FORE
def middle(a, n):                       # n places along the middle of the arm, with a round elbow, and a frame at each that does not twist more than it must
    h, e, s, out = joints(a); t = np.linspace(0, 1, n); total = UPPER + FORE; m = FORE / total; bend = .10; f = unit(e - h)
    def curve(p0, p1, p2, w): w = np.clip(w, 0, 1)[:, None]; return (1 - w) ** 2 * p0 + 2 * w * (1 - w) * p1 + w * w * p2
    p = np.where((t < m)[:, None], h + (e - h) * (t / m)[:, None], e + (s - e) * ((t - m) / (1 - m))[:, None]); on = np.abs(t - m) < bend; p[on] = curve(h + (e - h) * (1 - bend / m), e, e + (s - e) * (bend / (1 - m)), (t - m + bend) / (2 * bend))[on]
    on = t < .18; p[on] = curve(h + out * .022, h + out * .060, h + f * .18 * total, t / .18)[on]                              # it leaves the glove in the direction of its end
    d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); x = np.zeros_like(p); v = turn(G._s, unit(G.AX), a * .35)
    for i in range(n): v = unit(v - d[i] * (v @ d[i])); x[i] = v
    flat = turn(G._u, unit(G.AX), a); flat = flat - d * (d @ flat)[:, None]; return p, x, np.cross(d, x), flat / np.linalg.norm(flat, axis=1, keepdims=True)
def tube(a, radius, n=None, m=None):    # round, but flat like the wrist where it comes out of the glove
    n = n or NL; m = m or NA; p, x, y, flat = middle(a, n); t = np.linspace(0, 1, n); f = np.arange(m) / m * 2 * np.pi; o = radius(t)[:, None, None] * (np.cos(f)[None, :, None] * x[:, None] + np.sin(f)[None, :, None] * y[:, None])
    o = o - (1 - np.interp(t, (0, .08, .22), (.76, .84, 1)))[:, None, None] * (o * flat[:, None]).sum(-1, keepdims=True) * flat[:, None]; return (p[:, None] + o).reshape(-1, 3)
ARM = lambda t: np.interp(t, (0, .10, .28, .46, .54, .75, 1), (.0270, .0300, .0400, .0410, .0430, .0500, .0560))
SUIT = lambda t: np.interp(t, (0, .08, .16, .30, .50, .75, 1), (.0295, .0335, .0440, .0510, .0570, .0640, .0690))
B = lambda v: np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)     # to Blender, where z is up
faces = lambda n, m: [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n - 1) for j in range(m)]

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; END = SETTLE + MOVE * (POSES - 1) + 1; sc.frame_start = 1; sc.frame_end = END; sc.render.fps = 24
def thing(name, p, f): m = bpy.data.meshes.new(name); m.from_pydata(B(p).tolist(), [], f); m.update(); o = bpy.data.objects.new(name, m); sc.collection.objects.link(o); return o
angle = lambda k: -LOCK + 2 * LOCK * k / (POSES - 1)
# the arm: a tube with a shape for every step of 7.5 degrees; the cloth starts wide around the arm of the first place
FINE = 5; steps = (POSES - 1) * FINE + 1; arm = thing('arm', tube(-LOCK, ARM, n=60, m=32), faces(60, 32)); arm.shape_key_add(name='0')
for i in range(1, steps): k = arm.shape_key_add(name=str(i)); k.data.foreach_set('co', B(tube(angle(i / FINE), ARM, n=60, m=32)).astype(np.float32).ravel());
suit = thing('suit', tube(-LOCK, SUIT), faces(NL, NA)); suit.shape_key_add(name='rest'); PIN = max(2, round(NL * .06)); TOP = 2
for i in range(1, steps): k = suit.shape_key_add(name=str(i)); k.data.foreach_set('co', B(tube(angle(i / FINE), SUIT)).astype(np.float32).ravel())
for o in (arm, suit):
    for i in range(1, steps):
        kb = o.data.shape_keys.key_blocks[i]; at = SETTLE + i * MOVE / FINE
        for f, v in ((at - MOVE / FINE, 0.), (at, 1.), (at + MOVE / FINE, 0.)): kb.value = v; kb.keyframe_insert('value', frame=f)
    act = o.data.shape_keys.animation_data.action; curves = act.fcurves if hasattr(act, 'fcurves') else [c for l in act.layers for s in l.strips for b in s.channelbags for c in b.fcurves]
    for c in curves:
        for p in c.keyframe_points: p.interpolation = 'LINEAR'
g = suit.vertex_groups.new(name='pin'); g.add([i * NA + j for i in list(range(PIN)) + list(range(NL - TOP, NL)) for j in range(NA)], 1, 'REPLACE'); g.add([i * NA + j for i in range(PIN, PIN + 3) for j in range(NA)], .4, 'REPLACE')
co = arm.modifiers.new('c', 'COLLISION'); arm.collision.thickness_outer = .002; arm.collision.cloth_friction = 12; arm.collision.damping = .6
cl = suit.modifiers.new('cloth', 'CLOTH'); s = cl.settings; s.quality = 8; s.mass = .5; s.tension_stiffness = 40; s.compression_stiffness = 14; s.shear_stiffness = 6; s.bending_stiffness = 16; s.use_pressure = True; s.uniform_pressure_force = .35; s.tension_damping = s.compression_damping = 12; s.shear_damping = 8; s.bending_damping = 4; s.air_damping = 3; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.use_dynamic_mesh = False
# more cloth along the arm than the arm is long: it bunches up into folds
rest = tube(0, SUIT); rest = rest.reshape(NL, NA, 3); r0 = SUIT(np.linspace(0, 1, NL)); f = np.arange(NA) / NA * 2 * np.pi; z = np.linspace(0, (UPPER + FORE) * 1.10, NL); flat = np.stack([np.cos(f)[None] * r0[:, None], np.sin(f)[None] * r0[:, None], np.repeat(z[:, None], NA, 1)], -1).reshape(-1, 3)
k = suit.shape_key_add(name='cut'); k.data.foreach_set('co', flat.astype(np.float32).ravel()); k.value = 0; s.rest_shape_key = k
c = cl.collision_settings; c.use_collision = True; c.collision_quality = 4; c.distance_min = .002; c.use_self_collision = True; c.self_distance_min = .004; c.self_friction = 6; cl.point_cache.frame_start = 1; cl.point_cache.frame_end = END

out = []; keep = {SETTLE + i * MOVE for i in range(POSES)}; dg = bpy.context.evaluated_depsgraph_get()
for f in range(1, END + 1):
    sc.frame_set(f)
    if f in keep: q = suit.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = q.to_mesh(); p = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', p); q.to_mesh_clear(); p = p.reshape(-1, 3); out.append(np.stack([p[:, 2] * 0 + p[:, 0], p[:, 2], -p[:, 1]], -1)); say('place', len(out), 'widest', np.abs(p).max().round(3))
out = np.stack(out).reshape(POSES, NL, NA, 3); np.savez_compressed(f'{DIR}/sleeve.npz', p=out, lock=LOCK, arm=np.stack([tube(angle(i), ARM, n=60, m=32) for i in range(POSES)]))
say('done', out.shape)
