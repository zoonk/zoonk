"""How far the Moon is, in Earths."""

from draw import credit, share, slap_words
from paper import Placed
from styles.cutouts import clock, ground, half, handwriting, pencil, photo, sheet, tag

EARTHS = 30


def guess(canvas, t, at):
    sheet(canvas, t, "blue")
    slap_words(canvas, t, 96, 220, ["How many", "Earths away?"], 150, at("a1"), "white", gap=0.16)
    with Placed(canvas, t, "moon", 1480, 460, 4, at=0.2, start=(800, 0)) as piece:
        if piece.on:
            photo(canvas, "moon", 640, 16)
    for i, (words, name) in enumerate((("3", "orange"), ("10", "black"), ("30", "yellow"))):
        with Placed(canvas, t, words, 220 + i * 260, 720, (-3, 2, -2)[i], at=at("a2", i * 0.22)) as piece:
            if piece.on:
                tag(canvas, words, 130, name, "black" if name == "yellow" else "white", i + 2, piece.lift)
    if t > at.end("a2"):
        with Placed(canvas, t, "clock", 1060, 730, at=at.end("a2") + 0.05) as piece:
            if piece.on:
                clock(canvas, 130, 360 * (1 - at.thinking("a2", t)), "white")


def answer(canvas, t, at):
    sheet(canvas, t, "paper", "left")
    slap_words(canvas, t, 96, 290, ["30"], 300, at("b1"), "orange")
    slap_words(canvas, t, 560, 200, ["Earths,", "in a row"], 110, at("b1", 0.6), "black", until=at("b2"))
    slap_words(canvas, t, 560, 200, ["about", "384,000 km"], 110, at("b2", 0.3), "black")
    for i in range(EARTHS):
        with Placed(canvas, t, f"earth{i}", 250 + i * 46, 700, at=at("b1", 0.5) + i * 0.05, loose=0.4) as piece:
            if piece.on:
                photo(canvas, "globe", 90, 5)
    with Placed(canvas, t, "moon", 1700, 700, 6, at=at("b1", 0.5) + EARTHS * 0.05) as piece:
        if piece.on:
            photo(canvas, "moon", 130, 8)


def why(canvas, t, at):
    sheet(canvas, t, "yellow")
    half(canvas, 1060, "black")
    slap_words(canvas, t, 96, 220, ["Drawings", "cheat."], 150, at("c1", 0.1), "black", until=at("c2"))
    slap_words(canvas, t, 96, 220, ["Draw it", "to scale."], 150, at("c2"), "black")
    with Placed(canvas, t, "globe", 330, 740, -4, at=at("c1", 0.35), loose=0.6) as piece:
        if piece.on:
            photo(canvas, "globe", 380, 12)
    with Placed(canvas, t, "near", 760, 640, 5, at=at("c1", 0.45)) as piece:
        if piece.on:
            photo(canvas, "moon", 170, 10)
    with Placed(canvas, t, "page", 1490, 520, 3, at=at("c1", 0.7), start=(0, 900)) as piece:
        if piece.on:
            canvas.translate(-300, -380)
            written = share((t - at("c2", 0.2)) / 2)
            tip = handwriting(canvas, 600, 760, 7, written, "blue", lift=piece.lift, lines=8)
            if tip and written < 1:
                pencil(canvas, *tip)
    if t > at("c2"):
        credit(canvas, "Moon: NASA. Globe: Smithsonian", "white")


def thumbnail(canvas):
    ground(canvas, "blue")
    slap_words(canvas, 9, 96, 330, ["How far", "is it?"], 230, 0, "white")
    canvas.translate(1450, 560)
    canvas.rotate(5)
    photo(canvas, "moon", 760, 20)


SCENES = {"guess": guess, "answer": answer, "why": why}
VERTICAL = {
    "guess": {0: [[(1130, 100, 1830, 820)]], "a2": [[(90, 590, 900, 830)], [(920, 600, 1197, 880)]]},
    "answer": {0: [[(200, 640, 1000, 760)], [(1000, 600, 1800, 800)]]},
    "why": {0: [[(110, 500, 880, 980)], [(1150, 100, 1830, 940)]]},
}
