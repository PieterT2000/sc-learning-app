"""
Builds lib/scripture.json and lib/scripture-larger.json: the scripture proofs for
each question of the Westminster Shorter and Larger Catechisms, with the verses
written out in the King James Version, for the Catechism page.

  Proofs: https://thewestminsterstandard.org/westminster-shorter-catechism/
          https://thewestminsterstandard.org/westminster-larger-catechism/
  KJV:    https://raw.githubusercontent.com/thiagobodruk/bible/master/json/en_kjv.json

Save the pages' HTML as wsc.html and wlc.html and the KJV as kjv.json, then:

  python scripts/build-scripture.py wsc.html kjv.json lib/scripture.json
  python scripts/build-scripture.py wlc.html kjv.json lib/scripture-larger.json

The Larger's Q100 and Q188 have no proofs on the page. Whole chapters (Gen. 1, Ex. 12, Ps. 67, Ps. 83) and passages over MAXV verses
are listed by reference only, with no verse text.
"""
import html
import json, re, sys

# The proofs follow each question in <em>...</em>.
page = open(sys.argv[1], encoding='utf-8', errors='replace').read()
page = page[page.find('entry-content'):]
parts = re.split(r'<b>Q\.\s*</b>\s*(\d+)\.?', page)
raw = {}
for k in range(1, len(parts), 2):
    ems = re.findall(r'<em>(.*?)</em>', parts[k + 1], re.S)
    raw[parts[k]] = ' '.join(html.unescape(re.sub('<[^>]+>', '', e)) for e in ems).strip()
assert len(raw) in (107, 196), len(raw)

# Wrong references on the Larger's page, put right from other printed copies. Most have lost the 50 of a chapter.
FIXES = {
    '34': [('Heb. 8-10, 11:13', 'Heb. 8; 9; 10; 11:13')],
    '81': [('Isa. 1:10', 'Isa. 50:10')],
    '104': [('Ps. 123:25', 'Ps. 73:25')],
    '105': [('Ps. 1:21', 'Ps. 50:21')],
    '113': [('Ps. 1:16-17', 'Ps. 50:16-17')],
    '142': [('Ps. 1:18', 'Ps. 50:18')],
    '165': [('2 Cor. 11:20, 23; Matt. 26:26-28; Matt. 5:26', 'Mark 1:4; Rev. 1:5; Titus 3:5; Eph. 5:26')],
    '172': [('Isa. 1:10', 'Isa. 50:10')],
    '174': [('Jer. 1:5', 'Jer. 50:5'), ('Ps. 1:5', 'Ps. 50:5')],
    '175': [('Ps. 1:14', 'Ps. 50:14')],
}
if len(raw) == 196:
    for q, fixes in FIXES.items():
        for wrong, right in fixes:
            assert wrong in raw[q], (q, wrong)
            raw[q] = raw[q].replace(wrong, right)

kjv=json.load(open(sys.argv[2],encoding='utf-8-sig'))
names=["Gen","Ex","Lev","Num","Deut","Josh","Judg","Ruth","1 Sam","2 Sam","1 Kings","2 Kings","1 Chr","2 Chr","Ezra","Neh","Esther","Job","Ps","Prov","Ecc","Song","Isa","Jer","Lam","Ezek","Dan","Hos","Joel","Amos","Obad","Jonah","Mic","Nah","Hab","Zeph","Hag","Zech","Mal","Matt","Mark","Luke","John","Acts","Rom","1 Cor","2 Cor","Gal","Eph","Phil","Col","1 Thess","2 Thess","1 Tim","2 Tim","Titus","Philem","Heb","Jas","1 Pet","2 Pet","1 John","2 John","3 John","Jude","Rev"]
book={n:i for i,n in enumerate(names)}
NODOT={"Song","Ezra","Ruth","Job","Joel","Amos","Acts","John","Mark","Luke","Jude","Titus","Jonah","Esther","1 Kings","2 Kings","1 John","2 John","3 John"}
MAXV=14
TITLES={'92 title':'A Psalm or Song for the sabbath day.','102 title':'A Prayer of the afflicted, when he is overwhelmed, and poureth out his complaint before the LORD.'}
def text(b,c,vs):
    ch=kjv[b]['chapters'][c-1]
    t=' '.join(re.sub(r'[{}]','',ch[v-1]).strip() for v in vs)
    return re.sub(r"\s+([,;:.?!])", r"\1", re.sub(r"\s+", " ", t))
out={}; bad=[]
for q,refs in raw.items():
    items=[]; cur=None
    # Slips in the pages: "Matt. 5: 27", "Josh. 24:15: Deut. 6:6", "1Pet.", "1 Peter".
    refs=re.sub(r'(\d):\s+(?=\d)',r'\1:',refs)
    refs=re.sub(r':\s+(?=[1-3]?\s?[A-Z])','; ',refs)
    refs=re.sub(r'\b([1-3])(?=[A-Z])',r'\1 ',refs).replace('Peter','Pet.').replace('Song of Songs','Song')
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
        rest=rest.strip().rstrip('.')
        label=names[cur]+('' if names[cur] in NODOT else '.')
        if re.fullmatch(r'\d+',rest):   # whole chapter
            items.append([f"{label} {rest}",""]); continue
        if rest in TITLES:
            items.append([f"{label} {rest}",TITLES[rest]]); continue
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
