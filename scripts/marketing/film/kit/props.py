"""Everything the cast plays with: the app's screens as thick cards, the lesson tools as toys, and the confetti."""

import math
import random

from .stage import (
    ball,
    bezier,
    box,
    clamp,
    cylinder,
    empty,
    flat,
    linear,
    material,
    mesh,
    out_cubic,
    picture,
    ring,
    rounded,
    torus,
    tube,
)
from .type import Words

INK, WHITE, TEAL, AMBER = "#0e1632", "#ffffff", "#0c9c86", "#c9730f"


class Card:
    """A captured screen on a thick rounded card, standing on its bottom edge's middle.

    `crop` is (left, top, right, bottom) as fractions of the picture.
    """

    def __init__(self, path, width, crop=(0, 0, 1, 1), depth=0.32, radius=None, parent=None, glow=0.95):
        import bpy

        image = bpy.data.images.load(str(path), check_existing=True)
        left, top, right, bottom = crop
        ratio = (image.size[1] * (bottom - top)) / (image.size[0] * (right - left))
        height = width * ratio
        radius = radius if radius is not None else width * 0.065
        self.width, self.height, self.depth = width, height, depth
        self.root = empty("card", parent=parent)
        body = material("card", "#f3f6ff", rough=0.35, coat=0.3, glow=0.25)
        edge = rounded(width, height, radius)
        flat("slab", edge, depth, body, (0, 0, height / 2), parent=self.root, round=0.05)

        def make(build):
            inset = rounded(width - 0.03, height - 0.03, radius)
            corners = [build.verts.new((x, 0, z)) for x, z in inset]
            face = build.faces.new(corners)
            layer = build.loops.layers.uv.new("map")
            for loop in face.loops:
                x, _, z = loop.vert.co
                u, v = x / width + 0.5, z / height + 0.5
                loop[layer].uv = (left + (right - left) * u, 1 - (bottom + (top - bottom) * v))
            face.normal_update()
            if face.normal.y > 0:
                face.normal_flip()

        self.screen = mesh("screen", make, picture(path, glow), (0, -depth / 2 - 0.054, height / 2), parent=self.root, soft=False)

    def spot(self, x, y):
        """A point on the screen, from fractions of the visible picture."""
        return ((x - 0.5) * self.width, -self.depth / 2 - 0.06, (1 - y) * self.height)


class Button:
    """The black "Build my plan" button, big enough to stomp."""

    def __init__(self, text, width, height=1.5, color="#10121e"):
        self.root = empty("button")
        rim = material("button-rim", "#ffffff", rough=0.3, coat=0.4, glow=0.2)
        face = material(f"button:{color}", color, rough=0.22, coat=0.8)
        self.cap = empty("cap", parent=self.root)
        depth = 2.6
        flat("base", rounded(width + 0.7, depth + 0.7, 0.75), 0.5, rim, (0, 0, 0.25), (0, 0, 0), self.root, 0.08)
        flat("cap", rounded(width, depth, 0.55), height, face, (0, 0, height / 2), (0, 0, 0), self.cap, 0.1)
        self.words = Words([text], 0.92, style="head", depth=0.1, parent=self.cap)
        self.words.fit(width * 0.86)
        # On the top face, tipped so the camera reads it.
        self.words.root.location = (0, -depth / 2 - 0.12, height * 0.32)
        self.height = height


