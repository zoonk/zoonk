"""Cutaway: solid 3D things on a studio backdrop, cut in half to show what goes on inside."""

import functools
from pathlib import Path

import numpy as np
import skia
from scipy.interpolate import PchipInterpolator

from draw import (
    AXES,
    COLORS,
    FACES,
    SMOOTH,
    cue,
    ease,
    laid_out,
    outline,
    paint,
    place,
    popped,
    pose,
    rounded,
)
from layer import frame_size
from paper import Screen as Screen
from solid import GLOSSY as GLOSSY
from solid import GLOWING as GLOWING
from solid import PLAIN
from solid import STRIPED as STRIPED
from solid import Mesh as Mesh
from solid import Stage as Stage
from solid import move as move
from solid import scale as scale
from solid import turn as turn
from sounds import beep, blade, bubble, marker, paper_slap, paper_slide, saw, wind

COLORS.update(
    ink="#1B1A22",
    cream="#F3EADB",
    bone="#FBF6EC",
    cut="#F0442B",
    sky="#7CC4F2",
    cobalt="#1D4FE0",
    sun="#FFC933",
    mint="#8ED9BE",
    pink="#FFB3BE",
    lilac="#C9BBFF",
    night="#20223A",
    gray="#A9A297",
    right="#12935F",
)

FONTS = Path(__file__).resolve().parents[1] / "fonts"
FACES["display"] = FONTS / "BricolageGrotesque[opsz,wdth,wght].ttf"
AXES["display"] = {"opsz": 14}

SOUNDS = {
    "change": lambda c, luck: [(blade(), 0, -17)],
    "line": lambda c, luck: [(marker(c.seconds or 0.8, 2), 0, -27)],
    "saw": lambda c, luck: [(saw(), 0, -11), (paper_slap(0.8), 0.42, -12)],
    "screen": lambda c, luck: [(paper_slide(0.26), 0, -20), (paper_slap(0.9), 0.13, -19)],
    "turn": lambda c, luck: [(paper_slide(0.4), 0, -17), (paper_slap(0.7), 0.34, -17)],
    "wind": lambda c, luck: [(wind(max(0.7, c.seconds)), 0, -29)],
    "words": lambda c, luck: [(bubble(), 0, -20, 0.2 * (luck - 0.5))],
    "wrong": lambda c, luck: [(beep(180, 0.16), 0, -21), (beep(140, 0.2), 0.17, -21)],
}

OPENING = 0.34
# The caption's word being said, on a tall frame.
SPOKEN = "sun"
CAPTION_FACE = "display"


def finish(canvas):
    """Nothing covers the frame: the backdrop is smooth."""


def change(canvas, gone, last_frame, new_frame):
    """The transition: the last picture is cut in two, and its halves slide apart."""
    last_frame()
    picture = canvas.getSurface().makeImageSnapshot()
    new_frame()
    width, height = frame_size()
    top, bottom, over = width * 0.671875, width * 0.328125, 50
    apart = 1300 * max(0, (gone * OPENING - 0.05) / (OPENING - 0.05)) ** 2
    for side, edge in ((-1, -over), (1, width + over)):
        corners = ((edge, -over), (top, -over), (bottom, height + over), (edge, height + over))
        half = skia.Path()
        half.addPoly([skia.Point(*corner) for corner in corners], True)
        canvas.save()
        canvas.translate(side * apart * 0.92, -side * apart * 0.4)
        canvas.save()
        canvas.clipPath(half, skia.ClipOp.kIntersect, True)
        canvas.drawImageRect(picture, skia.Rect.MakeWH(width, height), SMOOTH)
        canvas.restore()
        canvas.drawLine(top, -over, bottom, height + over, paint("cut", 1, 16))
        canvas.restore()


# Moves


def glide(t, start, end):
    """From 0 to 1, slow at both ends."""
    return ease((t - start) / max(1e-6, end - start))


def sawn(t, at, name=""):
    """How far apart two halves are after the saw at `at`, from 0 to 1. The front one drops out of the picture."""
    cue("saw", at, name)
    return glide(t, at, at + 0.9)


# Words, flat over the picture


def words_width(words, size, weight=800):
    return outline(words, size, weight, -0.025, "display")[1]


def words(canvas, x, y, line, size, name="ink", weight=800, align="left", alpha=1.0):
    path, width = outline(line, size, weight, -0.025, "display")
    place(canvas, path, x - {"left": 0, "center": width / 2, "right": width}[align], y, paint(name, alpha))
    return width


def title(canvas, t, x, y, line, at, size=120, name="ink", align="left", until=None, gap=0.07):
    """Words that land one by one."""
    if t < at or (until is not None and t >= until):
        return
    cue("words", at, line)
    width = sum(words_width(word, size) + size * 0.24 for word in line.split(" ")) - size * 0.24
    x -= {"left": 0, "center": width / 2, "right": width}[align]
    canvas, size, placed = laid_out(canvas, x, y, [line], size, words_width, 0.24)
    for i, (word, left, base) in enumerate(placed):
        if t >= at + i * gap:
            grown, wide = pose(t, at + i * gap, [0.7, 1.07, 1]), words_width(word, size)
            canvas.save()
            canvas.translate(left + wide / 2, base - size * 0.33)
            canvas.scale(grown, grown)
            words(canvas, -wide / 2, size * 0.33, word, size, name)
            canvas.restore()


