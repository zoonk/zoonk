"""The one camera move, staged twice: a wide frame and a tall one.

Each stop is (beat, what it looks at, turn, height, distance): `turn` is degrees round from the front, `height` degrees
up, `distance` in centimeters. What it looks at is a point, a part of the machine and how far from it, or a ball and how
far from that.
"""

import numpy as np

import run as physics
from curves import pchip
from kit import TIMES

LENS = 50.0

WIDE = [
    (0.0, (2.6, 0, 42.6), -7, 6, 34),
    (4.8, (2.3, 0, 42.8), -3, 6, 31),
    (6.6, ("one", (2.5, 0, 1.2)), 10, 24, 33),
    (8.3, (30.5, -12, 35), 26, 26, 30),
    (9.7, (48, -8.5, 34.5), 16, 32, 36),
    (11.1, (54, 4.5, 34.5), 4, 30, 36),
    (12.3, (71.5, 12, 35.6), -6, 22, 29),
    (13.7, (95, 2, 31.5), -6, 32, 47),
    (17.0, (98, 0.6, 29), 4, 36, 43),
    (20.4, (98.5, 0.6, 23), 9, 27, 42),
    (21.6, (106, 1, 15.5), 1, 11, 42),
    (23.0, ("scale", (-5, 2, 14.6)), -2, 6, 54),
    (25.0, ("scale", (-5, 2, 14.8)), 0, 5, 52),
    (26.6, ("three", (4, 3, 2)), -20, 11, 38),
    (28.3, ("three", (3, 4.5, 4.6)), -32, 14, 36),
    (30.0, ("three", (1.5, 4.5, 4.6)), -36, 14, 35),
    (31.7, ("three", (1, 4, 4.6)), -30, 13, 36),
    (33.6, ("three", (4, 3, 5)), -14, 9, 42),
    (35.8, ("play", (10, 6, 24.6)), -7, 6, 45),
    (37.2, ("play", (15.5, 6, 24.6)), -3, 5, 44),
    (39.4, ("play", (22, 6, 23.6)), 2, 5, 38),
    (42.4, ("play", (26, 6, 23.4)), 3, 5, 37),
    (44.6, ("gate", (8.8, 4, 23.4)), -2, 5, 41),
    (48.9, ("gate", (9.4, 4, 23.4)), 1, 5, 39),
    (50.6, ("three", (8, 1, 2.5)), 7, 9, 42),
    (52.3, ("gate", (30, 0, 19.5)), 12, 11, 44),
    (56.6, ("gate", (-20, 0, 21)), 46, 17, 150),
    (60.0, ("gate", (-52, 0, 21)), 62, 19, 268),
    (68.0, ("gate", (-52, 0, 21)), 60, 18.5, 258),
]

TALL = [
    (0.0, (2.4, 0, 41.2), -7, 7, 36),
    (4.8, (2.2, 0, 41.4), -3, 7, 33),
    (6.6, ("one", (1.2, 0, 0.6)), -14, 32, 29),
    (8.3, (30, -12, 35), -44, 33, 37),
    (9.8, (48, -6, 34), -38, 40, 46),
    (11.3, (58, 5, 35), -30, 37, 44),
    (12.4, (72, 12, 35.5), -20, 30, 42),
    (13.8, (96, 1.5, 31), -8, 50, 57),
    (17.0, (98, 0.6, 27.5), 4, 54, 52),
    (20.4, (98.5, 0.6, 22.5), 6, 32, 49),
    (21.6, (105, 0.6, 14), -12, 15, 46),
    (23.0, ("scale", (-1.2, 2, 23.6)), -20, 10, 61),
    (25.0, ("scale", (-0.5, 2, 23.6)), -16, 9, 58),
    (26.9, ("keys", (-3, 4, 21)), -34, 17, 44),
    (28.3, ("three", (1.5, 4, 4)), -45, 20, 40),
    (30.0, ("three", (1, 4, 4)), -48, 20, 39),
    (31.7, ("three", (1, 4, 4)), -42, 18, 40),
    (33.6, ("three", (2.5, 3, 4)), -22, 12, 43),
    (35.8, ("play", (8, 6, 23)), -14, 9, 50),
    (37.4, ("play", (15, 6, 23.5)), -6, 7, 52),
    (39.4, ("play", (20.5, 6, 25)), 1, 6, 41),
    (42.4, ("play", (22, 6, 25)), 4, 6, 39),
    (44.6, ("gate", (6.4, 4, 32.6)), -6, 6, 50),
    (48.9, ("gate", (6.8, 4, 32.4)), 0, 6, 48),
    (50.6, ("three", (4, 1, 3)), 22, 16, 44),
    (52.3, ("gate", (33.5, 0, 19.5)), 24, 16, 50),
    (56.6, ("gate", (-6, 0, 25)), 54, 22, 150),
    (60.0, ("gate", (-46, -9, 44)), 70, 24, 262),
    (68.0, ("gate", (-46, -9, 44)), 68, 23, 252),
]


