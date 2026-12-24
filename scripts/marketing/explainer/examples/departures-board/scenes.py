"""A station announcement, heard twice."""

from draw import cue, hush
from styles.departures_board import (
    Board,
    clock,
    countdown,
    ground,
    sign,
    stamped,
    strip,
    ticket,
    waves,
    words,
)

CALL = (("THE 5:15", 0), ("TO PORTLAND", 0.22), ("NOW LEAVES FROM", 0.45), ("TRACK 9.", 0.75))


def board(canvas, t):
    return Board(canvas, t, 164, 190, 20, 4, 74, 126, row_height=142)


def listen(canvas, t, at):
    ground(canvas, "hall")
    cue("chime", 0.05)
    hush(at("a2") - 0.1, at.end("a2") - at("a2"), 0.5)
    shown = board(canvas, t)
    shown.row(0, [("THE ", at("a2")), ("5:15", at("a2", 0.08), {"lost": True})])
    for row, (line, part) in enumerate(CALL[1:], 1):
        shown.row(row, [(line, at("a2", part), {"lost": row != 2})])
    if t < at("a2"):
        sign(canvas, t, 670, 820, 580, 190, "Listen", at("a1", 0.3), "quote", hung=False)
    strip(canvas, t, 960, 850, "What did she say?", at("a2", 0.6), 60, "yellow", align="center")


def missed(canvas, t, at):
    ground(canvas, "sky")
    sign(canvas, t, 210, 60, 1500, 190, "Which piece did you miss?", 0.05, "ending", "blue", "letters")
    for i, (line, mark, name) in enumerate(
        (("Time", "5", "yellow"), ("City", "arrow", "green"), ("Track", "9", "red"))
    ):
        ink = "ink" if name == "yellow" else "letters"
        sign(canvas, t, 110 + i * 580, 400, 540, 240, line, at("b1", 0.42 + i * 0.2), mark, name, ink, 96, hung=False)
    if t > at("b1", 0.9):
        countdown(canvas, t, 110, 800, 1700, at.end("b1"), at.end("b1") + 1.65)


def replay(canvas, t, at):
    ground(canvas, "yellow")
    if t < at("c2") - 0.1:
        sign(canvas, t, 360, 330, 1200, 280, "Same call, same speed", 0.05, "again", "ink", "letters")
        return
    hush(at("c2") - 0.1, at.end("c2") - at("c2"), 0.5)
    if t < at("c3") - 0.1:
        marks = {"back": "yellow", "name": "ink"}
        shown = board(canvas, t)
        shown.row(0, [("THE ", at("c2")), ("5:15", at("c2", 0.08), marks)])
        shown.row(1, [("TO ", at("c2", 0.22)), ("PORTLAND", at("c2", 0.26), marks)])
        shown.row(2, [("NOW LEAVES FROM", at("c2", 0.45))])
        shown.row(3, [("TRACK 9.", at("c2", 0.75), marks)])
        return
    fields = (
        ("TO", "Portland", 0, 0.08, at("c3", 0.4), 170),
        ("TIME", "5:15", 0, 0.56, at("c3", 0.05), 170),
        ("TRACK", "9", 0.62, 0.56, at("c3", 0.7), 170),
    )
    ticket(canvas, t, 130, 180, 1220, 700, "YOUR TRAIN", at("c3") - 0.1, fields, start=(-1500, 0))
    clock(canvas, t, 1630, 400, 200, 5, 15, at("c3", 0.1))
    stamped(canvas, t, 1560, 760, "GOT IT", at.end("c3") + 0.1, "green", 110)


def thumbnail(canvas):
    ground(canvas, "yellow")
    board = Board(canvas, 9, 160, 130, 8, 2, 193, 260, 8, 300)
    board.row(0, [("TRACK ", 0), ("9", 0, {"back": "red"}), ("?", 0)])
    board.row(1, [("SAY WHAT", 0, {"back": "yellow", "name": "ink"})])
    waves(canvas, 0.35, 1480, 880, 0, scale=1.4)
    words(canvas, 160, 940, "one word is enough", 130)


SCENES = {"listen": listen, "missed": missed, "replay": replay}
VERTICAL = {
    "listen": {0: [[(120, 150, 1364, 780)], [(650, 790, 1270, 1030)]]},
    "missed": {
        0: [[(190, 0, 1730, 270)], [(100, 380, 670, 670)], [(675, 380, 1250, 670)], [(1255, 380, 1830, 670)]],
        ("b1", 0.95): [
            [(190, 0, 1730, 270)],
            [(100, 380, 670, 670)],
            [(675, 380, 1250, 670)],
            [(1255, 380, 1830, 670)],
            [(100, 780, 1820, 840)],
        ],
    },
    "replay": {
        0: [[(340, 0, 1580, 630)]],
        ("c2", -0.05): [[(120, 150, 1364, 780)]],
        ("c3", -0.05): [[(110, 150, 1370, 920)], [(1410, 180, 1850, 620)]],
        ("c3", 1): [[(110, 150, 1850, 920)]],
    },
}
