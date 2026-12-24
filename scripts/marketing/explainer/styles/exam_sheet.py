"""Exam sheet: a printed exam on a desk, answered with a pen, a highlighter and an eraser."""

import math
from pathlib import Path

import skia

from draw import (
    COLORS,
    FACES,
    HEIGHT,
    WIDTH,
    cue,
    ease,
    noise,
    outline,
    paint,
    paper_grain,
    place,
    polygon,
    pose,
    shadow,
    share,
    smooth,
)
from layer import Layer, backdrop, frame_size
from paper import SLIDE, twitch
from sounds import marker, paper_slap, paper_slide, pencil_scratch

COLORS.update(
    ink="#1B1C22",
    red="#E3262E",
    blue="#1F49C9",
    paper="#FFFEFA",
    rule="#C9CCD6",
    yellow="#FFE03A",
    green="#0E7A5F",
    petrol="#0F5963",
    plum="#5B2A6E",
    tomato="#E8553D",
    mustard="#F2B233",
    navy="#1B2A5C",
    gray="#8A8D98",
    rubber="#F4879B",
)

FONTS = Path(__file__).resolve().parents[1] / "fonts"
FACES.update(serif=FONTS / "SourceSerif4[opsz,wght].ttf", hand=FONTS / "Caveat[wght].ttf")

SOUNDS = {
    "sheet": lambda c, luck: [(paper_slide(0.34), 0, -17), (paper_slap(0.9), 0.18, -20)],
    "stroke": lambda c, luck: [(pencil_scratch(max(0.08, c.seconds), 7), 0, -25)],
    "write": lambda c, luck: [(pencil_scratch(max(0.1, c.seconds), 11), 0, -26)],
    "rub": lambda c, luck: [(marker(max(0.2, c.seconds), 14), 0, -19)],
    "highlight": lambda c, luck: [(marker(max(0.12, c.seconds), 1 / max(0.12, c.seconds)), 0, -21)],
}

PUSH = 0.7
LANDED = 0.24
# On a tall frame the sheet's header is over the pictures.
TALL_TOP = 384

# The pen, the highlighter and the eraser lie over everything, so they wait here until the frame's end.
_tools = []
_leaving = False
_kept = False


def finish(canvas):
    for tool in _tools:
        tool(canvas)
    _tools.clear()
    paper_grain(canvas)


def _hold(canvas, tool, x, y, *more):
    """Puts a tool over a point of the turned sheet. The tool itself stays level."""
    if isinstance(canvas, Layer):
        canvas.hold(lambda over: tool(over, 0, 0, *more), x, y)
        return
    there = canvas.getTotalMatrix().mapXY(x, y)

    def show(over):
        level = skia.Matrix()
        if over.getTotalMatrix().invert(level):
            point = level.mapXY(there.x(), there.y())
            tool(over, point.x(), point.y(), *more)

    _tools.append(show)


def change(canvas, gone, last_frame, new_frame):
    """The transition: the last scene's sheet is lifted off the new one. A `kept` sheet stays where it is."""
    global _leaving
    new_frame()
    if _kept:
        return
    gone, held, (width, height) = gone**1.6, _tools[:], frame_size()
    canvas.save()
    canvas.translate(-width * 1.15 * gone, -height * 0.25 * gone)
    canvas.rotate(-13 * gone)
    _leaving = True
    last_frame()
    _leaving = False
    canvas.restore()
    _tools[:] = held


def desk(canvas, name):
    """What every scene draws first."""
    global _kept
    if _leaving:
        return
    _tools.clear()
    _kept = False
    _wood(canvas, name)


