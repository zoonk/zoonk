"""Building kit: 3D parts on the pages of an instruction manual, put together one step at a time."""

import math

import skia

from draw import (
    COLORS,
    HEIGHT,
    PRINT,
    WIDTH,
    check_mark,
    cue,
    ease,
    paint,
    paper_grain,
    polygon,
    pose,
    rounded,
    rounded_path,
    shade,
    shadow,
    text,
    text_width,
)
from layer import backdrop, frame_size
from sounds import RATE, belt_motor, block, gears, paper_slap, paper_slide, whoop

COLORS.update(
    page="#F2EFE7",
    sun="#FFD45E",
    lavender="#CBBEFF",
    mint="#A6E6CD",
    pink="#FFB8CE",
    sky="#A9DAF8",
    coral="#FF9C8C",
    night="#1F2230",
    grid="#E2DDD0",
    ink="#1F2230",
    cream="#FFFDF6",
    gold="#FFC83D",
    violet="#6A4BF0",
    green="#17B07A",
    blue="#2B9FE6",
    rose="#FF6B9E",
    amber="#FFB21F",
    red="#F0384B",
    cardboard="#C99A62",
    belt="#3A3E50",
)

SOUNDS = {
    "drop": lambda c, luck: [(block(0.8 + 0.5 * luck), 0, -13)],
    "hop": lambda c, luck: [(whoop()[: int(0.3 * RATE)], 0, -20)],
    "lift": lambda c, luck: [(whoop(), 0, -19)],
    "page": lambda c, luck: [(paper_slide(0.3), -0.02, -21), (block(0.6), 0.16, -22)],
    "paper": lambda c, luck: [(paper_slide(0.12), 0, -26), (block(1.6), 0.1, -27)],
    "print": lambda c, luck: [(paper_slap(1.3 + 0.3 * luck), 0, -23)],
    "ride": lambda c, luck: [(belt_motor(c.seconds), 0, -27)],
    "work": lambda c, luck: [(gears(), 0, -21)],
}

finish = paper_grain

# The caption's word being said, on a tall frame.
SPOKEN = "amber"
UNIT = 100
ACROSS, DOWN, UP = 0.866, 0.5, 0.95
DARK_PAGES = ("night", "violet")


def project(x, y, z=0):
    """A point of the world, in units, on the flat drawing."""
    return (x - y) * ACROSS * UNIT, (x + y) * DOWN * UNIT - z * UP * UNIT


def _onto_face(canvas, side, x, y, z, dx, dy, dz):
    if side == "top":
        origin, axes = project(x, y, z + dz), (ACROSS, -ACROSS, DOWN, DOWN)
    elif side == "right":
        origin, axes = project(x + dx, y + dy, z + dz), (ACROSS, 0, -DOWN, UP)
    else:
        origin, axes = project(x, y + dy, z + dz), (ACROSS, 0, DOWN, UP)
    canvas.concat(skia.Matrix().setAll(axes[0], axes[1], origin[0], axes[2], axes[3], origin[1], 0, 0, 1))


def _solid(canvas, x, y, z, dx, dy, dz, name, art, bevel, edges):
    at = lambda a, b, c: project(x + a * dx, y + b * dy, z + c * dz)
    faces = (
        ([at(0, 1, 1), at(1, 1, 1), at(1, 1, 0), at(0, 1, 0)], 0.96),
        ([at(1, 1, 1), at(1, 0, 1), at(1, 0, 0), at(1, 1, 0)], 0.74),
        ([at(0, 0, 1), at(1, 0, 1), at(1, 1, 1), at(0, 1, 1)], 1.2),
    )
    for corners, light in faces:
        face, lit = polygon(corners), shade(name, light)
        canvas.drawPath(face, paint(lit))
        canvas.drawPath(face, paint(lit, 1, bevel))
    if edges:
        width = max(2, bevel * 0.45)
        canvas.drawLine(*at(0, 1, 1), *at(1, 1, 1), paint(shade(name, 1.5), 0.9, width))
        canvas.drawLine(*at(1, 1, 1), *at(1, 0, 1), paint(shade(name, 1.36), 0.9, width))
        canvas.drawLine(*at(1, 1, 1), *at(1, 1, 0), paint(shade(name, 1.25), 0.55, width))
    for side, run in art.items():
        canvas.save()
        _onto_face(canvas, side, x, y, z, dx, dy, dz)
        run(canvas, (dy if side == "right" else dx) * UNIT, (dy if side == "top" else dz) * UNIT)
        canvas.restore()


