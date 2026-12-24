"""Cutouts: torn paper, old photos and handwriting on a table. The film style of the same name, with a narrator."""

import functools
import math

import skia

from draw import (
    COLORS,
    FPS,
    REPO,
    SMOOTH,
    WIDTH,
    cue,
    noise,
    paint,
    paper_grain,
    polygon,
    pose,
    shadow,
    text,
    text_width,
)
from layer import backdrop, frame_size
from paper import cut, load_picture, picture, screen_path, torn, torn_paths
from sounds import marker, paper_turn, pencil_scratch

COLORS.update(
    blue="#1440F2",
    orange="#FF4B1F",
    paper="#F1ECDF",
    yellow="#F7C61A",
    gray="#C4C0B6",
    mark="#FFE14D",
    green="#1E9E62",
)

SOUNDS = {
    "turn": lambda c, luck: [(paper_turn(), 0, -16)],
    "highlight": lambda c, luck: [(marker(c.seconds), 0, -29)],
    "write": lambda c, luck: [(pencil_scratch(c.seconds), 0, -27)],
}

finish = paper_grain
PUSH = 1

PHOTOS = REPO / "scripts/marketing/film/cutouts/photos"
OFF = 60


def photo(canvas, name, width, lift=10):
    """One of the film's photos, whose sources are in its `photos.json`."""
    picture(canvas, PHOTOS / f"{name}.webp", width, lift)


def app_screen(canvas, name, lang, width, height, lift=16):
    """One of the site's pictures of the app on a white card, from (0, 0), cropped at `height`."""
    image = load_picture(screen_path(name, lang), width)
    full = image.height() * width / image.width()
    shown = min(full, height)
    card = polygon([(-14, -14), (width + 14, -14), (width + 14, shown + 14), (-14, shown + 14)])
    shadow(canvas, card, lift)
    canvas.drawPath(card, paint("white"))
    canvas.save()
    canvas.clipRect(skia.Rect.MakeWH(width, shown))
    canvas.drawImageRect(image, skia.Rect.MakeWH(width, full), SMOOTH)
    canvas.restore()


@backdrop
def ground(canvas, name):
    canvas.drawRect(skia.Rect.MakeWH(*frame_size()), paint(name))


def sheet(canvas, t, name, side="right", start=3):
    """Opens a scene: a new sheet of paper slides over the last one."""
    cue("turn", 0, "sheet")
    if t >= 5 / FPS:
        ground(canvas, name)
    else:
        _sliding(canvas, pose(t, 0, [0.62, 0.3, 0.1, 0.02, 0]), name, side, start)


@backdrop
def _sliding(canvas, left, name, side, start):
    width, height = frame_size()
    dx = {"left": -1, "right": 1}.get(side, 0) * left * width * 1.25
    dy = {"top": -1, "bottom": 1}.get(side, 0) * left * height * 1.25
    canvas.save()
    canvas.translate(width / 2 + dx, height / 2 + dy)
    canvas.rotate(left * 7)
    canvas.translate(-width * 0.65, -height * 0.65)
    torn(canvas, width * 1.3, height * 1.3, name, start, 40)
    canvas.restore()


@functools.lru_cache(50)
def _half(x, side, start, width, height):
    tear = [(x + (noise(start * 31 + i) - 0.5) * 22, i * height / 52) for i in range(-1, 54)]
    end, rim = (width + OFF, -13) if side == "right" else (-OFF, 13)
    corners = [(end, height + 40), (end, -40)]
    return [polygon([(a + shift, b) for a, b in tear] + corners) for shift in (rim, 0)]


@backdrop
def half(canvas, x, name, side="right", start=3):
    """One side of the table in another color, for two things compared.

    On a tall frame they're one over the other: the left is the top, and the right is the bottom.
    """
    width, height = frame_size()
    canvas.save()
    if height > width:
        x, width, height = 262 + 982 * x / WIDTH, height, width
        canvas.concat(skia.Matrix.MakeAll(0, 1, 0, 1, 0, 0, 0, 0, 1))
    edge, face = _half(x, side, start, width, height)
    canvas.drawPath(edge, paint("white"))
    canvas.drawPath(face, paint(name))
    canvas.restore()


def _line_lengths(start, count):
    return [0.62 + noise(start * 17 + i) * 0.36 for i in range(count)]


