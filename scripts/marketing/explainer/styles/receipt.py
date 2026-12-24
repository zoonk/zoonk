"""Receipt: thermal paper that feeds out of a printer, a register's display, label tape, stamps and coupons."""

import functools
import math

import numpy as np
import skia

from draw import (
    COLORS,
    SMOOTH,
    color,
    cue,
    noise,
    outline,
    paint,
    paper_grain,
    place,
    polygon,
    rounded,
    rounded_path,
    seed,
    shadow,
    share,
    text,
    text_width,
)
from layer import backdrop, frame_size
from paper import Placed
from sounds import beep, paper_slap, paper_slide, paper_tear, printer_feed, rubber_stamp, scissors

COLORS.update(
    mint="#8FE8C4",
    pink="#FF9EBB",
    lilac="#C3B2FF",
    red="#FF5A4F",
    night="#1A1530",
    sun="#FFD95A",
    ink="#1B1B22",
    thermal="#FBFAF6",
    stamp="#D9123A",
    mark="#F6F04A",
    deep="#0B8F63",
    led="#8DFFB0",
    amber="#FFB82E",
    plastic="#26262E",
)

SOUNDS = {
    "beep": lambda c, luck: [(beep(1400 + 30 * c.pitch), 0, -31, 0.3)],
    "feed": lambda c, luck: [(printer_feed(min(0.7, c.seconds)), 0, -27)],
    "slap": lambda c, luck: [(paper_slap(1.2 + 0.4 * luck), 0, -18)],
    "slide": lambda c, luck: [(paper_slide(), 0, -23), (paper_slap(0.9), 0.1, -21)],
    "snip": lambda c, luck: [(scissors(), 0, -16)],
    "stamp": lambda c, luck: [(rubber_stamp(), 0, -11)],
    "tear": lambda c, luck: [(paper_tear(), 0, -19)],
}


PUSH = 0.7
# The caption's word being said, on a tall frame.
SPOKEN = "sun"


def finish(canvas):
    paper_grain(canvas, 0.45)


@backdrop
def background(canvas, name):
    width, height = frame_size()
    canvas.drawRect(skia.Rect.MakeXYWH(-80, -80, width + 160, height + 160), paint(name))
    for y in range(-20, height + 60, 54):
        for x in range(-20, width + 60, 54):
            canvas.drawCircle(x, y, 4, paint("ink", 0.07))


def tear_off(canvas, t, name):
    """Opens a scene: a serrated edge runs up the screen, the way a receipt is torn off."""
    cue("tear", 0, "tear")
    if t >= 0.2:
        background(canvas, name)
    else:
        _tearing(canvas, share(t / 0.2), name)


@backdrop
def _tearing(canvas, progress, name):
    width, height = frame_size()
    y = height + 20 - (height + 60) * round((1 - (1 - progress) ** 2) * 6) / 6
    canvas.save()
    canvas.translate(-60, y)
    edge = _serrated(width + 120, height + 200)
    shadow(canvas, edge, 20)
    canvas.clipPath(edge, skia.ClipOp.kIntersect, True)
    canvas.translate(60, -y)
    background(canvas, name)
    canvas.restore()
    edge.offset(-60, y)
    return edge


# Type


def mono(canvas, x, y, words, size, name="ink", weight=700, align="left", alpha=1.0):
    path, width = outline(words, size, weight, face="mono")
    place(canvas, path, x - {"left": 0, "center": width / 2, "right": width}[align], y, paint(name, alpha))
    return width


@functools.lru_cache(900)
def _burnt(words, size, weight, dot):
    """The words as a thermal head burns them: drawn small, then every pixel is a dot."""
    small = size / dot
    path, length = outline(words, small, weight, face="mono")
    width, height = int(math.ceil(length)) + 2, int(small * 1.35) + 2
    pixels = np.zeros((height, width, 4), np.uint8)
    surface = skia.Surface(pixels)
    canvas = surface.getCanvas()
    canvas.clear(0)
    place(canvas, path, 1, int(small * 1.02), paint("black"))
    surface.flushAndSubmit()
    burnt = pixels[..., 3] > 112
    dots = np.zeros((height, width, 4), np.uint8)
    dots[burnt] = 255
    return skia.Image.fromarray(np.ascontiguousarray(dots), skia.ColorType.kRGBA_8888_ColorType), burnt


