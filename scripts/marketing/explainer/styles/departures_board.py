"""Departures board: what someone says lands on a split-flap board, and what wasn't understood keeps turning."""

import functools
import math
from pathlib import Path

import skia

import paper
from draw import (
    COLORS,
    FACES,
    PRINT,
    WIDTH,
    cue,
    ease,
    noise,
    outline,
    paint,
    place,
    popped,
    pose,
    rounded,
    rounded_path,
    shadow,
    share,
)
from layer import backdrop, frame_size, on_the_way
from paper import SLAP, SLIDE, twitch
from paper import ring as ring
from sounds import airport_chime, card_flip, metal_sign, paper_slap, paper_slide, phone_ring

COLORS.update(
    ink="#14161A",
    night="#0E1013",
    hall="#2B3038",
    letters="#F6F3EA",
    yellow="#FFC61A",
    green="#12A56B",
    red="#EF3B2D",
    blue="#1F63F0",
    sky="#D9E6F2",
    steel="#8D95A1",
    paper="#FBF8F0",
    dim="#6C727D",
)

FONTS = Path(__file__).resolve().parents[1] / "fonts"
FACES.update(sign=FONTS / "Overpass[wght].ttf", board=FONTS / "BarlowCondensed-SemiBold.ttf")


def _cards_falling(c, luck):
    """Many small clicks that thin out as the letters settle. Words nobody catches are quieter."""
    count = int(min(46, max(8, c.seconds * 34)))
    level = -27 if c.name.endswith("lost") else -23
    clips = []
    for i in range(count):
        done = (i + noise(i * 3.1 + luck)) / count
        clip = card_flip(noise(i * 1.7 + luck * 9))
        clips.append((clip, done * c.seconds, level - 3 * done, 0.6 * (noise(i * 2.3) - 0.5)))
    return clips


SOUNDS = {
    "cards": _cards_falling,
    "change": lambda c, luck: [(paper_slide(0.3), 0, -19), (card_flip(0.2), 0.2, -15), (paper_slap(0.6), 0.22, -17)],
    "chime": lambda c, luck: [(airport_chime(), 0, -23)],
    "print": lambda c, luck: [(paper_slap(1.4), 0, -19)],
    "ring": lambda c, luck: [(phone_ring(), 0, -15)],
    "screen": lambda c, luck: [(paper_slide(0.3), 0, -18), (paper_slap(0.8), 0.14, -21)],
    "sign": lambda c, luck: [(metal_sign(), 0.1, -17), (paper_slide(0.2), 0, -26)],
    "ticket": lambda c, luck: [(paper_slide(0.3), 0, -18), (paper_slap(0.8), 0.14, -21)],
}

OPENING = 0.36
CAPTION_FACE = "sign"


def finish(canvas):
    """Nothing covers the frame: signs are clean and flat."""


@backdrop
def ground(canvas, name):
    """What every scene draws first."""
    canvas.drawRect(skia.Rect.MakeWH(*frame_size()), paint(name))


def change(canvas, gone, last_frame, new_frame):
    """The transition: the whole screen turns like one big card of the board."""
    width, tall = frame_size()

    def half(frame, top, height=1.0, dark=0.0):
        if height <= 0.01:
            return
        canvas.save()
        canvas.translate(0, tall / 2)
        canvas.scale(1, height)
        canvas.translate(0, -tall / 2)
        canvas.clipRect(skia.Rect.MakeXYWH(0, 0 if top else tall / 2, width, tall / 2))
        frame()
        canvas.drawRect(skia.Rect.MakeWH(width, tall), paint("black", dark))
        canvas.restore()

    gone = ease(gone)
    half(new_frame, True)
    half(last_frame, False)
    if gone < 0.5:
        half(last_frame, True, math.cos(gone * math.pi), 0.55 * gone)
    else:
        half(new_frame, False, -math.cos(gone * math.pi), 0.55 * (1 - gone))
    canvas.drawRect(skia.Rect.MakeXYWH(0, tall / 2 - 3, width, 6), paint("black", 0.55 * math.sin(gone * math.pi)))


# Plain letters, as on an airport's signs


def words_width(words, size, weight=800):
    return outline(words, size, weight, -0.012, "sign")[1]


