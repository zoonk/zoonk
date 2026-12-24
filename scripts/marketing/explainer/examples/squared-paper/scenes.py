"""Why half off and then 20% off isn't 70% off."""

from styles.squared_paper import (
    CROSS,
    Screen,
    block,
    countdown,
    fill,
    highlight,
    icon,
    label,
    page,
    pixels,
    ring,
    say,
    tap,
)

SIZE = 80


def guess(canvas, t, at):
    page(canvas, t, "blue", first=True)
    pixels(canvas, t, 120, 400, "$100", at("a1", 0.02), "white", 80, fit=760)
    pixels(canvas, t, 1040, 400, "-50%", at("a1", 0.3), "yellow", 60, fit=760)
    pixels(canvas, t, 1040, 680, "-20%", at("a1", 0.75), "yellow", 60, fit=760)
    say(canvas, t, 120, 660, "Is it 70% off?", at("a2"), 110, "white")
    if t >= at("a2"):
        countdown(canvas, t, 120, 800, 36, at.end("a2"), at.end("a2") + 1.65)


def squares(canvas, t, at):
    page(canvas, t)
    half, fifth = at("b1", 0.62), at("b2", 0.72)
    fill(canvas, t, block(4, 10), 160, 120, at("b1", 0.1), "blue", SIZE)
    fill(canvas, t, block(1, 10), 160 + 4 * SIZE, 120, at("b1", 0.1) + 0.12, "blue", SIZE, until=fifth)
    fill(canvas, t, block(5, 10), 160 + 5 * SIZE, 120, at("b1", 0.1) + 0.15, "blue", SIZE, until=half)
    if t >= at("b2", 0.3):
        fill(canvas, t, block(1, 10), 160 + 4 * SIZE, 120, at("b2", 0.3), "orange", SIZE, until=fifth + 0.4)
    pixels(canvas, t, 1080, 320, "-50", half, "pink", 60, fit=720, until=at("b3"))
    pixels(canvas, t, 1080, 600, "-10", fifth, "orange", 60, fit=720, until=at("b3"))
    pixels(canvas, t, 1080, 440, "$40", at("b3", 0.2), "blue", 80, fit=720)
    label(canvas, t, 1080, 600, "60% off, not 70%", at("b3", 0.7), 72)


def practice(canvas, t, at):
    page(canvas, t, "yellow")
    pixels(canvas, t, 120, 320, "+10%", at("c1", 0.1), "ink", 60, fit=760)
    icon(canvas, t, "clock", 160, 440, at("c1", 0.4), "purple", 40)
    if t >= at("c2"):
        label(canvas, t, 120, 880, "10% of 40 is 4", at("c2", 0.5), 76, "green", "white")
    with Screen(canvas, t, "lessonReview", "en-US", 1060, 120, 740, 1.4, at=0.2, start=(1000, 80)):
        highlight(canvas, t, 270, 336, 640, 80, at("c1", 0.5))
        ring(canvas, t, 28, 448, 1024, 184, at("c2", 0.1), "green")
    tap(canvas, t, 1700, 490, at("c2", 0.1))


def thumbnail(canvas):
    page(canvas, 9, "blue")
    pixels(canvas, 9, 120, 400, "50+20", 0, "white", 80, 0.1, fit=1240)
    pixels(canvas, 9, 120, 760, "=70?", 0, "yellow", 80, 0.1, fit=1000)
    fill(canvas, 9, CROSS, 1360, 440, 0, "pink", 60)


SCENES = {"guess": guess, "squares": squares, "practice": practice}
VERTICAL = {
    "guess": {
        0: [[(110, 190, 950, 470)], [(1030, 190, 1870, 470)], [(1030, 480, 1870, 750)]],
        "a2": [
            [(110, 190, 950, 470)],
            [(1030, 190, 1870, 470), (1030, 480, 1870, 750)],
            [(100, 560, 860, 700)],
            [(110, 780, 1590, 860)],
        ],
    },
    "squares": {
        0: [[(150, 110, 970, 930)]],
        ("b1", 0.62): [[(1060, 110, 1880, 320)], [(1060, 390, 1880, 600)], [(150, 110, 970, 930)]],
        "b3": [[(1060, 180, 1880, 500)], [(1060, 590, 1800, 730)], [(150, 110, 970, 930)]],
    },
    "practice": {
        0: [[(110, 110, 750, 350), (770, 110, 830, 350)], [(1030, 90, 1830, 900)]],
        "c2": [[(1030, 90, 1830, 900)], [(110, 870, 800, 1010)]],
    },
}
