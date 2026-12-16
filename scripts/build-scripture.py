"""
Builds lib/scripture.json: the scripture proofs for each question of the
Westminster Shorter Catechism, with the verses written out in the King James
Version, for the Catechism page.

  Proofs: https://thewestminsterstandard.org/westminster-shorter-catechism/
  KJV:    https://raw.githubusercontent.com/thiagobodruk/bible/master/json/en_kjv.json

Save the page's HTML as wsc.html and the KJV as kjv.json, then:

  python scripts/build-scripture.py wsc.html kjv.json lib/scripture.json

Whole chapters (Gen. 1, Ex. 12, Ps. 67, Ps. 83) and passages over MAXV verses
are listed by reference only, with no verse text.
"""
import html
import json, re, sys

# The proofs follow each question in <em>...</em>.
page = open(sys.argv[1], encoding='utf-8', errors='replace').read()
page = page[page.find('entry-content'):]
parts = re.split(r'<b>Q\.\s*</b>\s*(\d+)\.', page)
raw = {}
for k in range(1, len(parts), 2):
    ems = re.findall(r'<em>(.*?)</em>', parts[k + 1], re.S)
    raw[parts[k]] = ' '.join(html.unescape(re.sub('<[^>]+>', '', e)) for e in ems).strip()
assert len(raw) == 107, len(raw)

kjv=json.load(open(sys.argv[2],encoding='utf-8-sig'))
names=["Gen","Ex","Lev","Num","Deut","Josh","Judg","Ruth","1 Sam","2 Sam","1 Kings","2 Kings","1 Chr","2 Chr","Ezra","Neh","Esther","Job","Ps","Prov","Ecc","Song","Isa","Jer","Lam","Ezek","Dan","Hos","Joel","Amos","Obad","Jonah","Mic","Nah","Hab","Zeph","Hag","Zech","Mal","Matt","Mark","Luke","John","Acts","Rom","1 Cor","2 Cor","Gal","Eph","Phil","Col","1 Thess","2 Thess","1 Tim","2 Tim","Titus","Philem","Heb","Jas","1 Pet","2 Pet","1 John","2 John","3 John","Jude","Rev"]
book={n:i for i,n in enumerate(names)}
NODOT={"Ezra","Ruth","Job","Joel","Amos","Acts","John","Mark","Luke","Jude","Titus","Jonah","Esther","1 Kings","2 Kings","1 John","2 John","3 John"}
MAXV=14
def text(b,c,vs):
    ch=kjv[b]['chapters'][c-1]
    t=' '.join(re.sub(r'[{}]','',ch[v-1]).strip() for v in vs)
    return re.sub(r"\s+([,;:.?!])", r"\1", re.sub(r"\s+", " ", t))
out={}; bad=[]
for q,refs in raw.items():
    items=[]; cur=None
    for piece in re.split(r';|\bwith\b|,\s*(?=[1-3]?\s?[A-Z])',refs.strip().rstrip('.')):
        piece=piece.strip()
        if not piece: continue
        m=re.match(r'^([1-3]?\s?[A-Z][a-z]+)\.?\s+(.*)$',piece)
        if m:
            bn=m.group(1); rest=m.group(2)
            if bn=='Job.': bn='Job'
            cur=book.get(bn.rstrip('.'))
            if cur is None: bad.append((q,piece)); continue
        else: rest=piece
        rest=rest.strip()
        label=names[cur]+('' if names[cur] in NODOT else '.')
        if re.fullmatch(r'\d+',rest):   # whole chapter
            items.append([f"{label} {rest}",""]); continue
        if rest=='92 title':
            items.append([f"{label} 92 title","A Psalm or Song for the sabbath day."]); continue
        m=re.fullmatch(r'(\d+):(.*)',rest)
        if not m: bad.append((q,piece)); continue
        c=int(m.group(1)); vs=[]
        for part in m.group(2).split(','):
            part=part.strip()
            a,_,b=part.partition('-'); a=int(a); b=int(b) if b else a
            vs+=list(range(a,b+1))
        disp=m.group(2).replace('-','–').replace(',',', ').replace(',  ',', ')
        try: t=text(cur,c,vs) if len(vs)<=MAXV else ""
        except IndexError: bad.append((q,piece)); continue
        items.append([f"{label} {c}:{disp}",t])
    out[q]=items
print('bad',bad,file=sys.stderr)
json.dump(out,open(sys.argv[3],'w',encoding='utf-8'),ensure_ascii=False,indent=1)
