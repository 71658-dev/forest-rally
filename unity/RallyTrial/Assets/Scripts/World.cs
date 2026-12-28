// Reads world.bytes (tools/unity/export.mjs) and puts the stage up. Things are drawn as far as in the browser game.
using System; using System.Collections.Generic; using System.IO; using UnityEngine; using UnityEngine.Rendering;

namespace Rally
{
    public sealed class World
    {
        public sealed class Thing { public Renderer r; public Vector3 c; public float radius, far; public bool shadow; }
        public readonly List<Thing> things = new List<Thing>(); public readonly Dictionary<string, Mesh> car = new Dictionary<string, Mesh>(); public Hits hits; public float[] grass; public Texture2DArray ground, shapes;
        readonly List<Forest> forests = new List<Forest>(); readonly Transform root = new GameObject("World").transform; Vector3 last = new Vector3(1e9f, 0, 0);

        public static Texture2D Picture(string n) { var t = Resources.Load<Texture2D>("Pictures/" + n); if (!t) throw new Exception("picture missing: " + n); return t; }
        public static Material Make(string shader) { var s = Resources.Load<Shader>("Shaders/" + shader); if (!s) throw new Exception("shader missing: " + shader); return new Material(s); }
        static readonly string[] LAYERS = { "road", "stones", "moss", "leaves", "ruts", "floor" };
        static Texture2DArray Layers(string suffix, bool linear)
        {
            var first = Picture(LAYERS[0] + suffix); var a = new Texture2DArray(first.width, first.height, LAYERS.Length, first.format, first.mipmapCount, linear) { wrapMode = TextureWrapMode.Repeat, filterMode = FilterMode.Trilinear, anisoLevel = linear ? 1 : 2 };
            for (int i = 0; i < LAYERS.Length; i++) { var t = Picture(LAYERS[i] + suffix); for (int m = 0; m < t.mipmapCount; m++) Graphics.CopyTexture(t, 0, m, a, i, m); } return a;
        }

        public World(byte[] data)
        {
            hits = Hits.Read(data); var r = new BinaryReader(new MemoryStream(data)); if (r.ReadInt32() != 0x52414C32) throw new Exception("world.bytes: wrong file"); int n = r.ReadInt32(); r.BaseStream.Seek(n * 12, SeekOrigin.Current);
            ground = Layers("", false); shapes = Layers("_n", true); Shader.SetGlobalTexture("_A", ground); Shader.SetGlobalTexture("_N", shapes);
            // plants
            string[] pics = { "trees", "trees2", "cards", "shrubs" }, kinds = { "SCANNED", "GROWN", "CLUMP", "SHRUB" }; Vector4[] atlas = { new Vector4(16, 4, 8, 2), new Vector4(16, 2, 8, 2), new Vector4(8, 5, 4, 2), new Vector4(8, 2, 4, 2) };
            int sets = r.ReadInt32(); for (int k = 0; k < sets; k++)
            {
                var m = Make("Plant"); m.mainTexture = Picture(pics[k] + "_s"); m.SetTexture("_Bump", Picture(pics[k] + "_n_s")); m.SetVector("_Atlas", atlas[k]); m.SetFloat("_Sway", k > 1 ? 1 : 0); m.EnableKeyword(kinds[k]);
                int groups = r.ReadInt32(); for (int g = 0; g < groups; g++) { float far = r.ReadSingle(); int count = r.ReadInt32(); var f = new Forest(Floats(r, count * 8), count); var t = Add(pics[k], f.mesh, m, far, k < 2); if (k < 2) { f.thing = t; forests.Add(f); } }
            }
            // ground
            var gm = Make("Ground"); var gl = new[] { new VertexAttributeDescriptor(VertexAttribute.Position, VertexAttributeFormat.Float32, 3), new VertexAttributeDescriptor(VertexAttribute.Normal, VertexAttributeFormat.SNorm8, 4), new VertexAttributeDescriptor(VertexAttribute.TexCoord0, VertexAttributeFormat.Float16, 2), new VertexAttributeDescriptor(VertexAttribute.TexCoord1, VertexAttributeFormat.Float32, 3) };
            n = r.ReadInt32(); for (int i = 0; i < n; i++) Add("ground", Shape(r, gl, 32), gm, 1e4f, false);
            // solid things
            var sl = new[] { new VertexAttributeDescriptor(VertexAttribute.Position, VertexAttributeFormat.Float32, 3), new VertexAttributeDescriptor(VertexAttribute.Normal, VertexAttributeFormat.SNorm8, 4), new VertexAttributeDescriptor(VertexAttribute.Color, VertexAttributeFormat.UNorm8, 4), new VertexAttributeDescriptor(VertexAttribute.TexCoord0, VertexAttributeFormat.Float16, 2) }; var mats = new Dictionary<string, Material>();
            n = r.ReadInt32(); for (int i = 0; i < n; i++)
            {
                string pic = Text(r); int flags = r.ReadInt32(); float far = r.ReadSingle(); string key = pic + (flags & 11);
                if (!mats.TryGetValue(key, out var m)) { mats[key] = m = Make("Solid"); if (pic != "") m.mainTexture = Picture(Path.GetFileNameWithoutExtension(pic)); m.SetFloat("_Cull", (float)((flags & 1) != 0 ? CullMode.Off : CullMode.Back)); m.SetFloat("_Env", (flags & 8) != 0 ? 0 : .95f); m.EnableKeyword((flags & 2) != 0 ? "CUTOUT" : pic == "rock.webp" ? "ROCK" : "PLAIN"); }
                Add(pic, Shape(r, sl, 24), m, far, (flags & 4) != 0);
            }
            grass = Floats(r, r.ReadInt32() * 10);
            var cl = new[] { sl[0], sl[1], sl[2], sl[3], new VertexAttributeDescriptor(VertexAttribute.TexCoord1, VertexAttributeFormat.UNorm8, 4) }; n = r.ReadInt32(); for (int i = 0; i < n; i++) { string name = Text(r); car[name] = Shape(r, cl, 28); }
        }

