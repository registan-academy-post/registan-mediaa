"""Yashirin raqam/so'z: chiziqlar ichiga yashiringan (o'zimiz yasaymiz, begona rasm emas).
python3 kit/design3/illusion.py "<yashirin matn>" out.png [qadam=14]"""
import sys
from PIL import Image, ImageDraw, ImageFont
txt, out = sys.argv[1], sys.argv[2]; step = int(sys.argv[3]) if len(sys.argv) > 3 else 14
W = H = 1000
F = '/usr/share/fonts/opentype/inter/Inter-Black.otf'
def stripes(sign):
    im = Image.new('L', (W, H), 255); d = ImageDraw.Draw(im)
    for k in range(-H, W + H, step):
        if sign > 0: d.line([(k, 0), (k + H, H)], fill=0, width=step // 2)
        else: d.line([(k, H), (k + H, 0)], fill=0, width=step // 2)
    return im
size = 620 if len(txt) <= 2 else int(1250 / len(txt))
mask = Image.new('L', (W, H), 0); md = ImageDraw.Draw(mask)
md.text((W / 2, H / 2), txt, font=ImageFont.truetype(F, size), fill=255, anchor='mm')
img = Image.composite(stripes(-1), stripes(1), mask)
img.convert('RGB').save(out); print('ok', out)
