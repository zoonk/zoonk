"""What every style draws with: the frame, colors, type, timing and the cues that become sounds."""

import functools
import math
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import skia
import uharfbuzz as hb
from scipy.ndimage import sobel, zoom

from layer import HEIGHT, WIDTH, Layer, frame_size

FPS = 30
FRAME = 1 / FPS
REPO = Path(__file__).resolve().parents[3]
GEIST = REPO / "apps/apple/ZoonkShared/Resources/Fonts"
# Variable fonts by the name `outline` takes. A style adds its own.
FACES = {"sans": GEIST / "Geist[wght].ttf", "mono": GEIST / "GeistMono[wght].ttf"}
# Settings of a font besides its weight, such as {"display": {"opsz": 14}}.
AXES = {}
COLORS = {"black": "#121212", "white": "#FFFFFF"}
SMOOTH = skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear)
SHRINK = skia.SamplingOptions(skia.CubicResampler.Mitchell())


def rgb(name):
    code = COLORS.get(name, name).lstrip("#")
    return [int(code[i : i + 2], 16) for i in (0, 2, 4)]


def color(name, alpha=1.0):
    return skia.Color(*rgb(name), int(255 * alpha))


def shade(name, amount):
    """Darker below 1, lighter above it."""
    mixed = [v * amount if amount <= 1 else v + (255 - v) * (amount - 1) for v in rgb(name)]
    return "#%02X%02X%02X" % tuple(int(max(0, min(255, v))) for v in mixed)


def paint(name, alpha=1.0, stroke=0):
    made = skia.Paint(AntiAlias=True, Color=color(name, alpha))
    if stroke:
        made.setStyle(skia.Paint.kStroke_Style)
        made.setStrokeWidth(stroke)
        made.setStrokeCap(skia.Paint.kRound_Cap)
        made.setStrokeJoin(skia.Paint.kRound_Join)
    return made


def polygon(points):
    path = skia.Path()
    path.addPoly([skia.Point(*point) for point in points], True)
    return path


def smooth(points, close=True):
    """A soft outline through the points, for shapes cut with scissors."""
    path, count = skia.Path(), len(points)
    path.moveTo(*points[0])
    for i in range(count if close else count - 1):
        a, b, d, e = (points[(i + step) % count] for step in (-1, 0, 1, 2))
        path.cubicTo(
            b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, *d
        )
    if close:
        path.close()
    return path


def rounded(canvas, x, y, width, height, radius, name, alpha=1.0, stroke=0):
    box = skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x, y, width, height), radius, radius)
    canvas.drawRRect(box, paint(name, alpha, stroke))


def rounded_path(x, y, width, height, radius):
    path = skia.Path()
    path.addRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x, y, width, height), radius, radius))
    return path


@functools.lru_cache(100)
def _blur(sigma):
    return skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, sigma)


def shadow(canvas, path, lift):
    """The higher something is lifted, the softer and further its shadow."""
    lift = round(lift)
    dark = skia.Paint(AntiAlias=True, Color=skia.Color(0, 0, 0, 86), MaskFilter=_blur(max(0.8, lift * 0.42)))
    canvas.save()
    canvas.translate(lift * 0.35, lift)
    canvas.drawPath(path, dark)
    canvas.restore()


# Moves: values per frame, so an arrival is a few drawn poses rather than a computer's glide.
PRINT = [1.16, 1.05, 0.98, 1]
POP = [0.5, 0.85, 1.08, 1]
THUMP = [1.4, 1.1, 0.97, 1]


def pose(t, at, poses):
    frame = int(math.floor((t - at) * FPS + 1e-6))
    return poses[max(0, min(frame, len(poses) - 1))]


def popped(since):
    """The size of something small since it appeared: it grows a little too much and settles."""
    if since < 0.09:
        return max(0, since * 1.14 / 0.09)
    return max(1, 1.14 - (since - 0.09) * 2.3)


def noise(x):
    """The same number from 0 to 1 every time for the same input."""
    wave = math.sin(x * 127.1 + 311.7) * 43758.5453
    return wave - math.floor(wave)


def seed(name):
    total = 7
    for char in str(name):
        total = (total * 31 + ord(char)) % 9973
    return total


def share(x):
    return max(0, min(1, x))


