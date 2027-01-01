# Makes the small first version (name_0.webp) of the pictures that src/detail.js replaces with the full ones later:
#   python tools/starters.py [names]     (again whenever one of these pictures has changed; without names it makes all of them)
from PIL import Image
import os, sys
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src')
SMALL = {'trees': (1 / 3, 45), 'trees_n': (1 / 4, 40), 'trees2': (1 / 3, 45), 'trees2_n': (1 / 4, 40), 'shrubs': (1 / 3, 45), 'shrubs_n': (1 / 4, 40), 'cards': (1 / 2, 45), 'cards_n': (1 / 4, 40), 'people': (1 / 3, 50), 'people_n': (1 / 4, 45), 'rock': (1 / 4, 50), 'rock_n': (1 / 4, 50), 'timber': (1 / 4, 50), 'timber_n': (1 / 4, 50), 'cloth_n': (1 / 4, 60), 'signs': (1 / 4, 60), 'signs_n': (1 / 4, 60), 'house': (1 / 4, 50), 'house_n': (1 / 4, 50), 'bale': (1 / 4, 50), 'bale_n': (1 / 2, 50)}
for k in 'road stones moss leaves dry floor wetmud cliff'.split(): SMALL[k] = (1 / 2, 45); SMALL[k + '_n'] = (1 / 4, 45)
for k in 'dusk night fog rain'.split(): SMALL['sky_' + k] = (1 / 4, 70)
for k in 'forest mountain'.split(): SMALL['hills_' + k] = (1 / 4, 60); SMALL[f'hills_{k}_d'] = (1 / 4, 50)
total = 0
for name, (part, quality) in SMALL.items():
    if sys.argv[1:] and name not in sys.argv[1:]: continue
    i = Image.open(os.path.join(SRC, name + '.webp')); size = [max(4, round(x * part / 4) * 4) for x in i.size]; to = os.path.join(SRC, name + '_0.webp') # sides that divide by 4 can be packed, see squeeze.js
    i.resize(size, Image.LANCZOS).save(to, 'webp', quality=quality, alpha_quality=60, method=6); total += os.path.getsize(to)
print(f'{len(sys.argv[1:]) or len(SMALL)} pictures, {total / 1e6:.2f} MB')
