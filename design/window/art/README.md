# Coin artwork

The centre of the window becomes a coin once every question has a medal. Its metal is the lowest medal across the catechism, and each metal has its own Reformation symbol.

| Coin | Symbol | File | Source | Licence |
| --- | --- | --- | --- | --- |
| Bronze | Open Bible | [bible.svg](bible.svg) | [Open bible 01 01.svg](https://commons.wikimedia.org/wiki/File:Open_bible_01_01.svg), Wikimedia Commons, with lines of text added on the pages | CC0 |
| Silver | Dove | [dove.png](dove.png) | Traced from Bernini's Holy Spirit window, St Peter's, Rome (1660s). Photo: [Holy Spirit stained-glass window (Cathedra Petri).jpg](https://commons.wikimedia.org/wiki/File:Holy_Spirit_stained-glass_window_(Cathedra_Petri).jpg), Wikimedia Commons | CC0 |
| Gold | Burning bush | [bush2.svg](bush2.svg) | [Burning bush icon.svg](https://commons.wikimedia.org/wiki/File:Burning_bush_icon.svg), Wikimedia Commons, after the Presbyterian Church emblem | Public domain |

Black is raised metal. The window draws each piece into a 1024 × 1024 image and turns the dark parts into raised metal (see `emblemCanvas` in [../render.js](../render.js)).

## Remaking the files

- `python make_art.py` redraws bible.svg and rebuilds [art.js](art.js), which holds all three pieces so the mockups also work when opened straight from disk. Run it after changing any piece.
- `python trace_dove.py <photo crop> <out.png> <preview.png>` traces the dove from a crop of the photo above (crop box 1788, 3460, 3284, 4311 of the full-size file). Needs Pillow, NumPy and SciPy.

## Still to do

- **Dove:** the tracing is 1386 px wide and a little rough at the edges. Redraw it as clean vector shapes before it is final.
- **Burning bush:** check that the thinnest flames survive at the size the coin is on Home.