@backdrop
def _wood(canvas, name):
    width, height = frame_size()
    canvas.drawRect(skia.Rect.MakeXYWH(-90, -90, width + 180, height + 180), paint(name))
    for i in range(-3, height // 62 + 9):
        canvas.drawLine(-60, i * 62 + 20, width + 60, i * 62 - 26, paint("black", 0.045, 3))


def _letters(words, size, face, weight):
    return outline(words, size, weight, 0 if face == "hand" else -0.012, face)


def _line(canvas, x, y, words, size, name, face, weight, align="left"):
    path, width = _letters(words, size, face, weight)
    place(canvas, path, x - {"left": 0, "center": width / 2, "right": width}[align], y, paint(name))
    return width


def printed_width(words, size, weight=700):
    return _letters(words, size, "serif", weight)[1]


def printed(canvas, x, y, words, size, name="ink", weight=700, align="left"):
    return _line(canvas, x, y, words, size, name, "serif", weight, align)


def hand_width(words, size):
    return _letters(words, size, "hand", 700)[1]


def hand(canvas, x, y, words, size, name="blue", align="left"):
    """Handwriting that's already there. `write` is the one that appears."""
    return _line(canvas, x, y, words, size, name, "hand", 700, align)


def fit(words, size, width=1540):
    """The size at which a sentence, as a list of words, fits the sheet."""
    long = sum(printed_width(word, size) for word in words) + size * 0.24 * (len(words) - 1)
    return size * min(1, width / long)


def sentence(canvas, x, y, words, size, skip=(), name="ink"):
    """A printed sentence, as a list of words. Returns where each one is, as (x, width), for the tools."""
    places = []
    for i, word in enumerate(words):
        width = printed_width(word, size)
        if i not in skip:
            printed(canvas, x, y, word, size, name)
        places.append((x, width))
        x += width + size * 0.24
    return places


def _blank(canvas, place, box, tag, title, page):
    """An empty sheet, turned, with its header. Whoever calls it restores the canvas."""
    (x, y, width, height), (dx, dy, turn) = box, place
    _turned(canvas, dx, dy, turn, *frame_size())
    edge = polygon([(x, y), (x + width, y), (x + width, y + height), (x, y + height)])
    shadow(canvas, edge, 26)
    canvas.drawPath(edge, paint("paper"))
    if title:
        printed(canvas, x + 70, y + 70, title, 30, weight=600)
        printed(canvas, x + width - 70, y + 70, page, 30, "gray", 600, "right")
        canvas.drawLine(x + 70, y + 92, x + width - 70, y + 92, paint("ink", 1, 3.5))
    if tag:
        wide = printed_width(tag, 40) + 44
        canvas.drawRect(skia.Rect.MakeXYWH(x + 70, y + 126, wide, 60), paint("ink"))
        printed(canvas, x + 92, y + 169, tag, 40, "white")


def _turned(canvas, dx, dy, turn, width, height):
    canvas.translate(width / 2 + dx, height / 2 + dy)
    canvas.rotate(turn)
    canvas.translate(-width / 2, -height / 2)


@backdrop
def _tall_sheet(canvas, place, *header):
    width, height = frame_size()
    canvas.save()
    _blank(canvas, (place[0], place[1] * height / HEIGHT, place[2]), (30, 172, width - 60, height), *header)
    canvas.restore()


class Sheet:
    """The exam sheet. What's drawn inside `with Sheet(...):` turns with it, in the frame's own coordinates.

    With `at` it slides in then, from `start`. Without it, it's the one the last scene's sheet uncovers, or the same
    one still on the desk when it's `kept`.
    """

    def __init__(
        self,
        canvas,
        t,
        turn=0,
        tag="",
        title="",
        page="",
        at=None,
        start=(1900, 60),
        kept=False,
        box=(100, 58, 1700, 1200),
    ):
        global _kept
        _kept = kept
        self.canvas, self.tag, self.title, self.page, self.box = canvas, tag, title, page, box
        left = 0 if at is None else pose(t, at, SLIDE)
        if not kept:
            cue("sheet", at or 0, tag or title)
        tilt, x, y = twitch(tag or title or "sheet", t, 0.25)
        self.place = (x + start[0] * left, y + start[1] * left, turn + tilt + left * 6)

    def __enter__(self):
        self.canvas.save()
        if isinstance(self.canvas, Layer):
            _tall_sheet(self.canvas, self.place, self.tag, self.title, self.page)
            _turned(self.canvas, *self.place, WIDTH, HEIGHT)
        else:
            _blank(self.canvas, self.place, self.box, self.tag, self.title, self.page)
        return self

    def __exit__(self, *_):
        self.canvas.restore()


def pile(t, sheets):
    """Sheets of one scene that land on each other: `[(when, draw), ...]`, each drawn by `draw(t)`."""
    top = max((i for i, (when, _) in enumerate(sheets) if t >= when - 1e-6), default=0)
    when, run = sheets[top]
    if top and t < when + LANDED:
        held = _tools[:]
        sheets[top - 1][1](when - 1e-3)
        _tools[:] = held
    run(t)


# The tools, each with its tip at (x, y)


def pen(canvas, x, y, name="red", turn=-58, scale=1):
    canvas.save()
    canvas.translate(x, y)
    canvas.rotate(turn)
    canvas.scale(scale, scale)
    shadow(canvas, polygon([(0, 0), (34, -9), (74, -19), (560, -19), (560, 19), (74, 19), (34, 9)]), 16)
    canvas.drawPath(polygon([(0, 0), (34, -9), (34, 9)]), paint("#D8B15A"))
    canvas.drawPath(polygon([(34, -9), (74, -19), (74, 19), (34, 9)]), paint(name))
    for box, tone, alpha in (
        ((74, -19, 486, 38), "white", 1),
        ((74, -19, 486, 12), name, 0.18),
        ((380, -21, 185, 42), name, 1),
        ((400, -31, 130, 12), name, 1),
        ((74, 8, 486, 11), "black", 0.1),
    ):
        canvas.drawRect(skia.Rect.MakeXYWH(*box), paint(tone, alpha))
    canvas.restore()


def highlighter(canvas, x, y, turn=-52):
    canvas.save()
    canvas.translate(x, y)
    canvas.rotate(turn)
    body = polygon([(0, -16), (0, 16), (46, 24), (80, 40), (470, 40), (470, -40), (80, -40), (46, -24)])
    shadow(canvas, body, 16)
    canvas.drawPath(body, paint("#F2C800"))
    canvas.drawPath(polygon([(0, -16), (0, 16), (46, 24), (46, -24)]), paint("yellow"))
    canvas.drawRect(skia.Rect.MakeXYWH(150, -40, 210, 80), paint("ink"))
    canvas.drawRect(skia.Rect.MakeXYWH(80, 22, 390, 18), paint("black", 0.12))
    canvas.restore()


def eraser(canvas, x, y, turn=-18):
    canvas.save()
    canvas.translate(x, y)
    canvas.rotate(turn)
    body = skia.Path()
    body.addRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(-115, -60, 230, 120), 20, 20))
    shadow(canvas, body, 18)
    canvas.drawPath(body, paint("rubber"))
    canvas.drawRect(skia.Rect.MakeXYWH(-35, -62, 155, 124), paint("navy"))
    canvas.drawRect(skia.Rect.MakeXYWH(-35, -62, 155, 16), paint("white", 0.25))
    canvas.restore()


