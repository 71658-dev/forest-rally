# Small solid shapes for the game: put together from boxes, turned parts and bent tubes, with the shade of their corners worked out in Blender. Used by gear.py and signs.py.
import bmesh, math
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
rng = np.random.default_rng(6)
RX = Matrix.Rotation(math.pi / 2, 4, 'X'); RY = Matrix.Rotation(math.pi / 2, 4, 'Y'); at = lambda x, y, z: Matrix.Translation((x, y, z)); lin = lambda h: [(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]
class Thing:
    def __init__(s): s.f = []  # faces: points, colour
    def mesh(s, b, m, col): b.normal_update(); flip = m.determinant() < 0; [s.f.append(([tuple(m @ v.co) for v in (reversed(f.verts) if flip else f.verts)], col)) for f in b.faces]; b.free()
    def box(s, w, h, d, m, col, bevel=0, seg=1):
        b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.transform(b, matrix=Matrix.Diagonal((w, h, d, 1)), verts=b.verts)
        if bevel: bmesh.ops.bevel(b, geom=b.edges[:], offset=bevel, segments=seg, affect='EDGES', profile=.5)
        s.mesh(b, m, col)
    def turn(s, prof, n, m, col, cap=(True, True)):  # prof: (radius, height) from the lower end up, turned about y; col: one colour or one for each step
        T = np.arange(n) / n * 2 * math.pi; ring = [[(m @ Vector((r * math.cos(t), y, -r * math.sin(t)))) for t in T] for r, y in prof]; c = lambda j: col[j] if isinstance(col[0], (list, tuple)) else col
        for j in range(len(prof) - 1): s.f += [([tuple(ring[j][i]), tuple(ring[j][(i + 1) % n]), tuple(ring[j + 1][(i + 1) % n]), tuple(ring[j + 1][i])], c(j)) for i in range(n)]
        if cap[0]: s.f.append(([tuple(p) for p in reversed(ring[0])], c(0)))
        if cap[1]: s.f.append(([tuple(p) for p in ring[-1]], c(len(prof) - 2)))
    def tube(s, path, r, n, col, caps=True):
        p = np.asarray(path, float); d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); side = np.array([0, 0, 1.]) if abs(d[0][2]) < .8 else np.array([1., 0, 0]); r = np.broadcast_to(r, len(p)); R = []; T = np.arange(n) / n * 2 * math.pi
        for q, e, w in zip(p, d, r): x = np.cross(side, e); x /= np.linalg.norm(x); z = np.cross(e, x); side = z; R.append(q + w * (np.cos(T)[:, None] * x - np.sin(T)[:, None] * z))
        c = lambda j: col[j] if isinstance(col[0], (list, tuple)) else col
        for j in range(len(p) - 1): s.f += [([tuple(R[j][i]), tuple(R[j][(i + 1) % n]), tuple(R[j + 1][(i + 1) % n]), tuple(R[j + 1][i])], c(j)) for i in range(n)]
        if caps: s.f += [([tuple(v) for v in R[0][::-1]], c(0)), ([tuple(v) for v in R[-1]], c(len(p) - 2))]
    def data(s, ground=0., mud=.35, sharp=40, reach=.35):  # a face may bring a third item: where its corners are in a picture (0 to 1). A colour that is a list of four stays as it is, without dirt and shade
        F = []; [F.extend([([(f[0][j], f[2][j] if len(f) > 2 else (0, 0)) for j in (0, i, i + 1)], f[1], k) for i in range(1, len(f[0]) - 1)]) for k, f in enumerate(s.f)]
        poly = [np.asarray(f[0]) for f in s.f]; fn = []
        for p in poly: n = sum(np.cross(p[i] - p[0], p[i + 1] - p[0]) for i in range(1, len(p) - 1)); fn.append(n)
        unit = lambda v: v / max(1e-12, np.linalg.norm(v)); by = {}; key = lambda v: tuple(np.round(v, 4)); lim = math.cos(math.radians(sharp))
        for k, p in enumerate(poly): [by.setdefault(key(v), []).append(k) for v in p]
        tree = BVHTree.FromPolygons([Vector(v) for p in poly for v in p], [list(range(o, o + len(p))) for o, p in zip(np.cumsum([0] + [len(p) for p in poly])[:-1], poly)]); ray = rng.normal(size=(48, 3)); ray /= np.linalg.norm(ray, axis=1, keepdims=True); P, N, C, T, I, seen = [], [], [], [], [], {}
        for tri, c, k in F:
            for v, uv in tri:
                v = np.asarray(v); n = unit(sum(fn[j] for j in by[key(v)] if unit(fn[j]) @ unit(fn[k]) > lim)); kk = (*key(v), *np.round(n, 2), *np.round(c, 3), *np.round(uv, 4))
                if kk not in seen:
                    seen[kk] = len(P); o = v + n * .003; hit = 0; w = 0
                    for r in ray:
                        r = r if r @ n > 0 else -r; e = r @ n; w += e; h = tree.ray_cast(Vector(o), Vector(r), reach); g = (o[1] - ground) / -r[1] if r[1] < 0 else 9
                        if h[0] is not None: hit += e * (1 - h[3] / reach)
                        elif g < reach: hit += e * (1 - max(0, g) / reach) * .7
                    o_ = 1 - hit / w; low = max(0, 1 - (v[1] - ground) / mud) if mud else 0; q = low ** 1.5 * .75; col = [(x * (1 - q) + y * q) * (.30 + .70 * o_) for x, y in zip(c, (.135, .088, .052))]; P.append(v); N.append(n); T += uv; C.append(list(c[:3]) if len(c) > 3 else col)
                I.append(seen[kk])
        P = np.array(P); return dict(P=[round(x * 1000) for x in P.ravel().tolist()], N=[round(x * 99) for x in np.array(N).ravel().tolist()], C=[round(min(1, max(0, x)) ** .5 * 255) for x in np.array(C).ravel().tolist()], I=I, **(dict(U=[round(x * 4096) for x in T]) if any(T) else {}))
