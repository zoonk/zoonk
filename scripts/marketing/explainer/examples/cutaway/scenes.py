"""An egg, cut in half."""

import numpy as np

from draw import ease
from styles.cutaway import (
    GLOSSY,
    PLAIN,
    Mesh,
    Stage,
    choice,
    countdown,
    flow,
    glide,
    label,
    move,
    push,
    sawn,
    scale,
    title,
    turn,
    verdict,
    words,
)

FRESH, OLD = 0.92, 0.35


def egg(size):
    along = np.sin(np.linspace(-np.pi / 2, np.pi / 2, 41))
    return np.column_stack([1.25 * along, 0.95 * np.sqrt(1 - along**2) * (1 + 0.12 * along)]) * size


def half(air):
    """`air` is the height where the pocket at the top starts."""
    inside = egg(0.925)
    pocket = np.vstack([[air, 0], [air + 0.01, np.interp(air, *inside.T)], inside[inside[:, 0] > air + 0.02]])
    yolk = np.linspace(0, np.pi, 24)
    return (
        Mesh()
        .half(egg(1), "#E8B48C", "cut", hollow=egg(0.93), inside="bone")
        .half(inside, "white", "white", face=PLAIN, hollow=pocket, inside="sky", lift=0.004)
        .half(np.column_stack([-0.25 - 0.48 * np.cos(yolk), 0.48 * np.sin(yolk)]), "sun", "sun", face=GLOSSY, lift=0.01)
    )


def cut(canvas, t, at):
    saw = at("a1", 0.6)
    open_ = sawn(t, saw, "egg")
    stage = Stage(canvas, "pink", (-2.6 + 2.4 * open_, 1.5, 7.4), (0.0, 0.05, 0), 32, floor=-1.4)
    stage.add("fresh", lambda: half(FRESH))
    if open_ < 1:
        apart = move(-2.4 * open_**2, -2.6 * open_**2, 5 * open_)
        stage.add("fresh", lambda: half(FRESH), apart @ turn("y", 180))
    stage.draw()
    title(canvas, t, 110, 210, "What's inside?", 0.15, until=at("a2"))
    label(canvas, t, 300, 330, "shell", at("a2"), stage.on_screen((-0.84, 0.62, 0)), 84)
    label(canvas, t, 260, 760, "white", at("a2", 0.17), stage.on_screen((-0.6, -0.1, 0)), 84)
    label(canvas, t, 1660, 800, "yolk", at("a2", 0.33), stage.on_screen((0.2, -0.3, 0)), 84, align="right")
    label(canvas, t, 1660, 230, "air", at("a2", 0.8), stage.on_screen((0.1, 1.02, 0)), 84, "cut", "right")


def leak(canvas, t, at):
    out, fill = at("b1", 0.45), at("b1", 0.78)
    level = FRESH + (OLD - FRESH) * glide(t, fill, at.end("b1"))
    stage = Stage(canvas, "cream", (0.5, 0.9, 6.6 - 0.05 * t), (0.1, 0.42, 0), 32, floor=-1.4)
    stage.once(half(level))
    moving, wave = Mesh(), np.linspace(0, 1, 90)
    for i, side in enumerate((-1, 1, -1, 1, -1, 1)):
        up = -0.55 + 0.32 * i
        start = side * np.interp(up, *egg(1).T)
        path = np.column_stack([start + side * 1.9 * wave, up + 0.7 * wave**2 + 0.09 * np.sin(wave * 9 + i), 0 * wave])
        flow(moving, path, t - out - 0.08 * i)
    push(moving, t, (0, 1.95, 0.1), (0, 1.32, 0.1), fill)
    stage.once(moving, casts=False)
    stage.draw()
    title(canvas, t, 110, 190, "Thousands of tiny holes", at("b1", 0.05), 110, until=out)
    label(canvas, t, 110, 950, "water gets out", out, size=80, name="cobalt")
    label(canvas, t, 1810, 210, "air gets in", fill, size=80, name="cut", align="right", back="white")


def float_(canvas, t, at):
    answer = at("c2")
    rise = ease((t - answer) / 0.9)
    stage = Stage(canvas, "mint", (-0.5, 1.5, 8.2), (-1.35, -0.05, 0), 34, floor=-1.4)
    for x, name, air, y in ((-0.95, "fresh", FRESH, -0.6), (0.95, "old", OLD, -0.6 + 1.25 * rise)):
        bob = 0.05 * np.sin(t * 3) * rise if name == "old" else 0
        stage.add(name, lambda air=air: half(air), move(x, y + bob, 0) @ scale(0.62))
    stage.add("water", lambda: Mesh().box(-1.95, -1.4, -0.9, 3.9, 1.95, 1.8, "sky"), alpha=0.38, casts=False)
    stage.draw()
    title(canvas, t, 110, 200, "Which one floats?", 0.1, 124)
    for i, (name, share) in enumerate((("fresh", 0.6), ("old", 0.85))):
        choice(canvas, t, 110, 330 + i * 180, "AB"[i], f"the {name} egg", at("c1", share), 520)
    if t < answer:
        countdown(canvas, t, 110, 740, 520, at.end("c1"), at.end("c1") + 1.65)
    verdict(canvas, t, 690, 580, True, answer)


def thumbnail(canvas):
    stage = Stage(canvas, "sun", (-1.6, 1.0, 6.2), (-1.0, 0.0, 0), 32, floor=-1.4)
    stage.add("old", lambda: half(OLD))
    stage.draw()
    words(canvas, 90, 330, "Is it", 230)
    words(canvas, 90, 560, "old?", 230, "cut")


SCENES = {"cut": cut, "leak": leak, "float": float_}
VERTICAL = {
    "cut": {0: {"look": (600, 200, 1320, 900)}, "a2": {"look": (230, 120, 1690, 960)}},
    "leak": {
        0: {"look": (550, 230, 1370, 1050)},
        ("b1", 0.45): {"above": [[(80, 860, 680, 1000), (1410, 120, 1860, 260)]], "look": (380, 40, 1460, 1060)},
    },
    "float": {0: {"above": [[(100, 320, 770, 790)]], "look": (780, 220, 1800, 950)}},
}
