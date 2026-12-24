"""A lemonade stand, and how many cups pay for it."""

from draw import cue
from solid import move, scale, turn
from styles.cardboard import (
    THICK,
    UNDER,
    Board,
    Model,
    countdown,
    dropped,
    glide,
    hop,
    money,
    notebook,
    nudged,
    person,
    rectangle,
    shop,
    tag,
    title,
    verdict,
    walking,
    words,
)

CUP = [(-0.17, 0), (0.17, 0), (0.24, 0.52), (-0.24, 0.52)]


def cup():
    made = Board().sheet(CUP, "yellow").sheet(rectangle(-0.27, 0.50, 0.54, 0.09), "cream", move(0, 0, 0.02))
    return made.sheet(rectangle(0.04, 0.50, 0.06, 0.42), "red", move(0, 0, -0.05) @ turn("z", -12))


def stand(canvas, t, at):
    sells = at("a1", 0.42)
    cue("open", 0.45)
    model = Model(canvas, t, "sky", (0.4 + 0.10 * t, 2.7, 10.4 - 0.12 * t), (0.5, 1.65, 0), 30)
    shop(model, "LEMONADE", "CASH", door=60 * glide(t, 0.45, 0.8))
    people = (("green", "ink", "#7A4B2E"), ("blue", "yellow", "#F0C7A0"), ("pink", "ink", "#C98B5E"))
    for i, looks in enumerate(people):
        steps = min(1, max(0, (t - 0.35 - 0.25 * i) / 1.3))
        high, lean = walking(steps)
        spot = move(5.4 - (4.9 - 1.25 * i) * steps, high, 1.9 + 0.2 * (i % 2))
        model.add(f"person {i}", person(*looks), spot @ turn("z", lean) @ scale(1.25))
    high = dropped(t, sells, name="cup")
    if high is not None:
        model.add("cup", cup, move(-2.5, high, 2.1) @ nudged("cup", t) @ scale(2.0))
    model.draw()
    tag(canvas, t, 1810, 210, "$2 a cup", sells + 0.3, 120, align="right")


def notes(canvas, t, at):
    model = Model(canvas, t, "pink", (0.3, 2.6, 8.2 - 0.06 * t), (0, 1.42, 0), 30)
    lines = (
        ("one cup", "$2.00", "ink", 0.05),
        ("lemons and cup", "$1.20", "red", at("b1", 0.42)),
        ("what's left", "$0.80", "green", at("b1", 0.84), True),
    )
    for _, _, _, when, *_ in lines[1:]:
        cue("write", when)
    written = [(what, amount, name, *total) for what, amount, name, when, *total in lines if t >= when]
    notebook(model, move(-1.75, 0.12, 0.2) @ turn("x", -8) @ nudged("notebook", t), "One sale", written, 3.5)
    for i, x in enumerate((-2.75, 2.75)):
        high = dropped(t, 0.35 + 0.15 * i, name=f"cup {x}", heard="land")
        if high is not None:
            model.add("cup", cup, move(x, high, 0.9) @ nudged(f"cup {x}", t) @ scale(2.1))
    model.draw()


def guess(canvas, t, at):
    asked, answer = at("c1", 0.56), at("c2")
    cue("drawer", 0.35)
    model = Model(canvas, t, "mustard", (-1.3, 3.9, 9.4 - 0.03 * t), (-1.25, 1.42, 0), 31)
    shop(model, "LEMONADE", "CASH", out=glide(t, 0.35, 0.75), front=False)
    model.add("seller", person("red", "ink", "#C98B5E"), move(0.9, UNDER + THICK, -1.2) @ scale(1.3))
    for i in range(4):
        jump = answer + 0.1 + 0.16 * i
        cue("note", jump, f"note {i}")
        if t >= jump:
            spot = hop(t, (-3.2, 0.9, 2.6), (-1.35 + 0.9 * i, 0.36, 0.55 + 0.25 * (i % 2)), jump, 0.42)
            money(model, move(*spot) @ nudged(f"note {i}", t), "$4")
    model.draw()
    tag(canvas, t, 110, 190, "the stand: $16", at("c1", 0.2), 84, "red", "cream", "left")
    title(canvas, t, 110, 390, "How many cups?", asked, 104, until=answer)
    if t >= asked:
        countdown(canvas, t, 110, 450, 560, at.end("c1"), answer - 0.1, "red")
    title(canvas, t, 110, 420, "20 cups", answer, 170)
    verdict(canvas, t, 780, 360, True, answer + 0.35)


def thumbnail(canvas):
    model = Model(canvas, 0, "mustard", (-1.6, 2.6, 9.4), (-1.5, 1.7, 0), 30)
    shop(model, "LEMONADE", "CASH", out=0.7, door=50)
    model.add("cup", cup, move(-3.3, 0, 2.0) @ scale(2.4))
    model.draw()
    words(canvas, 90, 290, "20 cups", 210)
    words(canvas, 90, 440, "to break even", 108, "red")


SCENES = {"stand": stand, "notes": notes, "guess": guess}
VERTICAL = {
    "stand": {
        0: {"look": (330, 110, 1400, 1000)},
        ("a1", 0.5): {"above": [[(1270, 70, 1830, 270)]], "look": (60, 110, 1780, 1040)},
    },
    "notes": {0: {"look": (480, 200, 1430, 940)}},
    "guess": {
        0: {"above": [[(70, 50, 700, 270)], [(90, 430, 690, 520)]], "look": (740, 120, 1770, 990)},
        "c2": {"above": [[(70, 50, 700, 270), (702, 280, 862, 446)]], "look": (740, 120, 1770, 990)},
    },
}
