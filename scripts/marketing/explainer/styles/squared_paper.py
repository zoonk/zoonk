"""Squared paper: words, drawings and numbers painted square by square, with real screens on top."""

import functools
import math
from pathlib import Path

import skia

from draw import (
    COLORS,
    FACES,
    HEIGHT,
    SMOOTH,
    WIDTH,
    cue,
    ease,
    noise,
    outline,
    paint,
    paper_grain,
    pose,
    rgb,
    rounded,
    rounded_path,
    shadow,
    share,
    text,
    text_width,
)
from paper import PULL, SLIDE, load_picture, screen_path, twitch
from sounds import marker, mouse_click, paper_slap, paper_slide, plip

COLORS.update(
    ink="#17181F",
    paper="#FFFFFF",
    lines="#BBD3F3",
    blue="#2B7BF3",
    pink="#F0386B",
    yellow="#FFC21F",
    green="#12A867",
    purple="#6E45EE",
    orange="#FF7426",
    gray="#8C93A3",
)

FACES["pixel"] = Path(__file__).resolve().parents[1] / "fonts/Silkscreen-Regular.ttf"


def _run_of_squares(c, luck):
    """One soft pop per square, up to 14, rising."""
    count = max(3, min(14, int(c.seconds / 0.035)))
    return [(plip(520 + 45 * i + 60 * luck), i * c.seconds / count, -25, 0.25 * (noise(i) - 0.5)) for i in range(count)]


SOUNDS = {
    "page": lambda c, luck: [(plip(330 + 38 * i), i * 0.02, -24, (i / 16 - 0.5) * 0.8) for i in range(16)],
    "fill": _run_of_squares,
    "say": lambda c, luck: [(paper_slap(1.2 + 0.4 * luck), 0, -21)],
    "screen": lambda c, luck: [(paper_slide(0.3), 0, -19), (paper_slap(0.8), 0.14, -21)],
    "highlight": lambda c, luck: [(marker(max(0.12, c.seconds), 1 / max(0.12, c.seconds)), 0, -21)],
    "tap": lambda c, luck: [(mouse_click(), 0, -15, 0.2)],
}

finish = paper_grain
PUSH = 0.45
OPENING = 0.34
SQUARE = 40
COLUMNS, ROWS = WIDTH // SQUARE, HEIGHT // SQUARE


# Squares


@functools.lru_cache(400)
def _tone(name, step):
    """Each square is a little lighter or darker than its neighbors, as if painted by hand."""
    change = (step - 3) * 0.014
    return "#%02X%02X%02X" % tuple(min(255, int(v * (1 + change) + max(0, change) * 102)) for v in rgb(name))


def square(canvas, x, y, size, name, grown=1):
    if grown <= 0:
        return
    side = size * 0.93 * grown
    left, top = x + (size - side) / 2, y + (size - side) / 2
    tone = _tone(name, int(noise(x * 0.37 + y * 1.7) * 7))
    canvas.drawRect(skia.Rect.MakeXYWH(left, top, side, side), paint(tone))


def _popped(since):
    """A square's size since it was painted: it grows a little too much and settles."""
    if since < 0.09:
        return max(0, since * 1.14 / 0.09)
    return max(1, 1.14 - (since - 0.09) * 2.3)


@functools.lru_cache(400)
def letters(words):
    """The squares of a line of pixel letters from (0, 0), its baseline, and its width in squares."""
    path, width = outline(words, 1000, 400, 0, "pixel")
    count = round(width / 125)
    inside = lambda x, y: path.contains(x * 125 + 62.5, y * 125 + 62.5)
    return tuple((x, y) for x in range(count) for y in range(-10, 3) if inside(x, y)), max(1, count - 1)


def drawing(*rows):
    """A picture typed as text: each letter is a square whose color `fill` looks up, and a dot is none."""
    return tuple((x, y, key) for y, row in enumerate(rows) for x, key in enumerate(row) if key not in " .")


def block(columns, rows):
    return tuple((x, y) for x in range(columns) for y in range(rows))


