// How the car that drives itself takes its corners: sideways, as rally drivers do on gravel. It is the car of a player who drives without the aid, with nothing but
// the wheel, the pedals and the handbrake to drive it with. What the car can do (sim.js) stays the same.
// Shortly before a corner a pull of the handbrake lets the tail step out. A sliding car uses all the grip there is, whatever its angle, so from then on the wheel, turned
// against the slide where needed, sets the angle, and the gas sets how tight the bend becomes: with more of it the car runs wide, with less it comes in.
// The numbers were found by letting the car drive both stages, dry and in rain, many thousand times, each time with a little more or less grip than it was told and also from
// a standstill anywhere on the way. What counted was the angle through the whole of each corner, no spin, and the car staying on the gravel.
import { speedPlan, MUD } from './sim.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, at = (list, i) => { const j = clamp(i | 0, 0, list.length - 2); return list[j] + (list[j + 1] - list[j]) * Math.min(1, i - j); }; // at: between two of the places, 2 m apart, for which the stage and the plan have numbers
const GRIP = 10.4; // m/s² to the side that a sliding car reaches on dry ground

export class Slide {
  constructor(st, grip = 1) { this.st = st; this.grip = grip; this.plan = speedPlan(st, 11.7 * grip, 3.7 * grip, 44); this.car = null; } // a little faster than the corners allow: starting to slide takes that off
  // What to do now, dt seconds after the last time, as step in sim.js takes it
  drive(c, dt) {
    if (this.car !== c) { this.car = c; this.hand = this.foot = false; this.t = 99; this.slip = 0; } // t: seconds since the handbrake was pulled or let go
    const { st } = this, here = c.s / 2, v = Math.hypot(c.w, c.u), slip = v > 3 && c.w > 0 ? Math.atan2(c.u, c.w) : 0, swing = (slip - this.slip) / dt; this.slip = slip; this.t += dt;
    // need: the part of the grip it takes to come to the line of the cars (stage.js) a little ahead, + to the left
    const to = here + 1.45 + v * .34, x = at(st.LX, to) - c.x, z = at(st.LZ, to) - c.z, need = clamp(2 * Math.sin(Math.atan2(-x, -z) - c.yaw + slip) / Math.hypot(x, z) * v * v / (GRIP * this.grip * (1 - MUD * c.wet)), -1.6, 1.6);
    // want: the angle for the bend that comes in a moment, 35 degrees for the tightest and none for a gentle one. out: how far the tail is out by now, and going: how fast it goes further
    const k = at(st.LK, here + v * .095), side = k < 0 ? -1 : 1, bend = Math.abs(k), want = 2.4 * Math.sqrt(bend) * clamp((bend - .004) / .004, 0, 1), out = slip * side, going = swing * side, tight = need * side;
    // The turn that the pull gives the car carries on after it, so it is let go early. Out of one corner straight into the next the tail swings across by itself, and needs no pull
    if (this.hand ? out + .18 * going > want * 1.2 || this.t > .8 || v < 6 : this.t > 3.2 && want > .14 && out + .32 * Math.max(0, going) < want * .85 && tight > .1 && v > 7 && c.air <= 0 && c.surf > .6) { this.hand = !this.hand; this.t = 0; }
    // on: 0 while the car rolls, 1 in a slide, where it may be a little faster than planned before the foot goes to the brake. Once there it stays until the car is slow enough, or the brake lights would flicker
    const over = v - at(this.plan, here + 2), on = clamp((out - .1) / .2, 0, 1), late = over - 2.5 * on, roll = clamp(.5 - over * .6, 0, 1), slide = clamp(3.11 - 2.8 * tight - 2.5 * (want - out) - .38 * Math.max(0, over), 0, 1); this.foot = !this.hand && late > (this.foot ? .05 : .83);
    // The angle comes before the way: too much of it is taken back at once, or the car spins, too little may wait. The faster the tail swings, the sooner the wheel goes against it, or it would swing out to the other side
    const miss = want * side - slip; return { steer: clamp(1.8 * clamp(need, -1, 1) + (miss * slip < 0 ? 2.8 : .48) * miss - .24 * swing, -1, 1), gas: this.hand ? .8 : roll + (slide - roll) * on, brake: this.foot ? clamp(.115 + .35 * late, 0, 1) : 0, hand: this.hand };
  }
}
