"""Test natijalari: KV dan HAQIQIY natijalarni oladi, rasm (render.py) va caption yasaydi.
python3 kit/design3/results.py <quiz_id> "<Pill>" "<SARLAVHA — NATIJALAR>" "<Keyingi test: Payshanba, 19:30 — Matematika>" <out.jpg> <out_caption.json>
Cloudflare token muhitda (proxy) saqlangan. Hech qachon soxta qatnashchi qo'shma."""
import json, sys, subprocess, pathlib
qid, pill, title, nxt, out, capout = sys.argv[1:7]
def cf(path):
    return json.loads(subprocess.run(['curl', '-sS', 'https://api.cloudflare.com/client/v4/' + path], capture_output=True, text=True).stdout)
acc = cf('accounts')['result'][0]['id']
ns = [n['id'] for n in cf(f'accounts/{acc}/storage/kv/namespaces')['result'] if n['title'] == 'registan-test-kv'][0]
quiz = json.loads(subprocess.run(['curl', '-sS', f'https://api.cloudflare.com/client/v4/accounts/{acc}/storage/kv/namespaces/{ns}/values/quiz:{qid}'], capture_output=True, text=True).stdout)
keys = cf(f'accounts/{acc}/storage/kv/namespaces/{ns}/keys?prefix=res:{qid}:&limit=1000')['result']
rows = sorted([{**k['metadata'], 'uid': k['name'].split(':')[2]} for k in keys if k.get('metadata')], key=lambda m: (-m['score'], m['time']))
pt = quiz.get('point', 1)
def short(n):
    p = [w for w in str(n).strip().split() if any(ch.isalpha() for ch in w)] or ["O‘quvchi"]
    return p[0].capitalize() if len(p) < 2 else f"{p[-1].capitalize()} {p[0][0].upper()}."
t = lambda ms: f"{round(ms/1000)//60}:{round(ms/1000)%60:02d}"
b = lambda x: f"{x*pt:g}"
win = [r for r in rows if r['score'] >= 5][:3]
print('qatnashdi', len(rows)); [print(short(r['name']), b(r['score']), t(r['time'])) for r in rows]
if not rows:
    print('NO_PARTICIPANTS'); sys.exit(2)
spec = {"type": "results", "pill": pill, "title": "Test<br>natijalari", "count": len(rows),
        "rows": [[short(r['name']), f"{b(r['score'])} ball", t(r['time'])] for r in win], "foot": nxt}
sp = pathlib.Path(out).with_suffix('.spec.json'); sp.write_text(json.dumps(spec, ensure_ascii=False))
subprocess.run(['python3', str(pathlib.Path(__file__).parent / 'render.py'), str(sp), out], check=True); sp.unlink()
medals = ['🥇', '🥈', '🥉']
L = [f'🏆🔥 <b>{title}</b> 🔥🏆', f'👥 <b>Qatnashdi: {len(rows)} nafar</b>',
     '\n'.join(f'{medals[i]} <b>{short(r["name"])} — {b(r["score"])} ball ({t(r["time"])})</b>' for i, r in enumerate(win)),
     '🎓 <b>G‘oliblar! Botga kirib «🎓 Sertifikat olish» tugmasini bosing: sertifikat + 🎡 sovg‘a barabanini aylantirasiz!</b>',
     f'📅 <b>{nxt}</b>',
     '🙏 <b>Barchaga rahmat! Har bir qatnashchiga xatolar tahlili botda yuborildi</b> 📚']
json.dump({"caption": '\n\n'.join(L)}, open(capout, 'w'), ensure_ascii=False)

# --- G'oliblar sertifikatlari -> KV cert:<qid>:<uid> (rasm), top:<qid> (bot uchun). Repoga YOZILMAYDI (ismlar bor).
import datetime, tempfile
KV = f'https://api.cloudflare.com/client/v4/accounts/{acc}/storage/kv/namespaces/{ns}/values/'
def kvput(key, path=None, data=None, ttl=60*86400):
    args = ['curl', '-sS', '-X', 'PUT', KV + key + f'?expiration_ttl={ttl}', '-H', 'Content-Type: application/octet-stream']
    args += ['--data-binary', '@' + path] if path else ['--data-binary', data]
    r = json.loads(subprocess.run(args, capture_output=True, text=True).stdout); assert r.get('success'), r
subj = quiz['title'].split(':')[0].strip()
date = datetime.datetime.strptime(quiz['closes'][:10], '%Y-%m-%d').strftime('%d.%m.%Y')
import re
def certname(n):  # sertifikatda faqat harflar: emoji, toj, belgilar olib tashlanadi
    c = ' '.join(w for w in re.sub(r"[^\w\s'‘’ʻ-]|_", ' ', str(n)).split() if any(ch.isalpha() for ch in w))
    return c or 'O‘quvchi'
tmpd = pathlib.Path(tempfile.mkdtemp())
for i, r in enumerate(win):
    sp = tmpd / 'c.json'; img = tmpd / f'cert_{i}.jpg'
    sp.write_text(json.dumps({"name": certname(r['name']), "place": i + 1, "subject": subj, "score": f"{b(r['score'])} ball ({t(r['time'])})", "date": date, "test": quiz['title']}, ensure_ascii=False))
    subprocess.run(['python3', str(pathlib.Path(__file__).parent / 'cert.py'), str(sp), str(img)], check=True)
    kvput(f'cert:{qid}:{r["uid"]}', path=str(img))
kvput(f'top:{qid}', data=json.dumps([r['uid'] for r in win]))
print('sertifikatlar KV ga:', len(win))
