# The right glove, closed around the rim of the steering wheel, as a distance field: bones as long as those of a hand, flesh and cloth around them, melted together.
# Needs numpy only. Used by hands.py. Places are those of the wheel in src/cockpit.json: x to the right, y up, z towards the driver, in metres.
import numpy as np

AX = np.array([0, .407, .914]); UP = np.array([0, .914, -.407]); RIGHT = np.array([1., 0, 0]); MID = np.array([0, 0, .0045]); RIM, THICK = .1622, .0158; GRIP = np.radians(33)   # the rim: a ring around MID; the hand sits at GRIP

def ring(s, r, a):                      # s metres along the rim from the middle of the hand (upwards), r outwards from the middle of the rim, a towards the driver
    f = GRIP + s / RIM; return MID + (RIM + r) * (np.cos(f) * RIGHT + np.sin(f) * UP) + a * AX
def around(s, deg, r):                  # the same, but as an angle around the rim: 0 towards the driver, 90 outwards, 180 away from the driver, 270 inwards
    t = np.radians(deg); return ring(s, r * np.sin(t), r * np.cos(t))

# ---------- the bones: joints with the thickness of the finger there ----------
WRIST = [ring(-.016, .031, .101), ring(-.030, .038, .103), ring(-.043, .042, .104), ring(-.055, .042, .104)]     # four spots across the wrist, from the thumb to the little finger
FINGER = []                             # index, middle, ring, little: knuckle, two joints and the tip
for s0, s1, k, th, turn in ((.036, .031, .97, 1.00, 0), (.0125, .0115, 1.05, 1.03, 4), (-.0105, -.0085, .99, .98, 3), (-.0315, -.0270, .84, .87, -4)):
    a = 74 + turn; FINGER.append([(around(s0, a, .0385), .0128 * th), (around(s0 * .6 + s1 * .4, a + 80 * k, .0345), .0112 * th), (around(s1, a + 138 * k, .0278), .0101 * th), (around(s1, a + 187 * k, .0262), .0088 * th)])
THUMB = [(ring(-.004, .024, .086), .0165), (ring(.022, .006, .058), .0145), (ring(.046, -.003, .0345), .0118), (ring(.0705, -.0045, .0272), .0102)]

def cone(P, a, b, ra, rb):              # distance to a bone with flesh around it, thicker at one end; and how far along it
    d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t), t
def melt(a, b, k): h = np.clip(k - np.abs(a - b), 0, None) / k; return np.minimum(a, b) - h * h * h * k / 6

def body(P):                            # P: any number of places. The smooth hand without seams and folds
    palm = None
    for i in range(4):
        q = cone(P, WRIST[i], FINGER[i][0][0], .0165 if i in (0, 3) else .0175, .0135 if i < 3 else .0125)[0]; palm = q if palm is None else melt(palm, q, .016)
    palm = melt(palm, cone(P, ring(-.050, .034, .088), around(-.030, 40, .034), .0170, .0120)[0], .014)        # the heel of the hand, on the side of the little finger
    thumb = cone(P, THUMB[0][0], THUMB[1][0], .0185, .0160)[0]; palm = melt(palm, thumb, .018)
    palm = melt(palm, cone(P, THUMB[1][0], FINGER[0][0][0], .0100, .0095)[0], .014)                            # the web between thumb and index finger
    for j in (1, 2): thumb = melt(thumb, cone(P, THUMB[j][0], THUMB[j + 1][0], THUMB[j][1], THUMB[j + 1][1])[0], .006)
    out = melt(palm, thumb, .007); fingers = None
    for F in FINGER:
        f = None
        for j in range(3): q = cone(P, F[j][0], F[j + 1][0], F[j][1], F[j + 1][1])[0]; f = q if f is None else melt(f, q, .005)
        fingers = f if fingers is None else melt(fingers, f, .0018)                                            # fingers lie side by side: a crease stays between them
    return melt(out, fingers, .006)

END = np.array([.2075, .0915, .1530])   # where the arm goes on to
def rim(P): x, u, a = (P - MID) @ RIGHT, (P - MID) @ UP, (P - MID) @ AX; return np.hypot(np.hypot(x, u) - RIM, a) - THICK
_a = sum(WRIST) / 4; _d = END - _a; _d /= np.linalg.norm(_d); _s = WRIST[3] - WRIST[0]; _s = _s - (_s @ _d) * _d; _s /= np.linalg.norm(_s); _u = np.cross(_d, _s)
PIVOT = _a - .010 * _d; BEND = .8       # the wrist: there the end of the glove turns towards the arm, by so much of the way (the game does this, and sleeve.py starts from it)
def arm(P): q = P - _a; return q @ _d, q @ _s, q @ _u                                                             # along the arm from the wrist, across it (towards the little finger), and through it
def cuff(P):                            # the end of the glove, over the wrist and the sleeve of the suit: narrow where the strap holds it, open at its end
    t, x, y = arm(P); f = np.clip((t - .012) / .040, 0, 1); f = f * f * (3 - 2 * f); rx, ry = .0315 + .0060 * f, .0235 + .0088 * f; r = np.hypot(x / rx, y / ry); return np.maximum((r - 1) * np.minimum(rx, ry), np.maximum(-t - .010, t - LONG)), (r - 1) * np.minimum(rx, ry)
