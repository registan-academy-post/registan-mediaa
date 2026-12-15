"""RAMKASIZ real-foto postlar, 8 xil kompozitsiya va shrift (egasi, 15-dek: "har bir postda shrift ham, joylashuv ham har xil bo'lsin,
odamlar ko'rganda vaau desin"). Rasm doim butun kartani (1080x1350) egallaydi, katta to'q sariq blok yo'q.
python3 kit/design3/render3.py spec.json out.jpg
spec: {"layout":"bottom|top|sticker|bebas|glass|outline|badge|strips", "img":"path.jpg", "pos":"center 40%",
       "pill":"..", "sub":"..", "title":"QATOR1<br>QATOR2", "chips":[".."], "badge":"204" (faqat badge), "title_size":N}
Navbat: log/posted.jsonl dagi oxirgi "layout" dan keyingisini oling — ketma-ket ikki post bir xil bo'lmasin.
Qoidalar: begona logo/watermark/odam yuzi yo'q; logo doim chap yuqorida (oq)."""
import json, sys, subprocess, pathlib, html as H
ROOT = pathlib.Path(__file__).resolve().parent
FD = ROOT.parent / 'fonts'
s = json.load(open(sys.argv[1])); out = pathlib.Path(sys.argv[2]).resolve()
logo = (ROOT.parent / 'design2' / 'logo.svg').read_text()
e = lambda x: H.escape(str(x))
O, Y, K = '#EA5A0C', '#F5C518', '#141414'
L = s.get('layout', 'bottom')
img = pathlib.Path(s['img']).resolve()
fonts = ''.join(f"@font-face{{font-family:{n};src:url(file://{FD}/{n}.ttf)}}" for n in
                ['Montserrat', 'Oswald', 'Unbounded', 'RussoOne', 'Rubik', 'Exo2', 'DelaGothicOne', 'BebasNeue', 'Manrope'])
F = '/usr/share/fonts/opentype/inter/'
ts = s.get('title_size')
chips = ''.join(f'<span>{e(c)}</span>' for c in s.get('chips', []))
title = s['title']
base = f'''{fonts}
@font-face{{font-family:I;font-weight:800;src:url(file://{F}Inter-ExtraBold.otf)}}
@font-face{{font-family:I;font-weight:900;src:url(file://{F}Inter-Black.otf)}}
*{{margin:0;padding:0;box-sizing:border-box}} body{{font-family:Manrope,"Noto Color Emoji"}}
.p{{width:1080px;height:1350px;position:relative;overflow:hidden;background:#000;color:#fff}}
.im{{position:absolute;inset:0;width:1080px;height:1350px;object-fit:cover;object-position:{s.get("pos","center")}}}
.brand{{position:absolute;left:64px;top:56px;display:flex;align-items:center;gap:16px;z-index:9;color:#fff;font-family:I}}
.brand svg{{width:74px;height:auto;display:block}} .brand svg path{{fill:#fff}}
.brand b{{font-weight:900;font-size:34px;display:block;line-height:1}}
.brand i{{font-style:normal;font-weight:800;font-size:16px;letter-spacing:.2em;display:block;margin-top:6px}}
.top{{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(0,0,0,.6),rgba(0,0,0,0))}}
.pill{{display:inline-block;font-family:Manrope;font-weight:800;font-size:30px;padding:12px 28px;border-radius:999px;background:{O};color:#fff}}
.sub{{font-family:Manrope;font-weight:700;font-size:36px;opacity:.95}}
.chips{{display:flex;gap:14px;flex-wrap:wrap}}
.chips span{{font-family:Manrope;font-weight:800;font-size:28px;padding:10px 24px;border-radius:999px}}
'''
brand = f'<div class="brand"><span>{logo}</span><span><b>REGISTON</b><i>ACADEMY FILIALI</i></span></div>'
head = f'<img class="im" src="file://{img}"><div class="top"></div>{brand}'

if L == 'bottom':   # Montserrat, pastki chap, katta soya
    css = f'''.sh{{position:absolute;inset:auto 0 0 0;height:780px;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.6) 40%,rgba(0,0,0,.9))}}
.t{{position:absolute;left:64px;right:64px;bottom:70px}} .sub{{margin-top:22px}}
h1{{font-family:Montserrat;font-weight:900;font-size:{ts or 128}px;line-height:.92;letter-spacing:-.02em;text-transform:uppercase;margin-top:10px}}
.bar{{width:120px;height:10px;background:{O};border-radius:6px;margin:26px 0}}
.chips span{{background:rgba(255,255,255,.15);border:2px solid rgba(255,255,255,.6);color:#fff}}'''
    body = f'<div class="sh"></div><div class="t"><span class="pill">{e(s["pill"])}</span><div class="sub">{e(s.get("sub",""))}</div><h1>{title}</h1><div class="bar"></div><div class="chips">{chips}</div></div>'
