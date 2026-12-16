"""Builds the coin artwork. Black is raised metal; white is the flat face of the coin.

bible.svg: the CC0 "Open bible 01 01.svg" from Wikimedia Commons, seen from a diagonal, with lines of text added on the pages.
dove.png: traced from Bernini's Holy Spirit window by trace_dove.py.
art.js: every piece built into one file, so the pages also work when opened straight from disk.
"""
import base64, sys

def bez(c, t):
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = c
    u = 1 - t
    return (u**3*x0 + 3*u*u*t*x1 + 3*u*t*t*x2 + t**3*x3, u**3*y0 + 3*u*u*t*y1 + 3*u*t*t*y2 + t**3*y3)

def mix(a, b, t): return [(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for p, q in zip(a, b)]

# Each page's top and bottom edge, as curves running from the outer edge to the spine (coordinates from the original file).
PAGES = [
    ([(116.72, 612.21), (128.94, 575.56), (177.80, 555.20), (198.15, 571.49)],
     [(171.69, 695.68), (194.08, 654.96), (238.87, 636.64), (261.27, 663.11)]),
    ([(267.37, 563.35), (267.37, 563.35), (218.51, 540.95), (198.15, 571.49)],
     [(340.66, 663.11), (336.59, 663.11), (295.88, 614.24), (261.27, 663.11)]),
]

def text_lines(n, width, short=()):
    """n lines of text on each page, following the curve of the page. Lines listed in `short` end early, as at the end of a paragraph."""
    out = []
    for top, bot in PAGES:
        for i in range(n):
            c = mix(top, bot, .2 + .62 * i / (n - 1))
            s0, s1 = .17, .83
            if i in short: s1 = .5 if top is PAGES[0][0] else .83; s0 = .17 if top is PAGES[0][0] else .5
            pts = [bez(c, s0 + (s1 - s0) * k / 16) for k in range(17)]
            out.append('<path d="M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y in pts) + f'" fill="none" stroke="#000" stroke-width="{width}" stroke-linecap="round"/>')
    return '\n  '.join(out)

def bible(n=8, width=3.2, short=(3,)):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="560" height="560" viewBox="90 497 272 272">
<g stroke="#000" stroke-width="5">
  <path d="M 108.92,624.83 L 172.03,720.52 C 192.39,692.02 239.21,673.69 265.68,679.80 C 298.25,657.41 334.90,661.48 345.08,669.62 L 271.79,573.94 C 271.79,573.94 220.89,559.69 200.53,590.22 C 163.89,573.94 119.10,600.40 108.92,624.83 z"/>
  <path fill="#fff" d="M 116.72,612.21 L 171.69,695.68 C 194.08,654.96 238.87,636.64 261.27,663.11 C 295.88,614.24 336.59,663.11 340.66,663.11 L 267.37,563.35 C 267.37,563.35 218.51,540.95 198.15,571.49 C 177.80,555.20 128.94,575.56 116.72,612.21 z"/>
  <path fill="none" d="M 199.51,571.90 L 262.63,657.41 C 270.77,669.62 254.48,692.02 289.09,706.27"/>
</g>
  {text_lines(n, width, short)}
</svg>
'''

if __name__ == '__main__':
    if sys.argv[1:] == ['variants']:
        for name, kw in {'a': dict(n=7, width=3.4, short=(3,)), 'b': dict(n=8, width=3.2, short=(3,)), 'c': dict(n=8, width=3.2, short=(2, 6))}.items():
            open(f'bible_{name}.svg', 'w').write(bible(**kw))
    else:
        open('bible.svg', 'w').write(bible())
        out = ["// The coin artwork from art/, built in so the pages also work when opened straight from disk.", "const ART_SVG = {"]
        for g, name in {2: 'bible.svg', 3: 'dove.png', 4: 'bush2.svg'}.items():
            mime = 'image/png' if name.endswith('.png') else 'image/svg+xml'
            out.append(f"  {g}: 'data:{mime};base64,{base64.b64encode(open(name, 'rb').read()).decode()}', // {name}")
        open('art.js', 'w').write('\n'.join(out + ['};']) + '\n')