# What the lens is focused on, from which beat, and its f-number.
FOCUS = [
    (0.0, ("phone", (0.5, -1.0, 42)), 10),
    (5.4, "one", 8),
    (8.2, "fall", 13),
    (12.1, "two", 9),
    (22.4, "algebra phone", 13),
    (25.9, "three", 13),
    (34.6, "three", 10),
    (36.6, "call phone", 12),
    (43.2, "exam phone", 14),
    (49.6, "three", 9),
    (54.0, ("gate", (-30, 0, 18)), 11),
]


def anchors(run):
    """The machine's parts a stop can be placed from. Only `x` moves with them."""
    return {"phone": 0.0, "scale": run.pivot[0], "keys": run.keys[0], "play": run.play, "gate": run.gate}


def focus(run, look, spot, phones):
    """How far the lens is focused and its f-number, easing from one thing to the next."""
    way = (look - spot) / np.linalg.norm(look - spot, axis=1)[:, None]
    line = run.dominoes
    fall = np.stack([np.interp(TIMES, line.hits, line.spots[:, i]) for i in (0, 1)] + [np.full(len(TIMES), physics.PLINTH + 2)], 1)
    parts = anchors(run)
    things = {**{name: np.array(at) for name, at in phones.items()}, "one": run.ball_one(TIMES), "two": run.ball_two(TIMES), "three": run.ball_three(TIMES), "fall": fall}
    beats = TIMES / physics.BEAT
    far = stop = None
    for beat, what, number in FOCUS:
        at = things[what] if isinstance(what, str) else np.array(what[1], float) + (parts[what[0]], 0, 0)
        depth = ((at - spot) * way).sum(1)
        # The front of the ball, not its middle.
        depth = depth - physics.BALL * 0.8 if what in ("one", "two", "three") else depth
        blend = physics.smooth((beats - beat) / 1.1)
        far = depth if far is None else far * (1 - blend) + depth * blend
        stop = np.full(len(TIMES), float(number)) if stop is None else stop * (1 - blend) + number * blend
    return far, stop


def ease(beats, knots, values):
    """A curve through the stops with no jump in speed or pull, softened so no stop can be felt."""
    dense = np.arange(-4, physics.BEATS + 4, 0.02)
    line = pchip(knots, values, np.clip(dense, knots[0], knots[-1]))
    size = 45
    bell = np.exp(-(np.linspace(-2.2, 2.2, 2 * size + 1) ** 2))
    return np.interp(beats, dense, np.convolve(np.pad(line, size, "edge"), bell / bell.sum(), "valid"))


def move(run, cut):
    stops = WIDE if cut == "wide" else TALL
    beats = TIMES / physics.BEAT
    knots = np.array([s[0] for s in stops])
    marks = []
    for beat, look, *_ in stops:
        if look[0] in ("one", "two", "three"):
            ball = {"one": run.ball_one, "two": run.ball_two, "three": run.ball_three}[look[0]]
            marks.append(ball(np.array([beat * physics.BEAT]))[0] + look[1])
        elif isinstance(look[0], str):
            marks.append(np.array(look[1], float) + (anchors(run)[look[0]], 0, 0))
        else:
            marks.append(np.array(look, float))
    marks = np.array(marks)
    look = np.stack([ease(beats, knots, marks[:, i]) for i in range(3)], 1)
    turn, height = (np.radians(ease(beats, knots, np.array([s[i] for s in stops], float))) for i in (2, 3))
    # Distance eases in its own scale, so a pull back feels as steady as a push in.
    far = np.exp(ease(beats, knots, np.log([s[4] for s in stops])))
    way = np.stack([np.sin(turn) * np.cos(height), -np.cos(turn) * np.cos(height), np.sin(height)], 1)
    return look, look + way * far[:, None]
