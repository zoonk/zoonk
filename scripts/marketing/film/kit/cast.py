"""The app's characters as 3D toys, measured from their SVGs (packages/ui/src/components/_buddy)."""

import math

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
    torus,
    tube,
)

UNIT = 1 / 40  # One toy unit is 40 SVG units, so an adult buddy stands about 3 tall.
INK, PUPIL = "#221b52", "#16123a"
BELTS = {
    "white": "#ffffff",
    "yellow": "#ffc800",
    "orange": "#ff8c1a",
    "green": "#1fc45f",
    "blue": "#2f7bff",
    "purple": "#ad4dff",
    "brown": "#8a4310",
    "red": "#f03a3f",
    "gray": "#6b7280",
    "black": "#15151b",
}


class Buddy:
    """A buddy's rig. Set the fields each frame, then call `pose(t)`.

    Faces: neutral, happy, cheer, proud, wow, think, kind, sleepy, squeeze.
    """

    head_z, neck_z, face_y, brow = 60, 33, 0.85, 0.86

    def __init__(self, shot, belt="white", size=1.0):
        self.shot = shot
        self.size = size
        self.at, self.yaw, self.pitch, self.roll = (0, 0, 0), 0.0, 0.0, 0.0
        self.squash = 1.0  # Below 1 is flat and wide, above 1 is tall and thin.
        self.nod, self.tilt, self.turn = 0.0, 0.0, 0.0
        self.arms = [0.0, 0.0]  # Radians each arm swings up from its side.
        self.swing = [0.0, 0.0]  # Radians each arm swings forward.
        self.reach = [1.0, 1.0]
        self.feet = [(0.0, 0.0), (0.0, 0.0)]  # (forward, up) for each foot.
        self.look = (0.0, 0.0)
        self.face, self.blink, self.wink = "happy", 0.0, False
        self.belt = belt
        self.sway, self.speed, self.last = [0.0, 0.0], [0.0, 0.0], None
        self.root = empty("buddy")
        self.torso = empty("torso", parent=self.root)
        self.neck = empty("neck", (0, 0, self.neck_z * UNIT), self.torso)
        self.skull = empty("skull", (0, 0, (self.head_z - self.neck_z) * UNIT), self.neck)
        self.belts, self.antennas, self.arm, self.foot = [], [], [], []
        self.ink = material("ink", INK, rough=0.25, coat=0.6)
        self.build()
        self.make_face()
        for part in self.belts:
            shot.tints.add(part)

    # ---- shared pieces ----

    def make_belt(self, width, depth, z, height, at=None, knot=1.0):
        mat = material("belt", "#ffffff", rough=0.55, coat=0.1, tint=True)
        holder = at or self.torso
        band = cylinder("belt", 1, height, mat, (0, 0, z), parent=holder, round=0.03)
        band.scale = (width * 1.035, depth * 1.035, 1)
        front = -depth * 1.035 - 0.02
        tie = box("knot", (0.25 * knot, 0.13, 0.25 * knot), mat, (0, front - 0.02, z), parent=holder, round=0.07)
        ends = []
        for side in (-1, 1):
            end = box(
                "end", (0.12 * knot, 0.06, 0.34 * knot), mat,
                (side * 0.13 * knot, front - 0.03, z - 0.2 * knot), (0.1, side * -0.55, 0), holder, round=0.025,
            )
            ends.append(end)
        self.belts += [band, tie, *ends]

    def make_antenna(self, x, z, points, mat, tip=5.2):
        pivot = empty("antenna", (x * UNIT, 0, z * UNIT), self.skull)
        path = [(p[0] * UNIT, 0, p[1] * UNIT) for p in points]
        tube("stalk", bezier([path[0], (path[1], path[2])], 10), 1.9 * UNIT, mat, parent=pivot)
        glow = material("bulb", "#ff8a2d", rough=0.2, coat=0.8, glow=0.35)
        ball("bulb", tip * UNIT * 1.08, glow, path[2], parent=pivot, detail=32)
        self.antennas.append(pivot)

    def make_face(self):
        y = self.face_y
        ink, white = self.ink, material("eye", "#ffffff", rough=0.12, coat=1, glow=0.18)
        dark, shine = material("pupil", PUPIL, rough=0.08, coat=1), material("shine", "#ffffff", glow=1.2)
        tongue = material("tongue", "#ff7ab6", rough=0.4)
        self.features = {}
        self.eyes, self.pupils, self.arcs = [], [], []

        def keep(names, obj):
            for name in names.split():
                self.features.setdefault(name, []).append(obj)
            return obj

        def arc(points, width=1.7, at=(0, 0, 0), name="line"):
            line = bezier([(points[0][0] * UNIT, 0, points[0][1] * UNIT)] + [
                tuple((p[0] * UNIT, 0, p[1] * UNIT) for p in part) for part in points[1:]
            ])
            return tube(name, line, width * UNIT, ink, at, parent=self.skull)

        # Eyes: white, pupil, and the happy arc that replaces them. Drawn from the head's center.
        for side in (-1, 1):
            x = side * 16
            eye = empty("eye", (x * UNIT, -y - 0.015, -2 * UNIT), self.skull)
            eye.rotation_euler = (0, 0, side * 0.2)
            ball("white", (9.2 * UNIT, 0.12, 10.2 * UNIT), white, parent=eye, detail=32)
            pupil = empty("pupil", (0, -0.105, 0), eye)
            ball("iris", (5.6 * UNIT, 0.035, 5.6 * UNIT), dark, parent=pupil, detail=32)
            ball("glint", (2 * UNIT, 0.02, 2 * UNIT), shine, (2 * UNIT, -0.03, 2.6 * UNIT), parent=pupil, detail=16)
            ball("glint", (0.9 * UNIT, 0.02, 0.9 * UNIT), shine, (-2 * UNIT, -0.03, -2 * UNIT), parent=pupil, detail=16)
            self.eyes.append(eye)
            self.pupils.append(pupil)
            self.arcs.append(keep("cheer proud", arc([(x - 7.4, -4), ((x, 5.6), (x + 7.4, -4))], 1.9, (0, -y - 0.1, 0))))
            keep("sleepy", arc([(x - 7, -3), ((x, -8), (x + 7, -3))], 1.8, (0, -y - 0.1, 0)))
            lines = [(x - side * 6, 2), ((x + side * 1, -1), (x + side * 6, -2)), ((x + side * 1, -3), (x - side * 6, -6))]
            keep("squeeze", arc(lines, 1.8, (0, -y - 0.1, 0)))
            keep("proud kind", arc([(x - 7, 18), ((x + side * -1, 23), (x + 7, 20))], 1.5, (0, -y * self.brow, 0)))
            keep("think", arc([(x - 7, 19 + side), ((x, 21 + side * 3), (x + 7, 19 + side * 2))], 1.5, (0, -y * self.brow, 0)))

        low = (0, -y * 0.93, 0)
        keep("neutral", arc([(-4.5, -24), ((0, -26), (4.5, -24))], 1.6, low))
        keep("happy kind", arc([(-6.5, -22.5), ((0, -29.5), (6.5, -22.5))], 1.6, low))
        keep("proud", arc([(-7.5, -22.5), ((0, -30.5), (8, -21.5))], 1.6, low))
        keep("think squeeze", arc([(-5, -25.5), ((1, -22), (6, -24.5))], 1.6, low))
        grin = [(-9.5, 0), *bezier([(-9.5, 0), ((-6, -13), (0, -13)), ((6, -13), (9.5, 0))])[1:]]
        shape = [(px * UNIT, pz * UNIT) for px, pz in grin]
        keep("cheer", flat("grin", shape, 0.05, ink, (0, -y * 0.95 - 0.02, -20.5 * UNIT), parent=self.skull))
        keep("cheer", ball("tongue", (5.2 * UNIT, 0.035, 3.6 * UNIT), tongue, (0, -y * 0.95 - 0.045, -29.5 * UNIT), parent=self.skull, detail=24))
        keep("wow", ball("gasp", (4 * UNIT, 0.05, 5.4 * UNIT), ink, (0, -y * 0.93 - 0.01, -26 * UNIT), parent=self.skull, detail=24))
        keep("sleepy", ball("snore", (2.6 * UNIT, 0.05, 2.6 * UNIT), ink, (0, -y * 0.93 - 0.01, -25 * UNIT), parent=self.skull, detail=24))
        for parts in self.features.values():
            self.shot.hold(*parts)

        # Glasses sit in front of everything.
        front = -y - 0.16
        for side in (-1, 1):
            torus("rim", 14.4 * UNIT, 2.1 * UNIT, ink, (side * 16 * UNIT, front, -2 * UNIT), parent=self.skull)
            wing = side * 1
            tube("arm", [(wing * 30 * UNIT, front, 1 * UNIT), (wing * 41.5 * UNIT, front + 0.5, 5 * UNIT)], 1.8 * UNIT, ink, parent=self.skull)
        tube("bridge", bezier([(-2.4 * UNIT, front, -0.8 * UNIT), ((0, front - 0.03, 2 * UNIT), (2.4 * UNIT, front, -0.8 * UNIT))], 8), 1.8 * UNIT, ink, parent=self.skull)

    # ---- per frame ----

    def pose(self, t):
        s = self.size
        wide = 1 / math.sqrt(max(0.05, self.squash))
        self.root.location = self.at
        self.root.rotation_euler = (self.pitch, self.roll, self.yaw)
        self.root.scale = (s * wide, s * wide, s * self.squash)
        self.neck.rotation_euler = (self.nod, self.tilt, self.turn)
        for i, side in enumerate((-1, 1)):
            if i < len(self.arm):
                pivot, rest = self.arm[i]
                pivot.rotation_euler = (-self.swing[i], -side * (rest + self.arms[i]), 0)
                pivot.scale = (1, 1, self.reach[i])
            if i < len(self.foot):
                foot, home = self.foot[i]
                forward, up = self.feet[i]
                foot.location = (home[0], home[1] - forward, home[2] + up)
        round_eye = {"wow": 1.12}.get(self.face, 1.0)
        shut = max(0.06, 1 - clamp(self.blink))
        is_open = self.face not in ("cheer", "proud", "sleepy", "squeeze")
        for index, (eye, pupil) in enumerate(zip(self.eyes, self.pupils)):
            shown = is_open and not (index and self.wink)
            eye.scale = (round_eye, 1, round_eye * shut) if shown else (0, 0, 0)
            reach = {"wow": 0.72}.get(self.face, 1.0)
            pupil.scale = (reach, 1, reach)
            x, z = self.look
            pupil.location = (x * 3.2 * UNIT, -0.105, z * 3.6 * UNIT)
        for parts in {p for group in self.features.values() for p in group}:
            on = parts in self.features.get(self.face, ()) or (self.wink and parts is self.arcs[1])
            parts.scale = (1, 1, 1) if on else (0, 0, 0)
        for part in self.belts:
            part.color = linear(BELTS[self.belt])
        self.wobble(t)

    def wobble(self, t):
        """Antennas lag behind the head like springs."""
        here = (*self.root.location, self.tilt + self.roll, self.nod + self.pitch)
        if self.last is None or t <= self.last[0]:
            self.last, self.pace = (t, here), (0.0, 0.0)
        step = t - self.last[0]
        if step > 0:
            old = self.last[1]
            side = (here[0] - old[0]) / step + (here[3] - old[3]) / step * 2.2
            rise = (here[2] - old[2]) / step
            push = ((side - self.pace[0]) / step, (rise - self.pace[1]) / step)
            for _ in range(4):
                h = step / 4
                for i, force in enumerate((-push[0] * 0.055, -push[1] * 0.05)):
                    force = max(-22, min(22, force))
                    self.speed[i] += (force - 260 * self.sway[i] - 9 * self.speed[i]) * h
                    self.sway[i] += self.speed[i] * h
            self.pace = (side, rise)
            self.last = (t, here)
        lean, lift = (max(-0.9, min(0.9, v)) for v in self.sway)
        for i, pivot in enumerate(self.antennas):
            side = 0 if len(self.antennas) == 1 else (-1, 1)[i]
            pivot.rotation_euler = (lift * 0.5, lean - side * lift, 0)