ORDERS = {
    "across": lambda u, v, luck: u,
    "down": lambda u, v, luck: v,
    "up": lambda u, v, luck: 1 - v,
    "corner": lambda u, v, luck: (u + v) / 2,
    "scattered": lambda u, v, luck: luck,
}


def fill(canvas, t, squares, x, y, at, name="ink", size=SQUARE, seconds=0.3, order="across", until=None, heard=True):
    """Paints squares one after the other. `name` is a color, or a color for each letter of a `drawing`.

    (x, y) is where square (0, 0) is. From `until` they go the way they came.
    """
    if not squares or t < at or (until is not None and t >= until + 0.35):
        return
    if heard:
        cue("fill", at, f"{at:.2f}{x:.0f}", seconds=seconds)
    left, top = min(one[0] for one in squares), min(one[1] for one in squares)
    wide = max(one[0] for one in squares) - left + 1
    high = max(one[1] for one in squares) - top + 1
    for column, row, *key in squares:
        turn = ORDERS[order]((column - left) / wide, (row - top) / high, noise(column * 7.1 + row * 3.3))
        grown = _popped(t - at - turn * seconds - noise(column * 3 + row * 11) * 0.05)
        if until is not None and t >= until:
            grown *= 1 - share((t - until - turn * 0.25) / 0.08)
        tone = name if isinstance(name, str) else name[key[0]]
        square(canvas, x + column * size, y + row * size, size, tone, grown)


def pixels(canvas, t, x, y, words, at, name="ink", size=SQUARE, seconds=0.3, align="left", fit=None, **more):
    """Words in pixel letters, `y` at the baseline, no wider than `fit`. Best in capitals. Returns their width."""
    squares, wide = letters(words)
    if fit:
        size = min(size, int(fit / wide / 2) * 2)
    x -= {"left": 0, "center": wide * size / 2, "right": wide * size}[align]
    if size >= SQUARE / 2:
        # On the page's lines, or halfway between them.
        x = round(x / (size / 2)) * (size / 2)
    fill(canvas, t, squares, x, y, at, name, size, seconds, **more)
    return wide * size


def countdown(canvas, t, x, y, count, start, end, name="white"):
    """A row of squares that empties from `start` to `end`, while the viewer thinks."""
    for i in range(count):
        gone = start + (end - start) * (count - 1 - i) / count
        square(canvas, x + i * SQUARE, y, SQUARE, name, 0.28)
        square(canvas, x + i * SQUARE, y, SQUARE, name, 1 - share((t - gone) / 0.1))


# The page


@functools.lru_cache(20)
def _page(name):
    recorder = skia.PictureRecorder()
    canvas = recorder.beginRecording(skia.Rect.MakeWH(WIDTH, HEIGHT))
    canvas.drawRect(skia.Rect.MakeWH(WIDTH, HEIGHT), paint(name or "paper"))
    if name:
        canvas.drawRect(skia.Rect.MakeWH(WIDTH, HEIGHT), paint("white", 0.16))
        for column, row in block(COLUMNS, ROWS):
            square(canvas, column * SQUARE, row * SQUARE, SQUARE, name)
        return recorder.finishRecordingAsPicture()
    for i in range(COLUMNS + 1):
        brush = paint("lines", 0.75, 2) if i % 4 else paint("lines", 1, 3)
        canvas.drawLine(i * SQUARE, 0, i * SQUARE, HEIGHT, brush)
        canvas.drawLine(0, i * SQUARE, WIDTH, i * SQUARE, brush)
    return recorder.finishRecordingAsPicture()


def _spread(gone):
    """The squares of a new page, spreading from the top left corner."""
    path = skia.Path()
    for column, row in block(COLUMNS, ROWS):
        far = column / COLUMNS * 0.62 + row / ROWS * 0.38 + noise(column * 9 + row * 5) * 0.16
        grown = share((gone * 1.35 - far) / 0.16)
        if grown > 0:
            side = SQUARE * grown + 0.6
            left, top = column * SQUARE + (SQUARE - side) / 2, row * SQUARE + (SQUARE - side) / 2
            path.addRect(skia.Rect.MakeXYWH(left, top, side, side))
    return path