        static float[] Floats(BinaryReader r, int n) { var f = new float[n]; Buffer.BlockCopy(r.ReadBytes(n * 4), 0, f, 0, n * 4); return f; }
        static string Text(BinaryReader r) { int n = r.ReadInt32(); var b = r.ReadBytes((n + 3) / 4 * 4); return System.Text.Encoding.UTF8.GetString(b, 0, n); }
        static Mesh Shape(BinaryReader r, VertexAttributeDescriptor[] layout, int size)
        {
            const MeshUpdateFlags quiet = MeshUpdateFlags.DontRecalculateBounds | MeshUpdateFlags.DontValidateIndices; int n = r.ReadInt32(); var v = r.ReadBytes(n * size); int c = r.ReadInt32(); bool big = r.ReadInt32() != 0; int w = big ? 4 : 2; var x = r.ReadBytes((c * w + 3) / 4 * 4);
            var m = new Mesh(); m.SetVertexBufferParams(n, layout); m.SetVertexBufferData(v, 0, 0, n * size, 0, quiet); m.SetIndexBufferParams(c, big ? IndexFormat.UInt32 : IndexFormat.UInt16); if (big) { var y = new uint[c]; Buffer.BlockCopy(x, 0, y, 0, c * 4); m.SetIndexBufferData(y, 0, 0, c, quiet); } else { var y = new ushort[c]; Buffer.BlockCopy(x, 0, y, 0, c * 2); m.SetIndexBufferData(y, 0, 0, c, quiet); } m.subMeshCount = 1; m.SetSubMesh(0, new SubMeshDescriptor(0, c), MeshUpdateFlags.DontValidateIndices);
            Vector3 a = Vector3.one * 1e9f, b = -a; for (int i = 0; i < n; i++) { var p = new Vector3(BitConverter.ToSingle(v, i * size), BitConverter.ToSingle(v, i * size + 4), BitConverter.ToSingle(v, i * size + 8)); a = Vector3.Min(a, p); b = Vector3.Max(b, p); } var box = new Bounds(); box.SetMinMax(a, b); m.bounds = box; m.UploadMeshData(true); return m;
        }
        Thing Add(string name, Mesh mesh, Material m, float far, bool shadow)
        {
            var o = new GameObject(name); o.transform.parent = root; o.AddComponent<MeshFilter>().sharedMesh = mesh; var r = o.AddComponent<MeshRenderer>(); r.sharedMaterial = m; r.shadowCastingMode = ShadowCastingMode.Off; r.receiveShadows = false; r.lightProbeUsage = LightProbeUsage.Off; r.reflectionProbeUsage = ReflectionProbeUsage.Off;
            var t = new Thing { r = r, c = mesh.bounds.center, radius = mesh.bounds.extents.magnitude, far = far, shadow = shadow }; things.Add(t); return t;
        }