class Zu(Buddy):
    def build(self):
        skin = material("zu", "#58e6c1", rough=0.26, coat=0.55, soft=0.25, glow=0.05)
        limb = material("zu-limb", "#3fcfa9", rough=0.32, coat=0.4, soft=0.15)
        stalk = material("zu-stalk", "#2fb592", rough=0.35, coat=0.3)
        ball("body", (21 * UNIT, 18 * UNIT, 17 * UNIT), skin, (0, 0, 19.5 * UNIT), parent=self.torso)
        ball("head", (42 * UNIT, 35 * UNIT, 33 * UNIT), skin, parent=self.skull, detail=72)
        self.face_y = 0.80
        self.make_belt(20.6 * UNIT, 17.6 * UNIT, 17.5 * UNIT, 7.5 * UNIT)
        for side in (-1, 1):
            pivot = empty("shoulder", (side * 15 * UNIT, 0, 26 * UNIT), self.torso)
            ball("arm", (5.6 * UNIT, 5.6 * UNIT, 9.5 * UNIT), limb, (0, 0, -8 * UNIT), parent=pivot, detail=24)
            self.arm.append((pivot, 0.62))
            home = (side * 9.5 * UNIT, -2.5 * UNIT, 4 * UNIT)
            foot = ball("foot", (8 * UNIT, 10 * UNIT, 4.8 * UNIT), limb, home, parent=self.root, detail=24)
            self.foot.append((foot, home))
            self.make_antenna(side * 12, 28, [(0, 0), (side * 3, 14), (side * 12.5, 21)], stalk)