class World:
    """The parts of one picture. Add them in any order: `draw` puts the ones behind first.

    `camera` is the point of the drawing it looks at and the zoom, and `at` is where that point sits on the screen.
    """

    def __init__(self, canvas, camera, at=(WIDTH / 2, HEIGHT / 2)):
        self.canvas, self.camera, self.at = canvas, camera, at
        self.parts, self.shadows = [], []

    def on_screen(self, x, y, z=0):
        a, b = project(x, y, z)
        left, top, zoom = self.camera
        return (a - left) * zoom + self.at[0], (b - top) * zoom + self.at[1]

    def box(self, x, y, z, dx, dy, dz, name, art=None, nearer=0, bevel=7, grounded=True, edges=True):
        """A block from its back corner. `art` draws on its `top`, `left` or `right`, 100 px to a unit."""
        depth = x + dx * 0.5 + y + dy * 0.5 + (z + dz * 0.5) * 0.9 + nearer
        self.add(depth, lambda canvas: _solid(canvas, x, y, z, dx, dy, dz, name, art or {}, bevel, edges))
        if grounded:
            self.shadows.append((x, y, z, dx, dy, dz))

    def add(self, depth, run):
        """Anything else, drawn flat at its place in the order."""
        self.parts.append((depth, len(self.parts), run))

    def draw(self):
        canvas = self.canvas
        left, top, zoom = self.camera
        canvas.save()
        canvas.translate(*self.at)
        canvas.scale(zoom, zoom)
        canvas.translate(-left, -top)
        for x, y, z, dx, dy, dz in self.shadows:
            reach, alpha = min(0.9, dz * 0.42), max(0.05, 0.2 - 0.035 * z)
            blur = skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 13)
            dark = skia.Paint(AntiAlias=True, Color=skia.Color(40, 34, 70, int(255 * alpha)), MaskFilter=blur)
            cast = [
                (x - 0.04, y + dy + 0.04),
                (x + dx + 0.04, y + dy + 0.04),
                (x + dx + 0.04 + reach, y + dy - reach * 0.2),
                (x + dx + reach, y - reach * 0.2),
                (x + reach * 0.2, y - 0.04),
                (x - 0.04, y - 0.04),
            ]
            canvas.drawPath(polygon([project(*corner) for corner in cast]), dark)
        for _, _, run in sorted(self.parts, key=lambda part: part[:2]):
            run(canvas)
        canvas.restore()


# Moves


def falling(t, at, height=6, name="part"):
    """How high a part is while it drops into place at `at`, or None before that."""
    cue("drop", at + 0.24, name)
    since = t - at
    if since < 0:
        return None
    if since < 0.24:
        return height * (1 - (since / 0.24) ** 2)
    if since < 0.40:
        return 0.28 * math.sin(math.pi * (since - 0.24) / 0.16)
    if since < 0.50:
        return 0.07 * math.sin(math.pi * (since - 0.40) / 0.10)
    return 0


def rising(t, at, height=9, name="part"):
    """How high a part is while it's pulled out at `at`, or None once it's gone."""
    cue("lift", at, name)
    if t < at:
        return 0
    progress = (t - at) / 0.45
    return None if progress >= 1 else height * progress**3 + 0.25 * min(1, progress * 4)


def bump(t, at, height=0.18):
    """A small hop when something reaches a part."""
    progress = (t - at) / 0.28
    return height * math.sin(math.pi * progress) * (1 - progress) if 0 < progress < 1 else 0


def camera(t, *stops):
    """The camera at `t`. Each stop is when it starts to move, x, y and zoom."""
    now = stops[0][1:]
    for at, *view in stops[1:]:
        if t >= at:
            progress = 1 - (1 - min(1, (t - at) / 0.75)) ** 3
            now = tuple(a + (b - a) * progress for a, b in zip(now, view))
    return now


def along(points, progress):
    """The point at a share of the way along a path of straight lines."""
    lengths = [math.dist(a, b) for a, b in zip(points, points[1:])]
    left = max(0, min(1, progress)) * sum(lengths)
    for a, b, length in zip(points, points[1:], lengths):
        if left <= length + 1e-9:
            return tuple(p + (q - p) * (left / length if length else 0) for p, q in zip(a, b))
        left -= length
    return points[-1]


