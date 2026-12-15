"""Turli xil dizaynlar (egasi, 3-dekabr: "hamma postlar bir xil bo'lib qolyapti"). Har kuni navbat bilan almashtiring.
python3 kit/design3/render2.py spec.json out.jpg
Turlar:
 hero   — YORUG' fon, tepada katta to'q sariq doira ichida rasm (emoji yoki "photo": cutout PNG), pastda to'q sariq blok:
          pill -> kichik qator (sub) -> ulkan sarlavha. {"type":"hero","emoji":"🧊","photo":null,"pill":"..","sub":"..","title":"Break<br>the ice","chips":["..",".."]}
 poster — OQ fon, chapda katta to'q sariq sarlavha, emoji bilan ro'yxat. {"type":"poster","pill":"..","title":"..","items":[["📖","matn"],...],"foot":".."}
 split  — yuqori yarmi to'q sariq + ulkan raqam/so'z, pastki yarmi oq kartochka. {"type":"split","big":"4","bigsub":"qadam","pill":"..","title":"..","rows":[["..",".."]]}
 puzzle — oq fon, savol, katta rasm (illusion.py yoki chizma), pastda variantlar. {"type":"puzzle","pill":"..","title":"..","img":"path.png","options":["41","47","74"],"sub":"Javobni izohda yozing!"}
 quote  — och sariq fon, katta qo'shtirnoq, iqtibos va muallif. {"type":"quote","pill":"..","text":"..","author":"..","sub":".."}
 full   — RAMKASIZ (egasi, 15-dek): rasm butun kartani egallaydi, pastda qora soya ustida oq yozuv, to'q sariq faqat yorliq/chiziq.
          {"type":"full","img":"path.jpg","pos":"center","pill":"..","sub":"..","title":"..","chips":[".."]}
 photo  — yuqori ~60% real foto (Pinterest: kit/design3/pinterest.js, egasi 14-dek), oq logo, pastda to'q sariq blok.
          {"type":"photo","img":"path.jpg","pos":"center","pill":"..","sub":"..","title":"..","chips":[".."]}
Hech qachon begona/AI odam surati ishlatilmaydi; photo faqat egasi bergan real surat (masalan kit/design2/photos/johns_cut.png)."""
import json, sys, subprocess, pathlib, html as H
ROOT = pathlib.Path(__file__).resolve().parent
F = '/usr/share/fonts/opentype/inter/'
s = json.load(open(sys.argv[1])); out = pathlib.Path(sys.argv[2]).resolve()
logo = (ROOT.parent / 'design2' / 'logo.svg').read_text()
e = lambda x: H.escape(str(x))
O, O2, Y, K = '#EA5A0C', '#C9470A', '#F5C518', '#141414'
css = f'''
@font-face{{font-family:I;font-weight:600;src:url(file://{F}Inter-SemiBold.otf)}}
@font-face{{font-family:I;font-weight:800;src:url(file://{F}Inter-ExtraBold.otf)}}
@font-face{{font-family:I;font-weight:900;src:url(file://{F}Inter-Black.otf)}}
*{{margin:0;padding:0;box-sizing:border-box}} body{{font-family:I,"Noto Color Emoji"}}
.p{{width:1080px;height:1350px;position:relative;overflow:hidden}}
.brand{{position:absolute;left:64px;top:56px;display:flex;align-items:center;gap:16px;z-index:5}}
.brand svg{{width:74px;height:auto;display:block}} .brand b{{font-weight:900;font-size:34px;display:block;line-height:1}}
.brand i{{font-style:normal;font-weight:800;font-size:16px;letter-spacing:.2em;display:block;margin-top:6px}}
.pill{{display:inline-block;font-weight:800;font-size:32px;padding:12px 28px;border-radius:999px}}
.em{{font-family:"Noto Color Emoji"}}
/* hero */
.hero{{background:linear-gradient(180deg,#FFF6EF 0%,#FFE7D6 100%)}} .hero .brand{{color:{O}}} .hero .brand svg path{{fill:{O}}}
.hero .circ{{position:absolute;left:50%;top:150px;transform:translateX(-50%);width:640px;height:640px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#FF9A52,{O} 60%,{O2})}}
.hero .ring{{position:absolute;left:50%;top:110px;transform:translateX(-50%);width:720px;height:720px;border-radius:50%;border:4px dashed rgba(234,90,12,.35)}}
.hero .vis{{position:absolute;left:0;right:0;top:250px;text-align:center;font-size:330px;line-height:1}}
.hero .ph{{position:absolute;left:50%;bottom:470px;transform:translateX(-50%);height:760px}}
.hero .blk{{position:absolute;left:0;right:0;bottom:0;height:540px;background:{O};color:#fff;padding:50px 64px;border-radius:56px 56px 0 0}}
.hero .pill{{background:#fff;color:{O}}} .hero .sub{{font-weight:800;font-size:34px;margin-top:24px;opacity:.95}}
.hero h1{{font-weight:900;font-size:{s.get("title_size",120)}px;line-height:.9;letter-spacing:-.03em;text-transform:uppercase;margin-top:16px}}
.chips{{display:flex;gap:14px;flex-wrap:wrap;margin-top:26px}}
.chips span{{background:{Y};color:{K};font-weight:800;font-size:27px;padding:10px 22px;border-radius:999px}}
/* poster */
.poster{{background:#fff;color:{K}}} .poster .brand{{color:{O}}} .poster .brand svg path{{fill:{O}}}
.poster:before{{content:"";position:absolute;right:-220px;top:-220px;width:620px;height:620px;border-radius:50%;background:#FFE7D6}}
.poster .pill{{position:absolute;left:64px;top:200px;background:{O};color:#fff}}
.poster h1{{position:absolute;left:64px;right:64px;top:280px;font-weight:900;font-size:{s.get("title_size",118)}px;line-height:.92;letter-spacing:-.03em;text-transform:uppercase;color:{O}}}
.poster ul{{position:absolute;left:64px;right:64px;top:{s.get("list_top",600)}px;list-style:none}}
.poster li{{display:flex;gap:26px;align-items:center;padding:24px 0;border-bottom:3px solid #F3E3D8;font-weight:800;font-size:36px;line-height:1.2}}
.poster li .em{{font-size:58px;width:84px;height:84px;flex:none;display:grid;place-items:center;background:#FFF1E7;border-radius:24px}}
.poster .ft{{position:absolute;left:0;right:0;bottom:0;height:120px;background:{O};color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 64px;font-weight:800;font-size:32px}}
/* split */
.split{{background:{O};color:#fff}} .split .brand svg path{{fill:#fff}}
.split .big{{position:absolute;left:64px;top:150px;font-weight:900;font-size:430px;line-height:1;letter-spacing:-.05em}}
.split .bigsub{{position:absolute;left:80px;top:560px;font-weight:900;font-size:56px;text-transform:uppercase;color:{Y}}}
.split .pill{{position:absolute;right:64px;top:200px;background:#fff;color:{O}}}
.split h1{{position:absolute;right:64px;top:290px;width:480px;text-align:right;font-weight:900;font-size:76px;line-height:.95;text-transform:uppercase}}
.split .card{{position:absolute;left:0;right:0;bottom:0;height:640px;background:#fff;color:{K};border-radius:56px 56px 0 0;padding:40px 64px}}
.split .r{{display:flex;gap:24px;align-items:center;padding:22px 0;border-bottom:3px solid #F3E3D8;font-size:34px}} .split .r:last-child{{border:0}}
.split .r .n{{width:70px;height:70px;border-radius:50%;background:{O};color:#fff;font-weight:900;font-size:34px;display:grid;place-items:center;flex:none}}
.split .r b{{font-weight:800;display:block}} .split .r div span{{font-weight:600;color:#7a6a60;font-size:28px;display:block;margin-top:4px}}
/* puzzle */
.puzzle{{background:{s.get("bg","#fff")};color:{K}}} .puzzle .brand{{color:{O}}}
.puzzle .pill{{position:absolute;left:64px;top:170px;background:{O};color:#fff}}
.puzzle h1{{position:absolute;left:64px;right:64px;top:240px;font-weight:900;font-size:{s.get("title_size",72)}px;line-height:1;letter-spacing:-.02em;text-transform:uppercase}}
.puzzle .im{{position:absolute;left:115px;top:{s.get("img_top",420)}px;width:850px;height:{s.get("img_h",640)}px;object-fit:cover;border-radius:28px;border:6px solid {K}}}
.puzzle .ops{{position:absolute;left:64px;right:64px;bottom:140px;display:flex;gap:24px}}
.puzzle .ops span{{flex:1;text-align:center;border:5px solid {K};border-radius:28px;padding:18px 0;font-weight:900;font-size:52px;background:#fff}}
.puzzle .s{{position:absolute;left:0;right:0;bottom:0;height:110px;background:{O};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:36px}}
/* photo */
.photo{{background:{O};color:#fff}} .photo .brand{{color:#fff}} .photo .brand svg path{{fill:#fff}}
.photo .im{{position:absolute;left:0;top:0;width:1080px;height:{s.get("img_h",880)}px;object-fit:cover;object-position:{s.get("pos","center")}}}
.photo .sh{{position:absolute;left:0;top:0;right:0;height:300px;background:linear-gradient(180deg,rgba(0,0,0,.55),rgba(0,0,0,0))}}
.photo .blk{{position:absolute;left:0;right:0;bottom:0;min-height:{1350-s.get("img_h",880)+60}px;background:{O};padding:46px 64px 56px;border-radius:56px 56px 0 0}}
.photo .pill{{background:#fff;color:{O}}} .photo .sub{{font-weight:800;font-size:34px;margin-top:20px;opacity:.95}}
.photo h1{{font-weight:900;font-size:{s.get("title_size",104)}px;line-height:.92;letter-spacing:-.03em;text-transform:uppercase;margin-top:12px}}
/* full */
.full{{background:#000;color:#fff}} .full .brand{{color:#fff}} .full .brand svg path{{fill:#fff}}
.full .im{{position:absolute;inset:0;width:1080px;height:1350px;object-fit:cover;object-position:{s.get("pos","center")}}}
.full .sh{{position:absolute;left:0;top:0;right:0;height:280px;background:linear-gradient(180deg,rgba(0,0,0,.6),rgba(0,0,0,0))}}
.full .bot{{position:absolute;left:0;right:0;bottom:0;height:{s.get("shade",760)}px;background:linear-gradient(180deg,rgba(0,0,0,0) 0%,rgba(0,0,0,.55) 35%,rgba(0,0,0,.88) 100%)}}
.full .txt{{position:absolute;left:64px;right:64px;bottom:70px}}
.full .pill{{background:{O};color:#fff}} .full .sub{{font-weight:800;font-size:36px;margin-top:22px;opacity:.95}}
.full h1{{font-weight:900;font-size:{s.get("title_size",132)}px;line-height:.9;letter-spacing:-.03em;text-transform:uppercase;margin-top:12px;text-shadow:0 4px 24px rgba(0,0,0,.35)}}
.full .bar{{width:120px;height:10px;background:{O};border-radius:6px;margin-top:26px}}
.full .chips span{{background:rgba(255,255,255,.16);color:#fff;border:2px solid rgba(255,255,255,.55)}}
/* quote */
.quote{{background:linear-gradient(160deg,#FFF3C4,#FFD86B);color:{K}}} .quote .brand{{color:{K}}}
.quote .pill{{position:absolute;left:64px;top:210px;background:{K};color:#fff}}
.quote .q{{position:absolute;left:44px;top:250px;font-weight:900;font-size:420px;line-height:1;color:{O}}}
.quote .t{{position:absolute;left:64px;right:64px;top:560px;font-weight:900;font-size:{s.get("text_size",72)}px;line-height:1.05;letter-spacing:-.02em}}
.quote .a{{position:absolute;left:64px;bottom:250px;font-weight:800;font-size:38px;color:{O2}}}
.quote .s{{position:absolute;left:0;right:0;bottom:0;height:190px;background:{O};color:#fff;padding:40px 64px;font-weight:800;font-size:34px;line-height:1.3}}
'''
def brand(): return f'<div class="brand"><span>{logo}</span><span><b>REGISTON</b><i>ACADEMY FILIALI</i></span></div>'
t = s['type']
if t == 'hero':
    vis = (f'<img class="ph" src="file://{(ROOT.parent.parent / s["photo"]).resolve()}">' if s.get('photo')
           else f'<div class="vis em">{e(s.get("emoji","⭐"))}</div>')
    chips = ''.join(f'<span>{e(c)}</span>' for c in s.get('chips', []))
    body = f'<div class="p hero" id="p">{brand()}<div class="ring"></div><div class="circ"></div>{vis}<div class="blk"><span class="pill">{e(s["pill"])}</span><div class="sub">{e(s.get("sub",""))}</div><h1>{s["title"]}</h1><div class="chips">{chips}</div></div></div>'