class Beep(Buddy):
    brow = 1.05

    def build(self):
        metal = material("beep", "#d9ddfb", rough=0.22, coat=0.7)
        trim = material("beep-trim", "#7c86c4", rough=0.3, coat=0.4)
        screen = material("beep-screen", "#ffffff", rough=0.2, coat=0.8, glow=0.12)
        box("body", (44 * UNIT, 30 * UNIT, 24 * UNIT), metal, (0, 0, 17 * UNIT), parent=self.torso, round=10 * UNIT)
        box("head", (88 * UNIT, 56 * UNIT, 70 * UNIT), metal, parent=self.skull, round=22 * UNIT, steps=10)
        box("screen", (73 * UNIT, 6 * UNIT, 55 * UNIT), screen, (0, -27.2 * UNIT, 0), parent=self.skull, round=2.9 * UNIT)
        self.face_y = 0.755
        self.make_belt(22.8 * UNIT, 15.8 * UNIT, 16 * UNIT, 7 * UNIT)
        for side in (-1, 1):
            cylinder("ear", 6.5 * UNIT, 6 * UNIT, trim, (side * 45 * UNIT, 0, 0), (0, math.pi / 2, 0), self.skull)
            pivot = empty("shoulder", (side * 21 * UNIT, 0, 26 * UNIT), self.torso)
            box("arm", (10 * UNIT, 10 * UNIT, 19 * UNIT), metal, (0, 0, -8 * UNIT), parent=pivot, round=4.8 * UNIT)
            self.arm.append((pivot, 0.45))
            home = (side * 9 * UNIT, -2 * UNIT, 4.5 * UNIT)
            foot = box("foot", (13 * UNIT, 18 * UNIT, 9 * UNIT), trim, home, parent=self.root, round=4 * UNIT)
            self.foot.append((foot, home))
        self.make_antenna(0, 33, [(0, 0), (0, 8), (0, 17)], trim)


