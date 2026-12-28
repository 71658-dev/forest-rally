// The car to look at, and the camera behind it (loadCar(), pose() and camera() of src/game.js).
using System; using System.Collections.Generic; using UnityEngine; using UnityEngine.Rendering;

namespace Rally
{
    public sealed class Rig
    {
        // what the picture needs of the car, between two ticks
        public struct View { public double x, y, z, yaw, w, u, steer, gp, gr, sus, pitch, roll, b0, b1, b2, b3, s0, s1, s2, s3; }
        public static View See(Car c) => new View { x = c.x, y = c.y, z = c.z, yaw = c.yaw, w = c.w, u = c.u, steer = c.steer, gp = c.gp, gr = c.gr, sus = c.sus, pitch = c.pitch, roll = c.roll, b0 = c.b[0], b1 = c.b[1], b2 = c.b[2], b3 = c.b[3], s0 = c.turn[0], s1 = c.turn[1], s2 = c.turn[2], s3 = c.turn[3] };
        static double Mix(double a, double b, double f) => a + (b - a) * f;
        public static View Between(in View a, in View b, double f) => Math.Abs(a.x - b.x) + Math.Abs(a.z - b.z) > 2 ? b : new View { x = Mix(a.x, b.x, f), y = Mix(a.y, b.y, f), z = Mix(a.z, b.z, f), yaw = Mix(a.yaw, b.yaw, f), w = Mix(a.w, b.w, f), u = Mix(a.u, b.u, f), steer = Mix(a.steer, b.steer, f), gp = Mix(a.gp, b.gp, f), gr = Mix(a.gr, b.gr, f), sus = Mix(a.sus, b.sus, f), pitch = Mix(a.pitch, b.pitch, f), roll = Mix(a.roll, b.roll, f), b0 = Mix(a.b0, b.b0, f), b1 = Mix(a.b1, b.b1, f), b2 = Mix(a.b2, b.b2, f), b3 = Mix(a.b3, b.b3, f), s0 = Mix(a.s0, b.s0, f), s1 = Mix(a.s1, b.s1, f), s2 = Mix(a.s2, b.s2, f), s3 = Mix(a.s3, b.s3, f) };

        // turns by x, y and z as the browser game has them, seen from the other side of z
        static Quaternion Turn(double x, double y, double z) => Quaternion.AngleAxis((float)(-y * Mathf.Rad2Deg), Vector3.up) * Quaternion.AngleAxis((float)(-x * Mathf.Rad2Deg), Vector3.right) * Quaternion.AngleAxis((float)(z * Mathf.Rad2Deg), Vector3.forward);
        static readonly float[] WX = { -.815f, .815f, -.815f, .815f }, WZ = { -1.29f, -1.29f, 1.29f, 1.29f };
        readonly Transform root = new GameObject("Car").transform, body = new GameObject("Body").transform; readonly Transform[] piv = new Transform[4], spin = new Transform[4]; readonly Material tail; readonly Stage st; readonly Camera cam; double camYaw, camY, lookY; public bool cut = true;