def words(canvas, x, y, line, size, name="ink", weight=800, align="left", alpha=1.0):
    path, width = outline(line, size, weight, -0.012, "sign")
    place(canvas, path, x - {"left": 0, "center": width / 2, "right": width}[align], y, paint(name, alpha))
    return width


def fit(line, size, width, weight=800):
    return min(size, size * width / max(1, words_width(line, size, weight)))


# The board

BACKS = {
    "": ("#24272E", "#1D2026"),
    "yellow": ("yellow", "#F2B800"),
    "green": ("green", "#0F965F"),
    "red": ("red", "#DC3224"),
    "white": ("letters", "#E9E5D9"),
}
RANDOM = "ABCDEFGHIJKLMNOPRSTUVWY"
FALL = 0.075


@functools.lru_cache(6000)
def _card(letter, width, height, name, back):
    recorder = skia.PictureRecorder()
    canvas = recorder.beginRecording(skia.Rect.MakeWH(width, height))
    upper, lower = BACKS[back]
    canvas.save()
    canvas.clipPath(rounded_path(0, 0, width, height, height * 0.07), True)
    canvas.drawRect(skia.Rect.MakeWH(width, height / 2), paint(upper))
    canvas.drawRect(skia.Rect.MakeXYWH(0, height / 2, width, height / 2), paint(lower))
    canvas.restore()
    if letter.strip():
        size = height * 0.86
        path, wide = outline(letter, size, 600, 0, "board")
        canvas.translate(width / 2, height / 2 + size * 0.352)
        canvas.scale(min(1, width * 0.9 / wide), 1)
        place(canvas, path, -wide / 2, 0, paint(name))
    return recorder.finishRecordingAsPicture()


def _half_card(canvas, card, width, height, top, tall=1.0, dark=0.0):
    if tall <= 0.02:
        return
    canvas.save()
    canvas.translate(0, height / 2)
    canvas.scale(1, tall)
    canvas.translate(0, -height / 2)
    canvas.clipRect(skia.Rect.MakeXYWH(0, 0 if top else height / 2, width, height / 2))
    canvas.drawPicture(card)
    if dark:
        canvas.drawRect(skia.Rect.MakeWH(width, height), paint("black", dark))
    canvas.restore()


def _falling(canvas, x, y, width, height, old, new, gone):
    """The upper half of the old card falls and becomes the lower half of the new one. Each is (letter, color, back)."""
    before, after = (_card(letter, width, height, name, back) for letter, name, back in (old, new))
    canvas.save()
    canvas.translate(x, y)
    if gone <= 0 or gone >= 1:
        canvas.drawPicture(after if gone >= 1 else before)
    else:
        _half_card(canvas, after, width, height, True)
        _half_card(canvas, before, width, height, False)
        if gone < 0.5:
            _half_card(canvas, before, width, height, True, 1 - 2 * gone, 0.5 * gone)
        else:
            _half_card(canvas, after, width, height, False, 2 * gone - 1, 0.5 * (1 - gone))
    for box in (
        (0, height * 0.488, width, height * 0.024),
        (0, height * 0.43, width * 0.045, height * 0.14),
        (width * 0.955, height * 0.43, width * 0.045, height * 0.14),
    ):
        canvas.drawRect(skia.Rect.MakeXYWH(*box), paint("night"))
    canvas.restore()


def card(canvas, t, x, y, width, height, letter, at, turns=3, start=1, name="letters", back="", lost=False, until=None):
    """One card that starts turning at `at`, shows `turns` random letters and stops on `letter`.

    A `lost` one never stops, unless `until` says when.
    """
    blank, final = (" ", "letters", ""), (letter, name, back)
    fall = FALL * 1.5 if lost else FALL
    if lost:
        turns = int((until - at) / fall) + 1 if until else math.inf
    step = math.floor((t - at) / fall)
    if step < 0 or step > turns:
        _falling(canvas, x, y, width, height, blank, final, 1 if step > 0 else 0)
        return

    def shown(i):
        if i < 0:
            return blank
        if i == turns:
            return final
        return RANDOM[int(noise(start * 3.7 + i * 1.9) * len(RANDOM))], "dim" if lost else "letters", ""

    gone = min(1, ((t - at) / fall - step) * 1.25)
    _falling(canvas, x, y, width, height, shown(step - 1), shown(step), gone)


