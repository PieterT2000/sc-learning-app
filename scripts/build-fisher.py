"""
Builds lib/fishersCatechism.json: Fisher's Catechism (James Fisher and Ebenezer Erskine,
1753), the questions and answers that explain each question of the Shorter
Catechism, for the Catechism page.

  Text: https://www.monergism.com/thethreshold/sdg/fisher/Fisher's%20Catechism.docx

  python -I scripts/build-fisher.py fisher.docx lib/fishersCatechism.json

In print, Fisher puts the words of the Shorter Catechism that a question is formed
from in brackets. In this file they are in italics. --italics prints them for each
question, as the starting point for lib/fisherPhrases.json, which is edited by hand.
"""
import html, json, re, sys, zipfile

ON, OFF = '\x01', '\x02'  # round italics

xml = zipfile.ZipFile(sys.argv[1]).read('word/document.xml').decode('utf8')
lines = []
for p in re.findall(r'<w:p[ >].*?</w:p>', xml, re.S):
    t = ''
    for r in re.findall(r'<w:r[ >].*?</w:r>', p, re.S):
        s = html.unescape(''.join(' ' if x[0] else x[1] for x in re.findall(r'(<w:tab/>|<w:br/>)|<w:t(?: [^>]*)?>(.*?)</w:t>', r, re.S)))
        t += ON + s + OFF if s and re.search(r'<w:i/>|<w:i w:val="(?:1|true)"/>', r) else s
    t = re.sub(OFF + r'(\s*)' + ON, r'\1', t).strip()
    if t: lines.append(t)
plain = lambda s: s.replace(ON, '').replace(OFF, '')

# The contents list each question once; the explanations start at the second "QUESTION 1.".
start = [i for i, l in enumerate(lines) if plain(l).startswith('QUESTION 1.')][1]
end = next(i for i, l in enumerate(lines) if plain(l) == 'THE END')
part2 = [i for i, l in enumerate(lines) if plain(l) == 'END OF PART ONE'][0]
q39 = [i for i, l in enumerate(lines) if plain(l).startswith('QUESTION 39.')][1]

text = []
for i in range(start, end):
    l, p = lines[i], plain(lines[i])
    if part2 <= i < q39: continue                                     # the second part's title and preface
    if re.match(r'FISHER.S CATECHISM', p): continue                   # page headings
    if re.fullmatch(r'Q ?\.? ?\d+\. ?[^a-z]{8,}', p): continue
    m = re.match(r'(66|67|69)\. W', p)                                # three headings styled as text
    text.append(f'QUESTION {m[1]}. ' if m else l)
body = '\n'.join(text)
body = re.sub(r'(received into the number of the sons of[\x01\x02 ]*)\n[\x01\x02]*GOD\?', r'\1 God?', body)  # a question broken over two paragraphs
body = re.sub(r'FISHER.S CATECHISM [–-] (?:WHAT MAN IS TO BELIEVE CONCERNING GOD|THE DUTY WHICH GOD REQUIRES) ', '', body)
body = re.sub(r'\s(?=QUESTION 92\.)', '\n', body)
body = re.sub(r'\x01(Q\. ?)\x02', r'\1', body)
body = re.sub(r'(?m)^(\d+\. .*\?\x02?)$', r'Q. \1', body)                       # a question that lost its "Q."
# Misprints in the file.
for wrong, right in [('Q. 56. What else do men ordinarily', 'Q. 26. What else do men ordinarily'), ('for the future? 4. The fear', 'for the future? A. The fear'),
                     ('A THEISM', 'ATHEISM')]:
    assert body.count(wrong) == 1, wrong
    body = body.replace(wrong, right)
body = re.sub(r'(?:^|(?<=\s))[\x01\x02]*OF [A-Z’ ]{4,}[\x01\x02]*(?=\n|\s[\x01\x02]*Q\. ?\d)', '', body)  # headings within a question ("OF GOD'S WISDOM")

parts = re.split(r'(?m)^[\x01\x02]*QUESTION (\d+)\.', body)
out, italics, problems = {}, {}, []
for n, b in zip(map(int, parts[1::2]), parts[2::2]):
    items = re.split(r'(?:^|(?<=\s)|(?<=[.?”"\x02]))[\x01\x02]*Q ?\.? ?(\d+)[.:]?(?=[\s\x01\x02]|(?<=:))', b)
    out[n], italics[n], want = [], [], 1
    for num, x in zip(map(int, items[1::2]), items[2::2]):
        if num != want: problems.append(f'Q{n}: question {want} is numbered {num}')
        want = num + 1
        qa = re.split(r'(?:^|(?<=\s)|(?<=[?”\x02]))[\x01\x02]*A(?:\.|(?= [A-Z]))[\x01\x02]*\s*', x, maxsplit=1)
        if len(qa) < 2: problems.append(f'Q{n}.{num}: no answer: {plain(x)[:90]!r}'); continue
        clean = lambda s: re.sub(r'\s+', ' ', plain(s)).strip()
        q = clean(qa[0])
        out[n].append([num, q if re.search(r'[?.)”"\d]$', q) else q + '?', clean(qa[1])])
        italics[n].append((num, [clean(s) for s in re.findall(ON + '(.*?)' + OFF, qa[0], re.S)]))
missing = [n for n in range(1, 108) if n not in out]
if missing: problems.append(f'missing: {missing}')
print('\n'.join(problems), file=sys.stderr)
print(sum(map(len, out.values())), 'questions', file=sys.stderr)

if '--italics' in sys.argv:
    json.dump(italics, open(sys.argv[2], 'w', encoding='utf8'), ensure_ascii=False)
else:
    with open(sys.argv[2], 'w', encoding='utf8', newline='\n') as f:
        f.write('{\n' + ',\n'.join(f'"{n}": ' + json.dumps(v, ensure_ascii=False) for n, v in sorted(out.items()) if v) + '\n}\n')