def _tinted(name, alpha=1.0, **more):
    return skia.Paint(ColorFilter=skia.ColorFilters.Blend(color(name, alpha), skia.BlendMode.kSrcIn), **more)


def thermal(canvas, x, y, words, size, name="ink", weight=700, align="left"):
    dot = 2 if size < 52 else 3 if size < 70 else 4 if size < 150 else 6
    image, _ = _burnt(words, size, weight, dot)
    width, height = image.width() * dot, image.height() * dot
    left = x - {"left": 0, "center": width / 2, "right": width}[align] - dot
    box = skia.Rect.MakeXYWH(left, y - int(size / dot * 1.02) * dot, width, height)
    canvas.drawImageRect(image, box, skia.SamplingOptions(skia.FilterMode.kNearest), _tinted(name))
    return width


# The receipt

FEED = 1500


class Row:
    """What the printer adds at `at`, `height` pixels of it."""

    def __init__(self, at, height, draw):
        self.at, self.height, self.draw = at, height, draw


def row(at, height, left=None, right=None, center=None, size=44, weight=700, name="ink", mark=None, draw=None):
    """A printed line. `mark` is when a highlighter crosses it."""

    def run(canvas, width, t):
        if mark is not None and t >= mark:
            reach = (width - 68) * min(1, (t - mark) / 0.3)
            canvas.drawRect(skia.Rect.MakeXYWH(34, height * 0.1, reach, height * 0.82), paint("mark"))
        y = height * 0.5 + size * 0.34
        if left:
            thermal(canvas, 48, y, left, size, name, weight)
        if right:
            thermal(canvas, width - 48, y, right, size, name, weight, "right")
        if center:
            thermal(canvas, width / 2, y, center, size, name, weight, "center")
        if draw:
            draw(canvas, width, t)

    return Row(at, height, run)


def dashes(at, height=34):
    def run(canvas, width, t):
        for i in range(int((width - 96) / 18)):
            canvas.drawRect(skia.Rect.MakeXYWH(48 + i * 18, height / 2 - 2, 10, 4), paint("ink"))

    return Row(at, height, run)


def blank(at, height):
    return Row(at, height, lambda canvas, width, t: None)


def barcode(at, height=120, start=5):
    def run(canvas, width, t):
        x, i = 150, 0
        while x < width - 150:
            thick = 3 + int(noise(start + i) * 4) * 3
            canvas.drawRect(skia.Rect.MakeXYWH(x, 12, thick, height - 24), paint("ink"))
            x += thick + 3 + int(noise(start * 3 + i) * 3) * 3
            i += 1

    return Row(at, height, run)


@functools.lru_cache(80)
def _serrated(width, height):
    path = skia.Path()
    path.moveTo(0, height)
    path.lineTo(0, 10)
    count = int(width / 18)
    step = width / count
    for i in range(count):
        path.lineTo((i + 0.5) * step, -8)
        path.lineTo((i + 1) * step, 10)
    path.lineTo(width, height)
    path.close()
    return path


