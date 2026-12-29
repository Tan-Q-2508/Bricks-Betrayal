"""A 7 with a bar through it for the two extra looks, so nobody reads a 7 as a 1.

Takes the 7 of Bangers and of Knewave, draws a bar across it and writes two tiny fonts that hold nothing else.
Both stay under the Open Font License, and neither carries the name of the original.

    pip install fonttools brotli skia-pathops
    python scripts/seven.py
"""
import math
import pathops
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

DIR = "src/client/fonts/"


def bar(x0, y0, x1, y1, thick, round_ends):
    """A stroke from one point to the other; `thick` may differ at its two ends."""
    a = math.atan2(y1 - y0, x1 - x0)
    nx, ny = -math.sin(a), math.cos(a)
    h0, h1 = thick[0] / 2, thick[1] / 2
    p = pathops.Path()
    pen = p.getPen()
    if round_ends:
        k = 0.5523
        cx, cy = math.cos(a), math.sin(a)
        pen.moveTo((x0 + nx * h0, y0 + ny * h0))
        pen.lineTo((x1 + nx * h1, y1 + ny * h1))
        for s0, s1 in ((1, 0), (0, -1)):
            f = lambda n, c: (x1 + nx * h1 * n + cx * h1 * c, y1 + ny * h1 * n + cy * h1 * c)
            pen.curveTo(*((f(1, k), f(k, 1), f(0, 1)) if s0 else (f(-k, 1), f(-1, k), f(-1, 0))))
        pen.lineTo((x0 - nx * h0, y0 - ny * h0))
        for first in (True, False):
            f = lambda n, c: (x0 + nx * h0 * n - cx * h0 * c, y0 + ny * h0 * n - cy * h0 * c)
            pen.curveTo(*((f(-1, k), f(-k, 1), f(0, 1)) if first else (f(k, 1), f(1, k), f(1, 0))))
    else:
        pen.moveTo((x0 + nx * h0, y0 + ny * h0))
        pen.lineTo((x1 + nx * h1, y1 + ny * h1))
        pen.lineTo((x1 - nx * h1, y1 - ny * h1))
        pen.lineTo((x0 - nx * h0, y0 - ny * h0))
    pen.closePath()
    return p


def make(src, out, name, whose, room, stroke):
    font = TTFont(DIR + src)
    o = Options()
    o.hinting = False
    o.layout_features = []
    o.name_IDs = []
    o.notdef_outline = False
    s = Subsetter(o)
    s.populate(unicodes=[0x37])
    s.subset(font)
    glyphs, seven = font.getGlyphSet(), font.getBestCmap()[0x37]
    path = pathops.Path()
    glyphs[seven].draw(path.getPen(glyphSet=glyphs))
    both = pathops.op(path, stroke, pathops.PathOp.UNION, fix_winding=True)
    pen = TTGlyphPen(None)
    both.draw(Cu2QuPen(pen, 1.0, reverse_direction=False))
    glyph = pen.glyph()
    glyph.recalcBounds(font["glyf"])
    font["glyf"][seven] = glyph
    font["hmtx"][seven] = (font["hmtx"][seven][0] + room, glyph.xMin)  # room for the bar beside the next figure
    for table in ("GSUB", "GPOS", "GDEF", "DSIG", "gasp"):
        if table in font:
            del font[table]
    font["name"].names = []
    for i, text in ((0, whose + ". Changed: holds only a 7, with a bar through it."), (1, name), (2, "Regular"), (4, name), (6, name.replace(" ", "")), (13, "SIL Open Font License 1.1"), (14, "https://openfontlicense.org")):
        font["name"].setName(text, i, 3, 1, 0x409)
    font.flavor = "woff2"
    font.save(DIR + out)
    print(out, len(open(DIR + out, "rb").read()), "bytes", (glyph.xMin, glyph.yMin, glyph.xMax, glyph.yMax), "contours", glyph.numberOfContours)


make("bangers-latin-400-normal.woff2", "seven-comic.woff2", "Barred Seven Comic", "Copyright 2010 The Bangers Project Authors (https://github.com/googlefonts/bangers)", 38, bar(46, 306, 404, 342, (112, 100), False))
make("knewave-latin-400-normal.woff2", "seven-paint.woff2", "Barred Seven Paint", "Copyright (c) 2010, Tyler Finck", 24, bar(112, 268, 500, 324, (112, 104), True))
