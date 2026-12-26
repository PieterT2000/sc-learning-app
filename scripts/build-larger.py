"""
Builds lib/seed-larger.json: the 196 questions and answers of the Westminster
Larger Catechism, from https://thewestminsterstandard.org/westminster-larger-catechism/

Save the page's HTML as wlc.html, then:

  python scripts/build-larger.py wlc.html lib/seed-larger.json

Answers that are lists (Q99's rules) are joined into one line, numbers kept.
American spellings are made British, as in lib/seed.json.
"""
import html, json, re, sys

page = open(sys.argv[1], encoding='utf-8').read()
page = page[page.find('entry-content'):]
parts = re.split(r'<b>Q\.\s*</b>\s*(\d+)\.?', page)

BRITISH = {'honor': 'honour', 'neighbor': 'neighbour', 'labor': 'labour', 'endeavor': 'endeavour', 'favor': 'favour',
           'behavior': 'behaviour', 'savior': 'saviour', 'color': 'colour', 'vapor': 'vapour', 'rigor': 'rigour',
           'odor': 'odour', 'splendor': 'splendour', 'fervor': 'fervour', 'ardor': 'ardour', 'clamor': 'clamour'}
def british(t):
    def swap(m):
        word = BRITISH[m.group(1).lower()]
        return (word.capitalize() if m.group(1)[0].isupper() else word) + (m.group(2) or '')
    return re.sub(r'\b(' + '|'.join(BRITISH) + r')(s|ed|ing|able|ably|ers?)?\b', swap, t, flags=re.I)

def clean(t):
    t = html.unescape(re.sub(r'<[^>]+>', ' ', t)).replace('\xa0', ' ')
    t = t.replace('\u2019', "'").replace('\u2018', "'").replace('\u201c', '"').replace('\u201d', '"')
    return re.sub(r'\s+([,;:.?!])', r'\1', re.sub(r'\s+', ' ', t)).strip()

# The page lost the first word of these answers into the bold "A." label.
OPENINGS = {89: 'At t', 90: 'At t', 170: 'As t'}

out = []
for k in range(1, len(parts), 2):
    body = parts[k + 1]
    body = re.split(r'<em>|<a ', body)[0]  # the proofs follow in <em>, or Back to Top where there are none
    q, a = re.split(r'<b>A\.\s*</b>', body, maxsplit=1)
    a = re.sub(r'^\s*(<b>A\.\s*</b>\s*)+', '', a)  # some answers repeat the label
    answer = british(clean(a))
    n = int(parts[k])
    answer = OPENINGS[n] + answer[1:] if n in OPENINGS else answer[0].upper() + answer[1:]
    out.append({'id': int(parts[k]), 'question': british(clean(q)), 'answer': answer})

assert [x['id'] for x in out] == list(range(1, 197)), [x['id'] for x in out][:5]
json.dump(out, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
open(sys.argv[2], 'a', encoding='utf-8').write('\n')
