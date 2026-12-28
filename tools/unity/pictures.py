"""Turns the game's WebP pictures into PNG or JPEG files that Unity can import, and works out the light from all around at dusk.
Use: python3 tools/unity/pictures.py <folder>"""
import os, sys
import numpy as np
from PIL import Image
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src'); OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
# Pictures that the browser game reads from the top are turned over, as Unity counts from the bottom.
TURN = {**{f'{n}{s}': 512 for n in ('road', 'stones', 'moss', 'leaves', 'ruts', 'floor') for s in ('', '_n')}, **dict.fromkeys(('rock', 'bale', 'house', 'timber', 'signs', 'props', 'carpaint_s', 'carpaint_r'))}
KEEP = ('trees_s', 'trees_n_s', 'trees2_s', 'trees2_n_s', 'cards_s', 'cards_n_s', 'shrubs_s', 'shrubs_n_s', 'planks', 'sky_dusk', 'hills')
for name in (*TURN, *KEEP):
    im = Image.open(f'{SRC}/{name}.webp')
    if TURN.get(name): im = im.resize((TURN[name],) * 2, Image.LANCZOS)
    if name in TURN: im = im.transpose(Image.FLIP_TOP_BOTTOM)
    if im.mode == 'RGBA': im.save(f'{OUT}/{name}.png')
    else: im.convert('RGB').save(f'{OUT}/{name}.jpg', quality=93, subsampling=0)
# Light from all around: the sky as the shader draws it, weighed by direction, as a mean and one slope along each axis (linear light)
lin = lambda h: np.array([((c / 255 + .055) / 1.055) ** 2.4 if c / 255 > .04045 else c / 255 / 12.92 for c in (h >> 16, h >> 8 & 255, h & 255)])
sun = np.array([-.70, .30, -.45]); sun /= np.linalg.norm(sun); t = np.asarray(Image.open(f'{SRC}/sky_dusk.webp').convert('RGB')) / 255.
n = 20000; k = np.arange(n) + .5; y = 1 - 2 * k / n; a = k * 2.399963; r = np.sqrt(1 - y * y); d = np.stack([np.cos(a) * r, y, np.sin(a) * r], 1)
az = np.arctan2(d[:, 0], -d[:, 2]) - np.arctan2(sun[0], -sun[2]); v = np.minimum(.5 - np.arcsin(d[:, 1]) / np.pi, .518) / .529; c = t[np.clip((v * t.shape[0]).astype(int), 0, t.shape[0] - 1), ((.5 + az / 2 / np.pi) % 1 * t.shape[1]).astype(int)]
c = c ** 1.6; c = c / (1 - c * .86) * .62 * np.array([1.08, .99, .92]); m = np.maximum(d @ sun, 0)[:, None]; c = c + lin(0xffc48e) * (m ** 90 * .30 + m ** 9 * .06)
s = np.clip((.13 - d[:, 1]) / .145, 0, 1)[:, None]; s = s * s * (3 - 2 * s) * .86; c = c * (1 - s) + lin(0xcfa888) * s; c = np.where(d[:, 1:2] < -.013, lin(0x4b3d2a), c)
mean = c.mean(0); slope = np.array([(c * d[:, i:i + 1]).mean(0) * 2 for i in range(3)]); print('mean', mean.round(4), 'x', slope[0].round(4), 'y', slope[1].round(4), 'z', slope[2].round(4))
for n_, h in (('sun', 0xffc48e), ('fog', 0xcfa888), ('sky', 0xb6c6dc), ('ground', 0x7a6348)): print(n_, lin(h).round(4))