# The manual's page, flat on the screen


@backdrop
def manual_page(canvas, name="page"):
    width, height = frame_size()
    canvas.drawRect(skia.Rect.MakeXYWH(-90, -90, width + 180, height + 180), paint(name))
    grid = paint("grid", 1, 2.5) if name == "page" else paint("white", 0.07 if name in DARK_PAGES else 0.3, 2.5)
    slant = (height + 120) * 1.732
    for i in range(-14 - int(slant / 104), 34 + int(slant / 104)):
        canvas.drawLine(i * 104 - 900, -60, i * 104 - 900 + slant, height + 60, grid)
        canvas.drawLine(i * 104 + 900, -60, i * 104 + 900 - slant, height + 60, grid)


def turn_page(canvas, t, name="page"):
    """Opens a scene: the manual's next page slides over the last one."""
    cue("page", 0, "page")
    if t >= 0.2:
        manual_page(canvas, name)
    else:
        _turning(canvas, t / 0.2, name)


@backdrop
def _turning(canvas, progress, name):
    width, height = frame_size()
    edge = skia.Path()
    edge.addRect(skia.Rect.MakeXYWH(-20, -30, width + 200, height + 60))
    canvas.save()
    canvas.translate((width + 60) * (1 - progress) ** 2, 0)
    shadow(canvas, edge, 34)
    canvas.clipPath(edge, skia.ClipOp.kIntersect, True)
    manual_page(canvas, name)
    canvas.restore()
    edge.offset((width + 60) * (1 - progress) ** 2, 0)
    return edge


def step(canvas, t, number, title, at, part=None, until=None, count="1x"):
    """The manual's step: a big number, the part it needs in a frame, and its name."""
    if t < at or (until is not None and t >= until):
        return
    cue("print", at, "step")
    scale = pose(t, at, PRINT)
    canvas.save()
    canvas.translate(96, 84)
    canvas.scale(scale, scale)
    rounded(canvas, 0, 0, 300, 300, 26, "cream")
    rounded(canvas, 0, 0, 300, 300, 26, "ink", 1, 7)
    text(canvas, 26, 268, count, 54, "ink")
    if part:
        canvas.save()
        canvas.translate(165, 150)
        part(canvas)
        canvas.restore()
    text(canvas, 340, 176, str(number), 230, "ink")
    text(canvas, 0, 412, title, min(112, 112 * 640 / text_width(title, 112)), "ink")
    canvas.restore()


def in_frame(build, zoom=0.62, y=30):
    """A part drawn small for `step`'s frame."""

    def run(canvas):
        world = World(canvas, (0, 0, zoom), (0, y))
        build(world)
        world.draw()

    return run


def pill(canvas, x, y, words, size=46, name="ink", ink="white", scale=1, lift=10):
    width, height = text_width(words, size) + size * 1.1, size * 1.7
    canvas.save()
    canvas.translate(x, y)
    canvas.scale(scale, scale)
    body = rounded_path(-width / 2, -height / 2, width, height, height * 0.32)
    shadow(canvas, body, lift)
    canvas.drawPath(body, paint(name))
    text(canvas, 0, size * 0.35, words, size, ink, align="center")
    canvas.restore()
    return width


def bubble(canvas, t, point, words, size=48, at=0, until=None, name="cream", ink="ink", dx=0):
    """Speech over a point of the screen, such as `world.on_screen(...)`. `words` is one line or a list."""
    if t < at or (until is not None and t >= until):
        return
    lines = [words] if isinstance(words, str) else words
    cue("pop", at, lines[0])
    scale = pose(t, at, [0.4, 0.8, 1.08, 0.98, 1])
    width = max(text_width(line, size) for line in lines) + size * 1.3
    height = size * 1.12 * len(lines) + size * 0.85
    top = -height - 34
    canvas.save()
    canvas.translate(*point)
    canvas.scale(scale, scale)
    tail = polygon([(-20, top + height - 2), (24, top + height - 2), (0, 0)])
    body = skia.Op(rounded_path(-width / 2 + dx, top, width, height, 26), tail, skia.PathOp.kUnion_PathOp)
    shadow(canvas, body, 14)
    canvas.drawPath(body, paint(name))
    canvas.drawPath(body, paint("ink", 1, 6))
    for i, line in enumerate(lines):
        text(canvas, dx, top + size * (1.16 + i * 1.12), line, size, ink, align="center")
    canvas.restore()