class Piano:
    """An octave you can jump on. Keys are named by their place: white 0-7, black b0-b4."""

    def __init__(self, width=9.0, parent=None):
        self.root = empty("piano", parent=parent)
        white = material("ivory", "#ffffff", rough=0.15, coat=0.9, glow=0.12)
        black = material("ebony", "#17171d", rough=0.18, coat=0.9)
        case = material("piano-case", "#144af2", rough=0.25, coat=0.7)
        self.keys = {}
        step = width / 8
        self.step = step
        for i in range(8):
            key = empty(f"key{i}", ((i - 3.5) * step, 1.9, 0.55), self.root)
            top = box("white", (step * 0.94, 3.8, 0.5), white, (0, -1.9, 0), parent=key, round=0.09)
            self.keys[str(i)] = (key, top)
        for name, after in zip("01234", (0, 1, 3, 4, 5)):
            key = empty(f"black{name}", ((after - 3) * step, 1.9, 0.98), self.root)
            top = box("black", (step * 0.58, 2.3, 0.55), black, (0, -1.15, 0), parent=key, round=0.1)
            self.keys[f"b{name}"] = (key, top)
        box("back", (width + 0.9, 0.9, 1.7), case, (0, 2.3, 0.85), parent=self.root, round=0.28)
        for side in (-1, 1):
            box("cheek", (0.45, 4.6, 1.1), case, (side * (width / 2 + 0.22), 0, 0.55), parent=self.root, round=0.18)
        self.dots = {}

    def dot(self, name, color="#0a5fd0"):
        key, _ = self.keys[name]
        glow = material(f"dot:{color}", color, rough=0.2, coat=0.8, glow=0.5)
        black = name.startswith("b")
        disc = cylinder("dot", self.step * (0.25 if black else 0.33), 0.12, glow, (0, -1.85 if black else -3.1, 0.3), parent=key, round=0.03)
        self.dots[name] = disc
        return disc

    def top(self, name):
        """Where someone lands on a key."""
        key, _ = self.keys[name]
        black = name.startswith("b")
        return (key.location.x, key.location.y - (1.6 if black else 2.6), 1.26 if black else 0.8)

    def press(self, name, amount):
        self.keys[name][0].rotation_euler = (0.085 * amount, 0, 0)


class Scale:
    """The balance from the algebra lesson: sacks marked x on the left, boxes on the right."""

    def __init__(self, parent=None, arm=3.3):
        self.root, self.arm = empty("scale", parent=parent), arm
        metal = material("scale", "#3b4164", rough=0.25, coat=0.6, metal=0.3)
        pan = material("pan", "#ffffff", rough=0.25, coat=0.6, glow=0.1)
        flat("foot", [(-1.25, 0), (1.25, 0), (0.28, 2.5), (-0.28, 2.5)], 0.9, material("foot", "#ffc800", rough=0.3, coat=0.6), (0, 0, 0), parent=self.root, round=0.1)
        self.beam = empty("beam", (0, 0, 2.6), self.root)
        box("bar", (arm * 2 + 0.4, 0.42, 0.3), metal, parent=self.beam, round=0.12)
        ball("pin", 0.42, metal, (0, -0.1, 0), parent=self.beam, detail=32)
        self.pans = []
        for side in (-1, 1):
            hang = empty("pan", (side * arm, 0, 0), self.beam)
            cylinder("post", 0.12, 0.6, metal, (0, 0, 0.3), parent=hang, round=0)
            cylinder("dish", 1.75, 0.24, pan, (0, 0, 0.68), parent=hang, round=0.1)
            self.pans.append(hang)

    def tip(self, angle):
        self.beam.rotation_euler = (0, angle, 0)
        for hang in self.pans:
            hang.rotation_euler = (0, -angle, 0)

    def pan_at(self, side, angle):
        """World offset of a dish's top from the scale's root."""
        return (side * self.arm * math.cos(angle), 0, 2.6 - side * self.arm * math.sin(angle) + 0.8)


def sack(parent=None, size=0.62, mark="x"):
    root = empty("sack", parent=parent)
    cloth = material("sack", TEAL, rough=0.45, coat=0.25)
    ball("bag", (size, size * 0.85, size * 0.92), cloth, (0, 0, size * 0.86), parent=root, detail=32)
    cylinder("neck", size * 0.26, size * 0.35, cloth, (0, 0, size * 1.85), parent=root, round=0.03, top=size * 0.42)
    letter = Words([mark], size * 1.05, style="text", depth=0.06, parent=root)
    letter.root.location = (0, -size * 0.86, size * 0.62)
    return root