LONG = .056                             # length of the cuff

# ---------- what is sewn: seams, folds and the parts of different cloth ----------
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
_R = np.random.default_rng(5).random((32, 32, 32)).astype(np.float32)
def noise(P, cell):                     # a soft random field between 0 and 1
    q = P / cell + 64.5; i = np.floor(q).astype(int); f = (q - i).astype(np.float32); f = f * f * (3 - 2 * f); o = 0
    for k in range(8): b = [(k >> j) & 1 for j in range(3)]; o = o + _R[tuple((i[..., j] + b[j]) & 31 for j in range(3))] * np.prod([f[..., j] if b[j] else 1 - f[..., j] for j in range(3)], axis=0)
    return o
def line(P, pts):                       # distance to a line through some places
    return np.min([cone(P, np.asarray(a), np.asarray(b), 0, 0)[0] for a, b in zip(pts, pts[1:])], axis=0)

def bone(P):                            # nearest finger bone (0-11 fingers, 12-14 thumb), place along it 0-1, and how far around it: 1 on the outer side of the bend, -1 on the side of the rim
    best = np.full(P.shape[:-1], 9., np.float32); B = np.zeros(P.shape[:-1], np.int8); T = np.zeros(P.shape[:-1], np.float32); O = np.zeros(P.shape[:-1], np.float32)
    chains = [(i * 3 + j, F[j], F[j + 1]) for i, F in enumerate(FINGER) for j in range(3)] + [(12 + j, THUMB[j], THUMB[j + 1]) for j in range(3)]
    for n, (a, ra), (b, rb) in chains:
        d, t = cone(P, a, b, ra, rb); m = d < best; best[m] = d[m]; B[m] = n; T[m] = t[m]; c = a + t[m][..., None] * (b - a); w = P[m] - c; w /= np.linalg.norm(w, axis=-1, keepdims=True) + 1e-9
        out = c - MID; out = out - (out @ AX)[..., None] * AX; ax = out / np.linalg.norm(out, axis=-1, keepdims=True) * RIM + MID; h = c - ax; h /= np.linalg.norm(h, axis=-1, keepdims=True) + 1e-9; O[m] = (w * h).sum(-1)
    return best, B, T, O

def sewn(P):                            # P near the surface: how much higher the cloth lies there, and which cloth: 0 knitted back, 1 suede of the palm and fingertips, 2 red panel, 3 piping, 4 strap, 5 hem
    d, B, T, O = bone(P); t, x, y = arm(P); ang = np.arctan2(y, x); wob = noise(P, .011) - .5; fine = noise(P, .0042) - .5; h = .0011 * wob + .00035 * fine; kind = np.zeros(d.shape, np.int8); near = 1 - ss(.002, .007, d)
    # joints of the fingers: three or four folds across the outer side, and creases pressed together on the inner one
    j = np.minimum(np.abs(T - np.round(T)), 1.) * np.where(B < 12, .036, .032); mid = ((B < 12) & ((B % 3 > 0) | (T > .5)) & ~((B % 3 == 2) & (T > .5))) | ((B >= 12) & ((B > 12) | (T > .5)) & ~((B == 14) & (T > .5))); sign = np.where(T > .5, -1, 1) * j
    ribs = np.cos((sign + .0012 * wob) * 2 * np.pi / .0036) * (1 - ss(.0055, .0095, j)); h += near * mid * ribs * (.00042 * ss(.1, .6, O) + .0005 * ss(.0, -.5, O))
    h += near * .0006 * np.sin(T * 19 + 5 * wob + B * 1.7) * (1 - ss(.1, .7, np.abs(O))) * (1 - mid * (1 - ss(.006, .010, j)))                                   # slack cloth along the sides
    # the seams down both sides of every finger and the thumb, where the back meets the palm
    side = np.abs(O + .12) * .0105; seam = near * np.exp(-(side / .00075) ** 2); h += .00055 * seam; suede = near * ss(-.10, -.16, O); kind[(near > .5) & (O < -.12)] = 1
    # back of the hand: three seams from between the knuckles to the wrist, a padded panel across the knuckles
    K = [F[0][0] for F in FINGER]
    for a, b, w in ((K[0], K[1], .3), (K[1], K[2], .5), (K[2], K[3], .7)):
        m = (a + b) / 2; e = WRIST[0] * (1 - w) + WRIST[3] * w; e = m + (e - m) * .62; v = e - m; q = P - m; f = np.clip(q @ v / (v @ v), -.1, 1.1); n = np.cross(v, _s); n /= np.linalg.norm(n); c = np.cross(n, v); c /= np.linalg.norm(c); g = np.abs(q @ c); n = n * np.sign(n @ (m - MID)); up = q @ n > .004; r = np.exp(-(g / .0008) ** 2) * up * (1 - ss(.92, 1.0, f)) * ss(-.1, .02, f) * (t < -.014); h += .0006 * r - .0008 * np.exp(-(g / .003) ** 2) * up * (t < -.014) * (1 - ss(.9, 1.0, f)); kind[(r > .5)] = 3
    # folds where the thumb pulls at the hand and where the wrist bends
    w = np.linalg.norm(P - THUMB[0][0], axis=-1); h += .0010 * np.sin((w + .003 * wob) * 2 * np.pi / .0085) * np.exp(-((w - .030) / .012) ** 2) * (t < -.006) * (.35 + noise(P, .02))
    h += .0011 * np.sin((t + .0035 * wob + .0022 * np.sin(ang * 2)) * 2 * np.pi / .0068) * np.exp(-((t + .012) / .010) ** 2)
    # the strap, the hem and the ribs of the cuff
    st = (t > .000) & (t < .017); h += .0013 * ss(-.0006, .0006, t) * (1 - ss(.0164, .0176, t)); kind[st] = 4; edge = np.minimum(np.abs(t - .0012), np.abs(t - .0158)); h -= .00035 * st * np.exp(-(edge / .0004) ** 2)
    cu = t > .017; h += np.where(cu, .00030 * np.cos(ang * 60) * (1 - ss(LONG - .009, LONG - .007, t)) + .0013 * np.sin((t + .003 * np.sin(ang + .7) + .002 * wob) * 2 * np.pi / .0155) * (.45 + .55 * np.sin(ang * 1.5 + 1)) * ss(.017, .024, t) * (1 - ss(.040, .047, t)) + .0008 * ss(LONG - .0085, LONG - .0075, t), 0); kind[cu] = 0; kind[t > LONG - .008] = 5
    return h.astype(np.float32), kind