def countdown(canvas, x, y, left, count=8, name="violet"):
    """Dots that go out while the viewer thinks. `left` is the share still on."""
    lit = count - int((1 - left) * count + 1e-6)
    for i in range(count):
        canvas.drawCircle(x + i * 64, y, 22, paint(name if i < lit else "ink", 1 if i < lit else 0.14))


# Parts


def belt(world, x, y, x2, y2, z, t, speed=1, name="belt", width=0.62):
    """A flat conveyor along x or y, with arrows that move toward its end."""
    sideways = abs(x2 - x) > abs(y2 - y)
    start, end = sorted((x, x2) if sideways else (y, y2))
    forward = 1 if (x2 > x if sideways else y2 > y) else -1

    def arrows(canvas, wide, high):
        length, thick = (wide, high) if sideways else (high, wide)
        canvas.save()
        canvas.clipRect(skia.Rect.MakeWH(wide, high))
        if not sideways:
            canvas.concat(skia.Matrix().setAll(0, 1, 0, 1, 0, 0, 0, 0, 1))
        shift, white = (t * speed * 95 * forward) % 62, paint("white", 0.42, 8)
        for i in range(-1, int(length / 62) + 2):
            u = i * 62 + shift
            canvas.drawLine(u - forward * 9, thick * 0.3, u + forward * 9, thick * 0.5, white)
            canvas.drawLine(u + forward * 9, thick * 0.5, u - forward * 9, thick * 0.7, white)
        canvas.restore()

    place = (start, y - width / 2, z, end - start, width) if sideways else (x - width / 2, start, z, width, end - start)
    world.box(*place, 0.16, name, {"top": arrows}, nearer=-14, bevel=5)


def slip(world, x, y, z, name="cream", lines=2, mark=None):
    """A slip of paper that travels between parts, with `mark` as `right` or `wrong`."""

    def written(canvas, wide, high):
        for i in range(lines):
            y = high * (0.36 + i * 0.3)
            canvas.drawLine(wide * 0.18, y, wide * (0.82 if i == 0 else 0.6), y, paint("ink", 0.75, 6))
        if mark == "wrong":
            canvas.drawLine(wide * 0.3, high * 0.25, wide * 0.7, high * 0.75, paint("red", 1, 10))
            canvas.drawLine(wide * 0.7, high * 0.25, wide * 0.3, high * 0.75, paint("red", 1, 10))
        if mark == "right":
            check_mark(canvas, wide / 2, high / 2, wide * 0.4, "green")

    world.box(x - 0.32, y - 0.24, z, 0.64, 0.48, 0.12, name, {"top": written}, nearer=0.75, bevel=4)


def ride(world, t, start, end, points, name="cream", mark=None):
    """A slip carried along `points` from `start` to `end`. Returns where it is on the screen, for a bubble."""
    cue("ride", start, f"{start:.2f}", seconds=end - start)
    if not start <= t < end:
        return None
    progress = (t - start) / (end - start)
    x, y = along(points, (ease(progress) + progress) / 2)
    slip(world, x, y, 0.16, name, mark=mark)
    return world.on_screen(x, y, 0.45)


def words_on(words, ink="white", size=0.2):
    """Art for a side of a box: one line across it."""
    return lambda canvas, wide, high: text(canvas, wide / 2, high * 0.66, words, wide * size, ink, align="center")


def face(look=0, blink=False):
    """Art for a side of a box: a screen with two eyes. `look` goes from -1 to 1."""

    def run(canvas, wide, high):
        rounded(canvas, wide * 0.1, high * 0.13, wide * 0.8, high * 0.56, 20, "ink")
        for side in (-1, 1):
            x, y = wide / 2 + side * wide * 0.17 + look * wide * 0.07, high * 0.41
            if blink:
                rounded(canvas, x - wide * 0.065, y - 4, wide * 0.13, 8, 4, "mint")
            else:
                rounded(canvas, x - wide * 0.05, y - high * 0.115, wide * 0.1, high * 0.23, wide * 0.05, "mint")

    return run