def crate(parent=None, size=0.7):
    root = empty("crate", parent=parent)
    box("crate", (size, size, size), material("crate", AMBER, rough=0.4, coat=0.3), (0, 0, size / 2), parent=root, round=0.08)
    return root


class Earth:
    """The planet from the layers lesson, with a wedge that swings open onto the core."""

    LAYERS = ((2.6, "#1f5fe0"), (2.42, "#e8622c"), (1.85, "#ff8f3a"), (1.2, "#ffc62e"), (0.62, "#fff0a0"))

    def __init__(self, parent=None):
        self.root = empty("earth", parent=parent)
        self.spin = empty("spin", parent=self.root)
        self.back, self.front = empty("back", parent=self.spin), empty("front", parent=self.spin)
        for index, (radius, color) in enumerate(self.LAYERS):
            glow = (0.05, 0.25, 0.4, 0.7, 1.1)[index]
            mat = material(f"layer{index}", color, rough=0.35, coat=0.4, glow=glow)
            if index == len(self.LAYERS) - 1:
                self.core = ball("core", radius, mat, parent=self.back, detail=48)
                break
            inner = self.LAYERS[index + 1][0]
            self.half(radius, inner, mat, self.back, 1)
            self.half(radius, inner, mat, self.front, -1)
        land = material("land", "#2fc46b", rough=0.4, coat=0.3)
        rand = random.Random(5)
        for lon, lat, size in ((200, 20, 0.95), (235, -25, 0.8), (285, 35, 1.05), (320, -10, 0.75), (262, -48, 0.5), (30, 25, 1.0), (75, -20, 0.8), (130, 30, 0.9), (180, -35, 0.6), (340, 48, 0.6)):
            a, b = math.radians(lon), math.radians(lat)
            for k in range(3):
                turn, away = rand.uniform(0, 6.28), 0.0 if k == 0 else size * 0.42
                p, q = a + math.cos(turn) * away / 2.6 / max(0.4, math.cos(b)), b + math.sin(turn) * away / 2.6
                normal = (math.cos(q) * math.cos(p), math.cos(q) * math.sin(p), math.sin(q))
                side = self.back if normal[1] > 0 else self.front
                blob = ball("land", (size * 0.62, size * 0.62, 0.11), land, tuple(2.57 * n for n in normal), parent=side, detail=24)
                blob.rotation_euler = (0, math.acos(normal[2]), math.atan2(normal[1], normal[0]))

    def half(self, outer, inner, mat, parent, side):
        """A thick half shell with a flat cut face, on +y (side 1) or -y."""
        rows, turns = 24, 48

        def make(build):
            def dome(radius):
                return [
                    [
                        build.verts.new(
                            (
                                radius * math.sin(math.pi / 2 * i / rows) * math.cos(2 * math.pi * j / turns),
                                side * radius * math.cos(math.pi / 2 * i / rows),
                                radius * math.sin(math.pi / 2 * i / rows) * math.sin(2 * math.pi * j / turns),
                            )
                        )
                        for j in range(turns)
                    ]
                    for i in range(1, rows + 1)
                ], build.verts.new((0, side * radius, 0))

            import bmesh

            (shell, top), (hollow, low) = dome(outer), dome(inner)
            for grid, tip in ((shell, top), (hollow, low)):
                for j in range(turns):
                    build.faces.new((tip, grid[0][j], grid[0][(j + 1) % turns]))
                    for i in range(rows - 1):
                        build.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][(j + 1) % turns], grid[i][(j + 1) % turns]))
            for j in range(turns):
                build.faces.new((shell[-1][j], hollow[-1][j], hollow[-1][(j + 1) % turns], shell[-1][(j + 1) % turns]))
            bmesh.ops.recalc_face_normals(build, faces=build.faces)

        obj = mesh("shell", make, mat, parent=parent)
        obj.data.set_sharp_from_angle(angle=math.radians(50))
        return obj


