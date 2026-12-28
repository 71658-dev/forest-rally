// Shadows of the low sun from three maps, as in src/light.js: the trees of the whole stage (once), 84 m around the car (again every 8 m), and the car alone (every frame).
using UnityEngine;

namespace Rally
{
    public sealed class Shade
    {
        public const int WORLD = 0, CAR = 8, NOT = 9; // layers: the stage; the car; what throws no shadow
        const float NEAR = 42, SMALL = 3.1f; readonly Camera cam; readonly Shader depth; readonly RenderTexture near, far, car; readonly Vector3 sun, right, up; readonly World world; Vector3 at = new Vector3(1e9f, 0, 0);

        public Shade(World world, Stage st, Vector3 sun)
        {
            this.world = world; this.sun = sun; depth = Resources.Load<Shader>("Shaders/Depth"); var o = new GameObject("Shadows"); cam = o.AddComponent<Camera>(); cam.enabled = false; cam.orthographic = true; cam.aspect = 1; cam.clearFlags = CameraClearFlags.SolidColor; cam.backgroundColor = new Color(-1e5f, 0, 0, 0); cam.allowMSAA = cam.allowHDR = cam.useOcclusionCulling = false; cam.nearClipPlane = .1f;
            o.transform.rotation = Quaternion.LookRotation(-sun, Vector3.up); right = o.transform.right; up = o.transform.up; Shader.SetGlobalVector("_ShR", Turn(right)); Shader.SetGlobalVector("_ShU", Turn(up));
            near = Map(1024); far = Map(2048); car = Map(512); Shader.SetGlobalTexture("_ShNear", near); Shader.SetGlobalTexture("_ShFar", far); Shader.SetGlobalTexture("_ShCar", car);
            // the trees of the whole stage
            float ax = 1e9f, bx = -1e9f, ay = 1e9f, by = -1e9f, az = 1e9f, bz = -1e9f; for (int i = 0; i < st.N; i += 4) { var p = new Vector3((float)st.X[i], (float)st.Y[i], -(float)st.Z[i]); float x = Vector3.Dot(p, right), y = Vector3.Dot(p, up), z = Vector3.Dot(p, sun); ax = Mathf.Min(ax, x); bx = Mathf.Max(bx, x); ay = Mathf.Min(ay, y); by = Mathf.Max(by, y); az = Mathf.Min(az, z); bz = Mathf.Max(bz, z); }
            foreach (var t in world.things) { t.r.enabled = t.r.gameObject.name.StartsWith("trees"); } Draw(far, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, (bx - ax) / 2 + 70, (by - ay) / 2 + 40, (bz - az) / 2 + 150, 1 << WORLD, "_ShFarC"); foreach (var t in world.things) t.r.gameObject.layer = t.shadow ? WORLD : NOT;
        }
        static Vector3 Turn(Vector3 v) => new Vector3(v.x, v.y, -v.z);
        static RenderTexture Map(int n) { var t = new RenderTexture(n, n, 24, RenderTextureFormat.RFloat, RenderTextureReadWrite.Linear) { filterMode = FilterMode.Point, wrapMode = TextureWrapMode.Clamp, useMipMap = false, antiAliasing = 1 }; t.Create(); return t; }
        void Draw(RenderTexture to, float x, float y, float z, float hx, float hy, float hz, int layers, string name)
        {
            cam.transform.position = right * x + up * y + sun * (z + hz + 1); cam.farClipPlane = 2 * hz + 2; cam.orthographicSize = hy; cam.aspect = hx / hy; cam.cullingMask = layers; cam.targetTexture = to; cam.RenderWithShader(depth, "Rally"); cam.targetTexture = null; Shader.SetGlobalVector(name, new Vector4(x, y, hx, hy));
        }
        public void Follow(Vector3 car_, Vector3 ahead)
        {
            var p = car_ + ahead * 16; if ((p - at).sqrMagnitude > 64)
            {
                at = p; float px = 2 * NEAR / 1024, x = Mathf.Round(Vector3.Dot(p, right) / px) * px, y = Mathf.Round(Vector3.Dot(p, up) / px) * px; // whole points, so that edges do not crawl
                foreach (var t in world.things) if (t.shadow) t.r.enabled = (t.c - p).magnitude - t.radius < 110; Draw(near, x, y, Vector3.Dot(p, sun), NEAR, NEAR, 95, 1 << WORLD, "_ShNearC"); world.Again();
            }
            p = car_ + Vector3.up * .6f; Draw(car, Vector3.Dot(p, right), Vector3.Dot(p, up), Vector3.Dot(p, sun), SMALL, SMALL, 7, 1 << CAR, "_ShCarC");
        }
    }
}
