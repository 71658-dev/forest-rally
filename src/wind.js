// The wind and the clouds. Gusts pass over the stage as broad waves, and trees, bushes and grass all bend to the same ones. The shadows of clouds drift along on the light of the sun (light.js).
export const BLOW = { value: 1 }; // how hard it blows: set for each weather
// at: x and z of a place. Which way the wind pushes there and how hard: little in a lull, 1 in a gust. Needs uT, the time
export const WIND = `uniform float uBlow; vec2 wind(vec2 at){ float a=dot(at,vec2(.83,.56)), b=dot(at,vec2(-.56,.83)), g=.5+.5*sin(a*.052-uT*.62+1.6*sin(b*.021+uT*.13)); g=g*g*(.78+.22*sin(a*.19-uT*1.9+b*.11)); return vec2(.83,.56)*(.16+.84*g)*uBlow; }
  // how far a tree of that height gives way at a part of it, 0 at the foot and 1 at the top: it leans with the wind and swings back in its own time
  vec2 sway(vec2 at,float high,float part){ float own=fract(at.x*.37+at.y*.71); return wind(at)*(.72+.6*sin(uT*(.9+.9*own)+own*40.))*part*part*high*.033; }
`;
export const blows = (x, z, t, out) => { const a = x * .83 + z * .56, b = x * -.56 + z * .83, q = .5 + .5 * Math.sin(a * .052 - t * .62 + 1.6 * Math.sin(b * .021 + t * .13)), g = q * q * (.78 + .22 * Math.sin(a * .19 - t * 1.9 + b * .11)), k = (.16 + .84 * g) * BLOW.value; out[0] = .83 * k; out[1] = .56 * k; return out; }; // the same for JavaScript

// 1 in full shade, 0 in the sun. The same sums for the shaders and for JavaScript, which dims by them what is not lit spot by spot. 1 of x or y is 36 m across the light.
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, { sin } = Math;
export const cloud = (x, y) => ss(.15, .5, sin(x + 1.3 * sin(y * .7 + .9)) * sin(y + 1.1 * sin(x * .8)) + .45 * sin(x * 2.3 + y * 1.1 + 1.5 * sin(y * 1.7)) * sin(y * 2.1 - x * .6));
export const CLOUD = 'float cloud(vec2 p){ return smoothstep(.15,.5,sin(p.x+1.3*sin(p.y*.7+.9))*sin(p.y+1.1*sin(p.x*.8))+.45*sin(p.x*2.3+p.y*1.1+1.5*sin(p.y*1.7))*sin(p.y*2.1-p.x*.6)); }\n';