def _blank(canvas, width, height, start, lift, name):
    edge, _ = torn_paths(round(width), round(height), start)
    if lift:
        shadow(canvas, edge, lift)
    canvas.drawPath(edge, paint(name))


def page(canvas, width, height, start, lift=8, written=1.0, ink="gray", marked=0, name="white"):
    """A printed page, from (0, 0). `written` and `marked` are the shares of it printed and highlighted."""
    _blank(canvas, width, height, start, lift, name)
    count = int((height - 70) // (height * 0.066))
    left = width * 0.13
    for i, length in enumerate(_line_lengths(start, count)):
        y, long = 46 + i * height * 0.066, width * 0.74 * length
        if marked * count > i:
            reach = (long + 14) * min(1, marked * count - i)
            canvas.drawRect(skia.Rect.MakeXYWH(left - 6, y - height * 0.022, reach, height * 0.05), paint("mark"))
        if written * count > i:
            canvas.drawLine(left, y, left + long * min(1, written * count - i), y, paint(ink, 1, height * 0.017))


def handwriting(canvas, width, height, start, written, ink="blue", skip=(), name="white", lift=8, lines=9):
    """A page written by hand, from (0, 0). Returns where the pen is, for `pencil`."""
    _blank(canvas, width, height, start, lift, name)
    left, tip = width * 0.13, None
    for i, length in enumerate(_line_lengths(start + 5, lines)):
        if written * lines <= i:
            break
        y, long = height * 0.13 + i * height * 0.088, width * 0.74 * length * min(1, written * lines - i)
        tip = (left + long, y)
        if i in skip:
            continue
        stroke, x = skia.Path(), 0
        stroke.moveTo(left, y)
        while x < long:
            x += 5
            wave = math.sin(x * 0.42 + i) * 0.013 + math.sin(x * 0.17 + i * 2) * 0.009
            stroke.lineTo(left + x, y + wave * height)
        canvas.drawPath(stroke, paint(ink, 1, height * 0.011))
    return tip


def pencil(canvas, x, y, length=230, turn=-52):
    k = length / 230
    canvas.save()
    canvas.translate(x, y)
    canvas.rotate(turn)
    body = polygon([(0, 0), (34 * k, -13 * k), (length, -13 * k), (length, 13 * k), (34 * k, 13 * k)])
    shadow(canvas, body, 10)
    canvas.drawPath(body, paint("yellow"))
    canvas.drawPath(polygon([(0, 0), (34 * k, -13 * k), (34 * k, 13 * k)]), paint("#EBD3A6"))
    canvas.drawPath(polygon([(0, 0), (12 * k, -4.6 * k), (12 * k, 4.6 * k)]), paint("black"))
    canvas.drawRect(skia.Rect.MakeXYWH(length - 30 * k, -13 * k, 30 * k, 26 * k), paint("orange"))
    canvas.drawLine(34 * k, -3 * k, length - 30 * k, -3 * k, paint("#D9A80F", 1, 3 * k))
    canvas.restore()


def tag(canvas, words, size, name, ink, start=1, lift=8):
    """Words on a scrap of colored paper, centered at (0, 0)."""
    width, height = text_width(words, size) + size * 0.62 + 48, size * 1.2 + 50
    canvas.save()
    canvas.translate(-width / 2, -height / 2)
    torn(canvas, width, height, name, start, lift)
    canvas.restore()
    text(canvas, 0, size * 0.35, words, size, ink, align="center")
    return width


def clock(canvas, radius, degrees, name="white", ink="black", hours=None):
    face = skia.Path()
    face.addCircle(0, 0, radius)
    cut(canvas, face, name, 12, 0)
    canvas.drawCircle(0, 0, radius - 10, paint(ink, 1, 7))

    def ray(angle, start, end, brush):
        x, y = math.sin(angle) * radius, -math.cos(angle) * radius
        canvas.drawLine(x * start, y * start, x * end, y * end, brush)

    for i in range(12):
        ray(i * math.pi / 6, 0.76, 0.86, paint(ink, 1, 8 if i % 3 == 0 else 4))
    ray(math.radians(degrees), 0, 0.66, paint("orange", 1, 11))
    if hours is not None:
        ray(math.radians(hours), 0, 0.42, paint(ink, 1, 13))
    canvas.drawCircle(0, 0, 13, paint(ink))