def label(canvas, t, x, y, line, at, point=None, size=64, name="ink", align="left", until=None, back=None, dot=True):
    """A name, with a thin line to what it names when `point` says where that is, such as `stage.on_screen(...)`.

    `back` puts it on a card of that color, for a busy picture.
    """
    if t < at or (until is not None and t >= until):
        return
    cue("words", at, line)
    width, pad, drawn = words_width(line, size), size * 0.36, "ink" if back else name
    x -= {"left": 0, "center": width / 2, "right": width}[align]
    if point is not None:
        reach = min(1, (t - at) / 0.18)
        start = min(max(point[0], x), x + width), y + size * 0.3 if point[1] > y else y - size * 0.92
        end = [a + (b - a) * reach for a, b in zip(start, point)]
        canvas.drawLine(*start, *end, paint(drawn, 1, 5))
        if dot and reach >= 1:
            canvas.drawCircle(*point, 11, paint(drawn))
    grown = pose(t, at, [0.8, 1.05, 1])
    canvas.save()
    canvas.translate(x + width / 2, y - size * 0.33)
    canvas.scale(grown, grown)
    if back:
        rounded(canvas, -width / 2 - pad, -size * 0.65, width + 2 * pad, size * 1.32, size * 0.3, back)
    words(canvas, 0, size * 0.33, line, size, name, align="center")
    canvas.restore()


def choice(canvas, t, x, y, letter, line, at, width=880):
    """One answer to a question, on a card."""
    if t < at:
        return
    cue("words", at, letter)
    grown = pose(t, at, [0.85, 1.04, 1])
    canvas.save()
    canvas.translate(x, y)
    canvas.scale(grown, grown)
    rounded(canvas, 0, 0, width, 140, 34, "white")
    canvas.drawCircle(76, 70, 44, paint("ink"))
    words(canvas, 76, 89, letter, 56, "sun", align="center")
    words(canvas, 146, 88, line, 54, weight=600)
    canvas.restore()


def verdict(canvas, t, x, y, right, at, size=116):
    """A disc that says if something is right."""
    grown = popped(t - at)
    if grown <= 0:
        return
    cue("ding" if right else "wrong", at, f"{x}")
    strokes = [[(-22, 2), (-6, 19), (24, -17)]] if right else [[(-18, -18), (18, 18)], [(18, -18), (-18, 18)]]
    canvas.save()
    canvas.translate(x, y)
    canvas.scale(grown * size / 100, grown * size / 100)
    canvas.drawCircle(0, 0, 50, paint("right" if right else "cut"))
    for stroke in strokes:
        line = skia.Path()
        line.addPoly([skia.Point(*point) for point in stroke], False)
        canvas.drawPath(line, paint("white", 1, 13))
    canvas.restore()


def countdown(canvas, t, x, y, width, start, end, name="ink", count=12):
    """Dashes that go out from `start` to `end`, while the viewer thinks."""
    for i in range(count):
        out = start + (end - start) * (count - 1 - i) / count
        rounded(canvas, x + i * width / count, y, width / count - 10, 22, 8, name, 1 if t < out else 0.18)


# What moves around and through a thing


def along(path, step):
    """The point of a path at a step, which can be between two of its points."""
    step = max(0, min(len(path) - 1.001, step))
    i = int(step)
    return path[i] + (path[i + 1] - path[i]) * (step - i)


def flow(mesh, path, seconds, name="cobalt", radius=0.022, speed=58, gap=0.55, bead=2.5, kind=PLAIN):
    """Air, water or anything else that runs along a path: a thread that grows, and beads that ride it.

    `path` has one point for every step of time, so the beads slow down where its points are close. `speed` is how many
    steps go by in a second, and a bead starts every `gap` seconds.
    """
    path = np.asarray(path, float)
    reached = seconds * speed
    if reached <= 0:
        return mesh
    grown = path if reached >= len(path) - 1 else np.vstack([path[: int(reached) + 1], along(path, reached)])
    if len(grown) > 3:
        mesh.thread(np.vstack([grown[::3], grown[-1:]]) if len(grown) % 3 != 1 else grown[::3], radius, name, kind)
    for i in range(int(seconds / gap) + 1):
        step = (seconds - i * gap) * speed
        if step < len(path) - 1:
            mesh.ball(*along(path, step), radius * bead, name, kind, 10)
    return mesh


def push(mesh, t, start, end, at, name="cut", radius=0.12, kind=PLAIN):
    """An arrow that shoots out at `at`: a force, or where something goes."""
    start, end = np.asarray(start, float), np.asarray(end, float)
    return mesh.arrow(start, start + (end - start) * popped(t - at), radius, name, kind) if t >= at else mesh


@functools.lru_cache(100)
def curve(points, count=60):
    """A smooth line of `count` points through a few, for a profile or a path."""
    points = np.array(points, float)
    return PchipInterpolator(np.linspace(0, 1, len(points)), points)(np.linspace(0, 1, count))
