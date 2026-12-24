"""What a thermostat is made of."""

from draw import slap_words
from styles.building_kit import (
    World,
    belt,
    bubble,
    bump,
    camera,
    face,
    falling,
    in_frame,
    manual_page,
    ride,
    step,
    turn_page,
    words_on,
)

SENSOR, RULE, HEATER = (0, 0), (4, 0), (4, -4)
AT = (1300, 600)


def block(world, place, z, name, words, art=None):
    x, y = place
    world.box(x - 0.95, y - 0.95, z, 1.9, 1.9, 0.25, "ink", nearer=-0.4)
    sides = {"left": words_on(words)} | ({"right": art} if art else {})
    world.box(x - 0.8, y - 0.8, z + 0.25, 1.6, 1.6, 1.3, name, sides)


def sensor(world, z=0, look=0.0):
    block(world, SENSOR, z, "blue", "sensor", face(look))


def rule(world, z=0):
    block(world, RULE, z, "violet", "rule", words_on("< 20?", size=0.28))


def heater(world, z=0):
    block(world, HEATER, z, "red", "heater", words_on("ON", "gold", 0.4))


def plate(world):
    world.box(-1.6, -5.4, -0.25, 7.2, 7.0, 0.25, "cream", grounded=False, nearer=-40)


def opened(canvas, t, page, *stops):
    turn_page(canvas, t, page)
    world = World(canvas, camera(t, *stops), AT)
    plate(world)
    return world


def show_sensor(canvas, t, at):
    lands = at("a1", 0.4)
    world = opened(canvas, t, "sky", (0, 0, 0, 1.3))
    height = falling(t, lands, name="sensor")
    if height is not None:
        sensor(world, height)
    world.draw()
    step(canvas, t, 1, "the sensor", 0.15, in_frame(lambda world: sensor(world, -0.6), 0.6, 10))
    bubble(canvas, t, world.on_screen(0, 0, 1.9), "17 degrees", 60, at("a1", 0.8))


def show_rule(canvas, t, at):
    world = opened(canvas, t, "lavender", (0, 0, 0, 1.3), (0.3, 170, 170, 1.0))
    sends = at("b1", 0.7)
    belt(world, 1, 0, 3, 0, 0, t)
    height = falling(t, at("b1", 0.05), name="rule")
    sensor(world, look=1)
    if height is not None:
        rule(world, height + bump(t, sends + 0.5))
    ride(world, t, sends, sends + 0.5, [(1, 0), (3, 0)], "gold")
    world.draw()
    step(canvas, t, 2, "the rule", 0.15, in_frame(lambda world: block(world, (0, 0), -0.6, "violet", ""), 0.6, 10))
    bubble(canvas, t, world.on_screen(*RULE, 1.9), "under 20? go!", 54, at("b1", 0.45))


def show_heater(canvas, t, at):
    world = opened(canvas, t, "coral", (0, 170, 170, 1.0), (0.2, 340, 0, 0.8))
    again = at("c1", 0.75)
    belt(world, 1, 0, 3, 0, 0, t)
    belt(world, 4, -1, 4, -3, 0, t)
    height = falling(t, at("c1", 0.05), name="heater")
    sensor(world, bump(t, again), look=1)
    rule(world)
    if height is not None:
        heater(world, height)
    for i in range(4):
        ride(world, t, again + i * 0.9, again + i * 0.9 + 0.8, [(1, 0), (4, 0), (4, -3)], "gold", "right")
    world.draw()
    step(canvas, t, 3, "the heater", 0.15, in_frame(lambda world: block(world, (0, 0), -0.6, "red", ""), 0.6, 10))
    bubble(canvas, t, world.on_screen(0, 0, 1.9), "18… 19… 20", 54, again)
    slap_words(canvas, t, 96, 760, ["and it looks", "again"], 100, at("c2"), "ink")


def thumbnail(canvas):
    manual_page(canvas, "sun")
    world = World(canvas, (0, -40, 2.4), (1400, 640))
    sensor(world)
    world.draw()
    slap_words(canvas, 9, 96, 400, ["3 parts.", "1 trick."], 220, 0, "ink")


SCENES = {"sensor": show_sensor, "rule": show_rule, "heater": show_heater}
VERTICAL = {
    "sensor": {0: [[(80, 70, 680, 520)], [(920, 90, 2200, 1130)]]},
    "rule": {0: [[(80, 70, 680, 520)], [(840, 60, 2060, 880)]]},
    "heater": {0: [[(80, 70, 680, 520)], [(780, 290, 1800, 910)]], "c2": [[(780, 290, 1800, 910)]]},
}