class Noodle(Buddy):
    head_z, neck_z = 52, 10

    def build(self):
        pink = material("noodle", "#ff86ae", rough=0.34, coat=0.4, soft=0.3)
        fold = material("noodle-fold", "#e85a8d", rough=0.4)
        for x, z, r, d in ((-20, 9, 24, 24), (0, 17, 27, 26), (20, 9, 24, 24)):
            ball("lobe", (r * UNIT, d * UNIT, r * UNIT), pink, (x * UNIT, 2 * UNIT, z * UNIT), parent=self.skull)
        ball("body", (44 * UNIT, 34 * UNIT, 38 * UNIT), pink, (0, 0, -15 * UNIT), parent=self.skull, detail=72)
        self.face_y = 0.80
        self.make_belt(38.5 * UNIT, 30 * UNIT, -34 * UNIT, 10 * UNIT, self.skull, 1.25)
        for points in ([(-13, 34), ((-7, 43), (0, 36))], [(5, 39), ((13, 43), (18, 34))], [(-34, 18), ((-29, 26), (-22, 22))], [(22, 23), ((29, 27), (34, 18))]):
            line = bezier([(points[0][0] * UNIT, 0, points[0][1] * UNIT), tuple((p[0] * UNIT, 0, p[1] * UNIT) for p in points[1])])
            tube("fold", line, 1.8 * UNIT, fold, (0, -0.52, 0), parent=self.skull)
        for side in (-1, 1):
            pivot = empty("shoulder", (side * 38 * UNIT, 0, 38 * UNIT), self.torso)
            ball("arm", (7.5 * UNIT, 7.5 * UNIT, 11 * UNIT), pink, (0, 0, -8 * UNIT), parent=pivot, detail=24)
            self.arm.append((pivot, 0.7))
            home = (side * 13 * UNIT, -4 * UNIT, 6 * UNIT)
            foot = ball("foot", (10 * UNIT, 13 * UNIT, 7 * UNIT), fold, home, parent=self.root, detail=24)
            self.foot.append((foot, home))


