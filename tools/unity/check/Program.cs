// Holds the C# road and car against the numbers that the browser game gives (check.json from export.mjs), without Unity.
using System; using System.Diagnostics; using System.IO; using System.Text.Json; using Rally;
var j = JsonDocument.Parse(File.ReadAllText(args[0])).RootElement; var w = Stopwatch.StartNew(); var st = new Stage(); Console.WriteLine($"stage built in {w.ElapsedMilliseconds} ms, N {st.N}");
double worst = 0; foreach (var e in j.GetProperty("g").EnumerateArray()) worst = Math.Max(worst, Math.Abs(st.Ground(e[0].GetDouble(), e[1].GetDouble()) - e[2].GetDouble())); Console.WriteLine($"ground: largest difference {worst:E2} m");
var bytes = File.ReadAllBytes(args[1]); var hits = Hits.Read(bytes); var sim = new Sim(st); var c = new Car(); sim.Place(c, st.start - 6); int n = 0; double far = 0, fast = 0; w.Restart();
foreach (var e in j.GetProperty("rows").EnumerateArray()) { for (int i = 0; i < 60; i++) { sim.Step(c, sim.Robot(c), 1 / 120.0, 1, hits.Near); n++; } double d = Math.Sqrt(Math.Pow(c.x - e[0].GetDouble(), 2) + Math.Pow(c.z - e[2].GetDouble(), 2)); far = Math.Max(far, d); fast = Math.Max(fast, Math.Abs(c.w - e[4].GetDouble())); }
Console.WriteLine($"drive of {n / 120} s, {c.s:F0} m: largest distance {far:E2} m, speed {fast:E2} m/s, {w.Elapsed.TotalMilliseconds / n * 1000:F0} us a tick"); return worst < 1e-3 && far < .05 ? 0 : 1;