def strip(canvas, width, height, both=False, lift=14, name="thermal"):
    """Receipt paper from (0, 0), torn at the top and, with `both`, at the bottom."""
    path = skia.Path(_serrated(round(width), round(height)))
    if both:
        count = int(width / 18)
        step = width / count
        teeth = [(0, height - 1)]
        for i in range(count):
            teeth += [((i + 0.5) * step, height + 17), ((i + 1) * step, height - 1)]
        path.addPath(polygon(teeth))
    if lift:
        shadow(canvas, path, lift)
    canvas.drawPath(path, paint(name))
    curl = [
        skia.Color(40, 40, 70, 34),
        skia.Color(255, 255, 255, 0),
        skia.Color(255, 255, 255, 0),
        skia.Color(40, 40, 70, 26),
    ]
    shine = skia.GradientShader.MakeLinear([skia.Point(0, 0), skia.Point(width, 0)], curl, [0, 0.12, 0.86, 1])
    canvas.drawPath(path, skia.Paint(Shader=shine, AntiAlias=True))


def receipt(canvas, t, rows, x, width=820, slot=940, name="receipt", label="RECEIPT", sound=True):
    """The printer at the bottom, with `rows` coming out of it as their time comes. `x` is its center."""
    fed = sum(one.height * share((t - one.at) * FEED / one.height) for one in rows if t >= one.at)
    feeding = any(0 <= t - one.at < one.height / FEED for one in rows)
    if sound:
        for one in rows:
            cue("feed", one.at, f"{name}{one.at:.2f}", seconds=one.height / FEED)
    beat = math.floor(t * 3)
    shake = (noise(beat * 3.1 + t * 30) - 0.5) * 3 if feeding else 0
    canvas.save()
    canvas.translate(x + shake, slot)
    canvas.rotate((noise(seed(name) + beat) - 0.5) * 0.35)
    canvas.save()
    canvas.clipRect(skia.Rect.MakeXYWH(-width / 2 - 60, -2400, width + 120, 2400))
    if fed > 0:
        top = -fed - 46
        canvas.translate(-width / 2, top)
        strip(canvas, width, 40 - top)
        y = 46
        for one in rows:
            if t >= one.at and top + y + one.height > -1400:
                canvas.save()
                canvas.translate(0, y)
                one.draw(canvas, width, t)
                canvas.restore()
            y += one.height
        canvas.translate(0, -top)
        bend = [skia.Color(30, 30, 60, 0), skia.Color(30, 30, 60, 90)]
        dim = skia.GradientShader.MakeLinear([skia.Point(0, -90), skia.Point(0, 0)], bend)
        canvas.drawRect(skia.Rect.MakeXYWH(0, -90, width, 90), skia.Paint(Shader=dim))
    canvas.restore()
    canvas.restore()
    _printer(canvas, x, slot, width, feeding, label)


def _printer(canvas, x, y, width, on, label):
    body = rounded_path(x - width / 2 - 80, y - 14, width + 160, 400, 38)
    shadow(canvas, body, 22)
    canvas.drawPath(body, paint("plastic"))
    rounded(canvas, x - width / 2 - 80, y - 14, width + 160, 26, 14, "#3A3A46")
    rounded(canvas, x - width / 2 - 22, y - 5, width + 44, 12, 6, "#08080C")
    canvas.drawCircle(x + width / 2 + 30, y + 62, 11, paint("led" if on else "deep"))
    mono(canvas, x - width / 2 - 34, y + 78, label, 30, "#7C7C8C")
    for i in range(9):
        rounded(canvas, x - 60 + i * 16, y + 50, 7, 34, 3, "#15151B")


# The register's display


@functools.lru_cache(600)
def _lit(words, size, dot):
    _, on = _burnt(words, size * dot, 900, dot)
    height, width = on.shape
    surface = skia.Surface(width * dot, height * dot)
    canvas = surface.getCanvas()
    canvas.clear(0)
    for y, x in zip(*np.nonzero(on)):
        canvas.drawRect(skia.Rect.MakeXYWH(x * dot + 0.6, y * dot + 0.6, dot - 1.2, dot - 1.2), paint("white"))
    return surface.makeImageSnapshot()


def _screen(canvas, x, y, label, name, width, height):
    body = rounded_path(x, y, width, height, 30)
    shadow(canvas, body, 18)
    canvas.drawPath(body, paint("plastic"))
    rounded(canvas, x + 22, y + 22, width - 44, height - 44, 16, "#0A1410" if name == "led" else "#190C08")
    mono(canvas, x + 48, y + 66, label, 32, name, alpha=0.75)