elif L == 'top':    # Oswald, matn tepada logodan keyin, ingichka baland harflar
    css = f'''.top{{height:820px;background:linear-gradient(180deg,rgba(0,0,0,.85),rgba(0,0,0,.55) 55%,rgba(0,0,0,0))}}
.t{{position:absolute;left:64px;right:64px;top:190px}}
h1{{font-family:Oswald;font-weight:700;font-size:{ts or 150}px;line-height:.95;text-transform:uppercase;letter-spacing:.01em;margin:18px 0 20px}}
.sub{{color:{Y};text-shadow:0 2px 12px rgba(0,0,0,.9)}} .chips{{position:absolute;left:64px;right:64px;bottom:64px}}
.chips span{{background:#fff;color:{K}}}'''
    body = f'<div class="t"><span class="pill">{e(s["pill"])}</span><h1>{title}</h1><div class="sub">{e(s.get("sub",""))}</div></div><div class="chips">{chips}</div>'
elif L == 'sticker':  # Unbounded, markazda qiya to'q sariq "stiker"
    css = f'''.dim{{position:absolute;inset:0;background:rgba(0,0,0,.28)}}
.st{{position:absolute;left:60px;right:60px;top:50%;transform:translateY(-50%) rotate(-4deg);background:{O};padding:46px 48px 52px;border-radius:28px;box-shadow:0 30px 80px rgba(0,0,0,.45)}}
h1{{font-family:Unbounded;font-weight:900;font-size:{ts or 104}px;line-height:.98;text-transform:uppercase;letter-spacing:-.02em}}
.st .sub{{margin-top:20px}} .pl{{position:absolute;left:64px;top:200px}} .pl .pill{{background:#fff;color:{O}}}
.chips{{position:absolute;left:64px;right:64px;bottom:70px;justify-content:center}} .chips span{{background:{Y};color:{K}}}'''
    body = f'<div class="dim"></div><div class="pl"><span class="pill">{e(s["pill"])}</span></div><div class="st"><h1>{title}</h1><div class="sub">{e(s.get("sub",""))}</div></div><div class="chips">{chips}</div>'
elif L == 'bebas':  # Bebas Neue, ulkan sarlavha, oq ichki ramka (jurnal muqovasi)
    css = f'''.fr{{position:absolute;inset:34px;border:4px solid rgba(255,255,255,.85);border-radius:8px;z-index:3}}
.sh{{position:absolute;inset:auto 0 0 0;height:700px;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.85))}}
.t{{position:absolute;left:70px;right:70px;bottom:80px;z-index:4}}
h1{{font-family:BebasNeue;font-weight:400;font-size:{ts or 230}px;line-height:.84;letter-spacing:.01em;text-transform:uppercase}}
.row{{display:flex;align-items:center;gap:20px;margin-bottom:14px}} .sub{{font-size:32px}}
.chips{{margin-top:22px}} .chips span{{background:transparent;border:3px solid {O};color:#fff}}'''
    body = f'<div class="sh"></div><div class="fr"></div><div class="t"><div class="row"><span class="pill">{e(s["pill"])}</span><span class="sub">{e(s.get("sub",""))}</span></div><h1>{title}</h1><div class="chips">{chips}</div></div>'
elif L == 'glass':  # Rubik, chap tomonda shisha panel, rasm o'ngda ochiq
    css = f'''.gl{{position:absolute;left:40px;top:180px;bottom:40px;width:560px;background:rgba(15,15,15,.55);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border:2px solid rgba(255,255,255,.25);border-radius:40px;padding:56px 48px;display:flex;flex-direction:column;justify-content:flex-end}}
h1{{font-family:Rubik;font-weight:900;font-size:{ts or 92}px;line-height:.98;text-transform:uppercase;margin:22px 0}}
.gl .chips{{flex-direction:column;align-items:flex-start;margin-top:26px}} .chips span{{background:{O};color:#fff}}
.ln{{width:90px;height:8px;background:{Y};border-radius:4px}}'''
    body = f'<div class="gl"><span class="pill" style="align-self:flex-start">{e(s["pill"])}</span><h1>{title}</h1><div class="ln"></div><div class="sub" style="margin-top:22px">{e(s.get("sub",""))}</div><div class="chips">{chips}</div></div>'