def page(canvas, t, name=None, first=False):
    """What every scene draws first: white squared paper, or a page painted in `name`.

    It opens square by square over the last scene, except in the video's `first` one.
    """
    if not first:
        cue("page", 0, "page")
        if t < OPENING:
            canvas.clipPath(_spread(t / OPENING))
    canvas.drawPicture(_page(name))


def drain(canvas, t, name, until):
    """A painted page that empties row by row, for time running out."""
    for column, row in block(COLUMNS, ROWS):
        gone = until * row / (ROWS + 1) + noise(column * 5 + row) * 0.12
        square(canvas, column * SQUARE, row * SQUARE, SQUARE, name, 1 - share((t - gone) / 0.1))


# On the page


def say(canvas, t, x, y, words, at, size, name="ink", weight=800, align="left"):
    """A line in plain letters, for what's too long for pixels."""
    if t < at:
        return
    cue("say", at, words)
    scale = pose(t, at, [0.8, 1.06, 1])
    canvas.save()
    canvas.translate(x, y)
    canvas.scale(scale, scale)
    text(canvas, 0, 0, words, size, name, weight, align)
    canvas.restore()


def label(canvas, t, x, y, words, at, size=58, name="yellow", ink="ink"):
    """A line on a painted strip, three squares high."""
    wide = math.ceil((text_width(words, size) + 70) / SQUARE)
    fill(canvas, t, block(wide, 3), x, y, at, name, seconds=0.2)
    say(canvas, t, x + 35, y + 82, words, at + 0.12, size, ink)


class Screen:
    """One of the site's pictures of the app, with its top left corner at (x, y) and `width` wide.

    Inside `with Screen(...):`, the coordinates are the picture's own, 1080 across. It slides in at `at` from `start`,
    and leaves at `until` toward `end`. Without `at` it's there from the scene's first frame.
    """

    def __init__(self, canvas, t, name, lang, x, y, width, turn=0, at=None, start=(0, 900), until=None, end=(0, -1300)):
        self.canvas, self.scale = canvas, width / 1080
        self.on = (at is None or t >= at) and (until is None or t < until + 0.25)
        if not self.on:
            return
        self.image = load_picture(screen_path(name, lang), 1080)
        self.height = self.image.height() * 1080 / self.image.width()
        left = 0
        if at is not None:
            cue("screen", at, name)
            left = pose(t, at, SLIDE)
        gone = pose(t, until, PULL) if until is not None and t >= until else 0
        tilt, dx, dy = twitch(name, t, 0.18)
        self.place = (
            x + start[0] * left + end[0] * gone + dx,
            y + start[1] * left + end[1] * gone + dy,
            turn + left * 5 - gone * 8 + tilt,
        )

    def __enter__(self):
        canvas = self.canvas
        canvas.save()
        if not self.on:
            canvas.clipRect(skia.Rect.MakeEmpty())
            return self
        x, y, turn = self.place
        canvas.translate(x + self.scale * 540, y + self.scale * self.height / 2)
        canvas.rotate(turn)
        canvas.scale(self.scale, self.scale)
        canvas.translate(-540, -self.height / 2)
        card = rounded_path(-26, -26, 1132, self.height + 52, 64)
        shadow(canvas, card, 20 / self.scale)
        canvas.drawPath(card, paint("white"))
        canvas.save()
        canvas.clipPath(card, skia.ClipOp.kIntersect, True)
        canvas.drawImageRect(self.image, skia.Rect.MakeWH(1080, self.height), SMOOTH)
        canvas.restore()
        canvas.drawPath(card, paint("ink", 1, 6))
        return self

    def __exit__(self, *_):
        self.canvas.restore()


def highlight(canvas, t, x, y, width, height, at, name="yellow", seconds=0.22, size=20):
    """Small squares painted over a line of a screen."""
    if t < at:
        return
    cue("highlight", at, f"{at:.2f}", seconds=seconds)
    columns = math.ceil(width / size)
    for column, row in block(columns, math.ceil(height / size)):
        grown = min(1, _popped(t - at - column / columns * seconds - noise(column + row * 9) * 0.03))
        if grown > 0:
            brush, side = paint(_tone(name, int(noise(column * 3 + row) * 7)), 0.62), size * grown
            brush.setBlendMode(skia.BlendMode.kMultiply)
            left, top = x + column * size + (size - side) / 2, y + row * size + (size - side) / 2
            canvas.drawRect(skia.Rect.MakeXYWH(left, top, side, side), brush)