class Board:
    """A split-flap board with its first card's corner at (x, y). `start` changes the letters it turns through."""

    def __init__(self, canvas, t, x, y, columns, rows, width, height, gap=5, row_height=None, start=1):
        self.canvas, self.t, self.x, self.y = canvas, t, x, y
        self.columns, self.size, self.gap, self.start = columns, (width, height), gap, start
        self.row_height = row_height or height + gap * 2.4
        self.heard = []
        wide = columns * (width + gap) - gap + 68
        high = (rows - 1) * self.row_height + height + 68
        rounded(canvas, x - 34, y - 34, wide, high, 26, "night")
        rounded(canvas, x - 34, y - 34, wide, high, 26, "#3A3F49", 1, 5)
        for row in range(rows):
            for column in range(columns):
                _falling(canvas, *self.at(column, row), *self.size, (" ", "letters", ""), (" ", "letters", ""), 0)

    def at(self, column, row):
        return self.x + column * (self.size[0] + self.gap), self.y + row * self.row_height

    def row(self, row, parts, column=0, align="left"):
        """Puts words on a row, one part after the other: `(words, when)`, or `(words, when, options)`.

        The options are `name` and `back` for its colors, `turns`, and `lost` with `until`, as in `card`.
        """
        long = sum(len(part[0]) for part in parts)
        column = {"left": column, "center": (self.columns - long) // 2, "right": self.columns - long}[align]
        for line, at, *more in parts:
            options = {"turns": 3, **(more[0] if more else {})}
            lost = options.get("lost", False)
            # Words that land together make the sound of one.
            if all(abs(at - other) >= 0.05 for other in self.heard):
                seconds = 0.03 * len(line) + options["turns"] * FALL
                cue("cards", at, f"{row}{line}{'lost' if lost else ''}", seconds=seconds)
                self.heard.append(at)
            for i, letter in enumerate(line):
                x, y = self.at(column, row)
                if letter != " " or options.get("back"):
                    turning = {
                        **options,
                        "turns": options["turns"] + int(noise(column * 2.3 + row * 7 + self.start) * 3),
                        "start": column * 11 + row * 37 + self.start,
                    }
                    lands = at + i * 0.022 + noise(column * 5 + row) * 0.03
                    card(self.canvas, self.t, x, y, *self.size, letter, lands, **turning)
                column += 1


# Pictograms, drawn on 100 by 100


def _lines(*lines):
    path = skia.Path()
    for first, *rest in lines:
        path.moveTo(*first)
        for point in rest:
            path.lineTo(*point)
    return path


def _stroke(name, width, cap=skia.Paint.kSquare_Cap):
    brush = paint(name, 1, width)
    brush.setStrokeCap(cap)
    brush.setStrokeJoin(skia.Paint.kMiter_Join)
    return brush


def _phone(canvas, name):
    canvas.translate(50, 50)
    canvas.rotate(-45)
    rounded(canvas, -44, -9, 24, 34, 8, name)
    rounded(canvas, 20, -9, 24, 34, 8, name)
    handle = skia.Path()
    handle.moveTo(-44, 2)
    handle.cubicTo(-44, -32, 44, -32, 44, 2)
    handle.lineTo(24, 2)
    handle.cubicTo(24, -12, -24, -12, -24, 2)
    handle.close()
    canvas.drawPath(handle, paint(name))


def _person(canvas, name, dress=False):
    """Someone holding a phone."""
    canvas.drawCircle(50, 17, 13, paint(name))
    if dress:
        body = _lines(((36, 33), (64, 33), (80, 74), (20, 74)))
        body.close()
        canvas.drawPath(body, paint(name))
        canvas.drawPath(body, paint(name, 1, 5))
        rounded(canvas, 34, 70, 12, 30, 5, name)
        rounded(canvas, 54, 70, 12, 30, 5, name)
    else:
        rounded(canvas, 32, 33, 36, 40, 9, name)
        rounded(canvas, 33, 60, 15, 40, 6, name)
        rounded(canvas, 52, 60, 15, 40, 6, name)
    inward = 4 if dress else 0
    canvas.drawPath(_lines(((66 - inward, 40), (86, 46), (70, 20))), paint(name, 1, 9))
    canvas.drawPath(_lines(((33 + inward, 41), (20, 66))), paint(name, 1, 9))


def _again(canvas, name):
    circle = skia.Path()
    circle.addArc(skia.Rect.MakeXYWH(16, 16, 68, 68), -40, 290)
    canvas.drawPath(circle, _stroke(name, 13, skia.Paint.kButt_Cap))
    _shape(canvas, name, (94, 34), (62, 40), (86, 8))


def _ending(canvas, name):
    rounded(canvas, 4, 42, 40, 16, 3, name)
    for i in range(3):
        canvas.drawCircle(60 + i * 16, 50, 6.5, paint(name))


def _quote(canvas, name):
    for x in (13, 55):
        canvas.drawCircle(x + 15, 58, 15, paint(name))
        tail = skia.Path()
        tail.moveTo(x, 58)
        tail.cubicTo(x, 32, x + 13, 22, x + 27, 20)
        tail.lineTo(x + 27, 30)
        tail.cubicTo(x + 20, 34, x + 16, 40, x + 16, 48)
        tail.close()
        canvas.drawPath(tail, paint(name))


def _shape(canvas, name, *points):
    path = _lines(points)
    path.close()
    canvas.drawPath(path, paint(name))


ICONS = {
    "again": _again,
    "arrow": lambda c, name: c.drawPath(_lines(((8, 50), (88, 50)), ((56, 18), (88, 50), (56, 82))), _stroke(name, 15)),
    "cross": lambda c, name: c.drawPath(_lines(((18, 18), (82, 82)), ((82, 18), (18, 82))), _stroke(name, 16)),
    "ending": _ending,
    "man": _person,
    "phone": _phone,
    "play": lambda c, name: _shape(c, name, (24, 12), (88, 50), (24, 88)),
    "quote": _quote,
    "tick": lambda c, name: c.drawPath(_lines(((14, 54), (40, 80), (88, 22))), _stroke(name, 16)),
    "woman": functools.partial(_person, dress=True),
}


def icon(canvas, name, x, y, size, color="ink"):
    """A pictogram centered at (x, y). A name that isn't in `ICONS`, such as “50”, is written."""
    canvas.save()
    canvas.translate(x - size / 2, y - size / 2)
    canvas.scale(size / 100, size / 100)
    if name in ICONS:
        ICONS[name](canvas, color)
    else:
        words(canvas, 50, 76, name, fit(name, 78, 100), color, align="center")
    canvas.restore()


def waves(canvas, t, x, y, at, name="ink", scale=1.0):
    """Sound coming out of a phone at (x, y)."""
    for i in range(3):
        loud = share(math.sin((t - at) * 9 - i * 1.1) * 0.5 + 0.6)
        reach, arc = (46 + i * 30) * scale, skia.Path()
        arc.addArc(skia.Rect.MakeLTRB(x - reach, y - reach, x + reach, y + reach), -32, 64)
        brush = paint(name, loud, 12 * scale)
        brush.setStrokeCap(skia.Paint.kButt_Cap)
        canvas.drawPath(arc, brush)


# Signs, labels and tickets


def swung(t, at, seconds=0.34):
    """From 0 to 1, a little past it and back, for what hangs."""
    passed = (t - at) / seconds
    if passed <= 0:
        return 0
    return 1 if passed > 2.2 else 1 - math.exp(-5.2 * passed) * math.cos(2.6 * math.pi * passed)


def sign(canvas, t, x, y, width, height, line, at=0, mark=None, name="yellow", ink="ink", size=None, **more):
    """A sign that drops from the ceiling on two rods and swings, with an `icon` beside its words when `mark` names one.

    With `hung` off it pops up in its place, without rods. `arrow` points somewhere, in degrees from the right. From
    `until` a hung sign goes back up, and one that isn't is gone.
    """
    hung, arrow, until = more.get("hung", True), more.get("arrow"), more.get("until")
    if t < at or (until is not None and t >= until + (0.3 if hung else 0)):
        return
    cue("sign", at, line)
    swing = math.exp(-(t - at) * 3.2) * math.sin((t - at) * 9) * 1.6
    canvas.save()
    if hung:
        up = (1 - swung(t, at)) * (y + height + 60)
        if until is not None and t >= until:
            up += ease((t - until) / 0.28) * (y + height + 80)
        canvas.translate(x + width / 2, -up)
        canvas.rotate(swing)
        canvas.translate(-width / 2, 0)
        for rod in (0.14, 0.86):
            canvas.drawRect(skia.Rect.MakeXYWH(width * rod - 5, -900, 10, 904 + y), paint("#5B626D"))
    else:
        scale = pose(t, at, [0.72, 1.05, 0.99, 1])
        canvas.translate(x + width / 2, y + height / 2)
        canvas.scale(scale, scale)
        canvas.rotate(swing / 2)
        canvas.translate(-width / 2, -y - height / 2)
    plate = rounded_path(0, y, width, height, 16)
    shadow(canvas, plate, 16)
    canvas.drawPath(plate, paint(name))
    edge = height * 0.16
    left, arrow_size = edge * 1.5, height * 0.6 if arrow is not None else 0
    if mark:
        side = height - 2 * edge
        tile = left - edge * 0.3
        rounded(canvas, tile, y + edge, side, side, 9.6, ink)
        icon(canvas, mark, tile + side / 2, y + height / 2, side * 0.7, name)
        left += side + edge * 0.9
    size = fit(line, size or height * 0.6, width - left - edge * 1.5 - arrow_size)
    words(canvas, left, y + height / 2 + size * 0.345, line, size, ink)
    if arrow is not None:
        canvas.translate(width - edge * 1.4 - arrow_size / 2, y + height / 2)
        canvas.rotate(arrow)
        icon(canvas, "arrow", 0, 0, arrow_size * 0.86, ink)
    canvas.restore()


def strip(canvas, t, x, y, line, at, size=52, name="letters", ink="ink", align="left", weight=700):
    """A flat label that slides open."""
    if t < at:
        return
    width, height = words_width(line, size, weight) + 60, size * 1.55
    x -= {"left": 0, "center": width / 2, "right": width}[align]
    canvas.save()
    canvas.clipRect(skia.Rect.MakeXYWH(x, y, width * (1 - (1 - share((t - at) / 0.2)) ** 3), height))
    rounded(canvas, x, y, width, height, 8, name)
    words(canvas, x + 30, y + height / 2 + size * 0.345, line, size, ink, weight)
    canvas.restore()


def translated(canvas, t, y, line, at, who="man", name="letters", until=None):
    """What a line on the board means, with the pictogram of who says it, in the middle of the frame."""
    if t < at or (until is not None and t >= until):
        return
    x = WIDTH / 2 - (words_width(line, 50, 700) + 60) / 2 + 48
    scale = popped(t - at)
    canvas.save()
    canvas.translate(x - 62, y + 39)
    canvas.scale(scale, scale)
    rounded(canvas, -46, -52, 92, 104, 10, "ink")
    icon(canvas, who, 0, 2, 84, name)
    canvas.restore()
    strip(canvas, t, x, y, line, at, 50, name)


def _bars(canvas, x, y, width, height):
    i = drawn = 0
    while drawn < width - 4:
        bar = 3 + int(noise(3 + i * 1.7) * 4) * 2.6
        canvas.drawRect(skia.Rect.MakeXYWH(x + drawn, y, min(bar, width - drawn), height), paint("ink"))
        drawn += bar + 3 + int(noise(6 + i * 2.9) * 3) * 3
        i += 1


def ticket(canvas, t, x, y, width, height, title, at, fields=(), name="blue", turn=-2, start=(0, 900)):
    """A boarding pass. Each field is (label, value, x and y from 0 to 1, when it's printed or None, size).

    A value that starts with a question mark is red.
    """
    if t < at:
        return
    cue("ticket", at, title)
    left, (tilt, dx, dy) = pose(t, at, SLIDE), twitch(title, t, 0.3)
    canvas.save()
    canvas.translate(x + width / 2 + start[0] * left + dx, y + height / 2 + start[1] * left + dy)
    canvas.rotate(turn + left * 4 + tilt)
    canvas.translate(-width / 2, -height / 2)
    tear, holes = width * 0.74, skia.Path()
    holes.addCircle(tear, 0, 24)
    holes.addCircle(tear, height, 24)
    shape = skia.Op(rounded_path(0, 0, width, height, 26), holes, skia.PathOp.kDifference_PathOp)
    shadow(canvas, shape, 18)
    canvas.drawPath(shape, paint("paper"))
    canvas.save()
    canvas.clipPath(shape, skia.ClipOp.kIntersect, True)
    canvas.drawRect(skia.Rect.MakeWH(width, height * 0.17), paint(name))
    canvas.restore()
    words(canvas, 44, height * 0.119, title, height * 0.095, "letters")
    dashes = _stroke("steel", 5, skia.Paint.kButt_Cap)
    dashes.setPathEffect(skia.DashPathEffect.Make([10, 16], 0))
    canvas.drawLine(tear, height * 0.2, tear, height - 34, dashes)
    _bars(canvas, tear + 46, height * 0.27, width - tear - 92, height * 0.6)
    for label, value, across, down, printed, size in fields:
        left, top = 44 + across * (tear - 88), height * (0.2 + 0.8 * down)
        words(canvas, left, top, label, height * 0.062, "dim", 700)
        if printed is None or t >= printed:
            if printed is not None:
                cue("print", printed, label)
            scale = 1 if printed is None else pose(t, printed, PRINT)
            canvas.save()
            canvas.translate(left, top + size * 0.92)
            canvas.scale(scale, scale)
            words(canvas, 0, 0, value, size, "red" if value.startswith("?") else "ink")
            canvas.restore()
    canvas.restore()


def stamped(canvas, t, x, y, line, at, name="green", size=120, turn=-9):
    if t < at:
        return
    cue("stamp", at, line)
    scale, width = pose(t, at, SLAP), words_width(line, size) + 68
    with on_the_way(canvas, x, y, scale != 1):
        canvas.save()
        canvas.translate(x, y)
        canvas.rotate(turn)
        canvas.scale(scale, scale)
        rounded(canvas, -width / 2, -size * 0.62, width, size * 1.24, 18, "paper", 0.93)
        rounded(canvas, -width / 2, -size * 0.62, width, size * 1.24, 18, name, 1, 12)
        words(canvas, 0, size * 0.345, line, size, name, align="center")
        canvas.restore()


def clock(canvas, t, x, y, radius, hour, minute, at=0):
    """A station clock."""
    if t < at:
        return
    scale, case = swung(t, at, 0.3), skia.Path()
    case.addCircle(0, 0, radius)
    canvas.save()
    canvas.translate(x, y)
    canvas.scale(scale, scale)
    shadow(canvas, case, 18)
    canvas.drawPath(case, paint("ink"))
    canvas.drawCircle(0, 0, radius * 0.92, paint("letters"))

    def bar(degrees, wide, top, long):
        canvas.save()
        canvas.rotate(degrees)
        canvas.drawRect(
            skia.Rect.MakeXYWH(-radius * wide / 2, -radius * top, radius * wide, radius * long), paint("ink")
        )
        canvas.restore()

    for i in range(60):
        bar(i * 6, *((0.068, 0.86, 0.2) if i % 5 == 0 else (0.024, 0.86, 0.07)))
    bar((hour % 12 + minute / 60) * 30, 0.09, 0.52, 0.68)
    bar(minute * 6, 0.07, 0.8, 0.96)
    canvas.drawCircle(0, 0, radius * 0.07, paint("red"))
    canvas.restore()


def countdown(canvas, t, x, y, width, start, end, name="ink", count=12, height=26):
    """A row of lights that go out from `start` to `end`, while the viewer thinks."""
    for i in range(count):
        out = start + (end - start) * (count - 1 - i) / count
        rounded(canvas, x + i * width / count, y, width / count - 10, height, 5, name, 1 if t < out else 0.2)


class Screen(paper.Screen):
    """On a phone's dark edge."""

    def card(self):
        phone = rounded_path(-30, -30, 1140, self.height + 60, 70)
        shadow(self.canvas, phone, 20 / self.scale)
        self.canvas.drawPath(phone, paint("ink"))
        glass = rounded_path(-10, -10, 1100, self.height + 20, 52)
        self.canvas.drawPath(glass, paint("white"))
        self.picture(glass)