# Lines a hand draws, for `stroke`


def loop(x, y, width, height):
    """A ring around the box, a little open and a little off."""
    points = []
    for i in range(44):
        angle = -2.2 + i / 40 * 2 * math.pi
        reach = 1 + 0.035 * math.sin(angle * 2 + 1) + 0.04 * i / 40
        points.append(
            (
                x + width / 2 + math.cos(angle) * width / 2 * reach,
                y + height / 2 + math.sin(angle) * height / 2 * reach,
            )
        )
    return smooth(points, False)


def straight(x0, y0, x1, y1, start=1):
    shaky = lambda i, part, amount: (noise(start * part + i) - 0.5) * amount
    return smooth(
        [(x0 + (x1 - x0) * i / 7 + shaky(i, 7, 3), y0 + (y1 - y0) * i / 7 + shaky(i, 13, 9)) for i in range(8)], False
    )


def arrow(x0, y0, x1, y1, bend=60):
    long = math.hypot(x1 - x0, y1 - y0)
    x, y = (x0 + x1) / 2 - (y1 - y0) / long * bend, (y0 + y1) / 2 + (x1 - x0) / long * bend
    path = smooth([(x0, y0), (x, y), (x1, y1)], False)
    angle = math.atan2(y1 - y, x1 - x)
    path.moveTo(x1 + 44 * math.cos(angle + 2.6), y1 + 44 * math.sin(angle + 2.6))
    path.lineTo(x1, y1)
    path.lineTo(x1 + 44 * math.cos(angle - 2.6), y1 + 44 * math.sin(angle - 2.6))
    return path


