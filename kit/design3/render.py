"""Suratsiz post rasmi (egasi tasdiqlagan uslub, 24-noyabr): to'q sariq fon, pill, ulkan sarlavha, oq kartochka.
Ishlatish:  python3 kit/design3/render.py spec.json out.jpg
spec turlari:
  {"type":"card","pill":"Ingliz tili · Beginner","title":"Qabul<br>ochiq","rows":[["Ustoz","..."],["Soati","14:00–15:30"]],
   "foot_left":"Birinchi dars bepul","foot_right":"+998 93 551 27 00"}
  {"type":"results","pill":"Rus tili","title":"Test<br>natijalari","count":3,
   "rows":[["Karimova A.","37.5 ball","1:22"],...], "foot":"Keyingi test: Payshanba, 19:30 — Matematika"}
"""
import json, sys, subprocess, pathlib, html as H
ROOT = pathlib.Path(__file__).resolve().parent
F = '/usr/share/fonts/opentype/inter/'
spec = json.load(open(sys.argv[1])); out = pathlib.Path(sys.argv[2]).resolve()
logo = (ROOT.parent / 'design2' / 'logo.svg').read_text()
e = lambda s: H.escape(str(s))
css = f'''
@font-face{{font-family:I;font-weight:600;src:url(file://{F}Inter-SemiBold.otf)}}
@font-face{{font-family:I;font-weight:800;src:url(file://{F}Inter-ExtraBold.otf)}}
@font-face{{font-family:I;font-weight:900;src:url(file://{F}Inter-Black.otf)}}
*{{margin:0;padding:0;box-sizing:border-box}} body{{font-family:I}}
.post{{width:1080px;height:1350px;position:relative;overflow:hidden;background:radial-gradient(120% 80% at 85% 0%,#FF8A3D 0%,#EA5A0C 55%,#C9470A 100%);color:#fff}}
.post:after{{content:"";position:absolute;right:-180px;top:120px;width:620px;height:620px;border-radius:50%;border:70px solid rgba(255,255,255,.08)}}
.brand{{position:absolute;left:72px;top:60px;display:flex;align-items:center;gap:16px}}
.brand svg{{width:78px;height:auto;display:block}} .brand b{{font-weight:900;font-size:36px;display:block;line-height:1}}
.brand i{{font-style:normal;font-weight:800;font-size:17px;letter-spacing:.2em;display:block;margin-top:6px}}
.pill{{position:absolute;left:72px;top:240px;background:#fff;color:#EA5A0C;font-weight:800;font-size:34px;padding:12px 30px;border-radius:999px}}
h1{{position:absolute;left:72px;top:320px;font-weight:900;font-size:{spec.get("title_size",160)}px;line-height:.9;letter-spacing:-.03em;text-transform:uppercase}}
.card{{position:absolute;left:72px;right:72px;top:{spec.get("card_top",720)}px;background:#fff;color:#141414;border-radius:36px;padding:16px 44px;box-shadow:0 30px 60px rgba(80,20,0,.25)}}
.r{{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:24px 0;border-bottom:2px solid #F3E3D8;font-size:32px}}
.r:last-child{{border-bottom:0}} .r span{{font-weight:600;color:#8a7a70}} .r b{{font-weight:800;text-align:right}}
.foot{{position:absolute;left:72px;right:72px;bottom:66px;display:flex;justify-content:space-between;align-items:center;font-weight:800;font-size:34px}}
.foot em{{font-style:normal;background:#F5C518;color:#141414;padding:12px 26px;border-radius:999px;font-size:30px}}
.cnt{{position:absolute;left:72px;top:600px;font-weight:800;font-size:36px}}
.w{{display:flex;align-items:center;gap:22px;padding:28px 0;border-bottom:2px solid #F3E3D8;font-size:38px}} .w:last-child{{border-bottom:0}}
.m{{width:64px;height:64px;border-radius:50%;background:#F5C518;display:grid;place-items:center;font-weight:900;font-size:34px;flex:none}}
.w:nth-child(2) .m{{background:#D9D9D9}} .w:nth-child(3) .m{{background:#E0A36B}}
.w b{{font-weight:800;flex:1}} .w em{{font-style:normal;font-weight:900;color:#EA5A0C}} .w i{{font-style:normal;font-weight:600;color:#8a7a70;font-size:30px;width:90px;text-align:right}}
.ctr{{position:absolute;left:72px;right:72px;bottom:66px;font-weight:800;font-size:34px;text-align:center}}
'''
head = f'<div class="brand"><span>{logo}</span><span><b>REGISTON</b><i>ACADEMY FILIALI</i></span></div><div class="pill">{e(spec["pill"])}</div><h1>{spec["title"]}</h1>'
if spec['type'] == 'card':
    rows = ''.join(f'<div class="r"><span>{e(a)}</span><b>{e(b)}</b></div>' for a, b in spec['rows'])
    body = f'<div class="card">{rows}</div><div class="foot"><em>{e(spec.get("foot_left",""))}</em><span>{e(spec.get("foot_right",""))}</span></div>'
else:
    rows = ''.join(f'<div class="w"><span class="m">{i+1}</span><b>{e(n)}</b><em>{e(p)}</em><i>{e(t)}</i></div>' for i, (n, p, t) in enumerate(spec['rows']))
    body = f'<div class="cnt">Qatnashdi: {spec["count"]} nafar</div><div class="card" style="top:680px">{rows}</div><div class="ctr">{e(spec.get("foot",""))}</div>'
html = f'<html><head><meta charset="utf-8"><style>{css}</style></head><body><div class="post" id="p">{head}{body}</div></body></html>'
tmp = out.with_suffix('.html'); tmp.write_text(html)
subprocess.run(['node', str(ROOT / 'shot.js'), str(tmp), str(out)], check=True)
tmp.unlink()
print('ok', out)
