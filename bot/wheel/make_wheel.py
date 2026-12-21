"""Baraban animatsiyalari: har bir SEGMENT uchun bitta GIF (oxirida strelka o'sha segmentda to'xtaydi).
python3 bot/wheel/make_wheel.py  ->  bot/wheel/prize_<i>.gif, preview.png
21-dekabr (egasi): 9 segment — 50 000 vaucher 2 ta, 100 000 vaucher 1 ta (bloknot olib tashlandi). Har segment teng ehtimol
(worker.js PRIZES / KV `prizes` dagi w=1) — tartib shu P bilan BIR XIL bo'lishi shart."""
import math, pathlib
from PIL import Image, ImageDraw, ImageFont
V = "50 000\nvaucher"; V2 = "100 000\nvaucher"
P = [V, "Matematika\nkitoblari", V2, "Ingliz tili\nkitoblari", "UNO\nkartasi",
     V, "Coffee +\nshirinlik", "Mafia\nkartasi", "Maxsus\nsovg'a"]
OUT = pathlib.Path(__file__).parent
F = '/usr/share/fonts/opentype/inter/'
S = 720; C = S // 2; R = 320; n = len(P); seg = 360 / n
fnt = ImageFont.truetype(F + 'Inter-ExtraBold.otf', 23); big = ImageFont.truetype(F + 'Inter-Black.otf', 40)
O, D, Y = (234, 90, 12), (194, 65, 12), (250, 204, 21)
def fill(i): return Y if P[i] in (V, V2) else (O if i % 2 == 0 else (255, 255, 255))
def ink(i): return (120, 40, 0) if P[i] in (V, V2) else ((255, 255, 255) if i % 2 == 0 else D)
def wheel(angle):
    im = Image.new('RGB', (S, S), (255, 241, 230)); d = ImageDraw.Draw(im)
    d.ellipse([C-R-16, C-R-16, C+R+16, C+R+16], fill=D)
    for i in range(n):
        a0 = angle + i*seg - 90 - seg/2
        d.pieslice([C-R, C-R, C+R, C+R], a0, a0+seg, fill=fill(i), outline=D, width=3)
    for i in range(n):  # yozuv radius bo'ylab (markazdan tashqariga o'qiladi)
        a = angle + i*seg - 90; mid = math.radians(a)
        tx, ty = C + R*0.63*math.cos(mid), C + R*0.63*math.sin(mid)
        lab = Image.new('RGBA', (220, 70), (0, 0, 0, 0)); ld = ImageDraw.Draw(lab)
        ld.multiline_text((110, 35), P[i], font=fnt, fill=ink(i), anchor='mm', align='center', spacing=1)
        lab = lab.rotate(-a + (180 if math.cos(mid) < -0.01 else 0), resample=Image.BICUBIC, expand=True)
        im.paste(lab, (int(tx - lab.width/2), int(ty - lab.height/2)), lab)
    d.ellipse([C-56, C-56, C+56, C+56], fill=(255, 255, 255), outline=D, width=7)
    d.text((C, C), "R", font=big, fill=O, anchor='mm')
    d.polygon([(C-28, 6), (C+28, 6), (C, 70)], fill=(20, 20, 20))
    return im
if __name__ == '__main__':
    for k in range(n):
        final = -k*seg + 360*5          # k-segment tepada (strelka ostida) to'xtaydi
        frames, durs = [], []
        N = 56
        for f in range(N + 1):
            t = f / N; e = 1 - (1 - t) ** 3
            frames.append(wheel(final * e).quantize(colors=64, method=Image.Quantize.MEDIANCUT)); durs.append(40)
        durs[-1] = 4000
        frames[0].save(OUT / f'prize_{k}.gif', save_all=True, append_images=frames[1:], duration=durs, loop=0, optimize=True)
        print(k, (OUT / f'prize_{k}.gif').stat().st_size // 1024, 'KB')
    wheel(0).save(OUT / 'preview.png')
