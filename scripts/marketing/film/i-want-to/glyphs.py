"""Writes `glyphs.json`: Geist 800's letters as points, with their widths and kerning, for `type.mts`.

python glyphs.py ../../../../packages/player/src/_test-utils/fonts/geist-latin.woff2 glyphs.json

Needs `fonttools`, `brotli` and `skia-pathops`. Run it again to add a character.
"""

import json
import sys

import pathops
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzáàâãéêíóôõúçñÁÉÍÓÚÇÑ0123456789.,?!:;'’%+-=()/& "
CURVE_STEPS = 7

font = instantiateVariableFont(TTFont(sys.argv[1]), {"wght": 800})
shapes, names, widths = font.getGlyphSet(), font.getBestCmap(), font["hmtx"]
letters = {names[ord(char)]: char for char in CHARACTERS}


def outlines(name):
    """A letter's sides as points, down from the baseline, with overlaps merged and curves cut into short lines."""
    path = pathops.Path()
    shapes[name].draw(path.getPen(glyphSet=shapes))
    path.simplify(fix_winding=True)
    pen = DecomposingRecordingPen(shapes)
    path.draw(pen)
    found = []
    for step, points in pen.value:
        if step == "moveTo":
            found.append([points[0]])
        elif step == "lineTo":
            found[-1].append(points[0])
        elif step == "qCurveTo":
            for index, middle in enumerate(points[:-1]):
                start, last = found[-1][-1], index == len(points) - 2
                after = points[index + 1]
                end = after if last else ((middle[0] + after[0]) / 2, (middle[1] + after[1]) / 2)
                for count in range(1, CURVE_STEPS + 1):
                    t = count / CURVE_STEPS
                    found[-1].append(
                        tuple((1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c for a, b, c in zip(start, middle, end))
                    )
        elif step == "curveTo":
            raise ValueError(f"{name} has a cubic curve")
    return [[round(value) for x, y in outline for value in (x, -y)] for outline in found]


def kerning():
    """How much closer each pair of letters stands."""
    table, pairs = font["GPOS"].table, {}
    lookups = {i for f in table.FeatureList.FeatureRecord if f.FeatureTag == "kern" for i in f.Feature.LookupListIndex}
    for index in sorted(lookups):
        for part in table.LookupList.Lookup[index].SubTable:
            part = part.ExtSubTable if part.LookupType == 9 else part
            if part.LookupType != 2:
                continue
            for place, name in enumerate(part.Coverage.glyphs):
                if name not in letters:
                    continue
                if part.Format == 1:
                    values = {r.SecondGlyph: r.Value1 for r in part.PairSet[place].PairValueRecord}
                else:
                    row = part.Class1Record[part.ClassDef1.classDefs.get(name, 0)].Class2Record
                    values = {after: row[part.ClassDef2.classDefs.get(after, 0)].Value1 for after in letters}
                for after, value in values.items():
                    if after in letters and value:
                        pairs.setdefault(letters[name] + letters[after], getattr(value, "XAdvance", 0))
    return {pair: value for pair, value in pairs.items() if value}


glyphs = {char: {"outlines": outlines(name), "width": widths[name][0]} for name, char in letters.items()}

with open(sys.argv[2], "w") as file:
    json.dump({"glyphs": glyphs, "kern": kerning()}, file, ensure_ascii=False, separators=(",", ":"))
