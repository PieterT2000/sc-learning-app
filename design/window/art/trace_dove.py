"""Traces Bernini's dove out of the photo: background cells are flooded from their warm amber glass,
what is left is the dove, and its painted feather lines become cuts in the metal."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
src = Image.open(sys.argv[1]).convert('RGB')
a = np.asarray(src).astype(float); r, g, b = a[..., 0], a[..., 1], a[..., 2]
lum = .3 * r + .59 * g + .11 * b
bar = lum < 95                                            # lead and dark paint
W, H = src.size
barD = np.asarray(Image.fromarray((bar * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 127
free = Image.fromarray(((~barD) * 255).astype(np.uint8)).copy()
warm = (b < r * .9) & ~bar
for y in range(0, H, 8):
    for x in range(0, W, 8):
        if warm[y, x] and free.getpixel((x, y)) == 255: ImageDraw.floodfill(free, (x, y), 100)
bg = np.asarray(free) == 100; print('bg', bg.mean())
notbg = Image.fromarray(((~bg) * 255).astype(np.uint8)).copy()
opened = notbg.filter(ImageFilter.MinFilter(21)).filter(ImageFilter.MaxFilter(21))   # drop the thin lead lines
o = opened.point(lambda v: 255 if v > 127 else 0).copy()
ImageDraw.floodfill(o, (W // 2, int(H * .42)), 128)
sil = np.asarray(o) == 128
pad = np.pad(~sil, 2, constant_values=True)
inv = Image.fromarray((pad * 255).astype(np.uint8)).copy(); ImageDraw.floodfill(inv, (0, 0), 0)
sil = sil | (np.asarray(inv)[2:-2, 2:-2] == 255)
print('sil', sil.mean())
Image.fromarray((np.asarray(o) == 128).astype(np.uint8) * 255).save('o_dbg.png')
from scipy import ndimage
lab, n = ndimage.label(sil); sizes = ndimage.sum(sil, lab, range(1, n + 1)); sil = lab == (np.argmax(sizes) + 1)
inner = np.asarray(Image.fromarray((sil * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(9))) > 127
cuts = np.asarray(Image.fromarray(((lum < 88) * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3))) > 127
raised = inner & ~cuts
lab, n = ndimage.label(raised); sizes = ndimage.sum(raised, lab, range(1, n + 1)); raised = np.isin(lab, np.nonzero(sizes >= 200)[0] + 1)
Image.fromarray((np.dstack([np.zeros_like(lum)] * 3 + [raised * 255.])).astype(np.uint8), 'RGBA').save('dbg.png')
out = np.zeros((H, W, 4), np.uint8); out[..., 3] = raised * 255
im = Image.fromarray(out); im = im.crop(im.getbbox()); im.save(sys.argv[2]); print(im.size)
v = Image.new('RGB', im.size, 'white'); v.paste((0, 0, 0), mask=im.split()[3]); v.thumbnail((1000, 1000)); v.save(sys.argv[3])