elif t == 'poster':
    items = ''.join(f'<li><span class="em">{e(a)}</span><span>{e(b)}</span></li>' for a, b in s['items'])
    body = f'<div class="p poster" id="p">{brand()}<span class="pill">{e(s["pill"])}</span><h1>{s["title"]}</h1><ul>{items}</ul><div class="ft"><span>{e(s.get("foot","Birinchi dars bepul"))}</span><span>+998935512700</span></div></div>'
elif t == 'split':
    rows = ''.join(f'<div class="r"><span class="n">{i+1}</span><div><b>{e(a)}</b><span>{e(b)}</span></div></div>' for i, (a, b) in enumerate(s['rows']))
    body = f'<div class="p split" id="p">{brand()}<div class="big">{e(s["big"])}</div><div class="bigsub">{e(s.get("bigsub",""))}</div><span class="pill">{e(s["pill"])}</span><h1>{s["title"]}</h1><div class="card">{rows}</div></div>'
elif t == 'puzzle':
    ops = ''.join(f'<span>{e(o)}</span>' for o in s.get('options', []))
    body = f'<div class="p puzzle" id="p">{brand()}<span class="pill">{e(s["pill"])}</span><h1>{s["title"]}</h1><img class="im" src="file://{pathlib.Path(s["img"]).resolve()}"><div class="ops">{ops}</div><div class="s">{e(s.get("sub",""))}</div></div>'
