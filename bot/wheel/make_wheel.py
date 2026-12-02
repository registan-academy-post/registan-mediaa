"""Baraban animatsiyalari: har bir sovg'a uchun bitta GIF (oxirida strelka o'sha sovg'ada to'xtaydi).
python3 bot/wheel/make_wheel.py  ->  bot/wheel/prize_<i>.gif"""
import math, pathlib
from PIL import Image, ImageDraw, ImageFont
P = ["Bloknot", "Kitoblar\nto'plami", "50 000\nvaucher", "Smart\nwatch", "100 000\nvaucher", "Maxsus\nsovg'a"]
OUT = pathlib.Path(__file__).parent
F = '/usr/share/fonts/opentype/inter/'
S = 560; C = S // 2; R = 240; n = len(P); seg = 360 / n
fnt = ImageFont.truetype(F + 'Inter-ExtraBold.otf', 26); big = ImageFont.truetype(F + 'Inter-Black.otf', 30)
cols = [(234, 90, 12), (255, 255, 255)]
def wheel(angle):
    im = Image.new('RGB', (S, S), (255, 241, 230)); d = ImageDraw.Draw(im)
    d.ellipse([C-R-14, C-R-14, C+R+14, C+R+14], fill=(194, 65, 12))
    for i in range(n):
        a0 = angle + i*seg - 90 - seg/2
        d.pieslice([C-R, C-R, C+R, C+R], a0, a0+seg, fill=cols[i % 2], outline=(194, 65, 12), width=3)
    for i in range(n):
        mid = math.radians(angle + i*seg - 90)
        tx, ty = C + R*0.62*math.cos(mid), C + R*0.62*math.sin(mid)
        lab = Image.new('RGBA', (200, 80), (0, 0, 0, 0)); ld = ImageDraw.Draw(lab)
        ld.multiline_text((100, 40), P[i], font=fnt, fill=(255, 255, 255) if i % 2 == 0 else (194, 65, 12), anchor='mm', align='center', spacing=2)
        lab = lab.rotate(-(angle + i*seg), resample=Image.BICUBIC, expand=True)
        im.paste(lab, (int(tx - lab.width/2), int(ty - lab.height/2)), lab)
    d.ellipse([C-46, C-46, C+46, C+46], fill=(255, 255, 255), outline=(194, 65, 12), width=6)
    d.text((C, C), "R", font=big, fill=(234, 90, 12), anchor='mm')
    d.polygon([(C-24, 8), (C+24, 8), (C, 62)], fill=(20, 20, 20))
    return im
for k in range(n):
    final = -k*seg + 360*5          # k-sovg'a tepada (strelka ostida) to'xtaydi
    frames, durs = [], []
    N = 56
    for f in range(N + 1):
        t = f / N; e = 1 - (1 - t) ** 3
        frames.append(wheel(final * e).quantize(colors=64, method=Image.Quantize.MEDIANCUT)); durs.append(40)
    durs[-1] = 4000
    frames[0].save(OUT / f'prize_{k}.gif', save_all=True, append_images=frames[1:], duration=durs, loop=0, optimize=True)
    print(k, (OUT / f'prize_{k}.gif').stat().st_size // 1024, 'KB')
wheel(-2*seg).save(OUT / 'preview.png')