def between(a, b, x):
    return a + (b - a) * share(x)


def ease(x):
    x = share(x)
    return x * x * (3 - 2 * x)


def stepped(x, count=8):
    return math.floor(share(x) * count + 1e-6) / count


def counted(t, start, end, first, last):
    """A number on its way from `first` to `last`."""
    return first + (last - first) * ease((t - start) / (end - start))


PUSHES = (0, 0.028, 0.006, 0.034, 0.012, 0.03)


def push_in(canvas, moment, starts, end, name, amount):
    """A small move of the whole frame with every line said, so nothing on screen ever stands still."""
    line = max((i for i, start in enumerate(starts) if start <= moment + 1e-6), default=0)
    since = moment - starts[line]
    until = starts[line + 1] if line + 1 < len(starts) else end
    zoom = PUSHES[line % 6]
    if line > 0:
        zoom = between(PUSHES[(line - 1) % 6], zoom, 1 - (1 - share(since / 0.16)) ** 3)
    zoom = 1 + (zoom + 0.022 * max(0, since) / max(1.6, until - starts[line])) * amount
    width, height = frame_size()
    x = width / 2 + math.sin(seed(name) + line * 2.1) * 0.01 * width
    y = height / 2 + math.cos(seed(name) * 1.7 + line * 1.3) * 0.008 * height
    canvas.translate(x, y)
    canvas.scale(zoom, zoom)
    canvas.translate(-x, -y)


@dataclass
class Cue:
    kind: str
    at: float
    name: str
    seconds: float = 0
    level: float = 1
    pitch: float = 0


_heard: list | None = None


def cue(kind, at, name="", **more):
    """Marks a moment that sounds. The mixer runs every scene and plays what the style's `SOUNDS` says."""
    if _heard is not None and at is not None:
        _heard.append(Cue(kind, at, str(name), **more))


def hush(at, seconds, level=0.0):
    """The music drops to `level` for a while, for a result that should land in silence."""
    cue("hush", at, f"{at:.2f}", seconds=seconds, level=level)


def listening():
    """If only the cues matter now, so a slow picture can be skipped."""
    return _heard is not None


def listen(run):
    global _heard
    _heard = []
    run()
    heard, _heard = _heard, None
    return heard


@functools.lru_cache(20)
def _font(weight, face):
    font = hb.Font(hb.Face(hb.Blob.from_file_path(str(FACES[face]))))
    font.set_variations({"wght": weight, **AXES.get(face, {})})
    return font


def _pen():
    pen = hb.DrawFuncs()
    pen.set_move_to_func(lambda x, y, path: path.moveTo(x, -y))
    pen.set_line_to_func(lambda x, y, path: path.lineTo(x, -y))
    pen.set_quadratic_to_func(lambda a, b, x, y, path: path.quadTo(a, -b, x, -y))
    pen.set_cubic_to_func(lambda a, b, d, e, x, y, path: path.cubicTo(a, -b, d, -e, x, -y))
    pen.set_close_path_func(lambda path: path.close())
    return pen


PEN = _pen()


@functools.lru_cache(4000)
def outline(words, size, weight=800, track=0.0, face="sans"):
    """A line as one path from (0, 0), and its width.

    HarfBuzz draws the letters because Skia gets some wrong in a variable font: Geist's f comes out far too bold.
    """
    line, font, buffer, x = skia.Path(), _font(weight, face), hb.Buffer(), 0
    if not words:
        return line, 0
    buffer.add_str(words)
    buffer.guess_segment_properties()
    hb.shape(font, buffer, {"kern": True})
    scale = size / font.face.upem
    for info, place in zip(buffer.glyph_infos, buffer.glyph_positions):
        letter = skia.Path()
        font.draw_glyph(info.codepoint, PEN, letter)
        line.addPath(letter, skia.Matrix.MakeAll(scale, 0, x + place.x_offset * scale, 0, scale, 0, 0, 0, 1))
        x += place.x_advance * scale + track * size
    return line, x - track * size


def _tracking(weight):
    return -0.045 if weight == 800 else -0.02


def knows(words, face):
    """If a face has every letter of a line."""
    font = _font(800, face)
    return all(font.get_nominal_glyph(ord(letter)) for letter in words)


def text_width(words, size, weight=800):
    return outline(words, size, weight, _tracking(weight))[1]