elif L == 'outline':  # Dela Gothic One, ichi bo'sh + to'la harflar aralash
    css = f'''.sh{{position:absolute;inset:auto 0 0 0;height:820px;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.75) 45%,rgba(0,0,0,.92))}}
.t{{position:absolute;left:64px;right:64px;bottom:76px}}
h1{{font-family:DelaGothicOne;font-weight:400;font-size:{ts or 118}px;line-height:1.02;text-transform:uppercase;margin:18px 0}}
h1 .o{{color:transparent;-webkit-text-stroke:3px #fff}} h1 .c{{color:{O}}}
.chips span{{background:#fff;color:{K}}}'''
    parts = title.split('<br>')
    t2 = '<br>'.join(f'<span class="{"o" if i % 2 == 0 else "c"}">{p}</span>' for i, p in enumerate(parts))
    body = f'<div class="sh"></div><div class="t"><span class="pill">{e(s["pill"])}</span><h1>{t2}</h1><div class="sub" style="margin-bottom:24px">{e(s.get("sub",""))}</div><div class="chips">{chips}</div></div>'
elif L == 'badge':  # Russo One, katta dumaloq nishon (raqam/kalit so'z) + pastki matn
    css = f'''.sh{{position:absolute;inset:auto 0 0 0;height:640px;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.88))}}
.bd{{position:absolute;right:60px;top:170px;width:300px;height:300px;border-radius:50%;background:{O};display:grid;place-items:center;text-align:center;box-shadow:0 0 0 14px rgba(234,90,12,.35),0 20px 60px rgba(0,0,0,.4);transform:rotate(8deg)}}
.bd b{{font-family:RussoOne;font-size:{s.get("badge_size",110)}px;line-height:1}} .bd small{{display:block;font-family:Manrope;font-weight:800;font-size:26px;margin-top:6px}}
.t{{position:absolute;left:64px;right:64px;bottom:72px}}
h1{{font-family:RussoOne;font-weight:400;font-size:{ts or 112}px;line-height:1;text-transform:uppercase;margin:16px 0 22px}}
.chips span{{background:rgba(255,255,255,.18);border:2px solid #fff;color:#fff}}'''
    body = f'<div class="sh"></div><div class="bd"><div><b>{e(s.get("badge","?"))}</b><small>{e(s.get("badge_sub",""))}</small></div></div><div class="t"><span class="pill">{e(s["pill"])}</span><h1>{title}</h1><div class="sub" style="margin-bottom:24px">{e(s.get("sub",""))}</div><div class="chips">{chips}</div></div>'
else:  # strips — Exo 2, har qator alohida rangli lenta ustida (Instagram uslubi)
    css = f'''.t{{position:absolute;left:0;right:64px;bottom:120px}}
.t .sub{{display:inline-block;background:{K};padding:12px 26px 12px 64px;font-size:34px;margin-bottom:14px}}
.ln{{display:block}} .ln span{{display:inline-block;font-family:Exo2;font-weight:900;font-style:normal;font-size:{ts or 112}px;line-height:1.08;text-transform:uppercase;padding:4px 30px 10px 64px;margin-bottom:10px}}
.ln:nth-child(odd) span{{background:{O};color:#fff}} .ln:nth-child(even) span{{background:#fff;color:{K}}}
.pl{{position:absolute;left:64px;top:200px}} .pl .pill{{background:#fff;color:{O}}}
.chips{{position:absolute;left:64px;bottom:48px}} .chips span{{background:{Y};color:{K}}}'''
    lines = ''.join(f'<div class="ln"><span>{p}</span></div>' for p in title.split('<br>'))
    body = f'<div class="pl"><span class="pill">{e(s["pill"])}</span></div><div class="t"><div class="sub">{e(s.get("sub",""))}</div><div>{lines}</div></div><div class="chips">{chips}</div>'

html = f'<html><head><meta charset="utf-8"><style>{base}{css}</style></head><body><div class="p" id="p">{head}{body}</div></body></html>'
tmp = out.with_suffix('.html'); tmp.write_text(html)
subprocess.run(['node', str(ROOT / 'shot.js'), str(tmp), str(out)], check=True); tmp.unlink()
print('ok', out)