elif t == 'photo':
    chips = ''.join(f'<span>{e(c)}</span>' for c in s.get('chips', []))
    body = f'<div class="p photo" id="p"><img class="im" src="file://{pathlib.Path(s["img"]).resolve()}"><div class="sh"></div>{brand()}<div class="blk"><span class="pill">{e(s["pill"])}</span><div class="sub">{e(s.get("sub",""))}</div><h1>{s["title"]}</h1><div class="chips">{chips}</div></div></div>'
elif t == 'full':
    chips = ''.join(f'<span>{e(c)}</span>' for c in s.get('chips', []))
    body = f'<div class="p full" id="p"><img class="im" src="file://{pathlib.Path(s["img"]).resolve()}"><div class="sh"></div><div class="bot"></div>{brand()}<div class="txt"><span class="pill">{e(s["pill"])}</span><div class="sub">{e(s.get("sub",""))}</div><h1>{s["title"]}</h1><div class="bar"></div><div class="chips">{chips}</div></div></div>'
else:
    body = f'<div class="p quote" id="p">{brand()}<span class="pill">{e(s["pill"])}</span><div class="q">“</div><div class="t">{e(s["text"])}</div><div class="a">— {e(s["author"])}</div><div class="s">{e(s.get("sub",""))}</div></div>'
html = f'<html><head><meta charset="utf-8"><style>{css}</style></head><body>{body}</body></html>'
tmp = out.with_suffix('.html'); tmp.write_text(html)
subprocess.run(['node', str(ROOT / 'shot.js'), str(tmp), str(out)], check=True); tmp.unlink()
print('ok', out)