def display(canvas, x, y, label, value, name="led", width=700, height=250, alpha=1.0, size=21, dot=7):
    """A number in lights, from its top left corner."""
    _screen(canvas, x, y, label, name, width, height)
    if alpha <= 0:
        return
    image = _lit(value, size, dot)
    k = min(1, (width - 96) / image.width())
    wide, high = image.width() * k, image.height() * k
    box = skia.Rect.MakeXYWH(x + width - 48 - wide, y + height - 40 - high * 0.80, wide, high)
    canvas.drawImageRect(image, box, SMOOTH, _tinted(name, 0.5 * alpha, ImageFilter=skia.ImageFilters.Blur(9, 9)))
    canvas.drawImageRect(image, box, SMOOTH, _tinted(name, alpha))


def countdown(canvas, x, y, label, left, name="amber", width=700, height=250):
    """Lights that go out while the viewer thinks. `left` is the share still on."""
    _screen(canvas, x, y, label, name, width, height)
    step = (width - 90) / 8
    for i in range(8):
        lit = i < 8 - int((1 - left) * 8 + 1e-6)
        rounded(canvas, x + 48 + i * step, y + 98, step - 14, 104, 8, name, 1 if lit else 0.12)


# Labels, stamps and coupons


def _label_width(words, size):
    return len(words) * size * 0.6 + size * 0.9


def label(canvas, words, size, name="ink", ink="white", lift=7):
    """Embossed tape from a label maker, centered at (0, 0)."""
    words = words.upper()
    width, height = _label_width(words, size), size * 1.62
    tape = rounded_path(-width / 2, -height / 2, width, height, 7)
    if lift:
        shadow(canvas, tape, lift)
    canvas.drawPath(tape, paint(name))
    canvas.drawRect(skia.Rect.MakeXYWH(-width / 2 + 4, -height / 2 + 5, width - 8, 3), paint("white", 0.28))
    canvas.drawRect(skia.Rect.MakeXYWH(-width / 2 + 4, height / 2 - 8, width - 8, 3), paint("black", 0.25))
    mono(canvas, 1.5, size * 0.36 + 2.5, words, size, "black", 900, "center", 0.35)
    mono(canvas, 0, size * 0.36, words, size, ink, 900, "center")


def labels(
    canvas, t, name, x, y, lines, size, at, color="ink", ink="white", until=None, gap=0.14, align="left", end=(0, -1400)
):
    """A headline of labels stuck one under the other. `at` and `color` take one value or a list with one per line."""
    for i, line in enumerate(lines):
        lands = at[min(i, len(at) - 1)] if isinstance(at, (list, tuple)) else at + i * gap
        left = x + (_label_width(line, size) / 2 if align == "left" else 0)
        with Placed(
            canvas,
            t,
            f"{name}{i}",
            left,
            y + i * size * 1.86,
            (-1.2, 1, -0.6)[i % 3],
            at=lands,
            until=until,
            end=end,
            loose=0.35,
        ) as piece:
            if piece.on:
                label(canvas, line, size, color if isinstance(color, str) else color[i], ink, piece.lift)


def stamp(canvas, words, size, name="stamp", under=None, start=1):
    """A rubber stamp's worn print, centered at (0, 0). `words` is one line or a list of them."""
    lines = [words] if isinstance(words, str) else words
    width = max(text_width(line, size) for line in lines) + size * 0.9
    height = size * (0.98 * len(lines) + 0.62) + (size * 0.36 if under else 0)
    canvas.saveLayer(skia.Rect.MakeXYWH(-width / 2 - 30, -height / 2 - 30, width + 60, height + 60), None)
    rounded(canvas, -width / 2, -height / 2, width, height, size * 0.18, name, 0.92, size * 0.085)
    for i, line in enumerate(lines):
        text(canvas, 0, -height / 2 + size * (1.06 + i * 0.98), line, size, name, align="center", alpha=0.92)
    if under:
        text(canvas, 0, height / 2 - size * 0.2, under, size * 0.3, name, 600, "center", 0.92)
    worn = skia.Paint(BlendMode=skia.BlendMode.kDstOut, AntiAlias=True)
    for i in range(int(width * height / 900)):
        x, y = -width / 2 + noise(i + start) * width, -height / 2 + noise(i * 2.3 + start * 5) * height
        canvas.drawCircle(x, y, 1 + noise(i * 7.7) * 3.4, worn)
    canvas.restore()


