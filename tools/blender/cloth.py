# The cloth beside the road, sewn, filled with air or hung up, and left to fold by itself in Blender:
#   blender -b --factory-startup -P tools/blender/cloth.py -- <folder> [arch flag banner]      then: python tools/blender/pack.py <folder> cloth
# (or with the bpy module: python tools/blender/cloth.py <folder> ...)
# Every piece is a grid of points: [along, across]. What comes out is where each point ended up. Lengths in metres, y is up as in the game.
import bpy, sys, os, math, time
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]; out = a[0]; todo = a[1:] or ['arch', 'flag', 'banner']; os.makedirs(out, exist_ok=True); FINE = float(os.environ.get('FINE', 1))
sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
up = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1); back = lambda p: np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)

def fold(name, P, ring=False, pin=None, shrink=None, frames=60, wind=None, start=None, move=None, **k):
    """P: the pattern the piece is cut to. pin: 0 to 1, how firmly a point is held. shrink: 0 to 1, gathered seams. start: where the points are at first. ring: the last column is sewn to the first."""
    n, m = P.shape[:2]; V = up(P if start is None else start).reshape(-1, 3); i = np.arange(n * m).reshape(n, m); j = np.concatenate([i, i[:, :1]], 1) if ring else i
    F = np.stack([j[:-1, :-1], j[1:, :-1], j[1:, 1:], j[:-1, 1:]], -1).reshape(-1, 4); me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], F.tolist()); me.update(); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob
    c = ob.modifiers.new('c', 'CLOTH'); s = c.settings; s.quality = k.get('quality', 6); s.mass = k.get('mass', .15); s.air_damping = k.get('air', 1); s.tension_stiffness = s.compression_stiffness = k.get('stiff', 20); s.shear_stiffness = k.get('shear', 8); s.bending_stiffness = k.get('bend', .1); s.tension_damping = s.compression_damping = s.shear_damping = 5; s.bending_damping = .5; c.collision_settings.use_collision = c.collision_settings.use_self_collision = False
    if start is not None: ob.shape_key_add(name='Basis'); q = ob.shape_key_add(name='cut'); q.value = 0; q.data.foreach_set('co', up(P).ravel()); s.rest_shape_key = q
    def group(w, n):
        g = ob.vertex_groups.new(name=n); w = np.broadcast_to(w, P.shape[:2]).ravel()
        for v in np.unique(np.round(w, 3)):
            if v > 0: g.add(np.flatnonzero(np.round(w, 3) == v).tolist(), float(v), 'REPLACE')
        return g.name
    if pin is not None: s.vertex_group_mass = group(pin, 'pin'); s.pin_stiffness = k.get('hold', 1)
    if shrink is not None: s.vertex_group_shrink = group(shrink, 'gather'); s.shrink_min = 0; s.shrink_max = k.get('gather', .07)
    if 'air_in' in k: s.use_pressure = True; s.uniform_pressure_force = k['air_in']; s.pressure_factor = 1; s.keyframe_insert('uniform_pressure_force', frame=12); s.uniform_pressure_force = 0; s.keyframe_insert('uniform_pressure_force', frame=1)
    s.effector_weights.gravity = k.get('gravity', 1); w = None
    if wind: (dx, dy, dz), force, noise = wind; bpy.ops.object.effector_add(type='WIND'); w = bpy.context.object; from mathutils import Vector; w.rotation_euler = Vector((dx, -dz, dy)).to_track_quat('Z', 'Y').to_euler(); w.field.strength = force; w.field.noise = noise; w.field.flow = .5
    c.point_cache.frame_end = frames; sc.frame_end = frames; t = time.time()
    for f in range(1, frames + 1): sc.frame_set(f)
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; r = np.empty(n * m * 3, np.float32); e.vertices.foreach_get('co', r); r = back(r.reshape(n, m, 3)); print(name, n, 'x', m, f'{time.time() - t:.0f} s', 'moved', np.linalg.norm(r - (P if start is None else start), axis=-1).max().round(3), flush=True)
    bpy.data.objects.remove(ob)
    if w: bpy.data.objects.remove(w)
    return r