class Molecule:
    """CO₂ with the app's atom colors. `join` runs 0 (apart) to 1 (bonded)."""

    def __init__(self, parent=None, size=1.0, letters=True):
        self.root = empty("molecule", parent=parent)
        self.size = size
        red, dark = material("oxygen", "#ff4f55", rough=0.18, coat=0.9), material("carbon", "#24252d", rough=0.18, coat=0.9)
        bond = material("bond", "#ffffff", rough=0.25, coat=0.5, glow=0.2)
        self.atoms, self.bonds = [], []
        for i, (mat, mark, radius) in enumerate(((red, "O", 1.0), (dark, "C", 1.12), (red, "O", 1.0))):
            atom = empty("atom", parent=self.root)
            ball("atom", radius * size, mat, parent=atom, detail=64)
            if letters:
                word = Words([mark], 1.0 * size, style="text", depth=0.1, parent=atom)
                word.root.location = (0, -radius * size * 1.0, -0.35 * size)
            self.atoms.append(atom)
        for side in (-1, 1):
            pair = empty("bond", parent=self.root)
            for z in (-0.3, 0.3):
                cylinder("rod", 0.15 * size, 1.0, bond, (0, 0, z * size), (0, math.pi / 2, 0), pair, round=0)
            self.bonds.append((pair, side))

    def join(self, amount, spread=5.5):
        gap = (2.75 + (1 - amount) * spread) * self.size
        self.atoms[0].location.x, self.atoms[2].location.x = -gap, gap
        self.atoms[1].location.x = 0
        grow = clamp((amount - 0.86) / 0.14)
        for pair, side in self.bonds:
            pair.location = (side * gap / 2, 0, 0)
            pair.scale = (gap * grow, 1, 1) if grow > 0 else (0, 0, 0)


class Bars:
    """The chart from the exam question, as stairs."""

    def __init__(self, values, width=1.7, unit=1 / 130, gap=0.45, color=TEAL, parent=None):
        self.root = empty("bars", parent=parent)
        self.bars, self.tops = [], [v * unit for v in values]
        mat = material(f"bar:{color}", color, rough=0.25, coat=0.6, glow=0.05)
        for i, height in enumerate(self.tops):
            bar = empty("bar", ((i - (len(values) - 1) / 2) * (width + gap), 0, 0), self.root)
            box("bar", (width, width, height), mat, (0, 0, height / 2), parent=bar, round=0.12)
            self.bars.append(bar)

    def rise(self, index, amount):
        self.bars[index].scale = (1, 1, max(0.001, amount))


class Bubble:
    """A speech bubble with standing words."""

    def __init__(self, lines, size=0.6, color=WHITE, ink=INK, tail=-1, parent=None, style="text"):
        self.root = empty("bubble", parent=parent)
        self.words = Words(lines, size, (ink,), style=style, depth=0.08, parent=self.root)
        width, height = self.words.width + size * 1.7, len(lines) * size * 1.02 + size * 1.05
        self.width, self.height = width, height
        mat = material(f"bubble:{color}", color, rough=0.3, coat=0.5, glow=0.3)
        edge = rounded(width, height, min(height * 0.42, size * 0.95))
        flat("bubble", edge, 0.34, mat, (0, 0.24, height / 2), parent=self.root, round=0.07)
        if tail:
            x = tail * (width / 2 - size * 1.25)
            points = [(x - size * 0.42, 0.14), (x + size * 0.42, 0.14), (x + tail * size * 0.75, -size * 0.72)]
            flat("tail", points, 0.3, mat, (0, 0.24, 0), parent=self.root, round=0.05)
        self.words.root.location = (0, 0, height - size * 1.28)


class Tick:
    """The check mark that lands on a right answer."""

    def __init__(self, size=1.0, parent=None):
        self.root = empty("tick", parent=parent)
        disc = material("tick", "#1f7bff", rough=0.2, coat=0.8, glow=0.4)
        cylinder("disc", size, 0.3, disc, rot=(math.pi / 2, 0, 0), parent=self.root, round=0.08)
        mark = material("tick-mark", WHITE, rough=0.3, glow=0.7)
        points = [(-0.42 * size, -0.2, -0.02 * size), (-0.12 * size, -0.2, -0.32 * size), (0.44 * size, -0.2, 0.32 * size)]
        tube("mark", points, 0.115 * size, mark, parent=self.root)


