"""Its or it's: a question, the test that answers it, and one more try."""

from paper import Placed
from styles.exam_sheet import (
    Sheet,
    arrow,
    bubble,
    clock,
    cross,
    desk,
    fit,
    hand,
    hand_width,
    highlight,
    loop,
    note,
    pen,
    pile,
    printed,
    printed_width,
    rub_out,
    sentence,
    stroke,
    tick,
    write,
)

TITLE = "ENGLISH TEST"
DOG = ["The", "dog", "hurt", "its", "paw."]
SIZE = fit(DOG, 230)


def ring(place, y, size):
    x, width = place
    return loop(x - 30, y - size * 0.72, width + 60, size)


def question(canvas, t, at):
    desk(canvas, "petrol")
    with Sheet(canvas, t, -1.1, "QUESTION 1", TITLE, "page 1", at=0.02, start=(0, 1200)):
        words = sentence(canvas, 170, 470, DOG, SIZE)
        stroke(canvas, t, ring(words[3], 470, SIZE), at("a1", 0.35), 0.35)
        for i, (letter, answer) in enumerate((("A", "with an apostrophe"), ("B", "without one"))):
            bubble(canvas, t, 230, 700 + i * 130, letter)
            printed(canvas, 310, 728 + i * 130, answer, 84, weight=600)
    with Placed(canvas, t, "clock", 1490, 760, at=at("a2")) as piece:
        if piece.on:
            clock(canvas, 185, at.thinking("a2", t), piece.lift)


def test(canvas, t, at):
    desk(canvas, "mustard")
    with Sheet(canvas, t, 0.8, "THE TEST", TITLE, "page 2"):
        words = sentence(canvas, 170, 470, DOG, SIZE, skip=(3,))
        x, width = words[3]
        rub_out(canvas, t, x, 350, width, 160, at("b1"), lambda: printed(canvas, x, 470, "its", SIZE), 0.4)
        write(canvas, t, x - 16, 470, "it is", SIZE * 0.98, at("b1", 0.6))
        write(canvas, t, 170, 730, "The dog hurt it is paw?", 130, at("b2"), 0.8)
        cross(canvas, t, 1290, 695, 90, at("b2", 0.45))
        if t >= at("b2", 0.6):
            bubble(canvas, t, 230, 890, "B", at("b2", 0.72))
        write(canvas, t, 320, 930, "no apostrophe", 170, at("b2", 0.8), 0.4, "red")
    with Placed(canvas, t, "note", 1560, 790, 4, at=at("b1", 0.3), loose=0.6) as piece:
        if piece.on:
            note(canvas, 400, 330, lift=piece.lift)
            hand(canvas, 0, -20, "it’s", 140, "red", "center")
            hand(canvas, 0, 100, "= it is", 120, "ink", "center")


def again(canvas, t, at):
    size, answer = 220, at("c2") - 0.16

    def before(t):
        with Sheet(canvas, t, -0.8, "QUESTION 2", TITLE, "page 3"):
            words = sentence(canvas, 170, 560, ["Its", "raining."], size)
            highlight(canvas, t, words[0][0] - 4, 400, words[0][1] + 8, 200, at("c1", 0.65))

    def after(t):
        with Sheet(canvas, t, 0.6, "ANSWER 2", TITLE, "page 4", at=answer):
            write(canvas, t, 170, 480, "It is", size, at("c2"), 0.3)
            printed(canvas, 170 + hand_width("It is ", size), 480, "raining.", size)
            stroke(canvas, t, tick(1540, 420, 150), at("c2", 0.35), 0.2, width=18)
            stroke(canvas, t, arrow(330, 540, 330, 690, -40), at("c2", 0.5), 0.25)
            if t >= at("c2", 0.6):
                x = 170 + printed_width("It’s ", size)
                printed(canvas, 170, 890, "It’s", size, "red")
                printed(canvas, x, 890, "raining.", size)

    desk(canvas, "tomato")
    pile(t, [(0, before), (answer, after)])


def thumbnail(canvas):
    desk(canvas, "mustard")
    with Sheet(canvas, 9, -2.2, "QUESTION 1", box=(60, 60, 1800, 1200)):
        printed(canvas, 140, 640, "its or it’s?", 330)
        hand(canvas, 140, 960, "swap one word", 230)
    pen(canvas, 1330, 900, "blue", -40, 1.2)


SCENES = {"question": question, "test": test, "again": again}
VERTICAL = {
    "question": {0: [[(130, 290, 1790, 552)], [(160, 620, 1240, 920)], [(1270, 552, 1710, 980)]]},
    "test": {
        0: [[(130, 290, 1790, 560)], [(1330, 590, 1790, 990)]],
        "b2": [[(130, 290, 1790, 560)], [(150, 590, 1345, 800)], [(150, 800, 1310, 1010)]],
    },
    "again": {0: [[(130, 380, 1390, 660)]], "c2": [[(130, 290, 1700, 980)]]},
}
