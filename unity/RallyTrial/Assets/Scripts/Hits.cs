// Trees, rocks and posts that the car can hit, by squares of 8 m. They come first in world.bytes.
using System; using System.Collections.Generic;

namespace Rally
{
    public sealed class Hits
    {
        readonly Dictionary<long, List<double[]>> cells = new Dictionary<long, List<double[]>>(); static long Key(int a, int b) => (long)a << 32 ^ (uint)b;
        public static Hits Read(byte[] d) { var h = new Hits(); int n = BitConverter.ToInt32(d, 4); for (int i = 0, o = 8; i < n; i++, o += 12) h.Add(BitConverter.ToSingle(d, o), BitConverter.ToSingle(d, o + 4), BitConverter.ToSingle(d, o + 8)); return h; }
        void Add(double x, double z, double r) { long k = Key((int)Math.Floor(x / 8), (int)Math.Floor(z / 8)); if (!cells.TryGetValue(k, out var l)) cells[k] = l = new List<double[]>(); l.Add(new[] { x, z, r }); }
        public void Near(double x, double z, Struck found) { int a = (int)Math.Floor(x / 8), b = (int)Math.Floor(z / 8); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) if (cells.TryGetValue(Key(a + i, b + j), out var l)) foreach (var e in l) found(e[0], e[1], e[2]); }
    }
}
