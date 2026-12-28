// Short grass: patches of real blades around the camera, as in grass() of src/plants.js with the numbers of smooth quality.
using System; using System.Collections.Generic; using UnityEngine;

namespace Rally
{
    public sealed class Grass
    {
        const int N = 130, FAR = 75; const float RN = 5, RF = 22, S = 1.15f; readonly Mesh near, far; readonly Matrix4x4[] a = new Matrix4x4[170], b = new Matrix4x4[640]; int na, nb; RenderParams how; readonly Dictionary<long, List<Matrix4x4>> cells = new Dictionary<long, List<Matrix4x4>>(); Vector3 at = new Vector3(1e9f, 0, 0); float way;
        static long Key(int x, int z) => (long)x << 32 ^ (uint)z;
        public Grass(float[] d)
        {
            var q = new System.Random(91); Func<float> r = () => (float)q.NextDouble(); var P = new List<Vector3>(); var B = new List<Vector4>(); var C = new List<Vector4>(); var I = new List<int>(); var J = new List<int>(); float tx = 0, tz = 0, th = 0, tk = 0;
            for (int i = 0; i < N; i++)
            {
                if (i % 9 == 0) { tx = (r() - .5f) * S; tz = (r() - .5f) * S; th = .6f + r() * .8f; tk = r(); } bool lone = r() < .45f; float x = lone ? (r() - .5f) * S : tx + (r() + r() - 1) * .13f, z = lone ? (r() - .5f) * S : tz + (r() + r() - 1) * .13f, an = r() * 6.283f, h = (lone ? .45f : th) * (.55f + r() * .75f), bend = .35f + r() * .95f, w = .0020f + r() * .0024f, dx = Mathf.Sin(an), dz = Mathf.Cos(an), hue = Mathf.Clamp01(tk * .7f + r() * .4f - .05f); int o = P.Count;
                for (int k = 0; k < 5; k++) { float t = k < 2 ? 0 : k < 4 ? .5f : 1, sd = k == 4 ? 0 : k % 2 == 0 ? -1 : 1; P.Add(new Vector3(x, t, z)); B.Add(new Vector4(dx, dz, sd * w * (k > 1 ? .85f : 1), h)); C.Add(new Vector4((float)i / N, hue, bend, r())); }
                I.AddRange(new[] { o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 4 }); if (i < FAR) J.AddRange(new[] { o, o + 1, o + 4 });
            }
            Mesh Make(List<int> ix) { var m = new Mesh(); m.SetVertices(P); m.SetUVs(0, B); m.SetUVs(1, C); m.SetTriangles(ix, 0); m.UploadMeshData(true); return m; } near = Make(I); far = Make(J);
            for (int i = 0; i < d.Length; i += 10) { var m = Matrix4x4.identity; m.SetRow(0, new Vector4(d[i], d[i + 1], d[i + 2], d[i + 3])); m.SetRow(1, new Vector4(d[i + 4], d[i + 5], d[i + 6], d[i + 7])); m.SetRow(2, new Vector4(d[i + 8], d[i + 9], 0, 0)); long k = Key(Mathf.FloorToInt(d[i] / 12), Mathf.FloorToInt(d[i + 2] / 12)); if (!cells.TryGetValue(k, out var l)) cells[k] = l = new List<Matrix4x4>(); l.Add(m); }
            var mat = Resources.Load<Material>("Grass"); if (!mat) mat = World.Make("Grass"); mat.enableInstancing = true; how = new RenderParams(mat) { layer = Shade.NOT, shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off, receiveShadows = false };
        }
        public void Draw(Vector3 cam, Vector3 dir, Camera only) // cam and dir in the coordinates of the browser game
        {
            float an = Mathf.Atan2(dir.x, dir.z); if (new Vector2(cam.x - at.x, cam.z - at.z).sqrMagnitude > .25f || Mathf.Abs(an - way) > .06f)
            {
                at = cam; way = an; na = nb = 0; int x = Mathf.FloorToInt(cam.x / 12), z = Mathf.FloorToInt(cam.z / 12); float l = Mathf.Max(1e-4f, new Vector2(dir.x, dir.z).magnitude), ux = dir.x / l, uz = dir.z / l;
                for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) if (cells.TryGetValue(Key(x + i, z + j), out var c)) foreach (var m in c) { float dx = m.m00 - cam.x, dz = m.m02 - cam.z, d2 = dx * dx + dz * dz; if (d2 > RF * RF) continue; float f = dx * ux + dz * uz, sd = Mathf.Abs(dx * uz - dz * ux); if (f < -1.5f || sd > f * 1.25f + 3.5f) continue; if (d2 < RN * RN) { if (na < a.Length) a[na++] = m; } else if (nb < b.Length) b[nb++] = m; }
            }
            how.camera = only; how.worldBounds = new Bounds(new Vector3(cam.x, cam.y, -cam.z), Vector3.one * 60); if (na > 0) Graphics.RenderMeshInstanced(how, near, 0, a, na); if (nb > 0) Graphics.RenderMeshInstanced(how, far, 0, b, nb);
        }
    }
}
