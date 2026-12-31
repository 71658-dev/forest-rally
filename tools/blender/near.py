# The near models of the game's trees (src/near.json, near2.json) as meshes with their pictures, for light.py and hills.py: cards for the boughs, tubes for the stems.
import bpy, json, math, os
import numpy as np
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src')
V = lambda x, y, z: (x, -z, y)       # the game has y up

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

def kinds():                         # the eight of TREE and the four of GROWN in src/forest.js, as high as they are there
    out = []
    for f in ('near', 'near2'): J = json.load(open(os.path.join(SRC, f + '.json'))); mat = leaves(f + '.webp'); out += [tree(k, J['w'], J['h'], mat) for k in J['k']]
    return out
