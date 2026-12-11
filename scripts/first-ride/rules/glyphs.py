"""Extract Manrope glyph outlines (variable font instanced at a given weight) as SVG path data.

Usage (from repo root):
  python3 scripts/first-ride/rules/glyphs.py > scripts/first-ride/rules/glyphs.json

Output: {"<text>": {"d": "<svg path, y-up, units = 1000/em>", "w": advance, "cap": capHeight}}

The variable font keeps overlap-era artefacts (e.g. a tiny self-intersecting notch at the waist of "8"),
which show up as dark slivers once the outline is bevelled. So contours are flattened (24 segments per
quadratic) and small self-intersection loops are cut out before export.
"""
import json
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.basePen import BasePen

FONT = "node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2"
TEXTS = {"18+": 800, "20": 800, "km/h": 600, "E": 800}
SEG = 24


class FlattenPen(BasePen):
    def __init__(self, glyphSet, dx, scale):
        super().__init__(glyphSet)
        self.dx, self.s = dx, scale
        self.contours, self.cur = [], []

    def _pt(self, p):
        return ((p[0] + self.dx) * self.s, p[1] * self.s)

    def _moveTo(self, p):
        self.cur = [self._pt(p)]

    def _lineTo(self, p):
        self.cur.append(self._pt(p))

    def _qCurveToOne(self, p1, p2):
        p0 = self.cur[-1]
        a, b = self._pt(p1), self._pt(p2)
        for i in range(1, SEG + 1):
            t = i / SEG
            self.cur.append(((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * a[0] + t * t * b[0],
                             (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * a[1] + t * t * b[1]))

    def _curveToOne(self, p1, p2, p3):
        p0 = self.cur[-1]
        a, b, c = self._pt(p1), self._pt(p2), self._pt(p3)
        for i in range(1, SEG + 1):
            t = i / SEG
            mt = 1 - t
            self.cur.append((mt ** 3 * p0[0] + 3 * mt * mt * t * a[0] + 3 * mt * t * t * b[0] + t ** 3 * c[0],
                             mt ** 3 * p0[1] + 3 * mt * mt * t * a[1] + 3 * mt * t * t * b[1] + t ** 3 * c[1]))

    def _closePath(self):
        pts = self.cur
        if len(pts) > 1 and abs(pts[0][0] - pts[-1][0]) < 1e-6 and abs(pts[0][1] - pts[-1][1]) < 1e-6:
            pts = pts[:-1]
        self.contours.append(pts)
        self.cur = []

    _endPath = _closePath


def seg_intersect(p, p2, q, q2):
    r = (p2[0] - p[0], p2[1] - p[1])
    s = (q2[0] - q[0], q2[1] - q[1])
    den = r[0] * s[1] - r[1] * s[0]
    if abs(den) < 1e-12:
        return None
    t = ((q[0] - p[0]) * s[1] - (q[1] - p[1]) * s[0]) / den
    u = ((q[0] - p[0]) * r[1] - (q[1] - p[1]) * r[0]) / den
    if 0 < t < 1 and 0 < u < 1:
        return (p[0] + t * r[0], p[1] + t * r[1])
    return None


def remove_small_loops(pts, max_loop=80):
    """Cut out self-intersection loops spanning fewer than max_loop vertices."""
    changed = True
    while changed:
        changed = False
        n = len(pts)
        for i in range(n):
            a, a2 = pts[i], pts[(i + 1) % n]
            for k in range(2, min(max_loop, n - 2)):
                j = (i + k) % n
                b, b2 = pts[j], pts[(j + 1) % n]
                x = seg_intersect(a, a2, b, b2)
                if x:
                    # keep pts[..i], x, pts[j+1..]
                    if j > i:
                        pts = pts[: i + 1] + [x] + pts[j + 1:]
                    else:
                        pts = [x] + pts[j + 1: i + 1]
                    changed = True
                    break
            if changed:
                break
    return pts


out = {}
for text, wght in TEXTS.items():
    f = instantiateVariableFont(TTFont(FONT), {"wght": wght})
    upm = f["head"].unitsPerEm
    gs = f.getGlyphSet()
    cmap = f.getBestCmap()
    hmtx = f["hmtx"]
    cap = getattr(f["OS/2"], "sCapHeight", 0) or 700
    scale = 1000 / upm
    x = 0
    d = []
    for ch in text:
        gname = cmap[ord(ch)]
        pen = FlattenPen(gs, x, scale)
        gs[gname].draw(pen)
        for c in pen.contours:
            c = remove_small_loops(c)
            d.append("M" + "L".join(f"{px:.2f} {py:.2f}" for px, py in c) + "Z")
        x += hmtx[gname][0]
    out[text] = {"d": "".join(d), "w": x * scale, "cap": cap * scale}

json.dump(out, sys.stdout)
