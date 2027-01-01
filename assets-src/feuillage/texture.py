# lumiere.png + relief.png → texture du jeu : R, V relief ; B lumière ; A découpe. Les bords sont étalés sous la transparence.
import sys, subprocess, numpy as np
from PIL import Image
d, sortie = sys.argv[1:3]
def lire(n):  # PNG 16 bits RGBA : Pillow le ramène à 8 bits, ImageMagick non.
    b = subprocess.run(['convert', f'{d}/{n}.png', '-depth', '16', '-endian', 'LSB', 'RGBA:-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, '<u2').reshape(-1, 1024, 4).astype(float) / 65535  # planches de 1024 de large
l, r = lire('lumiere'), lire('relief')
a = l[..., 3]; v = l[..., 0]
lo, hi = np.percentile(v[a > .9], [1, 99]); v = np.clip((v - lo) / (hi - lo), 0, 1)
print('lumière', lo, hi, 'moyenne', v[a > .9].mean(), 'couverture', (a[:, :512] > .5).mean(), (a[:, 512:] > .5).mean(), 'bords', a[:, 511:513].max(), a[0].max(), a[-1].max())
img = np.dstack([r[..., 0], r[..., 1], v]); plein = a > .5
img[~plein] = 0; c = img.copy(); p = plein.astype(float)
for _ in range(24):  # étale de 24 pixels
    vide = p == 0
    s = sum(np.roll(c * p[..., None], k, ax) for k, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1))); n = sum(np.roll(p, k, ax) for k, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)))
    ok = vide & (n > 0); c[ok] = s[ok] / n[ok][:, None]; p[ok] = 1
c[p == 0] = (.5, .6, .4)
Image.fromarray((np.dstack([c, a]) * 255 + .5).astype(np.uint8), 'RGBA').save(sortie, 'WEBP', quality=85, alpha_quality=90, exact=True, method=6)
