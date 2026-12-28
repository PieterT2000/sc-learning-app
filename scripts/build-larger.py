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
           'odor': 'odour', 'splendor': 'splendour', 'fervor': 'fervour', 'ardor': 'ardour', 'clamor': 'clamour', 'succor': 'succour'}
# Spellings that change inside the word, so they can't be done by swapping the root above.
BRITISH_ENDINGS = [(r'\b(counsel|quarrel)ing\b', r'\1ling'), (r'\b(worship)(ing|ed)\b', r'\1p\2'), (r'\b(practi)cing\b', r'\1sing'),
                   (r'\b(fulfil)l\b', r'\1'), (r'\b(wil)lful', r'\1ful'), (r'\bshewed\b', 'showed')]
def british(t):
    def swap(m):
        word = BRITISH[m.group(2).lower()]
        return (m.group(1) or '') + (word.capitalize() if m.group(2)[0].isupper() else word) + (m.group(3) or '')
    t = re.sub(r'\b(dis)?(' + '|'.join(BRITISH) + r')(s|ed|ing|able|ably|ers?)?\b', swap, t, flags=re.I)
    for pattern, right in BRITISH_ENDINGS:
        t = re.sub(pattern, right, t)
    return t

def clean(t):
    t = html.unescape(re.sub(r'<[^>]+>', ' ', t)).replace('\xa0', ' ')
    t = t.replace('\u2019', "'").replace('\u2018', "'").replace('\u201c', '"').replace('\u201d', '"')
    return re.sub(r'\s+([,;:.?!])', r'\1', re.sub(r'\s+', ' ', t)).strip()

# The page lost the first word of these answers into the bold "A." label.
OPENINGS = {89: 'At t', 90: 'At t', 170: 'As t'}

# Slips in the page's text, put right from the usual printed text of the Larger Catechism.
FIXES = {
    142: ('all others ways', 'all other ways'),
    143: ('Which the ninth', 'Which is the ninth'),
    158: ('is to preached only', 'is to be preached only'),
    167: ('the grace of the Baptism and our', 'the grace of Baptism, and our'),
    190: ('enable and include us', 'enable and incline us'),
}

out = []
for k in range(1, len(parts), 2):
    body = parts[k + 1]
    body = re.split(r'<em>|<a ', body)[0]  # the proofs follow in <em>, or Back to Top where there are none
    q, a = re.split(r'<b>A\.\s*</b>', body, maxsplit=1)
    a = re.sub(r'^\s*(<b>A\.\s*</b>\s*)+', '', a)  # some answers repeat the label
    answer = british(clean(a))
    n = int(parts[k])
    answer = OPENINGS[n] + answer[1:] if n in OPENINGS else answer[0].upper() + answer[1:]
    question = british(clean(q))
    if n in FIXES:
        wrong, right = FIXES[n]
        assert (question + answer).count(wrong) == 1, n
        question, answer = question.replace(wrong, right), answer.replace(wrong, right)
    out.append({'id': n, 'question': question, 'answer': answer})

assert [x['id'] for x in out] == list(range(1, 197)), [x['id'] for x in out][:5]
json.dump(out, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
open(sys.argv[2], 'a', encoding='utf-8').write('\n')