        static Vector4 Light(uint h, float k = 1, float a = 1) { float L(uint c) { float v = c / 255f; return v > .04045f ? Mathf.Pow((v + .055f) / 1.055f, 2.4f) : v / 12.92f; } return new Vector4(L(h >> 16) * k, L(h >> 8 & 255) * k, L(h & 255) * k, a); }
        public Rig(World w, Stage st, Camera cam)
        {
            this.st = st; this.cam = cam; body.parent = root; Material M(Vector4 rough, Vector4? color = null, Vector4? glow = null) { var m = World.Make("Car"); m.SetVector("_Rough", rough); m.SetVector("_Color", color ?? Vector4.one); m.SetVector("_Glow", glow ?? Vector4.zero); return m; }
            Material Clear(Material m, int queue) { m.SetFloat("_Src", (float)BlendMode.SrcAlpha); m.SetFloat("_Dst", (float)BlendMode.OneMinusSrcAlpha); m.SetFloat("_ZWrite", 0); m.renderQueue = queue; return m; }
            var own = new Vector4(-1, 0, 0, 0); var plain = M(own); var paint = M(new Vector4(.75f, 0, 1, 0)); paint.mainTexture = World.Picture("carpaint_s"); paint.SetTexture("_Gloss", World.Picture("carpaint_r")); var vinyl = M(own); vinyl.SetFloat("_Lift", -3); vinyl.SetFloat("_ZWrite", 0); vinyl.renderQueue = 1995; var text = M(own); text.SetFloat("_Lift", -2); tail = M(new Vector4(.3f, 0, 0, 0), null, Light(0xff2010));
            var by = new Dictionary<string, Material> { ["paint"] = paint, ["vinyl"] = vinyl, ["wtext"] = text, ["proj"] = M(new Vector4(.12f, .75f, 0, 0), null, Light(0xfff0cf, .1f)), ["lamp"] = M(new Vector4(.2f, 0, 0, 0), null, Light(0xfff0cf, 1.8f)), ["tail"] = tail, ["glass"] = Clear(M(new Vector4(.04f, .1f, 0, 0), Light(0x10181c, 1, .36f)), 3000), ["lens"] = Clear(M(new Vector4(.08f, 0, 0, 0), Light(0x9a0a08, 1, .5f), Light(0xff1a0c, .04f)), 3001) };
            Transform Part(string k, Transform to, bool throws) { var o = new GameObject(k) { layer = throws ? Shade.CAR : Shade.NOT }; o.transform.SetParent(to, false); o.AddComponent<MeshFilter>().sharedMesh = w.car[k]; var r = o.AddComponent<MeshRenderer>(); r.sharedMaterial = by.TryGetValue(k, out var m) ? m : plain; r.shadowCastingMode = ShadowCastingMode.Off; r.lightProbeUsage = LightProbeUsage.Off; r.reflectionProbeUsage = ReflectionProbeUsage.Off; return o.transform; }
            foreach (string k in new[] { "paint", "vinyl", "dark", "cabin", "glass", "lens", "wtext", "lamp", "proj", "tail", "helm" }) if (w.car.ContainsKey(k)) Part(k, body, k == "paint" || k == "dark");
            for (int i = 0; i < 4; i++) { var p = piv[i] = new GameObject("Wheel").transform; p.parent = root; var s = spin[i] = new GameObject("Spin").transform; s.parent = p; foreach (string k in new[] { "tyre", "rim" }) { var t = Part(k, s, true); if (WX[i] > 0) t.localRotation = Quaternion.Euler(0, 180, 0); } var h = Part(WZ[i] < 0 ? "hubF" : "hubR", p, false); if (WX[i] > 0) h.localScale = new Vector3(-1, 1, 1); }
        }

        public void Pose(in View c, bool braking)
        {
            root.position = new Vector3((float)c.x, (float)c.y - .024f, -(float)c.z); root.rotation = Turn(c.gp, c.yaw, c.gr); body.localPosition = new Vector3(0, (float)c.sus, 0); body.localRotation = Turn(-c.pitch, 0, c.roll); double up = Math.Cos(c.gp);
            for (int i = 0; i < 4; i++) { double b = i == 0 ? c.b0 : i == 1 ? c.b1 : i == 2 ? c.b2 : c.b3, s = i == 0 ? c.s0 : i == 1 ? c.s1 : i == 2 ? c.s2 : c.s3, plane = c.y - Math.Tan(c.gp) * WZ[i] + Math.Tan(c.gr) * WX[i]; piv[i].localPosition = new Vector3(WX[i], .349f + (float)(Math.Min(.12, Math.Max(-.12, b - plane)) * up), -WZ[i]); piv[i].localRotation = Turn(0, i < 2 ? c.steer : 0, 0); spin[i].localRotation = Turn(-(s % (2 * Math.PI)), 0, 0); }
            tail.SetVector("_Glow", Light(0xff2010, braking ? 5 : 1));
        }

        // returns the place of the camera and the way to the car, in the coordinates of the browser game
        public void Behind(in View c, int hint, float dt, out Vector3 at, out Vector3 dir)
        {
            double v = Math.Sqrt(c.w * c.w + c.u * c.u), slip = v > 5 && c.w > 0 ? Math.Atan2(c.u, c.w) : 0, ty = c.yaw - slip * .62; if (cut) camYaw = ty; camYaw += Math.Atan2(Math.Sin(ty - camYaw), Math.Cos(ty - camYaw)) * Math.Min(1, dt * 6.5);
            double d = 5.5 + v * .022, sy = Math.Sin(camYaw), cy = Math.Cos(camYaw), x = c.x + sy * d, y = c.y + 1.95, z = c.z + cy * d, g = st.Ground(x, z, hint) + 1; if (cut) camY = y; camY += (Math.Max(y, g) - camY) * Math.Min(1, dt * 7);
            double lx = c.x - sy * 4.5, ly = c.y + .95 + c.gp * 2.2, lz = c.z - cy * 4.5; if (cut) lookY = ly; lookY += (ly - lookY) * Math.Min(1, dt * 9); cut = false;
            cam.transform.position = new Vector3((float)x, (float)camY, -(float)z); cam.transform.LookAt(new Vector3((float)lx, (float)lookY, -(float)lz)); cam.fieldOfView = 56 + (float)v * .28f; at = new Vector3((float)x, (float)camY, (float)z); dir = new Vector3((float)(c.x - x), 0, (float)(c.z - z)).normalized;
        }
    }
}
