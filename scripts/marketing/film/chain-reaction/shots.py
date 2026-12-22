"""The one camera move, staged twice: a wide frame and a tall one.

Each stop is (beat, what it looks at, turn, height, distance): `turn` is degrees round from the front, `height` degrees
up, `distance` in centimeters. What it looks at is a point, or a ball and how far from it.
"""

import numpy as np

import run as physics
from curves import pchip
from kit import TIMES

LENS = 50.0

WIDE = [
    (0.0, (3.2, 0, 42.6), -9, 7, 43),
    (3.7, (3.2, 0, 42.4), -5, 8, 39),
    (5.4, ("one", (3, 0, 1.5)), 6, 22, 42),
    (7.4, (32, -11, 35), 24, 30, 42),
    (9.0, (48, -4, 34), 12, 38, 60),
    (10.8, (64, 8, 35), 0, 32, 52),
    (12.8, (92, 3, 30), -6, 30, 60),
    (16.5, (98, 0, 28), 6, 36, 58),
    (20.8, (99, 0, 23), 12, 26, 54),
    (22.6, (112, 0, 17), 4, 12, 56),
    (24.1, (135, 2, 20.6), -4, 5, 75),
    (26.4, (142.5, 5, 27.4), -1, 4, 53),
    (28.4, (165, 4, 23.5), -20, 12, 54),
    (30.2, (182, 6, 23.5), -36, 15, 46),
    (32.2, (203, 6, 21), -22, 12, 52),
    (35.2, (238, 5, 21), -9, 7, 56),
    (37.6, (256, 5, 22), -2, 6, 54),
    (41.0, (268, 5, 21.6), 3, 5, 43),
    (44.6, (293, 4, 22), -3, 5, 46),
    (48.8, (295, 3, 22), 1, 6, 44),
    (50.6, (309, 1, 19), 6, 10, 52),
    (52.2, (315, 0, 19), 8, 12, 58),
    (56.6, (190, 0, 24), 3, 12, 330),
    (60.0, (158, 0, 37), 0, 15, 505),
    (72.0, (158, 0, 37), 0, 14, 484),
]

TALL = [
    (0.0, (1.6, 0, 39.6), -10, 9, 50),
    (3.6, (1.6, 0, 39.4), -5, 10, 44),
    (5.4, ("one", (1, 0, 0)), 8, 26, 50),
    (7.4, (31, -10, 33.5), 32, 36, 48),
    (9.0, (46, -3, 33), 22, 46, 72),
    (10.8, (65, 7, 34), 8, 40, 60),
    (12.8, (90, 4, 30), -4, 38, 70),
    (16.5, (98, 0, 26), 6, 42, 84),
    (20.8, (98.5, 0, 21), 12, 28, 72),
    (22.6, (110, 0, 16), 4, 14, 62),
    (24.0, (131.5, 2, 21), -6, 7, 80),
    (26.4, (142, 4, 25), -4, 6, 62),
    (28.4, (164, 4, 23), -34, 18, 60),
    (30.2, (182, 6, 23), -48, 20, 54),
    (32.2, (203, 6, 20), -34, 16, 60),
    (35.2, (238, 6, 21), -14, 9, 66),
    (37.6, (256, 6, 23.5), -2, 7, 84),
    (41.0, (267, 5, 22.5), 6, 7, 52),
    (44.6, (294.5, 4, 23), -4, 6, 62),
    (48.8, (297, 3, 23), 0, 7, 58),
    (50.6, (309, 1, 20), 10, 14, 58),
    (52.2, (316, 0, 19), 20, 18, 64),
    (56.6, (262, 0, 22), 52, 24, 210),
    (60.0, (222, 2, 58), 63, 25, 330),
    (72.0, (222, 2, 58), 61, 24, 318),
]


# What the lens is focused on, from which beat, and its f-number.
FOCUS = [
    (0.0, (0.5, -1.0, 41), 9),
    (4.4, "one", 7),
    (7.4, "fall", 8),
    (11.2, "two", 8),
    (24.6, (143, 8.3, 30), 9),
    (27.6, "three", 13),
    (33.6, "three", 9),
    (37.2, (271, 7, 23), 10),
    (43.6, (302, 5, 24), 11),
    (49.6, "three", 8),
    (54.0, (160, 0, 20), 5.6),
]


def focus(run, look, spot):
    """How far the lens is focused and its f-number, easing from one thing to the next."""
    way = (look - spot) / np.linalg.norm(look - spot, axis=1)[:, None]
    line = run.dominoes
    fall = np.stack([np.interp(TIMES, line.hits, line.spots[:, i]) for i in (0, 1)] + [np.full(len(TIMES), physics.PLINTH + 2)], 1)
    things = {"one": run.ball_one(TIMES), "two": run.ball_two(TIMES), "three": run.ball_three(TIMES), "fall": fall}
    beats = TIMES / physics.BEAT
    far = stop = None
    for beat, what, number in FOCUS:
        at = things[what] if isinstance(what, str) else np.array(what, float)
        depth = ((at - spot) * way).sum(1)
        # The front of the ball, not its middle.
        depth = depth - physics.BALL * 0.8 if isinstance(what, str) else depth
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
        if isinstance(look[0], str):
            ball = {"one": run.ball_one, "two": run.ball_two, "three": run.ball_three}[look[0]]
            marks.append(ball(np.array([beat * physics.BEAT]))[0] + look[1])
        else:
            marks.append(np.array(look, float))
    marks = np.array(marks)
    look = np.stack([ease(beats, knots, marks[:, i]) for i in range(3)], 1)
    turn, height = (np.radians(ease(beats, knots, np.array([s[i] for s in stops], float))) for i in (2, 3))
    # Distance eases in its own scale, so a pull back feels as steady as a push in.
    far = np.exp(ease(beats, knots, np.log([s[4] for s in stops])))
    way = np.stack([np.sin(turn) * np.cos(height), -np.cos(turn) * np.cos(height), np.sin(height)], 1)
    return look, look + way * far[:, None]
