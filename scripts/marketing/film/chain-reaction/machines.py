"""The machines, built where `run.py` says the ball goes. Each function makes one and keys its moves."""

from pathlib import Path

import bpy
import numpy as np

import looks
import run as physics
from kit import (FRAMES, TIMES, box, circle, empty, follow, key, lathe, plate, rod, rolling, slab, sweep, words)

P = physics.PLINTH
FONT = Path(__file__).resolve().parents[4] / "packages/player/src/_test-utils/fonts/geist-latin.woff2"
# Years people know anywhere. The fall lays them bare one after another.
YEARS = """476 622 800 1066 1088 1215 1271 1347 1440 1453 1492 1500 1503 1517 1543 1564 1609 1620 1666 1687 1712 1752
1776 1789 1804 1808 1810 1822 1833 1837 1859 1865 1869 1876 1879 1888 1889 1893 1895 1903 1905 1908 1914 1917 1918 1922
1927 1928 1929 1939 1945 1947 1953 1957 1960 1961 1963 1967 1968 1969 1971 1973 1977 1984 1989 1990 1991 1994 1998 2001""".split()


def ground(x, y):
    return P if x < 82 else 0.0


def balls(run):
    for name, path in (("ball one", run.ball_one), ("ball two", run.ball_two), ("ball three", run.ball_three)):
        spots = path(TIMES)
        sphere = lathe(name, [(np.sin(a), -np.cos(a)) for a in np.linspace(0, np.pi, 49)], "ball", 96, 0)
        follow(sphere, spots)
        rolling(sphere, spots)