def tick(x, y, size):
    return smooth([(x - size * 0.5, y), (x - size * 0.1, y + size * 0.42), (x + size * 0.7, y - size * 0.6)], False)


def stroke(canvas, t, path, at, seconds=0.3, name="red", width=11, held=True):
    """Draws a line with the pen, from `at`."""
    if t < at:
        return
    cue("stroke", at, f"{at:.2f}", seconds=seconds)
    drawn = max(1e-4, ease((t - at) / seconds))
    left = path
    if drawn < 1 or (held and t < at + seconds + 0.12):
        left, tip = _so_far(path, drawn)
        if held and tip and t < at + seconds + 0.12:
            _hold(canvas, pen, tip.x(), tip.y(), name)
    canvas.drawPath(left, paint(name, 1, width))


def _so_far(path, amount):
    """The first part of a path that may have several lines, and where the pen is on it."""
    measure, lengths = skia.PathMeasure(path, False), []
    while measure.getLength() > 0:
        lengths.append(measure.getLength())
        if not measure.nextContour():
            break
    measure, rest, drawn, tip = skia.PathMeasure(path, False), sum(lengths) * amount, skia.Path(), None
    for length in lengths:
        measure.getSegment(0, min(rest, length), drawn, True)
        if where := measure.getPosTan(min(rest, length)):
            tip = where[0]
        rest -= length
        if rest <= 0:
            break
        measure.nextContour()
    return drawn, tip


def cross(canvas, t, x, y, size, at, name="red", width=13):
    half = size / 2
    stroke(canvas, t, straight(x - half, y - half, x + half, y + half), at, 0.12, name, width)
    stroke(canvas, t, straight(x + half, y - half, x - half, y + half, 3), at + 0.13, 0.12, name, width)


def write(canvas, t, x, y, words, size, at, seconds=None, name="blue", align="left"):
    """Handwriting that appears as the pen moves. Returns its x and width, also before it's there."""
    width = hand_width(words, size)
    x -= {"left": 0, "center": width / 2, "right": width}[align]
    if t < at:
        return x, width
    seconds = seconds or max(0.18, len(words) * 0.045)
    cue("write", at, f"{at:.2f}", seconds=seconds)
    done = share((t - at) / seconds)
    canvas.save()
    if done < 1:
        shown = skia.Rect.MakeXYWH(x - 20, y - size * 1.1, width * done + 20, size * 1.7)
        canvas.clipRect(shown, skia.ClipOp.kIntersect, True)
    hand(canvas, x, y, words, size, name)
    canvas.restore()
    if t < at + seconds + 0.1:
        _hold(canvas, pen, x + width * done, y - size * 0.22 + math.sin(t * 46) * size * 0.17, name)
    return x, width


def rub_out(canvas, t, x, y, width, height, at, run, seconds=0.5):
    """Erases what `run()` draws inside the box. Returns whether it's gone."""
    if t < at:
        run()
        return False
    cue("rub", at, f"{at:.2f}", seconds=seconds)
    done = share((t - at) / seconds)
    if done < 1:
        canvas.save()
        canvas.clipRect(skia.Rect.MakeXYWH(x + width * done, y - 40, width * (1 - done) + 60, height + 80))
        run()
        canvas.restore()
        canvas.save()
        canvas.clipRect(skia.Rect.MakeXYWH(x - 10, y - 40, width * done + 10, height + 80))
        canvas.saveLayerAlpha(None, 34)
        run()
        canvas.restore()
        canvas.restore()
        _hold(canvas, eraser, x + width * done, y + height / 2 + math.sin(t * 38) * height * 0.42)
    for i in range(12):
        if done > i / 12:
            canvas.save()
            canvas.translate(x + width * (i + 0.4) / 12 + (noise(i * 3) - 0.5) * 30, y + height + 10 + noise(i) * 34)
            canvas.rotate(noise(i * 5) * 180)
            canvas.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(-9, -3, 18, 7), 3, 3), paint("rubber", 0.85))
            canvas.restore()
    return done >= 1