def text(canvas, x, y, words, size, name="black", weight=800, align="left", alpha=1.0):
    """One line, `y` at its baseline."""
    path, width = outline(words, size, weight, _tracking(weight))
    place(canvas, path, x - {"left": 0, "center": width / 2, "right": width}[align], y, paint(name, alpha))
    return width


def place(canvas, path, x, y, brush):
    canvas.save()
    canvas.translate(x, y)
    canvas.drawPath(path, brush)
    canvas.restore()


def laid_out(canvas, x, y, lines, size, width, space, leading=0.98):
    """Where each word of a headline goes: the canvas, the size, and each word with its left and its baseline.

    A vertical video takes a headline off the stage and breaks it again, to fill its narrow frame.
    """
    if isinstance(canvas, Layer) and canvas.takes_headline(size):
        words = [word for line in lines for word in line.split(" ")]
        canvas, x, y, size, lines = canvas.headline(words, size, width, space)
        leading = 1.02
    placed = []
    for row, line in enumerate(lines):
        left = x
        for word in line.split(" "):
            placed.append((word, left, y + row * size * leading))
            left += width(word, size) + size * space
    return canvas, size, placed


def slap_words(canvas, t, x, y, lines, size, at, name="black", gap=0.12, leading=0.98, until=None, fit=None):
    """Lines put down word by word. `at` is when the first lands, or a list with a time per word."""
    if until is not None and t >= until:
        return
    timed = isinstance(at, (list, tuple))
    cue("print", at[0] if timed else at, lines[0])
    if fit:
        size *= min(1, fit / max(text_width(line, size) for line in lines))
    if t < (at[0] if timed else at) - 1e-6:
        return
    canvas, size, placed = laid_out(canvas, x, y, lines, size, text_width, 0.215, leading)
    for i, (word, left, base) in enumerate(placed):
        lands = at[min(i, len(at) - 1)] if timed else at + i * gap
        if t >= lands - 1e-6:
            scale = pose(t, lands, PRINT)
            canvas.save()
            canvas.translate(left, base)
            canvas.scale(scale, scale)
            text(canvas, 0, 0, word, size, name)
            canvas.restore()


def check_mark(canvas, x, y, size, name):
    stroke = skia.Path()
    stroke.moveTo(x - size * 0.5, y)
    stroke.lineTo(x - size * 0.12, y + size * 0.38)
    stroke.lineTo(x + size * 0.55, y - size * 0.42)
    canvas.drawPath(stroke, paint(name, 1, size * 0.24))


@functools.cache
def _fiber(wide, high):
    random, total = np.random.default_rng(4), np.zeros((high, wide))
    for grain, amount in ((28, 1), (14, 0.55), (7, 0.35), (3, 0.22)):
        coarse = random.normal(size=(high // grain + 3, int(wide // (grain * 1.4)) + 3))
        total += zoom(coarse, (grain, grain * 1.4), order=3)[:high, :wide] * amount
    relief = sobel(total, 1) * 0.64 + sobel(total, 0) * 0.77
    value = np.clip(247 + relief / relief.std() * 3.0, 225, 255).astype(np.uint8)
    pixels = np.dstack([value, value, value, np.full_like(value, 255)])
    return skia.Image.fromarray(np.ascontiguousarray(pixels), skia.ColorType.kRGBA_8888_ColorType)


def paper_grain(canvas, alpha=1.0):
    canvas.drawImage(_fiber(*frame_size()), 0, 0, SMOOTH, skia.Paint(BlendMode=skia.BlendMode.kMultiply, Alphaf=alpha))


MARK = "zoonk.com"


def watermark(canvas):
    width = text_width(MARK, 31, 600) + 36
    left, top = WIDTH - 34 - width, HEIGHT - 80
    rounded(canvas, left, top, width, 50, 25, "#121216", 0.47)
    text(canvas, left + 18, top + 35, MARK, 31, "white", 600, alpha=0.88)


def credit(canvas, words, name="black"):
    """A source or a photo's credit, in the corner beside the watermark."""
    if isinstance(canvas, Layer):
        canvas.credits.append(words)
        return
    text(canvas, WIDTH - 94 - text_width(MARK, 31, 600), HEIGHT - 45, words, 26, name, 500, "right", 0.75)