class Otto(Buddy):
    head_z, neck_z, brow = 60, 24, 1.02

    def build(self):
        lilac = material("otto", "#b79cff", rough=0.3, coat=0.5, soft=0.25)
        spot, cup = material("otto-spot", "#9673f0", rough=0.4), material("otto-cup", "#f1e8ff", rough=0.4)
        ball("head", (42 * UNIT, 37 * UNIT, 43 * UNIT), lilac, parent=self.skull, detail=72)
        self.face_y = 0.86
        for x, z, r in ((4, 38, 4.5), (22, 32, 3.8), (31, 20, 3)):
            depth = -37 * math.sqrt(max(0.02, 1 - (x / 42) ** 2 - (z / 43) ** 2))
            ball("spot", (r * UNIT, 0.06, r * UNIT), spot, (x * UNIT, depth * UNIT, z * UNIT), parent=self.skull, detail=20)
        self.make_belt(33 * UNIT, 29 * UNIT, -30 * UNIT, 7 * UNIT, self.skull)
        self.legs = []
        for i in range(8):
            a = math.pi * (0.08 + i / 7 * 0.84) + math.pi if i < 8 else 0
            pivot = empty("leg", (math.cos(a) * 24 * UNIT, math.sin(a) * 20 * UNIT, 28 * UNIT), self.root)
            pivot.rotation_euler = (0, 0, a)
            line = bezier([(0, 0, 0), ((14 * UNIT, 0, -4 * UNIT), (13 * UNIT, 0, -16 * UNIT)), ((14 * UNIT, 0, -26 * UNIT), (25 * UNIT, 0, -21 * UNIT))], 10)
            tube("tentacle", line, 5.4 * UNIT, lilac, parent=pivot, radii=[1.15 - 0.45 * k / (len(line) - 1) for k in range(len(line))])
            ball("tip", 3.9 * UNIT, lilac, line[-1], parent=pivot, detail=16)
            ball("cup", (0.05, 0.05, 0.05), cup, (22 * UNIT, 0, -17.5 * UNIT), parent=pivot, detail=12)
            self.legs.append((pivot, a, i))

    def pose(self, t):
        super().pose(t)
        for pivot, a, i in self.legs:
            pivot.rotation_euler = (0, 0.16 * math.sin(t * 13.4 + i * 1.3), a + 0.1 * math.sin(t * 6.7 + i))