# ---------- the things people want to learn ----------


def note(size=1.0, color="#ff5fa8", parent=None):
    root, mat = empty("note", parent=parent), material(f"note:{color}", color, rough=0.2, coat=0.8, glow=0.12)
    for x in (-0.55, 0.55):
        ball("head", (0.36 * size, 0.24 * size, 0.27 * size), mat, (x * size - 0.24 * size, 0, 0.25 * size), (0, -0.35, 0), root, 32)
        cylinder("stem", 0.085 * size, 1.5 * size, mat, (x * size, 0, 0.98 * size), parent=root, round=0)
    box("beam", (1.27 * size, 0.2 * size, 0.32 * size), mat, (0, 0, 1.66 * size), parent=root, round=0.07 * size)
    return root


def pencil(size=1.0, parent=None):
    root = empty("pencil", parent=parent)
    wood = material("wood", "#f3cf9b", rough=0.5)
    parts = (
        (0.34, 2.3, 0.34, "#ffb81a", 0.0), (0.355, 0.28, 0.355, "#c9d2ea", 1.28), (0.34, 0.42, 0.34, "#ff6f8f", 1.6),
    )
    for low, height, top, color, z in parts:
        cylinder("pencil", low * size, height * size, material(f"pencil:{color}", color, rough=0.25, coat=0.6), (0, 0, z * size), parent=root, round=0.03, top=top * size)
    cylinder("tip", 0.1 * size, 0.62 * size, wood, (0, 0, -1.46 * size), parent=root, round=0, top=0.34 * size)
    cylinder("lead", 0.01, 0.24 * size, material("lead", "#23242c", rough=0.3), (0, 0, -1.86 * size), parent=root, round=0, top=0.11 * size)
    return root


def atom(size=1.0, color="#7be7ff", core="#ff5fa8", parent=None):
    root = empty("atom", parent=parent)
    band = material(f"orbit:{color}", color, rough=0.2, coat=0.8, glow=0.25)
    ball("core", 0.36 * size, material(f"core:{core}", core, rough=0.2, coat=0.8, glow=0.25), parent=root, detail=32)
    for i in range(3):
        loop = empty("loop", parent=root)
        loop.rotation_euler = (0, i * math.pi / 3, 0)
        oval = torus("orbit", 1.3 * size, 0.07 * size, band, parent=loop)
        oval.scale = (1, 0.4, 1)
        ball("electron", 0.16 * size, band, (1.3 * size, 0, 0), parent=loop, detail=24)
    return root


def rocket(size=1.0, parent=None):
    root = empty("rocket", parent=parent)
    white, red = material("hull", "#ffffff", rough=0.2, coat=0.9, glow=0.12), material("fin", "#ff4f55", rough=0.2, coat=0.8)
    ball("hull", (0.58 * size, 0.58 * size, 1.35 * size), white, parent=root, detail=48)
    cylinder("nose", 0.47 * size, 0.85 * size, red, (0, 0, 1.12 * size), parent=root, round=0, top=0.03 * size)
    cylinder("bell", 0.36 * size, 0.35 * size, material("bell", "#3b4164", metal=0.4), (0, 0, -1.28 * size), parent=root, round=0.03, top=0.26 * size)
    torus("porthole", 0.24 * size, 0.07 * size, material("bell", "#3b4164"), (0, -0.54 * size, 0.3 * size), parent=root)
    ball("glass", (0.23 * size, 0.08 * size, 0.23 * size), material("glass", "#58c7ff", rough=0.05, coat=1, glow=0.3), (0, -0.54 * size, 0.3 * size), parent=root, detail=24)
    for i in range(3):
        a = i * 2 * math.pi / 3 - math.pi / 2
        fin = flat("fin", [(0, 0.55 * size), (0.62 * size, -0.35 * size), (0.55 * size, -0.75 * size), (0, -0.35 * size)], 0.13 * size, red, parent=root, round=0.03)
        fin.location = (math.cos(a) * 0.42 * size, math.sin(a) * 0.42 * size, -0.65 * size)
        fin.rotation_euler = (math.pi / 2, 0, a)
    flame = ball("flame", (0.27 * size, 0.27 * size, 0.62 * size), material("flame", "#ffb01f", glow=1.4), (0, 0, -1.75 * size), parent=root, detail=24)
    return root, flame


