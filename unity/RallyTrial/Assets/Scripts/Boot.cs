// The trial itself: puts everything up, lets you drive, and measures the speed on the same piece of road as the test page of the browser game.
using System; using System.Collections.Generic; using System.Text; using UnityEngine;

namespace Rally
{
    public sealed class Boot : MonoBehaviour
    {
        enum Mode { Menu, Drive, Test, Done }
        const double DT = 1 / 120.0; const float WARM = 3, RUN = 15; static readonly float[] SCALE = { .5f, .75f, 1 };
        Stage st; Sim sim; Car c; World world; Shade shade; Grass grass; Rig rig; Camera cam; Mode mode; Rig.View was, now; double acc; float clock, begun; int part, fullW, fullH; string result = "", trouble; readonly List<float> times = new List<float>(4096); readonly List<string> rows = new List<string>(); bool braking; float fps, fpsT; int fpsN; GUIStyle big, small, button;
        static readonly int NOW = Shader.PropertyToID("_Now");

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)] static void Begin() { new GameObject("Rally").AddComponent<Boot>(); }

        void Start()
        {
            useGUILayout = false; fullW = Mathf.Max(Screen.width, Screen.height); fullH = Mathf.Min(Screen.width, Screen.height); QualitySettings.vSyncCount = 0; QualitySettings.antiAliasing = 4; Application.targetFrameRate = Mathf.Max(60, Mathf.RoundToInt((float)Screen.currentResolution.refreshRateRatio.value)); Screen.sleepTimeout = SleepTimeout.NeverSleep;
            try { Build(); } catch (Exception e) { Debug.LogException(e); trouble = e.Message; }
        }
        static Vector3 Light(uint h, float k) { float L(uint v) { float x = v / 255f; return (x > .04045f ? Mathf.Pow((x + .055f) / 1.055f, 2.4f) : x / 12.92f) * k; } return new Vector3(L(h >> 16), L(h >> 8 & 255), L(h & 255)); }
        void Build()
        {
            var sun = new Vector3(-.70f, .30f, -.45f).normalized; // dusk, as in LOOK of src/world.js; the light from all around comes from tools/unity/pictures.py
            Shader.SetGlobalVector("_Sun", sun); Shader.SetGlobalVector("_SunC", Light(0xffc48e, 4.8f)); Shader.SetGlobalVector("_SkyC", Light(0xb6c6dc, 1.55f)); Shader.SetGlobalVector("_GroundC", Light(0x7a6348, 1.55f)); Shader.SetGlobalVector("_FogC", Light(0xcfa888, 1)); Shader.SetGlobalVector("_Haze", new Vector4(.96f, .80f, .61f, .0019f)); Shader.SetGlobalFloat("_FogD", .0034f);
            Shader.SetGlobalVector("_EnvM", new Vector3(.4454f, .3578f, .3433f)); Shader.SetGlobalVector("_EnvX", new Vector3(-.1807f, -.0911f, -.0625f)); Shader.SetGlobalVector("_EnvY", new Vector3(.3685f, .3367f, .3766f)); Shader.SetGlobalVector("_EnvZ", new Vector3(-.1339f, -.0650f, -.0027f)); Shader.SetGlobalTexture("_SkyTex", World.Picture("sky_dusk"));
            st = new Stage(); sim = new Sim(st); c = new Car(); var file = Resources.Load<TextAsset>("world"); if (!file) throw new Exception("world.bytes missing"); world = new World(file.bytes); Resources.UnloadAsset(file);
            foreach (var o in FindObjectsByType<Camera>(FindObjectsSortMode.None)) o.gameObject.SetActive(false); var eye = new GameObject("Camera"); cam = eye.AddComponent<Camera>(); cam.nearClipPlane = .12f; cam.farClipPlane = 3000; cam.clearFlags = CameraClearFlags.SolidColor; cam.backgroundColor = Color.black; cam.allowHDR = false; cam.allowMSAA = true; cam.useOcclusionCulling = false; eye.AddComponent<AudioListener>();
            rig = new Rig(world, st, cam); shade = new Shade(world, st, new Vector3(sun.x, sun.y, -sun.z)); grass = new Grass(world.grass); Sky(); Reset(st.start + 15); GC.Collect();
        }
        static void Sky()
        {
            var cube = GameObject.CreatePrimitive(PrimitiveType.Cube); var box = cube.GetComponent<MeshFilter>().sharedMesh; Destroy(cube); GameObject Put(string n, Mesh m, Material a) { var o = new GameObject(n) { layer = Shade.NOT }; m.bounds = new Bounds(Vector3.zero, Vector3.one * 1e5f); o.AddComponent<MeshFilter>().sharedMesh = m; o.AddComponent<MeshRenderer>().sharedMaterial = a; return o; }
            var v = box.vertices; for (int i = 0; i < v.Length; i++) v[i] *= 2800; Put("Sky", new Mesh { vertices = v, triangles = box.triangles }, World.Make("Sky"));
            const int n = 96; const float R = 1250, tall = R * Mathf.PI / 3 * 520 / 1584, top = R * .135f; var P = new Vector3[(n + 1) * 2]; var U = new Vector2[P.Length]; var I = new List<int>(); for (int i = 0; i <= n; i++) { float a = i * 2 * Mathf.PI / n; for (int k = 0; k < 2; k++) { P[i * 2 + k] = new Vector3(Mathf.Sin(a) * R, top - (k == 0 ? tall : 0), -Mathf.Cos(a) * R); U[i * 2 + k] = new Vector2((float)i / n, k); } if (i < n) I.AddRange(new[] { i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2 }); }
            var h = World.Make("Hills"); h.mainTexture = World.Picture("hills"); Put("Hills", new Mesh { vertices = P, uv = U, triangles = I.ToArray() }, h);
        }

        void Reset(double s) { sim.Place(c, s); was = now = Rig.See(c); acc = 0; rig.cut = true; }
        void Size(float k) { Screen.SetResolution(Mathf.RoundToInt(fullW * k), Mathf.RoundToInt(fullH * k), true); }
        void Drive() { Size(.75f); Reset(st.start - 6); mode = Mode.Drive; }
        void Test() { rows.Clear(); part = 0; mode = Mode.Test; Next(); }
        void Next() { Size(SCALE[part]); Reset(st.start - 6); times.Clear(); clock = 0; begun = -1; }

        // fingers: the left half steers, sideways from where it went down; on the right half the upper part is gas, the lower part is brake. Keys: arrows or WASD, space.
        int steerId = -1; float steerX;
        Controls Hands()
        {
            var u = new Controls(); if (Input.GetKey(KeyCode.LeftArrow) || Input.GetKey(KeyCode.A)) u.steer = 1; if (Input.GetKey(KeyCode.RightArrow) || Input.GetKey(KeyCode.D)) u.steer = -1; if (Input.GetKey(KeyCode.UpArrow) || Input.GetKey(KeyCode.W)) u.gas = 1; if (Input.GetKey(KeyCode.DownArrow) || Input.GetKey(KeyCode.S)) u.brake = 1; u.hand = Input.GetKey(KeyCode.Space); bool held = false;
            for (int i = 0; i < Input.touchCount; i++) { var t = Input.GetTouch(i); if (t.phase == TouchPhase.Ended || t.phase == TouchPhase.Canceled) continue; if (t.position.x < Screen.width * .5f) { if (steerId != t.fingerId) { steerId = t.fingerId; steerX = t.position.x; } held = true; u.steer = Mathf.Clamp((steerX - t.position.x) / (Screen.width * .11f), -1, 1); } else if (t.position.y < Screen.height * .35f) u.brake = 1; else if (t.position.y < Screen.height * .85f) u.gas = 1; }
            if (!held) steerId = -1; return u;
        }

        void Update()
        {
            if (world == null || rig == null || shade == null) return; float dt = Time.unscaledDeltaTime; fpsT += dt; fpsN++; if (fpsT > .5f) { fps = fpsN / fpsT; fpsT = 0; fpsN = 0; }
            if (Input.GetKeyDown(KeyCode.Escape)) { if (mode == Mode.Menu) Application.Quit(); else { mode = Mode.Menu; Size(.75f); Reset(st.start + 15); } }
            if (mode == Mode.Test) Measure(dt); dt = Mathf.Min(dt, .1f); acc += dt; int n = 0; while (acc >= DT && n++ < 14) { was = Rig.See(c); var u = mode == Mode.Test ? sim.Robot(c) : mode == Mode.Drive ? Hands() : new Controls(); braking = u.brake > 0 && c.w > .5; if (mode != Mode.Menu) sim.Step(c, u, DT, 1, world.hits.Near); now = Rig.See(c); acc -= DT; } if (n > 14) acc = 0;
            if (mode == Mode.Drive && (c.s >= st.finish || Math.Abs(c.off) > 34)) Reset(c.s >= st.finish ? st.start - 6 : Math.Max(st.start - 6, c.s - 4));
            var v = Rig.Between(was, now, Math.Min(1, acc / DT)); Shader.SetGlobalFloat(NOW, Time.time % 3600); rig.Pose(v, braking); rig.Behind(v, c.hint, dt, out var at, out var dir); shade.Follow(new Vector3((float)v.x, (float)v.y, -(float)v.z), new Vector3(-(float)Math.Sin(v.yaw), 0, (float)Math.Cos(v.yaw))); world.Look(cam.transform.position); grass.Draw(at, dir, cam);
        }
        void Measure(float dt)
        {
            clock += dt; if (clock < WARM) return; if (begun < 0) { begun = clock; return; } times.Add(dt); if (clock - begun < RUN) return;
            times.Sort(); float sum = 0, slow = 0; foreach (float t in times) sum += t; int k = Mathf.Max(1, times.Count / 100); for (int i = 0; i < k; i++) slow += times[times.Count - 1 - i];
            rows.Add($"{Mathf.RoundToInt(fullW * SCALE[part])} × {Mathf.RoundToInt(fullH * SCALE[part])}　平均每秒 {times.Count / sum:F1} 張　最慢 1%：{k / slow:F1} 張"); if (++part < SCALE.Length) { Next(); return; }
            var b = new StringBuilder("Unity 測速結果\n"); foreach (var r in rows) b.Append(r).Append('\n'); b.Append($"{SystemInfo.deviceModel}　{SystemInfo.graphicsDeviceName}　{SystemInfo.graphicsDeviceType}　螢幕上限 {Application.targetFrameRate}"); result = b.ToString(); Debug.Log(result); mode = Mode.Done; Size(.75f); Reset(st.start + 15);
        }

        void OnGUI()
        {
            if (mode == Mode.Test) return; if (big == null) { big = new GUIStyle(GUI.skin.label) { fontSize = 34, fontStyle = FontStyle.Bold, alignment = TextAnchor.UpperCenter }; small = new GUIStyle(GUI.skin.label) { fontSize = 22, alignment = TextAnchor.UpperCenter, wordWrap = true }; button = new GUIStyle(GUI.skin.button) { fontSize = 28 }; }
            float k = Screen.height / 720f, w = Screen.width / k; GUI.matrix = Matrix4x4.Scale(new Vector3(k, k, 1)); if (trouble != null) { GUI.Label(new Rect(40, 260, w - 80, 200), "載入失敗：" + trouble, small); return; }
            if (mode == Mode.Drive) { GUI.Label(new Rect(w / 2 - 200, 16, 400, 50), $"{Math.Sqrt(c.w * c.w + c.u * c.u) * 3.6:F0} km/h　{fps:F0} 張/秒", small); if (GUI.Button(new Rect(w - 170, 16, 150, 60), "選單", button)) { mode = Mode.Menu; Reset(st.start + 15); } return; }
            GUI.Label(new Rect(0, 50, w, 60), "林道拉力賽 Unity 試做", big); if (mode == Mode.Done) GUI.Label(new Rect(40, 130, w - 80, 260), result, small); else GUI.Label(new Rect(40, 130, w - 80, 90), "左半邊左右滑動轉向，右半邊上方油門、下方煞車。測速約 55 秒，車會自己開。", small);
            if (GUI.Button(new Rect(w / 2 - 310, 560, 290, 90), mode == Mode.Done ? "再測一次" : "開始測速", button)) Test(); if (GUI.Button(new Rect(w / 2 + 20, 560, 290, 90), "開車", button)) Drive();
        }
    }
}