class Trickster:
    """The boss. Faces: sly, smug, shocked, defeated."""

    def __init__(self, shot, size=1.0):
        self.shot, self.size = shot, size
        self.at, self.yaw, self.pitch, self.roll, self.squash = (0, 0, 0), 0.0, 0.0, 0.0, 1.0
        self.face, self.look, self.laugh = "smug", (0.0, 0.0), 0.0
        self.tail, self.crown_up, self.crown_spin, self.arms = 0.0, 0.0, 0.0, [0.0, 0.0]
        self.guard, self.guard_at, self.guard_roll = 1.0, (-1.12, -0.95, 0.72), 0.08
        self.break_apart = 0.0
        self.root = empty("trickster")
        self.build()

    def build(self):
        u = UNIT
        skin = material("trick", "#8450f7", rough=0.22, coat=0.7, soft=0.2, glow=0.04)
        limb = material("trick-limb", "#6a2be0", rough=0.3, coat=0.5)
        dark = material("trick-ink", "#25104f", rough=0.3, coat=0.4)
        gold = material("gold", "#ffb921", rough=0.22, coat=0.6, metal=0.55, glow=0.06)
        white = material("eye", "#ffffff", rough=0.12, coat=1, glow=0.18)
        pupil = material("pupil", PUPIL, rough=0.08, coat=1)
        shine = material("shine", "#ffffff", glow=1.2)
        self.body = empty("body", (0, 0, 40 * u), self.root)
        ball("ball", 36 * u, skin, parent=self.body, detail=72)

        def on(x, z, lift=0.0):
            """A point on the ball's front, from the drawing's x and up."""
            return (x * u, -math.sqrt(max(0.0, 36.0**2 - x * x - z * z)) * u - lift, z * u)

        def wrap(points, lift):
            return [on(x, z, lift) for x, z in points]

        # The mask is a patch lifted off the ball so it curves with it.
        import bmesh

        outline = [(41, 99), ((47, 90), (60, 94)), ((67, 96.5), (72, 94)), ((86, 86), (98, 92)), ((100, 104), (91, 110)), ((80, 114.5), (72.5, 106.5)), ((68.5, 103.5), (64.5, 106.5)), ((54, 115), (45, 110)), ((39, 105), (41, 99))]
        flip = lambda p: (p[0] - 72, 106 - p[1])
        path = bezier([flip(outline[0])] + [tuple(flip(p) for p in part) for part in outline[1:]], 8)[:-1]
        from .stage import mesh

        def patch(points, lift, name, mat, parent):
            def make(build):
                rim = [build.verts.new((x, 0, z)) for x, z in points]
                face = build.faces.new(rim)
                bmesh.ops.triangulate(build, faces=[face])
                for _ in range(4):
                    bmesh.ops.subdivide_edges(build, edges=build.edges[:], cuts=1)
                for v in build.verts:
                    v.co = on(v.co.x, v.co.z, lift)

            return mesh(name, make, mat, parent=parent)

        patch(path, 0.045, "mask", dark, self.body)
        self.eyes, self.pupils, self.lids, self.brows = [], [], {}, []
        for i, (x, z, r) in enumerate(((-16, 3, 8.2), (10, 5, 8.6))):
            p = on(x, z, 0.0)
            eye = empty("eye", p, self.body)
            eye.rotation_euler = (0, 0, math.atan2(p[0], -p[1]))
            ball("white", (r * u, 0.09, r * 1.02 * u), white, parent=eye, detail=32)
            iris = empty("pupil", (0, -0.075, 0), eye)
            ball("iris", (4.4 * u, 0.035, 4.4 * u), pupil, parent=iris, detail=24)
            ball("glint", (1.5 * u, 0.02, 1.5 * u), shine, (1.5 * u, -0.03, 1.8 * u), parent=iris, detail=12)
            lid = ball("lid", (r * 1.2 * u, 0.17, r * 1.16 * u), dark, parent=eye, detail=32)
            self.trim(lid)
            self.eyes.append(eye)
            self.pupils.append(iris)
            self.lids[i] = lid
        brows = {
            "smug": ([(-26, 16.5), ((-18, 17.5), (-10, 15))], [(2, 23.5), ((10, 33.5), (20, 27))]),
            "sly": ([(-26, 19), ((-18, 17), (-9, 13))], [(3, 15), ((12, 26), (21, 24))]),
            "shocked": ([(-26, 22), ((-18, 29), (-9, 24))], [(3, 25), ((12, 32), (21, 25))]),
            "defeated": ([(-26, 14), ((-18, 21), (-9, 21))], [(3, 23), ((12, 22), (21, 15))]),
        }
        self.features = {}
        for name, pair in brows.items():
            for line in pair:
                points = bezier([line[0], line[1]], 10)
                self.features.setdefault(name, []).append(tube("brow", wrap(points, 0.05), 1.75 * u, dark, parent=self.body))
        grin = bezier([(-22, -12.5), ((-4, -27.5), (20.5, -5.5)), ((-1, -19.5), (-22, -12.5))], 14)[:-1]
        big = bezier([(-22, -9), ((-4, -38), (20.5, -4)), ((-1, -14), (-22, -9))], 14)[:-1]
        self.mouths = {"grin": patch(grin, 0.045, "grin", dark, self.body), "laugh": patch(big, 0.045, "laugh", dark, self.body)}
        fang = [(-13.5, -16.4), (-11, -22.5), (-8, -17.6)]
        self.fang = flat("fang", [(x * u, z * u) for x, z in fang], 0.05, white, (0, on(-11, -19, 0.05)[1], 0), parent=self.body, round=0.008)
        self.mouths["wave"] = tube("wave", wrap(bezier([(-12, -19), ((-7, -12), (-1, -17)), ((5, -22), (10, -15))], 10), 0.03), 1.6 * u, dark, parent=self.body)
        self.mouths["gasp"] = ball("gasp", (6 * u, 0.06, 7.5 * u), dark, on(-1, -18, 0.0), parent=self.body, detail=24)
        self.shot.hold(self.fang, *self.mouths.values(), *[p for group in self.features.values() for p in group])
        self.shoulders = []
        for side in (-1, 1):
            pivot = empty("shoulder", (side * 32 * u, 0, -9 * u), self.body)
            ball("arm", (7.2 * u, 7.2 * u, 10 * u), limb, (0, 0, -7 * u), parent=pivot, detail=24)
            self.shoulders.append((pivot, side))
        # The tail is the question mark's hook, pink at the tip.
        self.hook = empty("hook", (8 * u, 0.1, 28 * u), self.body)
        up = lambda x, y: ((x - 80) * u, 0, (78 - y) * u)
        line = bezier([up(78, 92), (up(84, 66), up(103, 55)), (up(118, 46), up(114, 27)), (up(108, 7), up(88, 11)), (up(73, 15), up(76, 34))], 12)
        thick = [1.0 + 0.15 * math.sin(math.pi * i / (len(line) - 1)) - 0.45 * (i / (len(line) - 1)) ** 2 for i in range(len(line))]
        shade = material("tail", "#c07dfc", rough=0.22, coat=0.7, soft=0.2)
        tree = shade.node_tree
        if not any(n.type == "VALTORGB" for n in tree.nodes):
            shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
            coord, split, colors = tree.nodes.new("ShaderNodeTexCoord"), tree.nodes.new("ShaderNodeSeparateXYZ"), tree.nodes.new("ShaderNodeValToRGB")
            remap = tree.nodes.new("ShaderNodeMapRange")
            remap.inputs["From Min"].default_value, remap.inputs["From Max"].default_value = -0.3, 1.75
            tree.links.new(coord.outputs["Object"], split.inputs[0])
            tree.links.new(split.outputs["Z"], remap.inputs["Value"])
            tree.links.new(remap.outputs[0], colors.inputs[0])
            colors.color_ramp.elements[0].color = linear("#8450f7")
            colors.color_ramp.elements[1].color = linear("#ffb5e1")
            middle = colors.color_ramp.elements.new(0.62)
            middle.color = linear("#ff7ccb")
            tree.links.new(colors.outputs[0], shader.inputs["Base Color"])
        tube("tail", line, 6.6 * u, shade, parent=self.hook, radii=thick)
        ball("tip", 6.6 * u * thick[-1], material("tail-tip", "#ffb5e1", rough=0.22, coat=0.7, soft=0.2), line[-1], parent=self.hook, detail=24)
        # Crown.
        self.crown = empty("crown", (-20 * u, -0.05, 33 * u), self.body)
        self.crown_home = (-20 * u, -0.05, 33 * u)
        ring = 13.5 * u
        cylinder("band", ring, 6 * u, gold, (0, 0, 0), parent=self.crown, round=0.03)
        for i in range(6):
            a = 2 * math.pi * i / 6 + 0.26
            spike = cylinder("spike", 5.6 * u, 15 * u, gold, (math.cos(a) * ring * 0.86, math.sin(a) * ring * 0.86, 9.5 * u), parent=self.crown, round=0, top=0.4 * u)
            spike.rotation_euler = (-math.sin(a) * 0.2, math.cos(a) * 0.2, 0)
            gem = ("#ff63bd", "#5ef0ff")[i % 2]
            ball("gem", 2.9 * u, material(f"gem{i % 2}", gem, rough=0.1, coat=1, glow=0.35), (math.cos(a) * ring * 1.06, math.sin(a) * ring * 1.06, 18.5 * u), parent=self.crown, detail=16)
        # Shield, split along the app's own crack so it can break.
        self.shield = empty("shield", self.guard_at, self.root)
        face = [(9.3, 98.4), ((29, 92), (48.7, 98.4)), ((48.7, 107), (48.7, 115.2)), ((48.7, 132.6), (29, 143)), ((9.3, 132.6), (9.3, 115.2)), ((9.3, 107), (9.3, 98.4))]
        inner = [(13.9, 102), ((29, 97.3), (44.1, 102)), ((44.1, 109), (44.1, 115.2)), ((44.1, 129.1), (29, 137.7)), ((13.9, 129.1), (13.9, 115.2)), ((13.9, 109), (13.9, 102))]
        crack = [(30.9, 80), (30.9, 93.6), (26.1, 103.6), (32.5, 112.9), (24.9, 123.3), (28.8, 141.8), (28.8, 160)]
        lay = lambda p: ((p[0] - 29) * u, (117.5 - p[1]) * u)
        paper, violet = material("shield-face", "#f3edff", rough=0.3, coat=0.5), material("shield-mark", "#7c3aed", rough=0.3)
        self.halves = []
        for side in (-1, 1):
            half = empty("half", parent=self.shield)
            for outline, mat, depth, y in ((face, gold, 0.16, 0.0), (inner, paper, 0.05, -0.1)):
                points = bezier([lay(outline[0])] + [tuple(lay(p) for p in part) for part in outline[1:]], 12)[:-1]
                flat("plate", cut(points, [lay(p) for p in crack], side), depth, mat, (0, y, 0), parent=half, round=0.022)
            self.halves.append((half, side))
        mark = bezier([(23.9, 110.6), ((23.9, 103.8), (34.1, 103.8), (34.1, 110.1)), ((34.1, 114), (29, 114.5), (29, 118.4))], 10)
        self.mark = empty("mark", (0, -0.15, 0), self.shield)
        tube("mark", [(lay(p)[0], 0, lay(p)[1]) for p in mark], 1.8 * u, violet, parent=self.mark)
        ball("dot", 2.3 * u, violet, (0, 0, lay((29, 124.4))[1]), parent=self.mark, detail=16)
        self.shot.hold(self.mark)

    @staticmethod
    def trim(lid):
        """Keeps the lid's top half, so turning it lowers the lid over the eye."""
        import bmesh

        build = bmesh.new()
        build.from_mesh(lid.data)
        bmesh.ops.bisect_plane(build, geom=build.verts[:] + build.edges[:] + build.faces[:], plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_inner=True)
        build.to_mesh(lid.data)
        build.free()

    def pose(self, t):
        s, wide = self.size, 1 / math.sqrt(max(0.05, self.squash))
        self.root.location = self.at
        self.root.rotation_euler = (self.pitch, self.roll, self.yaw)
        self.root.scale = (s * wide, s * wide, s * self.squash)
        height = {"smug": 0.10, "sly": 0.30, "shocked": 0.95, "defeated": 0.02}[self.face]
        slant = {"smug": (0.08, 0.06), "sly": (0.28, -0.2), "shocked": (0, 0), "defeated": (-0.34, 0.34)}[self.face]
        for i, (eye, iris) in enumerate(zip(self.eyes, self.pupils)):
            grow = 1.12 if self.face == "shocked" else 1.0
            eye.scale = (grow, 1, grow)
            iris.location = (self.look[0] * 0.075, -0.075, self.look[1] * 0.075 - 0.02)
            small = 0.62 if self.face == "shocked" else 1.0
            iris.scale = (small, 1, small)
            lid = self.lids[i]
            lid.rotation_euler = (0, slant[i], 0)
            lid.location = (0, -0.012, height * 0.23)
        for name, parts in self.features.items():
            for part in parts:
                part.scale = (1, 1, 1) if name == self.face else (0, 0, 0)
        mouth = {"shocked": "gasp", "defeated": "wave"}.get(self.face, "laugh" if self.laugh > 0.4 else "grin")
        for name, part in self.mouths.items():
            part.scale = (1, 1, 1) if name == mouth else (0, 0, 0)
        self.fang.scale = (1, 1, 1) if mouth in ("grin", "laugh") else (0, 0, 0)
        self.hook.rotation_euler = (0, self.tail, 0)
        x, y, z = self.crown_home
        self.crown.location = (x - self.crown_up * 0.12, y, z + self.crown_up)
        self.crown.rotation_euler = (self.crown_spin * 0.8, -0.42 + self.crown_spin * 0.3, self.crown_spin)
        for i, (pivot, side) in enumerate(self.shoulders):
            pivot.rotation_euler = (0, -side * (0.7 + self.arms[i]), 0)
        self.shield.location = self.guard_at
        self.shield.scale = (self.guard * 1.25,) * 3
        self.shield.rotation_euler = (0, self.guard_roll, 0.15)
        apart = self.break_apart
        for half, side in self.halves:
            half.location = (side * apart * 1.3, -apart * 0.8, apart * 0.9 - apart * apart * 1.5)
            half.rotation_euler = (apart * 1.4, side * apart * 1.9, 0)
        self.mark.scale = (1, 1, 1) if apart < 0.01 else (0, 0, 0)


def cut(points, line, side):
    """The part of a closed outline on one side of a crack that runs top to bottom."""

    def at(z):
        for a, b in zip(line, line[1:]):
            if b[1] <= z <= a[1]:
                return a[0] + (b[0] - a[0]) * (a[1] - z) / max(1e-6, a[1] - b[1])
        return line[-1][0] if z < line[-1][1] else line[0][0]

    inside = [(x, z) for x, z in points if (x - at(z)) * side >= 0]
    top, bottom = max(z for _, z in points), min(z for _, z in points)
    zs = [z for _, z in points if abs(_ - at(z)) < 0.06]
    high = max(zs) if zs else top
    low = min(zs) if zs else bottom
    seam = [(at(high), high)] + [p for p in line if low < p[1] < high] + [(at(low), low)]
    # The outline runs one way round and the seam closes it.
    start = max(range(len(inside)), key=lambda i: math.dist(inside[i], inside[i - 1]))
    chain = inside[start:] + inside[:start]
    if math.dist(chain[-1], seam[0]) > math.dist(chain[-1], seam[-1]):
        seam.reverse()
    return chain + seam


__all__ = ["Zu", "Beep", "Noodle", "Otto", "Trickster", "BELTS", "UNIT"]