def highlight(canvas, t, x, y, width, height, at, seconds=0.3):
    if t < at:
        return
    cue("highlight", at, f"{at:.2f}", seconds=seconds)
    done = ease((t - at) / seconds)
    end = x + width * done
    brush = paint("yellow", 0.95)
    brush.setBlendMode(skia.BlendMode.kMultiply)
    canvas.drawPath(
        polygon([(x - 10, y + 6), (end + 6, y - 4), (end + 2, y + height + 2), (x - 14, y + height + 8)]), brush
    )
    if done < 1:
        _hold(canvas, highlighter, end, y + height / 2)


def bubble(canvas, t, x, y, letter, at=None, name="blue", radius=46, seconds=0.32):
    """An option's circle. The pen fills it in from `at`."""
    canvas.drawCircle(x, y, radius, paint("ink", 1, 5))
    printed(canvas, x, y + radius * 0.42, letter, radius * 1.15, weight=600, align="center")
    if at is None or t < at:
        return
    cue("stroke", at, f"{letter}{at:.2f}", seconds=seconds)
    done = share((t - at) / seconds)
    inside, scribble = skia.Path(), skia.Path()
    inside.addCircle(x, y, radius - 3)
    for i in range(int(16 * done) + 1):
        go = scribble.lineTo if i else scribble.moveTo
        go(x + (-radius if i % 2 else radius), y - radius + i * radius / 8 + (noise(i) - 0.5) * 4)
    canvas.save()
    canvas.clipPath(inside, skia.ClipOp.kIntersect, True)
    canvas.drawPath(scribble, paint(name, 1, radius * 0.23))
    canvas.restore()
    if t < at + seconds + 0.1:
        _hold(canvas, pen, x + math.sin(t * 50) * radius * 0.6, y - radius + 2 * radius * done, name)


# On the desk, around (0, 0), for `Placed`


def note(canvas, width, height, name="yellow", lift=16):
    """A sticky note."""
    x, y = -width / 2, -height / 2
    shape = polygon([(x, y), (-x, y), (-x, -y), (x, -y)])
    shadow(canvas, shape, lift)
    canvas.drawPath(shape, paint(name))
    canvas.drawRect(skia.Rect.MakeXYWH(x, y, width, height * 0.13), paint("black", 0.06))


def clock(canvas, radius, left, lift=22):
    """The exam's clock. `left` is the share of the time that's left, from 1 to 0."""
    turn, case = 360 * (1 - left), skia.Path()
    case.addCircle(0, 0, radius)
    shadow(canvas, case, lift)
    canvas.drawPath(case, paint("ink"))
    canvas.drawCircle(0, 0, radius * 0.87, paint("white"))
    if left > 0:
        reach, wedge = radius * 0.74, skia.Path()
        wedge.moveTo(0, 0)
        wedge.arcTo(skia.Rect.MakeLTRB(-reach, -reach, reach, reach), -90 + turn, 360 * left - 0.01, False)
        wedge.close()
        canvas.drawPath(wedge, paint("red", 0.92))
    for i in range(12):
        canvas.save()
        canvas.rotate(i * 30)
        inner = 0.68 if i % 3 == 0 else 0.74
        canvas.drawLine(0, -radius * 0.8, 0, -radius * inner, paint("ink", 1, radius * 0.035))
        canvas.restore()
    canvas.save()
    canvas.rotate(turn)
    canvas.drawLine(0, radius * 0.12, 0, -radius * 0.68, paint("ink", 1, radius * 0.06))
    canvas.restore()
    canvas.drawCircle(0, 0, radius * 0.08, paint("ink"))
