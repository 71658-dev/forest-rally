// Where the puddles are, and the water thrown up where a wheel crosses one.
import { Relief } from './relief.js';

// ---------- where the puddles are ----------
// s metres along the road, o to the right of its middle: 0: dry, 1: deep, and up to 1.8 in a ford. The picture of the ground shows the same water (skin.js), so a splash comes up exactly where there is some
export function water(st, s, o, rain) { const r = st.relief ||= new Relief(st), h = r.at(s, o); for (const f of st.fords) if (Math.abs(s - f.s) < 8) { const i = Math.min(st.N - 2, s / 2 | 0), t = s / 2 - i, deep = f.y - st.Y[i] - (st.Y[i + 1] - st.Y[i]) * t - h; if (deep > .02) return Math.min(1.8, .6 + deep * 8); } return Math.min(1, r.water(s, o, h, rain) / .045); }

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