R = .56; PANEL = .95; PANELS = 11
if 'arch' in todo:  # a straight tube, sewn from panels with gathered seams and filled with air. The bends are put in by pack.py
    step = .021 / FINE; n = round(PANEL / step); m = round(2 * math.pi * R / step); T = np.arange(m) / m * 2 * math.pi; y = np.arange(n * PANELS + 1) / n * PANEL; ring = np.stack([np.cos(T), 0 * T, np.sin(T)], -1) * R
    nc = round(R / step); q = np.arange(1, nc) / nc; lid = lambda y0, w: ring[None] * q[:, None, None] + np.array([0, 1., 0]) * (y0 + w * .12 * (1 - q * q))[:, None, None]  # closed at both ends
    P = np.concatenate([lid(0, -1), ring[None] + y[:, None, None] * np.array([0, 1., 0]), lid(y[-1], 1)[::-1]]); S = np.r_[np.full(nc - 1, -99.), y / PANEL, np.full(nc - 1, 99.)]; body = np.abs(S) < 50; f = (S + .5) % 1 - .5; seam = np.exp(-(f * PANEL / .016) ** 2) * body
    hand = lambda k: sum(np.sin(T * w + k * 1.7 * w) / w ** .5 for w in (2, 5, 9, 14)) / 2  # no thread is pulled evenly
    rng = np.random.default_rng(3); start = P * (1 + rng.uniform(-1, 1, (*P.shape[:2], 1)) * .002 * np.array([1, 0, 1.]))
    r = fold('arch', P, True, None, np.stack([np.clip(e * (.8 + .35 * hand(int(round(v)) if abs(v) < 50 else 0)), 0, 1) for e, v in zip(seam, S)]), 34, start=start, gravity=0, air_in=4, stiff=20, shear=6, bend=.01, gather=.18, quality=6, air=5)[body]
    np.savez(f'{out}/cloth_arch.npz', P=r)

rough = lambda P, h: sum(np.sin(P @ rng.normal(0, w, 3) + rng.uniform(0, 6))[..., None] * rng.normal(0, h * 4 / w, 3) for w in (9, 14, 20, 28, 40))  # it never starts out quite flat
if 'flag' in todo:  # a feather flag: one edge runs up the pole and over with it, the wind has the rest
    step = .0135 / FINE; n = round(3.1 / step); m = round(.8 / step); b = 2.15; arc = .74; w = .76  # the pole stands straight for b above the lower end of the cloth, then bends over in a quarter circle
    v = np.arange(n + 1) / n; u = np.arange(m + 1) / m; l = v * (b + arc * math.pi / 2); t = np.maximum(0, l - b) / arc; pole = np.stack([arc * (1 - np.cos(t)), np.minimum(l, b) + arc * np.sin(t)], -1); free = np.stack([np.full(n + 1, w), -.10 + v * (b + arc - .10)], -1)
    q = pole[:, None] * (1 - u[None, :, None]) + free[:, None] * u[None, :, None]; P = np.concatenate([q, 0 * q[..., :1]], -1); pin = np.zeros((n + 1, m + 1)); pin[:, 0] = 1; pin[0, -1] = 0; rng = np.random.default_rng(2); start = P + rough(P, .003) * (1 - pin[..., None]); start[..., 0] -= .05 * u * np.sin(v[:, None] * math.pi)
    r = fold('flag', P, False, pin, None, 70, start=start, wind=((.75, .02, .66), 120, 1.), stiff=12, shear=2, bend=.03, mass=.05, quality=6, gravity=1)
    np.savez(f'{out}/cloth_flag.npz', P=r, pattern=P)
if 'banner' in todo:  # 4 m of printed sheet between two poles: tied to a slack line by eyelets along its upper edge, held at a few places below
    step = .0125 / FINE; L = 3.86; H = .78; n = round(L / step); m = round(H / step); x = np.arange(n + 1) / n; y = np.arange(m + 1) / m; P = np.stack(np.broadcast_arrays(x[:, None] * L, y[None] * H, 0.), -1); K = 8; at = np.round((np.arange(K + 1) / K * (L - .10) + .05) / step).astype(int).clip(0, n); rng = np.random.default_rng(4); pin = np.zeros((n + 1, m + 1)); pin[at, -2] = 1; pin[at[[0, 3, 6, 8]], 1] = 1
    loose = 1 - rng.uniform(.4, 1.6, K) * .012; tied = np.r_[0, np.cumsum(np.diff(at) * loose)]; tied += (at[-1] - at[0] - tied[-1]) / 2 + at[0]; X = np.interp(np.arange(n + 1), at, tied) * step  # some lengths between the eyelets are tighter than others
    start = P.copy(); start[..., 0] = X[:, None]; start[..., 1] += (rng.uniform(-1, 1, K + 1)[None] * .02 * np.maximum(0, 1 - np.abs(np.arange(n + 1)[:, None] - at[None]) / (n / K))).sum(1)[:, None] * y[None] - .03 * np.sin(math.pi * x[:, None]) * y[None]; side = np.array([1, -.7, 1, 1, -1, .8, -.9, 1])[:K]; start[..., 2] += np.sin(np.pi * np.clip((np.arange(n + 1)[:, None] - at[None, :-1]) / np.diff(at)[None], 0, 1)) @ side[:, None] * .04 * (.3 + .7 * y[None]) + rough(P, .004)[..., 2] * (1 - pin)
    r = fold('banner', P, False, pin, None, 70, start=start, wind=None, stiff=25, shear=6, bend=.05, mass=.2, quality=6)
    np.savez(f'{out}/cloth_banner.npz', P=r, pattern=P, eyes=at / n)
