// What the car does to the ground around it: it keeps the light of the sky from what is under it, it presses the grass down,
// and its rear lights shine on the road.
import * as T from 'three';

// Rear lights: x and z of the point between them, and the way the back of the car looks; how bright they are. All the rest finds its place from them too.
export const TAIL = { value: new T.Vector4(1e6, 0, 0, 1) }, TAILS = { value: 0 };
const REAR = 2.1; // metres from the middle of the car to its rear lights
const HID = { value: null }, DOWN = { value: new T.Vector2(0, 1) }; // how much of the sky the car hides from the ground, as a picture; x: 1 on the ground, less in a jump, y: metres behind the car until the grass stands up again

// Rays from every spot against five boxes: the lower and the upper part of the car and its wheels. One half is worked out and the other mirrored.
const w = 48, h = 96, W = 3.4, H = 6;
export function hides(wheels) {
  const RAYS = 128, box = [[-.92, .17, -2.1, .92, .85, 2.05], [-.68, .85, -1.1, .68, 1.42, 1.7], ...wheels.map(o => [o.x - .11, 0, o.z - .22, o.x + .11, .6, o.z + .22])], dir = Array.from({ length: RAYS }, (_, i) => { const r = Math.sqrt((i + .5) / RAYS), a = i * 2.399963; return [Math.cos(a) * r, Math.sqrt(1 - r * r), Math.sin(a) * r]; }), d = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w / 2; i++) { const x = ((i + .5) / w - .5) * W, z = ((j + .5) / h - .5) * H; let hid = 0; for (const [a, b, c] of dir) for (const q of box) { let n = (q[1] - .01) / b, f = (q[4] - .01) / b; const x1 = (q[0] - x) / a, x2 = (q[3] - x) / a, z1 = (q[2] - z) / c, z2 = (q[5] - z) / c; n = Math.max(n, 0, Math.min(x1, x2), Math.min(z1, z2)); f = Math.min(f, Math.max(x1, x2), Math.max(z1, z2)); if (n < f) { hid++; break; } }
    d[j * w + i] = d[j * w + w - 1 - i] = 255 * .97 * hid / RAYS * Math.min(1, i / 5, j / 8, (h - 1 - j) / 8); }
  const t = HID.value = new T.DataTexture(d, w, h, T.RedFormat); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
}
// Each picture: up: metres from the wheels to the ground, v: metres per second
export function stands(up, v) { DOWN.value.set(Math.max(0, 1 - up) ** 2, 1.5 + Math.abs(v) * .3); }

export const GROUND = { uTail: TAIL, uTailI: TAILS, tHid: HID, uDown: DOWN };
// at: x and z of the spot. Gives metres behind the rear lights, and to the side.
const PLACE = 'uniform vec4 uTail; uniform vec2 uDown; vec2 byCar(vec2 at){ at-=uTail.xy; return vec2(dot(at,uTail.zw),dot(at,vec2(uTail.w,-uTail.z))); }\n';
export const PARS = PLACE + 'uniform float uTailI; uniform sampler2D tHid;\n';
export const LIGHTS = at => `{ vec2 e=byCar(${at}); if(uTailI>0.&&e.x>-.4&&dot(e,e)<64.){ vec2 k=e.xx*e.xx+vec2(e.y-.62,e.y+.62)*vec2(e.y-.62,e.y+.62)+.62; vec2 l=1./(k*sqrt(k)); reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,.045,.02)*(l.x+l.y)*uTailI*smoothstep(-.4,.8,e.x)*(1.-dot(e,e)/64.); } }\n`;
export const SHADE = at => `{ vec2 e=byCar(${at}); e=vec2(e.y,e.x+${REAR})/vec2(${W},${H.toFixed(1)})+.5; if(uDown.x>0.&&e.x>0.&&e.x<1.&&e.y>0.&&e.y<1.){ float hid=1.-uDown.x*textureLod(tHid,e,0.).r; reflectedLight.indirectDiffuse*=hid*sqrt(hid); reflectedLight.indirectSpecular*=hid*sqrt(hid); reflectedLight.directDiffuse*=.4+.6*hid; reflectedLight.directSpecular*=hid; } }\n`;

// Grass and shrubs under the car lie flat, and rise again behind it. For the corners of what has its foot at a spot: the part of its height that is left.
export const PRESS = { uTail: TAIL, uDown: DOWN };
export const PRESSED = PLACE + `float stands(vec2 at){ vec2 e=byCar(at); return 1.-.88*step(.9,uDown.x)*smoothstep(1.3,.95,abs(e.y))*smoothstep(${(-2 * REAR - .5).toFixed(1)},${(-2 * REAR).toFixed(1)},e.x)*smoothstep(uDown.y,0.,e.x); }\n`;
