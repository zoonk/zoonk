"""Turns the film's words, the logo and the icons into outlines Blender can extrude.

python outlines.py <words.json> <out.json>
"""

import json
import re
import sys
from io import BytesIO
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.basePen import BasePen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import OverlapMode, instantiateVariableFont

ROOT = Path(__file__).resolve().parents[3]
FONTS = ROOT / "packages/player/src/_test-utils/fonts"
LOGO = ROOT / "apps/main/src/app/icon.svg"
WEIGHTS = {"head": 790, "text": 540}
TRACKING = {"head": -0.046, "text": -0.02}
STEPS = 14


class Flatten(BasePen):
    """Collects closed contours as points."""

    def __init__(self, glyphs=None):
        super().__init__(glyphs)
        self.contours, self.line = [], []

    def _moveTo(self, point):
        self.line = [point]

    def _lineTo(self, point):
        self.line.append(point)

    def _curveToOne(self, a, b, c):
        start = self.line[-1]
        for i in range(1, STEPS + 1):
            u = i / STEPS
            v = 1 - u
            self.line.append(
                tuple(v**3 * p + 3 * u * v * v * q + 3 * u * u * v * r + u**3 * s for p, q, r, s in zip(start, a, b, c))
            )

    def _closePath(self):
        # Points that nearly touch break Blender's fill.
        kept = []
        for point in self.line:
            if not kept or abs(point[0] - kept[-1][0]) + abs(point[1] - kept[-1][1]) > 0.5:
                kept.append(point)
        while len(kept) > 1 and abs(kept[0][0] - kept[-1][0]) + abs(kept[0][1] - kept[-1][1]) <= 0.5:
            kept.pop()
        self.line = kept
        if len(self.line) > 2:
            self.contours.append(self.line)
        self.line = []

    _endPath = _closePath


def face(weight):
    font = TTFont(FONTS / "geist-latin.woff2")
    font.flavor = None
    fixed = instantiateVariableFont(font, {"wght": weight}, overlap=OverlapMode.REMOVE)
    raw = BytesIO()
    fixed.save(raw)
    return fixed, hb.Font(hb.Face(raw.getvalue()))


def shape(text, fixed, shaper, tracking):
    buffer = hb.Buffer()
    buffer.add_str(text)
    buffer.guess_segment_properties()
    hb.shape(shaper, buffer, {"kern": True, "liga": False})
    em, glyphs, order = fixed["head"].unitsPerEm, fixed.getGlyphSet(), fixed.getGlyphOrder()
    x, letters = 0, []
    for info, place in zip(buffer.glyph_infos, buffer.glyph_positions):
        if info.codepoint == 0:
            raise SystemExit(f"No glyph for {text[info.cluster]!r} in {text!r}")
        pen = Flatten(glyphs)
        glyphs[order[info.codepoint]].draw(pen)
        if pen.contours:
            contours = [[(round(p / em, 4), round(q / em, 4)) for p, q in line] for line in pen.contours]
            letters.append({"x": round((x + place.x_offset) / em, 4), "contours": contours})
        x += place.x_advance + tracking * em
    return {"width": round(x / em - tracking, 4), "letters": letters}


def drawing(data, size):
    """An SVG path centered on 0 and one unit wide."""
    pen = Flatten()
    parse_path(data, pen)
    half = size / 2
    return [[(round((x - half) / size, 4), round((half - y) / size, 4)) for x, y in line] for line in pen.contours]


def main(source, target):
    words = json.loads(Path(source).read_text())
    out = {}
    for style, weight in WEIGHTS.items():
        fixed, shaper = face(weight)
        texts = {text for language in words.values() for text in walk(language.get(style, {}))}
        out[style] = {text: shape(text, fixed, shaper, TRACKING[style]) for text in sorted(texts)}
    paths = re.findall(r'<path d="([^"]+)" fill="#(?:171717|fff)"', LOGO.read_text())
    out["logo"] = [drawing(path, 1024) for path in paths]
    Path(target).write_text(json.dumps(out))


def walk(value):
    if isinstance(value, str):
        yield value
    else:
        for item in value.values() if isinstance(value, dict) else value:
            yield from walk(item)


if __name__ == "__main__":
    main(*sys.argv[1:3])
