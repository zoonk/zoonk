"""What a daily coffee costs in a year."""

from draw import counted
from paper import Placed
from styles.receipt import (
    background,
    barcode,
    blank,
    countdown,
    dashes,
    display,
    labels,
    receipt,
    row,
    stamp,
    stamped,
    tear_off,
)

RIGHT = 1130
PRICE, DAYS = 5, 365


def dollars(value):
    return f"${value:,.2f}"


def coffee(canvas, t, at):
    background(canvas, "mint")
    rows = [
        row(0.05, 90, center="COFFEE SHOP", size=52, weight=900),
        dashes(0.15),
        row(at("a1", 0.2), 70, "1 coffee", dollars(PRICE)),
        dashes(at("a1", 0.5)),
        row(at("a1", 0.6), 130, "TOTAL", dollars(PRICE), size=84, weight=900, mark=at("a1", 0.8)),
        barcode(at("a2", 0.1)),
        blank(at("a2", 0.1), 40),
    ]
    receipt(canvas, t, rows, 560)
    labels(canvas, t, "every", RIGHT, 300, ["every day", "for a year"], 78, [at("a2", 0.2), at("a2", 0.6)])
    stamped(canvas, t, "paid", 1440, 720, -8, at("a2", 0.9), "365 times", 110)


def guess(canvas, t, at):
    tear_off(canvas, t, "lilac")
    labels(canvas, t, "guess", 96, 330, ["how much", "is that?"], 150, at("b1", 0.1), ["ink", "stamp"])
    with Placed(canvas, t, "lights", 1480, 700, at=at("b1", 0.4), start=(900, 0), loose=0.2) as piece:
        if piece.on:
            countdown(canvas, -350, -125, "TAKE A GUESS", at.thinking("b1", t))


def year(canvas, t, at):
    tear_off(canvas, t, "sun")
    begins, ends = at("c1"), at("c1", 0.7)
    rows = [row(0.05, 80, center="ONE YEAR", size=56, weight=900), dashes(0.1)]
    rows += [row(begins + i * 0.12, 58, month, dollars(PRICE * days)) for i, (month, days) in enumerate(MONTHS)]
    rows += [
        dashes(ends),
        row(ends, 140, "TOTAL", dollars(PRICE * DAYS), size=72, weight=900, mark=at("c1", 0.9)),
        blank(ends, 40),
    ]
    receipt(canvas, t, rows, 560)
    with Placed(canvas, t, "spent", RIGHT + 350, 215, at=0.2, loose=0.2) as piece:
        if piece.on:
            spent = counted(t, begins, ends, 0, PRICE * DAYS)
            display(canvas, -350, -125, "SPENT", f"{spent:,.0f}", "amber")
    labels(canvas, t, "worth", RIGHT, 520, ["worth it?", "your call"], 78, [at("c2"), at("c2", 0.6)], ["ink", "deep"])


def thumbnail(canvas):
    background(canvas, "pink")
    rows = [row(-9, 150, "COFFEE", "$5", size=100, weight=900), dashes(-9), row(-9, 170, "x 365", size=120, weight=900)]
    receipt(canvas, 9, [*rows, blank(-9, 200)], 560, sound=False)
    canvas.translate(1420, 520)
    canvas.rotate(-7)
    stamp(canvas, "$1,825", 210)


MONTHS = [("Jan to Mar", 90), ("Apr to Jun", 91), ("Jul to Sep", 92), ("Oct to Dec", 92)]
SCENES = {"coffee": coffee, "guess": guess, "year": year}
VERTICAL = {
    "coffee": {
        0: [[(60, 330, 1060, 1080)]],
        "a2": [[(1110, 200, 1740, 520)], [(60, 330, 1060, 1080)]],
        ("a2", 0.85): [[(1110, 200, 1740, 520)], [(1110, 560, 1780, 880)]],
    },
    "guess": {0: [[(80, 190, 970, 760)], [(1110, 550, 1850, 850)]]},
    "year": {
        0: [[(1110, 70, 1850, 350)], [(60, 290, 1060, 1080)]],
        "c2": [[(1110, 70, 1850, 350)], [(1110, 420, 1690, 760)]],
    },
}
