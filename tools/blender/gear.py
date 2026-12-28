# The solid things that go with the cloth: the fan that keeps the arch up, poles for flags and banners, pegs.
#   blender -b --factory-startup -P tools/blender/gear.py -- <folder>      (or with the bpy module: python tools/blender/gear.py <folder>)      then: python tools/blender/pack.py <folder> cloth
# Each is one small shape without a picture: colour and how open a corner is to the sky come with its points. Places as in the game: y is up, metres.
import sys, os, json, math
import bpy  # brings mathutils and bmesh
import numpy as np
from mathutils import Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from shapes import Thing, RX, at, lin
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]; out = a[0]; os.makedirs(out, exist_ok=True)
G = {}
black, dark, steel, yellow, orange, red, white, navy, alu = map(lin, ('#1c1d1f', '#0c0d0e', '#8f949a', '#d9a512', '#e4571a', '#b3241a', '#d8d4c8', '#1a2440', '#a9adb2'))

t = Thing()  # the fan: a snail-shaped housing on a frame, the air goes in at the side and leaves towards -x, through a sleeve into the leg of the arch
S = [(.165 + .085 * (k / 16), math.radians(-90 + 360 * k / 16)) for k in range(17)]  # growing spiral
for z0, z1, col in ((-.11, .11, yellow),):
    rim = [(r * math.cos(w) + .0, .29 + r * math.sin(w)) for r, w in S]
    for k in range(16): (x0, y0), (x1, y1) = rim[k], rim[k + 1]; t.f.append(([(x0, y0, z1), (x0, y0, z0), (x1, y1, z0), (x1, y1, z1)], col))
    t.f.append(([(x, y, z1) for x, y in rim], col)); t.f.append(([(x, y, z0) for x, y in reversed(rim)], col)); (x0, y0), (x1, y1) = rim[-1], rim[0]; t.f.append(([(x0, y0, z1), (x0, y0, z0), (x1, y1, z0), (x1, y1, z1)], col))
for sd in (1, -1):
    m = at(0, .29, sd * .11) @ (RX if sd > 0 else RX @ Matrix.Rotation(math.pi, 4, 'X')); t.turn([(.150, 0), (.150, .018), (.126, .022), (.120, .004)], 16, m, [black, black, dark], (False, True))
    for r in (.045, .085): t.turn([(r, .012), (r, .020), (r - .010, .020), (r - .010, .012)], 12, m, steel, (False, False))
    for k in range(3): t.box(.24, .008, .008, at(0, .29, sd * .128) @ Matrix.Rotation(k * math.pi / 3, 4, 'Z'), steel)
t.turn([(.05, 0), (.05, .10), (.035, .115)], 10, at(0, .29, .125) @ RX, black)
t.box(.16, .19, .20, at(-.21, .145, 0), yellow, .012); t.box(.03, .22, .23, at(-.29, .145, 0), black, .006)  # the outlet
for z in (-.13, .13): t.tube([(-.26, .012, z), (.24, .012, z), (.27, .03, z)], .014, 6, black)
for x in (-.12, .15): t.box(.03, .10, .24, at(x, .06, 0), black, .004)
t.tube([(-.10, .45, 0), (-.08, .55, 0), (.08, .55, 0), (.10, .45, 0)], .011, 6, black)
ln = np.linspace(0, 1, 7); t.tube(np.stack([-.30 - .42 * ln, .145 + .10 * ln ** 1.5 + .02 * np.sin(ln * 9), .01 * np.sin(ln * 7)], -1), .098 + .020 * np.abs(np.sin(ln * 9.5)) + .02 * ln, 12, navy, False)
c = np.linspace(0, 1, 9); t.tube(np.stack([.10 + .5 * c, .012 + 0 * c, .12 + .16 * np.sin(c * 5) + .3 * c], -1), .008, 5, dark); G['fan'] = t.data(mud=.25)

t = Thing(); t.turn([(.021, -.12), (.021, 1.10)], 9, at(0, 0, 0), alu, (False, False)); t.turn([(.021, 1.098), (.031, 1.10), (.034, 1.135), (.026, 1.165), (.011, 1.178)], 9, at(0, 0, 0), orange, (True, True))  # a pole for a banner, with a cap so that nobody gets hurt
for y in (.24, .95): t.turn([(.0225, y - .012), (.026, y - .008), (.026, y + .008), (.0225, y + .012)], 9, at(0, 0, 0), black, (False, False)); t.box(.05, .010, .006, at(.045, y, 0), black)
G['post'] = t.data(mud=.45)

t = Thing(); b, arc, y0 = 2.15, .74, .75; w = np.linspace(0, math.pi / 2, 9)  # a flag pole: thinner towards the tip, bent over with the cloth (tools/blender/cloth.py)
path = [(0, -.1, 0), (0, .40, 0), (0, .75, 0), (0, 1.8, 0), *[(arc * (1 - math.cos(e)), y0 + b + arc * math.sin(e), 0) for e in w]]; r = np.interp([p[1] for p in path], [-.1, 3.7], [.019, .008]); t.tube(path, r, 8, [alu, alu, white, white, *[white] * 8])
t.turn([(.024, .02), (.034, .03), (.034, .36), (.026, .40)], 9, at(0, 0, 0), black); t.box(.34, .016, .05, at(0, .035, 0), black, .003); t.box(.05, .016, .34, at(0, .036, 0), black, .003)
for x, z in ((.14, 0), (-.14, 0), (0, .14), (0, -.14)): t.turn([(.007, -.05), (.007, .062), (.016, .062), (.016, .070)], 6, at(x, 0, z), steel)
G['flagpole'] = t.data(mud=.30)

t = Thing(); t.tube([(-.05, -.10, 0), (.02, .14, 0), (.035, .17, 0), (.055, .165, 0), (.06, .14, 0)], .009, 6, steel); G['peg'] = t.data(mud=.12)  # a tent peg, bent over at the top, holds the strap
json.dump(G, open(f'{out}/gear.json', 'w'), separators=(',', ':')); print('GEAR', {k: len(v['I']) // 3 for k, v in G.items()}, os.path.getsize(f'{out}/gear.json') >> 10, 'KB')
