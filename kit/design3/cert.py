"""G'olib sertifikati (A4 landshaft). python3 kit/design3/cert.py spec.json out.jpg
spec: {"name":"Aziza Karimova","place":1,"subject":"Ingliz tili","score":"35 ball","date":"02.12.2026","test":"Ingliz tili: Present Simple"}"""
import json, sys, subprocess, pathlib, html as H
ROOT = pathlib.Path(__file__).resolve().parent
F = '/usr/share/fonts/opentype/inter/'
s = json.load(open(sys.argv[1])); out = pathlib.Path(sys.argv[2]).resolve()
logo = (ROOT.parent / 'design2' / 'logo.svg').read_text()
e = lambda x: H.escape(str(x))
medal = {1: ('#F5C518', 'I'), 2: ('#CFCFCF', 'II'), 3: ('#E0A36B', 'III')}[int(s['place'])]
css = f'''
@font-face{{font-family:I;font-weight:600;src:url(file://{F}Inter-SemiBold.otf)}}
@font-face{{font-family:I;font-weight:800;src:url(file://{F}Inter-ExtraBold.otf)}}
@font-face{{font-family:I;font-weight:900;src:url(file://{F}Inter-Black.otf)}}
*{{margin:0;padding:0;box-sizing:border-box}} body{{font-family:I}}
.c{{width:1080px;height:764px;position:relative;overflow:hidden;background:#fff;color:#141414}}
.band{{position:absolute;left:0;top:0;bottom:0;width:300px;background:radial-gradient(120% 80% at 80% 0%,#FF8A3D 0%,#EA5A0C 55%,#C9470A 100%);color:#fff}}
.band:after{{content:"";position:absolute;left:-160px;bottom:-160px;width:420px;height:420px;border-radius:50%;border:56px solid rgba(255,255,255,.1)}}
.logo{{position:absolute;left:40px;top:44px}} .logo svg{{width:74px;height:auto;display:block}}
.logo b{{display:block;font-weight:900;font-size:30px;margin-top:14px;line-height:1}} .logo i{{display:block;font-style:normal;font-weight:800;font-size:13px;letter-spacing:.2em;margin-top:6px}}
.medal{{position:absolute;left:70px;top:330px;width:160px;height:160px;border-radius:50%;background:{medal[0]};border:10px solid rgba(255,255,255,.85);display:grid;place-items:center;color:#141414}}
.medal b{{font-weight:900;font-size:60px;line-height:1}} .medal span{{display:block;font-weight:800;font-size:18px;text-align:center}}
.frame{{position:absolute;left:320px;top:20px;right:20px;bottom:20px;border:3px solid #F3E3D8;border-radius:24px}}
.body{{position:absolute;left:380px;right:70px;top:70px}}
.k{{font-weight:800;font-size:20px;letter-spacing:.32em;color:#EA5A0C}}
h1{{font-weight:900;font-size:92px;letter-spacing:-.03em;line-height:.95;margin-top:10px}}
.to{{font-weight:600;font-size:22px;color:#8a7a70;margin-top:34px}}
.n{{font-weight:900;font-size:56px;line-height:1.05;margin-top:8px;border-bottom:4px solid #EA5A0C;padding-bottom:14px}}
.t{{font-weight:600;font-size:24px;line-height:1.45;margin-top:22px}} .t b{{font-weight:800}}
.f{{position:absolute;left:380px;right:70px;bottom:62px;display:flex;justify-content:space-between;align-items:flex-end;font-size:20px}}
.f span{{font-weight:600;color:#8a7a70;display:block}} .f b{{font-weight:800;font-size:24px;display:block;margin-top:4px}}
'''
place = int(s['place'])
html = f'''<html><head><meta charset="utf-8"><style>{css}</style></head><body><div class="c" id="p">
<div class="band"><div class="logo">{logo}<b>REGISTON</b><i>ACADEMY FILIALI</i></div>
<div class="medal"><div><b>{place}</b><span>O‘RIN</span></div></div></div>
<div class="frame"></div>
<div class="body"><div class="k">REGISTON · UCHTEPA ACADEMY</div><h1>SERTIFIKAT</h1>
<div class="to">Ushbu sertifikat taqdim etiladi:</div><div class="n">{e(s["name"])}</div>
<div class="t"><b>{e(s["test"])}</b> haftalik testida <b>{place}-o‘rinni</b> egallagani uchun.<br>Natija: <b>{e(s["score"])}</b></div></div>
<div class="f"><div><span>Sana</span><b>{e(s["date"])}</b></div><div style="text-align:right"><span>Registon o‘quv markazi</span><b>Uchtepa Academy</b></div></div>
</div></body></html>'''
tmp = out.with_suffix('.html'); tmp.write_text(html)
subprocess.run(['node', str(ROOT / 'shot.js'), str(tmp), str(out)], check=True); tmp.unlink()
print('ok', out)