def helix(size=1.0, parent=None):
    root = empty("helix", parent=parent)
    a, b, rung = material("helix-a", "#25c98f", rough=0.2, coat=0.8), material("helix-b", "#ff6fae", rough=0.2, coat=0.8), material("rung", "#ffffff", glow=0.2)
    count, height = 26, 3.2
    for mat, shift in ((a, 0), (b, math.pi)):
        points = [(0.6 * size * math.cos(shift + i * 0.42), 0.6 * size * math.sin(shift + i * 0.42), (i / count - 0.5) * height * size) for i in range(count + 1)]
        tube("strand", points, 0.13 * size, mat, parent=root)
    for i in range(1, count, 3):
        turn = i * 0.42
        cylinder("rung", 0.065 * size, 1.15 * size, rung, (0, 0, (i / count - 0.5) * height * size), (0, math.pi / 2, turn), root, 0)
    return root


def flask(size=1.0, color="#ff5fa8", parent=None):
    root = empty("flask", parent=parent)
    glass = material("flask-glass", "#dff2ff", rough=0.05, coat=1, clear=0.32)
    liquid = material(f"liquid:{color}", color, rough=0.15, coat=0.6, glow=0.4)
    cylinder("glass", 1.02 * size, 1.5 * size, glass, (0, 0, 0.78 * size), parent=root, round=0.12, top=0.3 * size)
    cylinder("neck", 0.3 * size, 0.7 * size, glass, (0, 0, 1.8 * size), parent=root, round=0)
    cylinder("lip", 0.4 * size, 0.14 * size, material("lip", "#ffffff", glow=0.2), (0, 0, 2.18 * size), parent=root, round=0.05)
    cylinder("liquid", 0.93 * size, 0.85 * size, liquid, (0, 0, 0.5 * size), parent=root, round=0.1, top=0.55 * size)
    return root


def hole(size=1.0, parent=None):
    """A black hole: a dark ball in a hot, tilted ring."""
    root = empty("hole", parent=parent)
    ball("dark", 0.95 * size, material("void", "#050309", rough=0.6, coat=0), parent=root, detail=48)
    for radius, tube_size, color, glow in ((1.35, 0.13, "#fff2b8", 2.4), (1.68, 0.16, "#ffb347", 1.6), (2.05, 0.17, "#ff6a3d", 1.1), (2.42, 0.13, "#e0489a", 0.8)):
        disc = torus("disc", radius * size, tube_size * size, material(f"disc:{color}", color, glow=glow), rot=(0, 0, 0), parent=root)
        disc.scale = (1, 1, 0.35)
    halo = torus("halo", 1.08 * size, 0.07 * size, material("halo", "#fff2b8", glow=2.6), parent=root)
    halo.scale = (1, 1, 1)
    return root


def camera_toy(size=1.0, parent=None):
    root = empty("camera-toy", parent=parent)
    body, dark = material("camera-body", "#ff7a3d", rough=0.3, coat=0.6), material("camera-dark", "#22242e", rough=0.25, coat=0.7)
    box("body", (2.1 * size, 0.8 * size, 1.35 * size), body, parent=root, round=0.2 * size)
    box("hump", (0.8 * size, 0.7 * size, 0.4 * size), dark, (0, 0, 0.78 * size), parent=root, round=0.12 * size)
    cylinder("barrel", 0.55 * size, 0.5 * size, dark, (0, -0.55 * size, 0), (math.pi / 2, 0, 0), root, 0.05)
    ball("lens", (0.4 * size, 0.14 * size, 0.4 * size), material("lens", "#5f6bff", rough=0.03, coat=1, glow=0.35), (0, -0.8 * size, 0), parent=root, detail=32)
    ball("shutter", 0.15 * size, material("shutter", "#ffe04a", glow=0.3), (0.72 * size, 0, 0.72 * size), parent=root, detail=16)
    return root