        // hides what is too far away; keeps the trees of the nearest groups in order, the nearest first, so that hidden ones cost little
        public void Look(Vector3 cam)
        {
            if ((cam - last).sqrMagnitude > 1) { last = cam; foreach (var t in things) { bool on = Vector3.Distance(t.c, cam) - t.radius < t.far; if (t.r.enabled != on) t.r.enabled = on; } }
            for (int i = 0; i < forests.Count; i++) { turn = (turn + 1) % forests.Count; if (forests[turn].Sort(cam)) break; }
        }
        int turn; public void Again() { last = new Vector3(1e9f, 0, 0); } // the shadows have changed what is hidden

        // cards of one group of plants
        sealed class Forest
        {
            public readonly Mesh mesh = new Mesh(); public Thing thing; readonly float[] d; readonly int n; readonly int[] order; readonly float[] dist; readonly ushort[] ix; Vector3 at = new Vector3(1e9f, 0, 0);
            public Forest(float[] d, int n)
            {
                this.d = d; this.n = n; order = new int[n]; dist = new float[n]; ix = new ushort[n * 6]; var P = new Vector3[n * 4]; var C = new Vector4[n * 4]; var S = new Vector4[n * 4]; Vector3 a = Vector3.one * 1e9f, b = -a;
                for (int i = 0; i < n; i++)
                {
                    int o = i * 8; order[i] = i; var p = new Vector3(d[o], d[o + 1], -d[o + 2]); var s = new Vector4(d[o + 4], d[o + 5], d[o + 6], d[o + 7]); float w = d[o + 5] / 2; a = Vector3.Min(a, p - new Vector3(w, 0, w)); b = Vector3.Max(b, p + new Vector3(w, d[o + 4], w));
                    for (int k = 0; k < 4; k++) { P[i * 4 + k] = p; C[i * 4 + k] = new Vector4(k == 0 || k == 3 ? -.5f : .5f, k > 1 ? 1 : 0, d[o + 3], d[o + 7]); S[i * 4 + k] = s; }
                }
                if (n * 4 > 65535) throw new Exception("too many plants in one group"); mesh.vertices = P; mesh.SetUVs(0, C); mesh.SetUVs(1, S); mesh.MarkDynamic(); Fill(); var box = new Bounds(); box.SetMinMax(a, b); mesh.bounds = box;
            }
            void Fill() { for (int i = 0; i < n; i++) { int v = order[i] * 4, o = i * 6; ix[o] = (ushort)v; ix[o + 1] = (ushort)(v + 1); ix[o + 2] = (ushort)(v + 2); ix[o + 3] = (ushort)v; ix[o + 4] = (ushort)(v + 2); ix[o + 5] = (ushort)(v + 3); } mesh.SetTriangles(ix, 0, false); }
            public bool Sort(Vector3 cam)
            {
                if (Vector3.Distance(thing.c, cam) - thing.radius > 120 || (new Vector2(cam.x - at.x, cam.z - at.z)).sqrMagnitude < 36) return false; at = cam; for (int i = 0; i < n; i++) { order[i] = i; float x = d[i * 8] - cam.x, z = -d[i * 8 + 2] - cam.z; dist[i] = x * x + z * z; } Array.Sort(dist, order); Fill(); return true;
            }
        }
    }
}