def glove(P, cloth=True):               # the whole glove; the rim presses into it
    c, e = cuff(P); f = melt(body(P), c, .010); f = -melt(-f, np.maximum(e + .0026, .021 - arm(P)[0]), .0016)    # hollow at its end: that is where the sleeve goes in
    if cloth: near = np.abs(f) < .004; h = np.zeros(f.shape, np.float32); h[near] = sewn(P[near])[0]; f = f - h
    return -melt(-f, rim(P) - .0004, .003)

# ---------- the arm behind it ----------
SHOULDER = np.array([.195, .035, .47]); UPPER, FORE = .29, .275   # as in src/cockpit.js
unit = lambda v: v / np.linalg.norm(v)
def turn(v, ax, a): return v * np.cos(a) + np.cross(ax, v) * np.sin(a) + ax * (ax @ v) * (1 - np.cos(a))

def joints(a):                          # the wheel turned by a: wrist, elbow, shoulder, and where the end of the glove points to (as Driver.move() in src/cockpit.js works it out)
    ax = unit(AX); h = turn(PIVOT, ax, a); s = SHOULDER; e = s - h; d = min(np.linalg.norm(e), (UPPER + FORE) * .995); e = unit(e); q = (d * d + FORE * FORE - UPPER * UPPER) / (2 * d); r = np.sqrt(max(0, FORE * FORE - q * q)); k = np.array([.55, -1, .1]); k = unit(k - e * (k @ e)); e = h + e * q + k * r; return h, e, s, unit(turn(_d, ax, a) * (1 - BEND) + unit(e - h) * BEND)
def tuck(p, a):                         # cloth of the sleeve (rows from the wrist up) that would stick out through the end of the glove is taken in, with the wheel turned by a
    h, _, _, out = joints(a); ax = unit(AX); d, s, u = (turn(v, ax, a) for v in (_d, _s, _u)); k = np.cross(d, out); n = np.linalg.norm(k); s, u = (turn(v, k / n, np.arctan2(n, d @ out)) if n > 1e-6 else v for v in (s, u))
    m = len(p) // 4; q = p[:m] - h; t = q @ out - .010; x, y = q @ s, q @ u; f = np.clip((t - .012) / .040, 0, 1); f = f * f * (3 - 2 * f); more = np.clip(t - LONG + .002, 0, None) * 1.5 - .0056; rx, ry = .0315 + .0060 * f + more, .0235 + .0088 * f + more
    r = np.hypot(x / rx, y / ry); w = np.where(r > .8, (.8 + .2 * np.tanh((r - .8) / .2)) / np.maximum(r, 1e-6), 1) - 1; o = p.copy(); o[:m] += (w * x)[..., None] * s + (w * y)[..., None] * u; return o