def ring(canvas, t, x, y, width, height, at, name="pink"):
    """Marks an option on a screen."""
    grown = _popped(t - at)
    if grown <= 0:
        return
    canvas.save()
    canvas.translate(x + width / 2, y + height / 2)
    canvas.scale(grown, grown)
    rounded(canvas, -width / 2, -height / 2, width, height, 44, name, 0.16)
    rounded(canvas, -width / 2, -height / 2, width, height, 44, name, 1, 10)
    canvas.restore()


HAND = drawing(
    "...kk......",
    "..kwwk.....",
    "..kwwk.....",
    "..kwwkkk...",
    "..kwwwwwkk.",
    "kkkwwwwwwwk",
    "kwkwwwwwwwk",
    "kwwwwwwwwwk",
    ".kwwwwwwwwk",
    ".kwwwwwwwk.",
    "..kwwwwwk..",
    "..kkkkkkk..",
)


def tap(canvas, t, x, y, at, size=14, start=(260, 330)):
    """A pixel hand that comes in, taps (x, y) at `at` and goes."""
    if not at - 0.4 <= t <= at + 0.55:
        return
    cue("tap", at, f"{at:.2f}")
    away = 1 - ease((t - at + 0.4) / 0.34) + max(0, (t - at - 0.25) / 0.3) ** 2
    pressed = 0.9 if abs(t - at - 0.03) <= 0.07 else 1
    canvas.save()
    canvas.translate(x + start[0] * away, y + start[1] * away)
    canvas.scale(pressed, pressed)
    for column, row, key in HAND:
        box = skia.Rect.MakeXYWH((column - 3.5) * size, (row - 0.3) * size, size + 0.6, size + 0.6)
        canvas.drawRect(box, paint("ink" if key == "k" else "white"))
    canvas.restore()


# Drawings that any video can use

CROSS = drawing("xx...xx", "xxx.xxx", ".xxxxx.", "..xxx..", ".xxxxx.", "xxx.xxx", "xx...xx")
TICK = drawing("........x", ".......xx", "x.....xx.", "xx...xx..", ".xx.xx...", "..xxx....", "...x.....")

# In icons, b is the color, w the background and k the detail.
ICONS = {
    "book": drawing(
        ".........",
        "bbbb.bbbb",
        "bwwwbwwwb",
        "bkkwbwkkb",
        "bwwwbwwwb",
        "bkkwbwkkb",
        "bwwwbwwwb",
        "bbbbbbbbb",
        "....b....",
    ),
    "clock": drawing(
        "..bbbbb..",
        ".bwwwwwb.",
        "bwwwbwwwb",
        "bwwwbwwwb",
        "bwwwbbbwb",
        "bwwwwwwwb",
        "bwwwwwwwb",
        ".bwwwwwb.",
        "..bbbbb..",
    ),
    "die": drawing(
        "bbbbbbbbb",
        "bwwwwwwwb",
        "bwbwwwbwb",
        "bwwwwwwwb",
        "bwwwbwwwb",
        "bwwwwwwwb",
        "bwbwwwbwb",
        "bwwwwwwwb",
        "bbbbbbbbb",
    ),
    "magnifier": drawing(
        "..bbbb...",
        ".bwwwwb..",
        "bwwwwwwb.",
        "bwwwwwwb.",
        "bwwwwwwb.",
        ".bwwwwb..",
        "..bbbbbb.",
        ".......bb",
        "........b",
    ),
    "warning": drawing(
        "....b....",
        "...bbb...",
        "...bwb...",
        "..bbwbb..",
        "..bbwbb..",
        ".bbbwbbb.",
        ".bbbbbbb.",
        "bbbbwbbbb",
        "bbbbbbbbb",
    ),
}


def icon(canvas, t, name, x, y, at, color, size=18, back="white"):
    colors = {"b": color, "k": color, "w": back}
    fill(canvas, t, ICONS[name], x, y, at, colors, size, 0.25, "corner")