def book(size=1.0, parent=None):
    """An open book, the plan's mark for a lesson."""
    root = empty("book", parent=parent)
    page, cover = material("page", "#ffffff", rough=0.4, glow=0.12), material("cover", "#ff5fa8", rough=0.3, coat=0.5)
    line = material("line", "#b9c6e4", rough=0.6)
    for side in (-1, 1):
        half = empty("half", parent=root)
        half.rotation_euler = (0, 0, side * -0.5)
        box("cover", (0.95 * size, 0.09 * size, 1.25 * size), cover, (side * 0.47 * size, 0.1 * size, 0.66 * size), parent=half, round=0.04 * size)
        box("page", (0.86 * size, 0.14 * size, 1.13 * size), page, (side * 0.44 * size, 0, 0.67 * size), parent=half, round=0.05 * size)
        for row in range(4):
            box("line", (0.56 * size, 0.02, 0.055 * size), line, (side * 0.44 * size, -0.075 * size, (0.95 - row * 0.19) * size), parent=half, round=0.008)
    return root


def dumbbell(size=1.0, parent=None):
    """The plan's mark for practice."""
    root = empty("dumbbell", parent=parent)
    grip, plate = material("grip", "#ffffff", glow=0.2), material("plate", "#ff8a2d", rough=0.25, coat=0.7)
    turn = empty("turn", (0, 0, 0.72 * size), root)
    turn.rotation_euler = (0, -0.55, 0)
    cylinder("grip", 0.11 * size, 1.5 * size, grip, rot=(0, math.pi / 2, 0), parent=turn, round=0)
    for side in (-1, 1):
        for x, r in ((0.52, 0.5), (0.76, 0.36)):
            cylinder("plate", r * size, 0.21 * size, plate, (side * x * size, 0, 0), (0, math.pi / 2, 0), turn, 0.06 * size)
    return root


# ---------- energy ----------

CONFETTI = ("#ffd23e", "#ff5fa8", "#acfff0", "#ffffff", "#ff8a3d", "#7be7ff", "#8f70ff")


class Confetti:
    """Chunky toy confetti thrown from a point. Colors repeat, so the count can be high."""

    def __init__(self, count, seed=1, colors=CONFETTI, size=0.17):
        rand = random.Random(seed)
        self.bits = []
        for i in range(count):
            color = colors[i % len(colors)]
            mat = material(f"confetti:{color}", color, rough=0.3, coat=0.4, glow=0.25)
            s = size * rand.uniform(0.7, 1.5)
            shape = i % 3
            if shape == 0:
                bit = box("bit", (s * 1.9, s * 0.35, s), mat, round=0.03, steps=2)
            elif shape == 1:
                bit = ball("bit", s * 0.62, mat, detail=16)
            else:
                bit = torus("bit", s * 0.62, s * 0.2, mat)
            turn, lift = rand.uniform(0, 2 * math.pi), rand.uniform(0.35, 1.0)
            self.bits.append((bit, turn, lift, rand.uniform(0.5, 1.0), [rand.uniform(-9, 9) for _ in range(3)]))

    def burst(self, t, start, at, power=13.0, spread=1.0, gravity=15.0, life=2.6, floor=0.1):
        for bit, turn, lift, force, spin in self.bits:
            x = t - start
            if x <= 0 or x > life:
                bit.scale = (0, 0, 0)
                continue
            # Air drag: quick at first, then floating.
            far = (1 - math.exp(-2.4 * x)) / 2.4 * power * force
            fall = gravity * (x / 2.4 - (1 - math.exp(-2.4 * x)) / 5.76) * 0.62
            bit.location = (
                at[0] + math.cos(turn) * far * spread * (1.15 - lift * 0.5),
                at[1] + math.sin(turn) * far * 0.55 * spread,
                max(floor, at[2] + far * lift - fall),
            )
            bit.rotation_euler = [s * x for s in spin]
            grow = clamp(x / 0.06) * clamp((life - x) / 0.4)
            bit.scale = (grow, grow, grow)

    def rain(self, t, start, width=16, depth=6, top=11, speed=4.2):
        for index, (bit, turn, lift, force, spin) in enumerate(self.bits):
            x = t - start - (index % 29) * 0.03
            if x < 0:
                bit.scale = (0, 0, 0)
                continue
            z = top + 1 - ((x * speed * (0.7 + force * 0.6) + lift * 4) % (top + 2))
            bit.location = (math.cos(turn * 7) * width / 2 + math.sin(x * 2 + turn) * 0.4, math.sin(turn * 3) * depth / 2, z)
            bit.rotation_euler = [s * x * 0.6 for s in spin]
            bit.scale = (1, 1, 1)