def stamped(canvas, t, name, x, y, turn, at, words, size, **look):
    """A stamp brought down at `at`."""
    with Placed(canvas, t, name, x, y, turn, at=at, loose=0.15, sound="stamp") as piece:
        if piece.on:
            stamp(canvas, words, size, **look)


def coupon(canvas, width, height, name="thermal", lift=12):
    """A ticket with punched sides and a dashed line to cut along, from (0, 0)."""
    holes = skia.Path()
    for x in (0, width):
        holes.addCircle(x, height * 0.5, 26)
    ticket = skia.Op(rounded_path(0, 0, width, height, 16), holes, skia.PathOp.kDifference_PathOp)
    shadow(canvas, ticket, lift)
    canvas.drawPath(ticket, paint(name))
    dashed = paint("ink", 0.8, 4)
    dashed.setPathEffect(skia.DashPathEffect.Make([14, 12], 0))
    canvas.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(16, 16, width - 32, height - 32), 10, 10), dashed)


def loop(canvas, radius, height, turns, words, name="stamp", tilt=0.24):
    """A closed loop of paper that turns, with `words` printed around it, for something that never ends."""
    steps = 96
    ring = lambda angle: (math.sin(angle) * radius, math.cos(angle) * radius * tilt)

    def side(front):
        for i in range(steps):
            start, end = i / steps * 2 * math.pi, (i + 1) / steps * 2 * math.pi
            facing = math.cos((start + end) / 2)
            if (facing > 0) != front:
                continue
            (x0, y0), (x1, y1) = ring(start), ring(end)
            light = 0.62 + 0.38 * abs(facing) if front else 0.72 + 0.12 * abs(facing)
            brush = skia.Paint(Color=skia.Color(*(int(v * light) for v in (251, 250, 246))))
            piece = polygon(
                [(x0, y0 - height / 2), (x1, y1 - height / 2), (x1, y1 + height / 2), (x0, y0 + height / 2)]
            )
            canvas.drawPath(piece, brush)
            brush.setStyle(skia.Paint.kStroke_Style)
            brush.setStrokeWidth(1)
            canvas.drawPath(piece, brush)

    ground = skia.Path()
    ground.addOval(
        skia.Rect.MakeXYWH(-radius * 1.02, height / 2 - radius * tilt * 0.6, radius * 2.04, radius * tilt * 2)
    )
    blur = skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 16)
    canvas.drawPath(ground, skia.Paint(Color=skia.Color(0, 0, 0, 70), MaskFilter=blur, AntiAlias=True))
    side(False)
    side(True)
    letters = words * max(1, round(2 * math.pi * radius / (len(words) * height * 0.6 * 0.62)))
    size = 2 * math.pi * radius / len(letters) / 0.6
    for i, letter in enumerate(letters):
        angle = ((i / len(letters) + turns) % 1) * 2 * math.pi
        facing = math.cos(angle)
        if facing < 0.06:
            continue
        x, y = ring(angle)
        canvas.save()
        canvas.translate(x, y + size * 0.35)
        canvas.concat(skia.Matrix().setAll(facing, 0, 0, -math.sin(angle) * tilt, 1, 0, 0, 0, 1))
        mono(canvas, 0, 0, letter, size, name, 900, "center")
        canvas.restore()