def rail(name, roll, first=0.0, last=None, every=15.0, hung=False):
    """Two steel bars a ball rolls on, held up by brass posts. A `hung` one rests its far end on what comes next."""
    path = roll.path()
    size = roll.s
    keep = (size >= first) & (size <= (size[-1] if last is None else last))
    path = path[keep][::4]
    way = np.gradient(path[:, :2], axis=0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    side = np.column_stack([-way[:, 1], way[:, 0], np.zeros(len(way))])
    path = path - (0, 0, physics.SEAT)
    for hand in (-1, 1):
        sweep(f"{name} bar", path + side * physics.GAUGE * hand, physics.RAIL, "steel", 16)
    length = len(path)
    count = max(2, int(round(length * 0.4 / every)) + 1)
    for i in np.linspace(3, length - 4, count).astype(int)[: -1 if hung else None]:
        x, y, z = path[i]
        floor = ground(x, y)
        across = side[i] * 1.0
        rod(f"{name} saddle", path[i] - across - (0, 0, 0.36), path[i] + across - (0, 0, 0.36), 0.2, "brass")
        lathe(f"{name} post", [(0, 0), (1.05, 0), (1.05, 0.35), (0.34, 0.42), (0.34, z - floor - 0.45), (0, z - floor - 0.45)], "brass", 48, at=(x, y, floor))


def table():
    box("table", (404, 76, 3.6), "birch", 0.12, at=(160, -2, -1.8))
    for x in (-6, 326):
        for y in (-30, 26):
            box("leg", (5, 5, 74), "stile", 0.2, at=(x, y, -40.6))
        box("brace", (4, 58, 5), "panel", 0.2, at=(x, -2, -30))
    box("wall", (1800, 3, 700), "wall", 0, at=(0, 48, 240))
    box("floor", (1800, 900, 2), "floor", 0, at=(0, -380, -78.6))
    # The first machines stand on a birch case.
    box("case top", (97, 41, 2.4), "birch", 0.1, at=(33.5, 0, P - 1.2))
    box("case", (94, 38, P - 2.4), "panel", 0.1, at=(33.5, 0, (P - 2.4) / 2))


# How tall a screen is for its width.
SCREEN = 591 / 280


def pictures(folder, names):
    return [bpy.data.images.load(str(Path(folder) / f"{name}.png"), check_existing=True) for name in names]


def phone(name, folder, shows, **place):
    """A phone whose screen changes on the beats in `shows`: (beat, picture)."""
    body = empty(name, **place)
    plate(f"{name} body", slab(7.7, 15.9, 1.15), 0.82, "steel", 0.16, parent=body)
    plate(f"{name} glass", slab(7.45, 15.65, 1.05), 0.1, "black", 0.03, parent=body, at=(0, -0.4, 0))
    # Side keys.
    box(f"{name} button", (0.08, 0.22, 1.6), "steel", 0.03, parent=body, at=(3.87, 0, 2.6))
    width, height = 7.1, 7.1 * SCREEN
    outline = slab(width, height, 0.8)
    images = pictures(folder, [picture for _, picture in shows])
    for i, ((beat, _), image) in enumerate(zip(shows, images)):
        mesh = bpy.data.meshes.new(f"{name} screen {i}")
        mesh.from_pydata([(x, 0, z) for x, z in outline], [], [tuple(range(len(outline)))])
        layer = mesh.uv_layers.new()
        for loop in mesh.loops:
            x, _, z = mesh.vertices[loop.vertex_index].co
            layer.data[loop.index].uv = (x / width + 0.5, z / height + 0.5)
        mesh.materials.append(looks.screen(f"{name} picture {i}", image))
        pane = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.scene.collection.objects.link(pane)
        pane.parent, pane.location = body, (0, -0.47 - i * 0.004, 0)
        pane["screen"] = True
        # A phone sleeps until the ball gets to it, and each picture goes as the next one comes, so none shows through.
        come = round(beat * physics.BEAT * physics.FPS)
        gone = [round(later * physics.BEAT * physics.FPS) for later, _ in shows[i + 1 : i + 2]]
        for hidden, frame in ((come > 0, 0), (False, come), *((True, frame) for frame in gone)):
            pane.hide_render = hidden
            pane.keyframe_insert("hide_render", frame=frame)
    return body


def stand(name, x, y, z, floor=0.0):
    """What holds a phone up beside the track."""
    lathe(f"{name} base", [(0, 0), (3.4, 0), (3.4, 0.7), (0.5, 0.85), (0.45, z - floor), (0, z - floor)], "brass", 64, at=(x, y + 1.6, floor))
    box(f"{name} clamp", (3.2, 1.5, 3.0), "cobalt", 0.18, at=(x, y + 1.35, z))


def opening(run, folder):
    lean = np.radians(18)
    # The cradle and the phone nod back together when the finger lands.
    seat = empty("cradle", at=(0, 1.0, P + 1.6))
    key(seat, "rotation_euler", -lean - run.nod(TIMES), 0)
    phone("start phone", folder, [(0, "start"), (physics.PRESS + 0.12, "ready")], parent=seat, at=(0, -0.7, 8.6))
    box("cradle lip", (6.6, 2.2, 0.5), "brass", 0.1, parent=seat, at=(0, -0.5, 0.3))
    box("cradle back", (5.2, 0.5, 11), "cobalt", 0.12, parent=seat, at=(0, 0.1, 5.6))
    box("cradle foot", (8.4, 7.5, 1.2), "birch", 0.12, at=(0, 1.4, P + 0.6))
    for x in (-3.7, 3.7):
        box("cradle ear", (0.6, 2.4, 2.4), "brass", 0.12, at=(x, 1.0, P + 1.8))
    rod("cradle axle", (-4.2, 1.0, P + 1.6), (4.2, 1.0, P + 1.6), 0.28, "steel")

    # A steel weight slides down its rods onto the finger's tail.
    # It lands on the end of the button, clear of its words.
    axle = np.array([2.55, -5.2, P + 2.6])
    finger = empty("finger", at=axle)
    # The button's middle, on the glass, seen from the axle.
    up = 8.6 + (0.5 - 0.735 - 29 / 591) * 7.1 * SCREEN
    reach = np.array([1.0 + up * np.sin(lean) - 1.15 * np.cos(lean), P + 1.6 + up * np.cos(lean) + 1.15 * np.sin(lean)])
    arm = reach - axle[1:]
    long, rest = np.linalg.norm(arm), np.arctan2(arm[0], arm[1])
    away = np.radians(40)
    key(finger, "rotation_euler", -rest + away * run.finger(TIMES), 0)
    rod("finger bar", (0, 0, 0), (0, 0, long - 0.1), 0.34, "brass", parent=finger)
    lathe("finger hub", [(0, -0.9), (0.95, -0.9), (0.95, 0.9), (0, 0.9)], "brass", 48, axis="x", parent=finger)
    tip = empty("finger tip", at=(0, 0, long), turn=(rest - lean, 0, 0), parent=finger)
    lathe("finger knuckle", [(0, -0.75), (0.62, -0.75), (0.62, 0.55), (0, 0.55)], "brass", 48, axis="y", parent=tip)
    lathe("finger pad", [(0, 0.5), (0.55, 0.5), (0.5, 1.05), (0.3, 1.15), (0, 1.15)], "rubber", 48, axis="y", parent=tip)
    rod("finger axle", axle - (2.6, 0, 0), axle + (5.0, 0, 0), 0.24, "steel")
    for x in (0.6, 4.6):
        box("finger post", (0.7, 1.6, 3.4), "brass", 0.12, at=(x, axle[1], P + 1.7))
    tail = empty("tail", at=axle + (3.9, 0, 0))
    turned = away * (run.finger(TIMES) - 1)
    key(tail, "rotation_euler", turned, 0)
    box("tail bar", (0.8, 4.4, 0.5), "brass", 0.12, shift=(0, 2.0, 0), parent=tail)
    lathe("tail hub", [(0, -0.6), (0.8, -0.6), (0.8, 0.6), (0, 0.6)], "brass", 48, axis="x", parent=tail)
    top = axle[2] + 0.25 + 3.4 * np.sin(np.minimum(turned, 0) * 1.0)
    weight = empty("weight", at=(axle[0] + 3.9, axle[1] + 3.4, 0))
    key(weight, "location", top + 0.35 + run.weight(TIMES), 2)
    lathe("weight steel", [(0, 0), (1.25, 0), (1.25, 2.9), (0.4, 2.9), (0.4, 3.7), (0, 3.7)], "steel", 64, parent=weight)
    lathe("weight band", [(1.2, 1.1), (1.31, 1.1), (1.31, 1.7), (1.2, 1.7)], "cobalt", 64, 0.02, parent=weight)
    for x in (-1.75, 1.75):
        rod("guide", (axle[0] + 3.9 + x, axle[1] + 3.4, P), (axle[0] + 3.9 + x, axle[1] + 3.4, P + 19), 0.2, "steel")
        rod("ear", (x * 0.6, 0, 1.4), (x * 1.18, 0, 1.4), 0.18, "brass", parent=weight)
    box("guide top", (4.6, 1.2, 0.7), "brass", 0.12, at=(axle[0] + 3.9, axle[1] + 3.4, P + 19))
    box("guide foot", (4.6, 1.6, 0.6), "brass", 0.12, at=(axle[0] + 3.9, axle[1] + 3.4, P + 0.3))

    rail("first rail", run.one, every=9)
    a, b = run.one.path()[0], run.one.path()[25]
    way = np.arctan2(b[1] - a[1], b[0] - a[0])
    gate = empty("first gate", at=(a[0] + 1.35, a[1] - 0.2, a[2] - 2.2), turn=(0, 0, way))
    key(gate, "rotation_euler", run.flip(TIMES, physics.LOOSE - 0.12, 26) * np.radians(80), 1)
    box("first gate blade", (0.35, 0.95, 3.0), "cobalt", 0.1, shift=(0, 0, 1.4), parent=gate)
    box("first stop", (0.5, 2.6, 2.2), "brass", 0.12, at=(a[0] - 1.5, a[1], a[2] - 0.6), turn=(0, 0, way))


def dominoes(run):
    line = run.dominoes
    font = bpy.data.fonts.load(str(FONT))
    angles = np.array([line.angles(t) for t in TIMES])
    shape = None
    for i, (spot, yaw) in enumerate(zip(line.spots, line.yaw)):
        if shape is None:
            one = box("domino", (physics.THICK, physics.WIDE, physics.TALL), "ivory", 0.07, shift=(-physics.THICK / 2, 0, physics.TALL / 2))
            shape = one.data
        else:
            one = bpy.data.objects.new("domino", shape)
            bpy.context.scene.collection.objects.link(one)
        one.location, one.rotation_euler = (spot[0], spot[1], P), (0, 0, yaw)
        key(one, "rotation_euler", angles[:, i], 1)
        # The year sits high on the back face, where the next one to lean leaves it showing.
        words("year", YEARS[i], 0.92, "ink", 0.004, font, 0.022, parent=one, at=(-physics.THICK - 0.004, 0, physics.TALL - 0.62), turn=(0, 0, -np.pi / 2))
    last = line.spots[-1]
    face = 1.8 * np.tan(line.rest())
    box("last stop", (0.7, 2.4, 1.8), "cork", 0.1, at=(last[0] + face + 0.38, last[1], P + 0.9))
    rail("second rail", run.two, every=9, hung=True)


def funnel(run):
    f = run.funnel
    x, y = f.center
    r = np.r_[np.linspace(15.3, 6, 40), np.geomspace(5.9, f.throat, 50)]
    slope = np.arctan(f.slope(r))
    inner = np.column_stack([r + physics.BALL * np.sin(slope), f.height(r) - physics.BALL * np.cos(slope)])
    inner = inner[np.r_[True, np.diff(inner[:, 0]) < 0]]
    stem, low = 1.5, run.chute[0]
    neck = np.linspace(0, 1, 16)[1:]
    top = inner[-1]
    smooth = physics.smooth(neck)
    inner = np.vstack([inner, np.column_stack([top[0] + (stem - top[0]) * np.sqrt(smooth), top[1] + (low - 0.2 - top[1]) * neck])])
    way = np.gradient(inner, axis=0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    outer = inner + np.column_stack([-way[:, 1], way[:, 0]]) * -0.24
    lathe("funnel glass", [*inner, *outer[::-1]], "glass", 192, 0, True, at=(x, y, 0))
    edge = (inner[0] + outer[0]) / 2
    lathe("funnel lip", circle(0.27, (edge[0] + 0.12, edge[1]), 24), "lip", 240, 0, True, at=(x, y, 0))
    size = run.chute[1]
    a = np.linspace(0, np.pi / 2, 40)
    bend = np.column_stack([x + size * (1 - np.cos(a)), np.full(40, y), low - size * np.sin(a)])
    sweep("elbow", bend, 1.75, "glass", 48, 1.5)
    lathe("collar", [(1.55, 0), (2.15, 0), (2.15, 1.3), (1.55, 1.3)], "cobalt", 96, 0.08, True, at=(x, y, low - 0.75))
    lathe("mouth", [(1.55, 0), (2.05, 0), (2.05, 0.8), (1.55, 0.8)], "brass", 96, 0.08, True, axis="x", at=(x + size - 0.5, y, low - size))
    # A clamp on one post holds the funnel by its neck, and a block steadies its rim where the rail comes in.
    hold = low + 2.2
    lathe("neck clamp", [(1.78, 0), (2.5, 0), (2.5, 1.5), (1.78, 1.5)], "brass", 96, 0.1, True, at=(x, y, hold))
    post = (x - 1.5, y + 9.5)
    rod("clamp arm", (x - 0.35, y + 2.3, hold + 0.75), (post[0], post[1] + 1.4, hold + 0.75), 0.42, "brass")
    box("clamp block", (2.0, 2.0, 2.4), "brass", 0.2, at=(post[0], post[1], hold + 0.75))
    lathe("clamp screw", [(0, 0), (0.55, 0), (0.55, 0.7), (0, 0.7)], "steel", 6, 0.05, axis="x", at=(post[0] + 1.0, post[1], hold + 0.75))
    lathe("funnel post", [(0, 0), (3.6, 0), (3.6, 0.8), (0.65, 1.0), (0.65, hold + 5), (0, hold + 5)], "brass", 64, 0.12, at=(post[0], post[1], 0))
    q = np.radians(122)
    grip = np.array([x + (edge[0] + 0.9) * np.cos(q), y + (edge[0] + 0.9) * np.sin(q)])
    box("rim block", (2.2, 1.7, 2.8), "cobalt", 0.18, at=(grip[0], grip[1], edge[1] - 1.0), turn=(0, 0, q + np.pi / 2))
    rod("rim post", (grip[0], grip[1], 0.4), (grip[0], grip[1], edge[1] - 2.2), 0.45, "brass")
    lathe("rim foot", [(0, 0), (1.7, 0), (1.7, 0.5), (0, 0.6)], "brass", 48, at=(grip[0], grip[1], 0))
    rail("third rail", run.three, 0.3, every=16)


def balance(run, folder, cut):
    x, y = run.pivot
    drop = run.hang
    height = run.level + drop
    lathe("scale foot", [(0, 0), (4.6, 0), (4.6, 1.4), (4.2, 1.7), (0, 1.7)], "rubber", 96, 0.2, at=(x, y, 0))
    lathe("scale plinth", [(0, 1.7), (2.8, 1.7), (2.8, 2.1), (1.4, 2.6), (0.7, 3.6), (0.6, height - 1.8), (0, height - 1.8)], "brass", 96, 0.3, at=(x, y, 0))
    box("scale head", (2.0, 1.3, 3.2), "brass", 0.25, at=(x, y + 1.05, height - 0.9))
    beam = empty("beam", at=(x, y, height))
    turned = run.beam(TIMES)
    key(beam, "rotation_euler", turned, 1)
    a = run.arm
    top = [(-a - 0.5, -0.32), (-a - 0.5, 0.32), (-1.4, 0.95), (1.4, 0.95), (a + 0.5, 0.32), (a + 0.5, -0.32), (1.4, -0.95), (-1.4, -0.95)]
    plate("beam bar", top[::-1], 0.6, "brass", 0.1, parent=beam)
    lathe("beam hub", [(0, -0.75), (1.35, -0.75), (1.35, 0.75), (0, 0.75)], "brass", 64, axis="y", parent=beam)
    lathe("beam pin", [(0, -1.0), (0.42, -1.0), (0.42, 2.0), (0, 2.0)], "steel", 48, axis="y", parent=beam)
    plate("needle", [(-0.09, -0.8), (0.09, -0.8), (0.04, -7.0), (-0.04, -7.0)][::-1], 0.08, "ink", 0.01, parent=beam, at=(0, -0.55, 0))
    for side in (-1, 1):
        spot = run.pan(TIMES, side)
        pan = empty("pan", at=spot[0])
        follow(pan, spot)
        q = np.linspace(0, 3.7, 24)
        dish = [(r, r * r / 26 + max(0, r - 3.0) ** 2 * 1.1) for r in q]
        lathe("pan dish", [*dish, (3.85, dish[-1][1] + 0.05), *[(r, z - 0.16) for r, z in dish[::-1]]], "brass", 128, 0, parent=pan)
        rim = dish[-1][1]
        for angle in (90, 210, 330):
            q = np.radians(angle)
            rod("pan wire", (3.65 * np.cos(q), 3.65 * np.sin(q), rim), (0, 0, drop - 0.4), 0.07, "steel", 0, 12, parent=pan)
        lathe("pan hook", [(0, drop - 0.8), (0.3, drop - 0.8), (0.3, drop), (0, drop + 0.4)], "brass", 32, parent=pan)
        rod("pan pin", (0, -0.6, drop), (0, 0.6, drop), 0.16, "steel", parent=pan)
        if side == 1:
            for px, py, size, tall in ((-1.0, 0.6, 1.2, 2.2), (1.4, 0.9, 0.95, 1.7), (0.8, -1.4, 0.75, 1.3)):
                lift = (px * px + py * py) / 26 + 0.1
                lathe("brass weight", [(0, 0), (size, 0), (size, tall), (size * 0.35, tall + 0.1), (size * 0.25, tall + 0.45), (size * 0.48, tall + 0.8), (0, tall + 1.0)], "brass", 64, 0.12, parent=pan, at=(px, py, lift))
        else:
            cube = box("x cube", (2.0, 2.0, 2.0), "cobalt", 0.16, parent=pan, at=(-1.4, 2.0, 1.3), turn=(0, 0, 0.12))
            words("x", "x", 1.7, "ivory", 0.02, parent=cube, at=(0, -1.0, 0.12))
    # The far end of the beam lifts one end of this lever, and the other lets the next ball go.
    first = run.four.path()[0]
    hinge = np.array([x + a + 3.0, y + 2.6, height + 1.7])
    trip = empty("trip", at=hinge)
    raised = np.maximum(-turned - np.radians(1.2), 0) * a
    peak = np.maximum.accumulate(np.where(TIMES > physics.PAN * physics.BEAT, raised, 0))
    key(trip, "rotation_euler", np.arcsin(np.clip(peak / 3.6, 0, 0.7)), 1)
    box("trip arm", (3.8, 0.7, 0.5), "cobalt", 0.12, shift=(-1.7, 0, 0), parent=trip)
    rod("trip toe", (-3.2, 0, -0.1), (-3.2, -2.9, -0.1), 0.2, "steel", parent=trip)
    length = first[0] + 1.4 - hinge[0]
    box("trip arm two", (length, 0.7, 0.5), "cobalt", 0.12, shift=(length / 2, 0, 0), parent=trip)
    box("trip gate", (0.3, 3.0, 1.0), "cobalt", 0.1, shift=(length, -1.5, first[2] - hinge[2] + 0.2), parent=trip)
    box("trip stem", (0.3, 0.5, hinge[2] - first[2] + 0.4), "cobalt", 0.1, shift=(length, 0, (first[2] - hinge[2]) / 2), parent=trip)
    lathe("trip pin", [(0, -0.6), (0.3, -0.6), (0.3, 1.2), (0, 1.2)], "steel", 32, axis="y", at=hinge)
    lathe("trip post", [(0, 0), (1.3, 0), (1.3, 0.4), (0.36, 0.5), (0.36, hinge[2] + 0.4), (0, hinge[2] + 0.4)], "brass", 48, at=(hinge[0], hinge[1] + 1.0, 0))
    # Wide, the phone stands beside the scale. Tall, it stands over it.
    px, pz, face = (x - 19.0, height + 2.2, 4) if cut == "wide" else (x + 0.5, height + 11.2, -12)
    phone("algebra phone", folder, [(physics.PAN - 1.7, "balance-0"), (physics.PAN + 1.6, "balance-1")], at=(px, 8.5, pz), turn=(np.radians(-7), 0, np.radians(face)))
    stand("algebra phone", px, 8.5, pz)


def piano(run):
    left, right = run.keys[0] - 4.5, run.keys[-1] + 4.5
    middle, wide = (left + right) / 2, right - left
    for x in (left, right):
        box("piano side", (2.2, 11, 46), "stile", 0.15, at=(x, 12.5, 23))
    box("piano top", (wide + 5, 12, 2.2), "panel", 0.15, at=(middle, 12.5, 47.1))
    box("sound board", (wide, 0.8, 44), "stile", 0.05, at=(middle, 16.8, 23))
    box("pin block", (wide - 2.2, 3.0, 5.0), "brass", 0.2, at=(middle, 14.6, 42.6))
    box("piano bridge", (wide - 2.4, 2.4, 1.6), "maple", 0.2, at=(middle, 14.6, 8.5))
    box("piano foot", (wide, 5, 3.4), "brass", 0.2, at=(middle, 14.4, 2.4))
    box("hammer rail", (wide - 2.2, 1.6, 1.4), "panel", 0.15, at=(middle, 9.0, 15.6))
    stop = 4.6
    for i, x in enumerate(run.keys):
        z = float(run.four.at(run.strike(i))[2])
        press = run.lever(TIMES, x, run.four.at)
        paddle = empty("paddle", at=(x, stop, z - physics.BALL))
        # It rides just over the ball's underside, so the ball has to push it down.
        key(paddle, "rotation_euler", np.radians(-3.6) + np.radians(3.9) * press, 0)
        box("paddle bar", (0.7, 6.6, 0.3), "brass", 0.08, shift=(0, -1.1, -0.18), parent=paddle)
        rod("paddle pin", (x - 0.7, stop, z - 1.2), (x + 0.7, stop, z - 1.2), 0.16, "steel")
        box("paddle post", (0.5, 0.7, z - 1.4), "brass", 0.08, at=(x + 0.75, stop, (z - 1.4) / 2))
        foot = np.array([x, 8.0, 17.4])
        rod("push rod", (x, stop + 1.7, z - 1.0), (x, foot[1] - 0.7, foot[2] + 0.2), 0.11, "steel", 0.02, 12)
        hammer = empty("hammer", at=foot)
        key(hammer, "rotation_euler", np.radians(27) * (1 - run.hammer(TIMES, i)), 0)
        rod("shank", (0, 0, 0), (0, 0, 10.8), 0.27, "maple", 0.03, parent=hammer)
        box("butt", (0.9, 1.5, 1.6), "maple", 0.15, parent=hammer, at=(0, 0, 0.3))
        lathe("butt pin", [(0, -0.62), (0.2, -0.62), (0.2, 0.62), (0, 0.62)], "brass", 24, axis="x", parent=hammer)
        # A slim maple core with a long tail, a line of cobalt under-felt, and pale felt wrapped round it to a
        # soft point that meets the strings: the teardrop of a concert grand.
        def drop(back, wide, waist, tip, half, bend):
            """One side of a head: from its open back, out to its widest and in to its tip."""
            y = np.r_[np.linspace(back, waist, 10, endpoint=False), waist + (tip - waist) * np.sin(np.linspace(0, np.pi / 2, 26))]
            u = np.clip((y - back) / (waist - back), 0, 1)
            grow = wide + (half - wide) * (0.45 * np.sin(u * np.pi / 2) + 0.55 * physics.smooth(u))
            shrink = np.clip(1 - np.clip((y - waist) / (tip - waist), 0, 1) ** bend, 0, 1) ** 0.72
            side = grow * shrink
            return [*zip(y, 10.6 - side), *list(zip(y, 10.6 + side))[-2::-1]]

        core = drop(-1.15, 0.3, 0.6, 2.75, 0.36, 1.2)
        plate("felt", drop(-0.35, 0.44, 2.05, 3.8, 1.3, 2.0), 1.12, "felt", 0.2, axis="x", parent=hammer)
        plate("under felt", drop(-0.4, 0.4, 0.8, 2.9, 0.46, 1.2), 1.16, "cobalt", 0.03, axis="x", parent=hammer)
        plate("hammer core", core, 1.18, "maple", 0.05, axis="x", parent=hammer)
        for side in (-0.28, 0.28):
            string = empty("string", at=(x + side, foot[1] + 3.86, 0))
            u = TIMES - run.strike(i)
            key(string, "location", x + side * 0 + side + np.where(u > 0, 0.17 * np.exp(-3.2 * np.maximum(u, 0)) * np.sign(np.sin(FRAMES * 2.2)), 0), 0)
            rod("string wire", (0, 0, 8.6), (0, 0, 41), 0.095, "ball", 0, 12, parent=string)
            lathe("tuning pin", [(0, 0), (0.24, 0), (0.24, 1.5), (0, 1.5)], "steel", 20, axis="y", at=(x + side * 1.6, 12.0, 42 + side * 3))
    rail("music rail", run.four, every=16.5)


def paddles(run):
    """Between the piano and the tape: a wheel the ball turns as it goes under."""
    x, reach = run.keys[-1] + 17.0, 5.4
    y, z = 0.6, float(np.interp(x, *run.four.path()[:, [0, 2]].T))
    axle = z + reach - 0.35
    wheel = empty("wheel", at=(x, y, axle))
    # The blade that hangs down starts just ahead of the ball.
    key(wheel, "rotation_euler", -run.paddles(TIMES, x, reach), 1)
    for i in range(5):
        blade = empty("blade", turn=(0, i * 2 * np.pi / 5, 0), parent=wheel)
        box("blade arm", (0.3, 0.5, 4.6), "brass", 0.08, shift=(0, 0, -2.6), parent=blade)
        plate("blade plate", slab(1.9, 2.0, 0.35), 0.16, "cobalt" if i % 2 == 0 else "brass", 0.05, axis="x", parent=blade, at=(0.05, 0, -reach + 1.0))
    lathe("wheel hub", [(0, -0.8), (1.15, -0.8), (1.15, 0.8), (0, 0.8)], "brass", 64, 0.12, axis="y", parent=wheel)
    rod("wheel axle", (x, y - 1.2, axle), (x, y + 5.4, axle), 0.26, "steel")
    lathe("wheel post", [(0, 0), (2.0, 0), (2.0, 0.6), (0.55, 0.75), (0.55, axle + 0.9), (0, axle + 0.9)], "brass", 64, at=(x, y + 4.4, 0))


def tape(run, folder, cut):
    x, y, z = run.play + 15.5, 12.5, 25.0
    box("deck", (31, 7, 31), "panel", 0.3, at=(x, y + 3.6, z - 2))
    box("deck face", (29.2, 0.7, 29.2), "alloy", 0.12, at=(x, y, z - 2))
    for px in (-12.5, 12.5):
        box("deck foot", (2.2, 6, z - 18.3), "brass", 0.15, at=(x + px, y + 3.6, (z - 18.3) / 2))
    turned = run.reels(TIMES)
    for side, pack in ((-1, 4.6), (1, 3.1)):
        reel = empty("reel", at=(x + side * 7.1, y - 1.0, z + 4.6))
        key(reel, "rotation_euler", turned * (1 if side == 1 else 0.82), 1)
        holes = [circle(1.5, (4.0 * np.cos(q), 4.0 * np.sin(q)), 40) for q in np.radians((90, 210, 330))]
        plate("flange", circle(6.5, sides=128), 0.14, "alloy", 0.03, holes, parent=reel, at=(0, -0.75, 0))
        plate("flange back", circle(6.5, sides=128), 0.14, "alloy", 0.03, parent=reel, at=(0, 0.45, 0))
        lathe("tape pack", [(1.6, -0.6), (pack + 0.6, -0.6), (pack + 0.6, 0.35), (1.6, 0.35)], "tape", 128, 0.02, True, axis="y", parent=reel)
        lathe("reel hub", [(0, -1.3), (0.7, -1.3), (0.95, -0.95), (1.7, -0.9), (1.7, 0.4), (0, 0.4)], "brass", 64, axis="y", parent=reel)
        for q in np.radians((30, 150, 270)):
            box("reel key", (0.3, 0.5, 0.9), "cobalt", 0.06, parent=reel, at=(1.15 * np.cos(q), -1.1, 1.15 * np.sin(q)), turn=(0, np.pi / 2 - q, 0))
    # The heads, with the tape running over them.
    heads = z - 6.6
    box("heads", (6.6, 1.9, 2.8), "brass", 0.3, at=(x, y - 1.1, heads))
    for side in (-1, 1):
        lathe("roller", [(0, 0), (0.75, 0), (0.75, 1.5), (0, 1.5)], "steel", 48, axis="y", at=(x + side * 4.6, y - 1.9, heads + 0.4))
        out = side * (7.1 + (5.1 if side == -1 else 3.6))
        strip = np.array([(x + side * 0.4, y - 1.15, heads + 1.62), (x + side * 4.6, y - 1.15, heads + 1.17), (x + out, y - 1.15, z + 4.3)])
        sweep("tape strip", strip, 0.07, "tape", 8)
    # The meter's needle jumps with the voice.
    meter = (x - 9.8, y - 0.45, heads - 0.2)
    plate("meter", slab(7.0, 4.6, 0.5), 0.5, "rubber", 0.08, at=meter)
    plate("meter face", slab(6.3, 3.9, 0.3), 0.1, "ivory", 0.02, at=(meter[0], meter[1] - 0.27, meter[2]))
    needle = empty("meter needle", at=(meter[0], meter[1] - 0.36, meter[2] - 1.6))
    talk = np.clip((TIMES - physics.TALK * physics.BEAT - 0.25) / 0.05, 0, 1) * np.clip((physics.TALK * physics.BEAT + 3.0 - TIMES) / 0.2, 0, 1)
    wave = 0.55 + 0.3 * np.sin(TIMES * 23) * np.sin(TIMES * 9.1) + 0.15 * np.sin(TIMES * 41)
    level = np.convolve(np.pad(talk * wave, 3, "edge"), np.ones(7) / 7, "valid")
    key(needle, "rotation_euler", np.radians(-42) + np.radians(80) * level, 1)
    box("meter pointer", (0.07, 0.04, 3.1), "ink", 0, shift=(0, 0, 1.55), parent=needle)
    for i in range(9):
        q = np.radians(-42 + i * 10.5)
        box("meter tick", (0.05, 0.03, 0.4), "ink" if i < 7 else "cobalt", 0, at=(meter[0] + 3.35 * np.sin(q), meter[1] - 0.34, meter[2] - 1.6 + 3.35 * np.cos(q)), turn=(0, q, 0))
    press = run.flip(TIMES, physics.TALK, 24, 0.1)
    for i in range(5):
        button = box("deck key", (1.55, 1.6, 1.3), "cobalt" if i == 2 else "ivory", 0.18, at=(x + 6.4 + i * 1.78, y - 0.9, heads - 0.6))
        if i == 2:
            key(button, "location", y - 0.9 + 0.55 * press, 1)
            plate("play mark", [(-0.26, -0.32), (0.34, 0), (-0.26, 0.32)], 0.03, "ivory", 0.005, parent=button, at=(0, -0.81, 0))
    # The lever the ball runs over to press it.
    spot = run.four.at(physics.TALK * physics.BEAT)
    lever = empty("play lever", at=(run.play, 5.0, spot[2] - physics.BALL))
    key(lever, "rotation_euler", np.radians(-3.6) + np.radians(4.2) * press, 0)
    box("play paddle", (1.5, 7.6, 0.34), "cobalt", 0.1, shift=(0, -1.6, -0.2), parent=lever)
    rod("play pin", (run.play - 1.2, 5.0, spot[2] - 1.25), (run.play + 1.2, 5.0, spot[2] - 1.25), 0.2, "steel")
    box("play post", (0.6, 0.8, spot[2] - 1.5), "brass", 0.1, at=(run.play + 1.2, 5.0, (spot[2] - 1.5) / 2))
    beats = physics.TALK
    # In front of the second reel, so the reels turn while the call is read.
    px = run.play + (27.5 if cut == "wide" else 23.0)
    phone("call phone", folder, [(beats + 0.2, "call-1"), (beats + 3.2, "call-2")], at=(px, 6.4, spot[2] + 6.2), turn=(np.radians(-7), 0, np.radians(3)))
    stand("call phone", px, 6.4, spot[2] + 6.2)


def lock(run, folder, cut):
    x = run.gate + physics.BALL + 0.25
    _, y, z = run.four.at(run.four.end)
    # The gate slides up between two posts.
    for side in (-1, 1):
        box("gate post", (0.9, 0.8, z + 6.6), "brass", 0.14, at=(x, y + side * 2.5, (z + 6.6) / 2))
    box("gate foot", (3.4, 7.4, 1.0), "brass", 0.2, at=(x, y, 0.5))
    box("gate top", (0.9, 5.8, 0.8), "brass", 0.14, at=(x, y, z + 6.9))
    blade = empty("exam gate", at=(x, y, 0))
    key(blade, "location", run.lift(TIMES) * 2.9, 2)
    box("exam gate blade", (0.45, 4.2, 3.2), "cobalt", 0.12, parent=blade, at=(0, 0, z + 0.85))
    rod("gate rod", (0, 0, z + 2.4), (0, 0, z + 8.2), 0.2, "steel", parent=blade)
    # Beside it, a number wheel in its case: a question mark, then 10, 20 and the answer.
    size, turn = 4.4, np.radians(42)
    across, middle = x + 5.4, z + 8.4
    for side in (-1, 1):
        plate("lock cheek", circle(5.3, sides=96), 0.6, "brass", 0.12, axis="x", at=(across + side * 3.3, y + 1.0, middle))
        box("lock leg", (0.6, 1.4, middle), "brass", 0.14, at=(across + side * 3.3, y + 4.4, middle / 2))
    for up in (-1, 1):
        box("lock bar", (6.2, 0.5, 0.9), "brass", 0.14, at=(across, y + 1.0 - 4.75, middle + up * 2.2))
    drum = empty("dial", at=(across, y + 1.0, middle))
    key(drum, "rotation_euler", -run.dial(TIMES) * turn, 0)
    lathe("dial wheel", [(0, -2.85), (size, -2.85), (size, 2.85), (0, 2.85)], "ivory", 128, 0.12, axis="x", parent=drum)
    lathe("dial axle", [(0, -4.2), (0.7, -4.2), (0.7, 4.2), (0, 4.2)], "steel", 48, axis="x", parent=drum)
    font = bpy.data.fonts.load(str(FONT), check_existing=True)
    for i, text in enumerate(("?", "10%", "20%", "25%", "30%", "50%")):
        holder = empty("dial number", turn=(i * turn, 0, 0), parent=drum)
        words("number", text, 2.5, "ink", 0.01, font, parent=holder, at=(0, -size - 0.005, 0))
    # The waiting ball's weight sets it going: a plate under it pulls a rod, and the rod trips the wheel's catch.
    press = run.flip(TIMES, physics.GATE, 22, 0.1)
    plate_arm = empty("exam lever", at=(x - 1.2, y + 4.4, z - physics.BALL))
    key(plate_arm, "rotation_euler", np.radians(-3.6) + np.radians(4.2) * press, 0)
    box("exam paddle", (1.5, 6.4, 0.34), "cobalt", 0.1, shift=(0, -1.9, -0.2), parent=plate_arm)
    pull = empty("exam pull", at=(x - 1.2, y + 5.2, 0))
    key(pull, "location", 0.35 * press, 2)
    rod("exam rod", (0, 0, z - 1.0), (0, 0, middle + 4.0), 0.16, "steel", parent=pull)
    rod("exam arm", (0, 0, middle + 4.0), (3.0, -1.2, middle + 4.6), 0.24, "cobalt", parent=pull)
    px, pz = (across + 9.4, z + 5.8) if cut == "wide" else (across + 1.6, middle + 11.2)
    phone("exam phone", folder, [(physics.GATE - 1.2, "exam-0"), (physics.TICKS[-1] + 0.1, "exam-1")], at=(px, 8.5, pz), turn=(np.radians(-7), 0, np.radians(3)))
    stand("exam phone", px, 8.5, pz)


def bell(run):
    end = run.five.at(run.five.end)
    before = run.five.at(run.five.end - 0.02)
    way = (end - before) / np.linalg.norm(end - before)
    size = 5.2
    drop = 9.0
    turn = np.arctan2(way[1], way[0])
    mouth = end + way * (physics.BALL + size * 0.985)
    top = np.array([mouth[0], mouth[1], end[2] - 0.9 + drop])
    swing = empty("bell", at=top, turn=(0, 0, turn))
    key(swing, "rotation_euler", -run.swing(TIMES), 1)
    q = np.linspace(0, np.pi / 2, 24)
    outer = [(size * np.cos(a) ** 0.85 if a < 1.57 else 0, -drop + size * 0.92 * np.sin(a)) for a in q]
    inner = [(max(r - 0.3, 0), z - 0.28) for r, z in outer]
    lathe("bell shell", [(size + 0.12, -drop - 0.12), *outer, *inner[::-1], (size - 0.25, -drop - 0.12)], "brass", 160, 0, True, parent=swing)
    rod("bell stem", (0, 0, -drop + size * 0.9), (0, 0, 0.3), 0.3, "steel", parent=swing)
    lathe("bell nut", [(0, 0), (0.8, 0), (0.8, 0.7), (0, 0.9)], "brass", 6, 0.05, parent=swing, at=(0, 0, -drop + size * 0.9))
    post = top + np.array([-np.sin(turn), np.cos(turn), 0]) * 6.6
    lathe("bell post", [(0, 0), (3.2, 0), (3.2, 0.8), (0.6, 1.0), (0.6, top[2] + 0.9), (0, top[2] + 0.9)], "cobalt", 64, 0.15, at=(post[0], post[1], 0))
    rod("bell arm", post + (0, 0, top[2]), top - np.array([-np.sin(turn), np.cos(turn), 0]) * 1.2, 0.42, "brass")
    rail("last rail", run.five, 0.4, every=14)


def coil(x, y, size, low, high, turns, floor=0.0):
    """A track that winds down round a post."""
    a = np.linspace(0, turns * 2 * np.pi, int(turns * 40))
    z = floor + high + (low - high) * np.linspace(0, 1, len(a))
    for wide in (size - 0.65, size + 0.65):
        sweep("coil bar", np.column_stack([x + wide * np.cos(a), y + wide * np.sin(a), z]), 0.2, "steel", 12)
    lathe("coil post", [(0, 0), (3.4, 0), (3.4, 0.8), (0.6, 1.0), (0.6, high + 3), (0, high + 3)], "brass", 48, 0.1, at=(x, y, floor))
    for i in range(int(turns * 3)):
        q, h = i * 2 * np.pi / 3 + 0.5, floor + high + (low - high) * (i / 3 + 0.5 / (2 * np.pi)) / turns - 0.35
        rod("coil arm", (x, y, h), (x + (size + 0.8) * np.cos(q), y + (size + 0.8) * np.sin(q), h), 0.18, "brass")


def tube(x, y, tall, size=1.9, floor=0.0):
    """A glass column in brass caps."""
    lathe("column glass", [(size, 1.2), (size, tall), (size - 0.2, tall), (size - 0.2, 1.2)], "glass", 64, 0, True, at=(x, y, floor))
    for z in (0, tall - 0.3):
        lathe("column cap", [(0, 0), (size + 0.5, 0), (size + 0.5, 1.5), (0, 1.5)], "brass", 64, 0.12, at=(x, y, floor + z))


def wheels(x, y, big, small, apart, look="rubber"):
    """Two wheels joined by a belt."""
    low = big + 4
    spots = ((x, low, big, look), (x + apart, low + 3, small, "cork"))
    for px, pz, size, kind in spots:
        lathe("wheel rim", [(size - 1.4, -1.0), (size, -1.0), (size, 1.0), (size - 1.4, 1.0)], kind, 96, 0.2, True, axis="y", at=(px, y, pz))
        lathe("wheel face", [(0, -0.5), (size - 1.3, -0.5), (size - 1.3, 0.5), (0, 0.5)], "brass", 96, 0.1, axis="y", at=(px, y, pz))
        rod("wheel pin", (px, y - 2.2, pz), (px, y + 2.6, pz), 0.5, "steel")
        box("wheel stand", (1.6, 0.8, pz + 1.2), "brass", 0.14, at=(px, y + 2.2, (pz + 1.2) / 2))
    a = np.arctan2(3, apart)
    turn = np.arccos((big - small) / np.hypot(apart, 3))
    one = np.linspace(a + turn, a + 2 * np.pi - turn, 40)
    two = np.linspace(a - turn, a + turn, 30)
    loop = [*((x + big * np.cos(q), y, low + big * np.sin(q)) for q in one), *((x + apart + small * np.cos(q), y, low + 3 + small * np.sin(q)) for q in two)]
    sweep("belt", [*loop, loop[0]], 0.32, "rubber", 10)


def flask(x, y, size, high):
    """A round flask on a ring stand."""
    a = np.linspace(-np.pi / 2, np.radians(68), 40)
    out = [(max(size * np.cos(q), 0), high + size * np.sin(q)) for q in a]
    out.append((out[-1][0], high + size * 2.1))
    lathe("flask", [*out, *[(max(r - 0.16, 0), z + 0.0) for r, z in out[::-1]]], "glass", 96, 0, True, at=(x, y, 0))
    ring = np.linspace(0, 2 * np.pi, 81)
    grip = size * 0.8
    sweep("flask ring", np.column_stack([grip * np.cos(ring), grip * np.sin(ring), np.zeros(81)]), 0.28, "brass", 16, at=(x, y, high - size * 0.62))
    lathe("flask post", [(0, 0), (3.0, 0), (3.0, 0.7), (0.45, 0.9), (0.45, high + size), (0, high + size)], "brass", 48, 0.1, at=(x + size + 1.8, y, 0))
    rod("flask arm", (x + grip, y, high - size * 0.62), (x + size + 1.8, y, high - size * 0.62), 0.24, "brass")


def beyond(run):
    """The rest of the workshop: parts behind the machines and a few in front, always out of focus.

    They stand clear of what each frame is about, so they read as depth and never as another step.
    """
    keys, play, gate, scale = run.keys[0], run.play, run.gate, run.pivot[0]
    # On the case, behind the phone and the dominoes.
    tube(-9.5, 15, 25, 1.7, P)
    coil(16, 15.5, 3.6, 3, 21, 3.5, P)
    tube(27, 17.5, 17, 1.4, P)
    box("case block", (6, 3.4, 9), "cobalt", 0.2, at=(41, 18, P + 4.5), turn=(0, 0, 0.3))
    # Behind the funnel and the scale.
    tube(88, 33, 40)
    flask(scale - 5, 33, 5.2, 21)
    coil(scale + 7, 34, 5.0, 4, 34, 4)
    tube(scale - 28, 31, 30, 1.5)
    # Between the piano and the tape.
    wheels(keys + 38, 27, 6.6, 3.6, 12)
    tube(keys + 57, 33, 38)
    # Behind the call, the lock and the bell.
    coil(play + 40, 32, 5.4, 5, 33, 4)
    tube(gate - 1, 33, 36)
    flask(gate + 32, 33, 5.6, 22)
    wheels(gate + 48, 26, 7.0, 3.4, 12, "brass")
    coil(gate + 22, 35, 4.6, 4, 38, 5)
    # In front: posts the camera passes.
    for x, y, tall in ((keys + 39, -15, 15), (gate + 22.5, -18, 12)):
        lathe("front post", [(0, 0), (1.8, 0), (1.8, 0.6), (0.5, 0.8), (0.5, tall), (0, tall)], "brass", 48, 0.1, at=(x, y, 0))
        lathe("front cap", [(0, tall - 0.4), (1.25, tall - 0.4), (1.25, tall + 1.6), (0, tall + 1.6)], "cobalt", 64, 0.3, at=(x, y, 0))


def everything(run, folder, cut):
    table()
    beyond(run)
    balls(run)
    opening(run, folder)
    dominoes(run)
    funnel(run)
    balance(run, folder, cut)
    piano(run)
    paddles(run)
    tape(run, folder, cut)
    lock(run, folder, cut)
    bell(run)