class Shock:
    """A ring that races out along the floor, with puffs of dust."""

    def __init__(self, color=WHITE, puffs=10, seed=2):
        rand = random.Random(seed)
        self.ring = torus("shock", 1, 0.03, material(f"shock:{color}", color, glow=0.9), rot=(0, 0, 0))
        dust = material(f"dust:{color}", color, rough=0.8, coat=0, glow=0.45)
        self.puffs = [(ball("puff", 0.3, dust, detail=20), 2 * math.pi * i / puffs + rand.uniform(-0.2, 0.2), rand.uniform(0.7, 1.2)) for i in range(puffs)]

    def hit(self, t, start, at, reach=6.0, life=0.5):
        x = (t - start) / life
        on = 0 < x < 1
        size = out_cubic(clamp(x)) * reach
        self.ring.location = (at[0], at[1], at[2] + 0.06)
        self.ring.scale = (size, size, max(0.02, 1 - clamp(x)) * 4) if on else (0, 0, 0)
        for puff, turn, force in self.puffs:
            y = (t - start) / (life * 1.3)
            far = out_cubic(clamp(y)) * reach * 0.42 * force
            puff.location = (at[0] + math.cos(turn) * far, at[1] + math.sin(turn) * far * 0.7, at[2] + 0.22 + 0.5 * clamp(y) * force)
            grow = math.sin(math.pi * clamp(y)) * force if 0 < y < 1 else 0
            puff.scale = (grow, grow, grow)


class Scatter:
    """Out-of-focus shapes floating around the set, so every camera move has depth."""

    def __init__(self, colors, seed=3, count=14, near=4, far=13):
        rand = random.Random(seed)
        self.bits = []
        for i in range(count):
            mat = material(f"scatter:{colors[i % len(colors)]}", colors[i % len(colors)], rough=0.35, coat=0.4, glow=0.12)
            size = rand.uniform(0.18, 0.5)
            side = -1 if i % 2 else 1
            at = (side * rand.uniform(7.5, 17), rand.uniform(near, far), rand.uniform(0.6, 10))
            kind = i % 4
            if kind == 0:
                bit = ball("bit", size, mat, at, detail=24)
            elif kind == 1:
                bit = torus("bit", size, size * 0.34, mat, at)
            elif kind == 2:
                bit = box("bit", (size * 1.5,) * 3, mat, at, round=size * 0.35)
            else:
                bit = cylinder("bit", size * 0.42, size * 2.2, mat, at, round=size * 0.35)
            self.bits.append((bit, at, rand.uniform(0, 6.28), rand.uniform(0.5, 1.4)))

    def drift(self, t):
        for bit, at, phase, pace in self.bits:
            bit.location = (at[0], at[1], at[2] + 0.35 * math.sin(t * pace * 1.8 + phase))
            bit.rotation_euler = (t * pace + phase, t * pace * 0.7, phase)


__all__ = [name for name in globals() if not name.startswith("_")]
