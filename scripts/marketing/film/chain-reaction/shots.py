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
    (8.2, (32, -11.5, 35), 24, 27, 33),
    (9.6, (40, -8, 34.8), 16, 31, 38),
    (11.0, (54, 3, 34.5), 4, 30, 37),
    (12.2, (71, 12, 35.6), -6, 22, 31),
    (13.7, (95.5, 1.5, 30), -6, 33, 50),
    (16.4, (96, 0.6, 27.6), 8, 38, 50),
    (19.3, (97.4, 0.6, 24.5), 11, 28, 46),
    (20.5, (107, 1, 16), 1, 11, 43),
    (21.8, ("scale", (-3.6, 2, 14.4)), -2, 6, 56),
    (23.5, ("scale", (-3.4, 2, 14.4)), -1, 5, 56),
    (25.3, ("scale", (-10.6, 3.5, 17.2)), 1, 5, 41),
    (27.0, ("three", (4, 3, 2.5)), -24, 12, 38),
    (28.3, ("three", (3, 4.5, 4)), -32, 14, 37),
    (30.0, ("three", (1.5, 4.5, 4)), -36, 14, 36.5),
    (31.7, ("three", (1, 4, 4)), -30, 13, 37),
    (33.6, ("three", (4, 3, 5)), -14, 9, 42),
    (35.8, ("play", (10, 6, 21.6)), -7, 6, 48),
    (37.2, ("play", (14.5, 6, 21.4)), -3, 6, 47),
    (39.4, ("play", (20.4, 6, 21.4)), 2, 5.5, 44.5),
    (42.4, ("play", (23.2, 6, 21.4)), 3, 5.5, 44),
    (44.6, ("gate", (8.8, 4, 22)), -2, 5, 45),
    (46.6, ("gate", (9, 4, 22)), 0, 5, 44.5),
    (48.9, ("gate", (9.4, 4, 23.2)), 1, 5, 39.5),
    (50.6, ("three", (8, 1, 2.5)), 7, 9, 42),
    (52.3, ("gate", (30, 0, 19.5)), 12, 11, 44),
    (56.6, ("gate", (-20, 0, 21)), 46, 17, 150),
    (60.0, ("gate", (-43, 3, 49)), 62, 20, 360),
    (68.0, ("gate", (-43, 3, 49)), 60, 19.5, 349),
]

TALL = [
    (0.0, (2.4, 0, 41.2), -7, 7, 36),
    (4.8, (2.2, 0, 41.4), -3, 7, 33),
    (6.6, ("one", (1.2, 0, 0.6)), -14, 32, 29),
    (8.3, (30, -12, 35), -44, 33, 37),
    (9.8, (48, -6, 34), -38, 40, 46),
    (11.3, (58, 5, 35), -30, 37, 44),
    (12.4, (72, 12, 35.5), -20, 30, 42),
    (13.6, (97.4, 1.2, 31), -6, 39, 74),
    (16.2, (98.2, 0.6, 30), 5, 41, 66),
    (19.3, (98.5, 0.6, 22.5), 6, 32, 49),
    (20.5, (107, 0.6, 14.5), -12, 15, 48),
    (21.9, ("scale", (-1.2, 2, 23.6)), -20, 10, 61),
    (23.4, ("scale", (-0.8, 2, 23.8)), -17, 9, 58),
    (25.2, ("scale", (0.4, 4, 26.5)), -12, 7, 42),
    (26.9, ("keys", (-3, 4, 21)), -34, 17, 44),
    (28.3, ("three", (1.5, 4, 4)), -45, 20, 40),
    (30.0, ("three", (1, 4, 4)), -48, 20, 39),
    (31.7, ("three", (1, 4, 4)), -42, 18, 40),
    (33.6, ("three", (2.5, 3, 4)), -22, 12, 43),
    (35.8, ("play", (8, 6, 23)), -14, 9, 50),
    (37.4, ("play", (15, 6, 23.5)), -6, 7, 52),
    (39.4, ("play", (20.5, 6, 25)), 1, 6, 41),
    (42.4, ("play", (22, 6, 25)), 4, 6, 39),
    (44.6, ("gate", (6.4, 4, 34.8)), -6, 6, 52),
    (46.2, ("gate", (6.8, 4, 34.6)), -3, 6, 51),
    (48.4, ("gate", (7.6, 5, 35.6)), 0, 6, 42),
    (50.6, ("three", (4, 1, 3)), 22, 16, 44),
    (52.3, ("gate", (33.5, 0, 19.5)), 24, 16, 50),
    (56.6, ("gate", (-6, 0, 25)), 54, 22, 150),
    (60.0, ("gate", (-54, -4, 102)), 70, 24, 388),
    (68.0, ("gate", (-54, -4, 102)), 68, 23, 378),
]


# A picture that isn't in the film, for a thumbnail: the ball has just hit the first dominoes. Its beat, then a stop.
COVER = {
    "wide": (8.42, (25.4, -7.6, 37.6), -50, 13, 29),
    "tall": (8.42, (31, -9.5, 40.8), -50, 14, 39),
}

# What the lens is focused on, from which beat, and its f-number.
FOCUS = [
    (0.0, ("phone", (0.5, -1.0, 42)), 10),
    (5.4, "one", 8),
    (8.2, "fall", 13),
    (12.1, "two", 9),
    (21.2, "algebra phone", 13),
    (26.2, "three", 13),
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


def cover(run, cut):
    """The cover's camera, the same at every moment, focused on the ball."""
    beat, look, turn, height, far = COVER[cut]
    turn, height = np.radians(turn), np.radians(height)
    way = np.array([np.sin(turn) * np.cos(height), -np.cos(turn) * np.cos(height), np.sin(height)])
    look = np.array(look, float)
    depth = (run.ball_one(np.array([beat * physics.BEAT]))[0] - look - way * far) @ -way
    still = np.ones((len(TIMES), 1))
    return look * still, (look + way * far) * still, (depth - physics.BALL * 0.5) * still[:, 0]
