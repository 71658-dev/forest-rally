// Where the puddles are, and the water thrown up where a wheel crosses one.
import { PATCH } from './world.js';
import { lowness } from './bumps.js';
import { smooth as ss } from './stage.js';

// ---------- where the puddles are ----------
// The same sums as the ground shader in world.js (lo, n3, n4, mud, damp) and weather.js (gW), so that a splash comes up exactly where the picture shows water. 0: none, 1: deep
const pic = (P, u, v) => { u = (u - Math.floor(u)) * 256 - .5; v = (v - Math.floor(v)) * 256 - .5; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, i0 = i & 255, i1 = i + 1 & 255, j0 = (j & 255) * 256, j1 = (j + 1 & 255) * 256; return (P[j0 + i0] * (1 - a) + P[j0 + i1] * a) * (1 - b) + (P[j1 + i0] * (1 - a) + P[j1 + i1] * a) * b; };
export function water(x, z, off, s, wet, rain) {
  const ao = Math.abs(off); if (ao > 3.6 || !PATCH.road || !PATCH.moss) return 0;
  const lo = pic(PATCH.moss, x * .013, z * .013) * 1.9 + pic(PATCH.stones, x * .0041 + .3, z * .0041 + .3) * .8, n3 = pic(PATCH.leaves, x * .047 + .17, z * .047 + .17), n4 = pic(PATCH.road, x * .021 + .6, z * .021 + .6);
  const mud = ss(.30, .62, wet + ((lo - 1.05) * .5 + (n3 - .3) * 1.1 + (n4 - .5) * .35) * ss(0, .25, wet) * (1 - ss(.75, 1, wet))); if (!rain && mud < .05) return 0;
  const rut = Math.exp(-(((ao - .86) / .36) ** 2)), rim = ss(1.7, 3.5, ao), low = lowness(off, s, mud) * .46;
  return rain ? ss(0, .13, .36 + .24 * rut + (lo - 1) * 1.5 + (n4 - .5) * 1.7 - .22 * rim - low) : mud * ss(0, .10, .31 + .24 * rut + (lo - 1) * 1.4 + (n4 - .5) * 1.7 - .16 * rim - low);
}

// ---------- the splash ----------
// A wheel pushes the water aside in a sheet that climbs from the edge of the tyre outwards, and what sticks to its tread leaves it behind in a jet. So that the sheets hang together, the
// handfuls follow each other by the way the wheel has gone, not by time, and climb in steps, not by chance. The wheel pushes as much to the inside, but there the floor of the car throws it back.
const gone = new Float32Array(4), step = new Uint32Array(4), R = Math.random;
// wheel k (0 and 1 in front, even ones on the left) in w deep water at (x, y, z), going with (vx, vz) metres a second; (rx, rz): to the right of the car; few: on phones
export function throwUp(dust, k, x, y, z, vx, vz, rx, rz, w, v, dt, few) {
  const rear = k > 1, out = k & 1 ? 1 : -1; gone[k] = Math.min(4, gone[k] + v * dt * (rear ? 1.3 : 2.4) * (.5 + .5 * w) * (few ? .5 : 1));
  for (; gone[k] >= 1; gone[k]--) { const n = step[k]++, h = n * .618034 % 1, side = n % 5 === 3 ? -out : out, inside = side !== out, a = (v * (.07 + .16 * (1 - h)) + .6) * (inside ? .5 : 1) * (.8 + .4 * R()), f = .08 + R() * .34, back = R() * .4; // h: how high up the sheet
    dust.put(x + rx * side * .13 - vx * back * .016, y + .08, z + rz * side * .13 - vz * back * .016, vx * f + rx * side * a, (v * (.03 + .125 * h) + .4) * (inside ? .35 : 1) * (.45 + .55 * w) * (.8 + .4 * R()), vz * f + rz * side * a, (.20 + v * .008 + .16 * R()) * (inside ? .8 : 1), Math.min(.62, .20 + v * .015) * (rear ? .7 : 1) * (.6 + .6 * R()), .26 + v * .013 + R() * .2, n % 4 === 2 ? 5 : 3, .7 + v * .035 + R() * .5);
    if (rear || n % 4 === 0) { const g = .20 + R() * .36, m = (R() - .5) * 1.5; dust.put(x + (R() - .5) * .16, y + .16, z + (R() - .5) * .16, vx * g + rx * m, v * (.02 + .11 * R()) + .3, vz * g + rz * m, .24 + v * .006, Math.min(.42, .14 + v * .010), .3 + v * .010 + R() * .2, 4, 1.0 + v * .03); } }
}
