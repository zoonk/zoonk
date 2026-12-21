"""The Zoonk 2.0 launch film. One function per shot, timed in beats, for both cuts and languages.

blender -b -noaudio -P film.py -- --lang en --cut wide --shot play --assets <folder> --out <folder>
  --still 1.5,3   only these beats, for a storyboard (`--shot cover --still 0` is the thumbnail)
  --scale 50      a smaller draft          --samples 16   EEVEE samples
"""

import argparse
import json
import math
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from kit import type as lettering  # noqa: E402
from kit.cast import BELTS, Beep, Noodle, Otto, Trickster, Zu  # noqa: E402
from kit.props import *  # noqa: E402, F403
from kit.stage import *  # noqa: E402, F403
from kit.stage import BEAT, FPS, Camera, Shot, backdrop, empty, light, quality, reset  # noqa: E402
from kit.type import Words, bolt, logo  # noqa: E402

B = BEAT
TAU = 2 * math.pi


class Set:
    """What every shot starts from: words, ground, light, camera, floating shapes, and whip pans in and out."""

    def __init__(self, options, beats, ground, scatter=True, glow=1.0, seed=3):
        self.wide = options.cut == "wide"
        self.words, self.assets, self.lang = options.words, Path(options.assets), options.lang
        self.shot = Shot(beats, "blue")
        self.ground = GROUNDS[ground] if isinstance(ground, str) else ground
        self.length = beats * B
        backdrop(self.ground)
        light(self.ground, glow)
        self.camera = Camera(40)
        self.shot.data.append((self.camera.data, "lens"))
        self.jolts = []
        tones = (self.ground[1], self.ground[3], self.ground[0], "#ffffff")
        self.scatter = Scatter(tones, seed) if scatter else None

    def pick(self, wide, tall):
        return wide if self.wide else tall

    def head(self, key, size, at, wide_key=None, align="center", width=None, parent=None):
        lines = self.words["head"][wide_key if wide_key and self.wide else key]
        colors = (self.ground[2], self.ground[3]) if len(lines) > 1 else (self.ground[2],)
        block = Words(lines, size, colors, align, parent=parent)
        block.root.location = at
        block.fit(width or self.pick(13.2, 7.9))
        return block

    def text(self, key):
        return self.words["text"][key]

    def screen(self, name, width, **more):
        return Card(self.assets / self.lang / f"{name}.png", width, **more)

    def jolt(self, when, force=1.0):
        self.jolts.append((when, force))

    def shoot(self, t, at, look, lens=40, roll=0.0, come=0, leave=0, up=0):
        """Aims the camera. `come` and `leave` whip it in and out: -1 from the left, 1 from the right."""
        x = z = 0.0
        for when, force in self.jolts:
            x += ring(t, when, 11, 9) * 0.012 * force
            z += ring(t, when, 13, 8) * 0.02 * force
        pan = 0.0
        if come:
            pan += -come * 1.0 * (1 - out_expo(clamp(t / 0.3)))
        if leave:
            pan += leave * 0.95 * in_cubic(clamp((t - (self.length - 0.17)) / 0.17))
        if not self.wide:
            # The vertical cut fills its narrow frame and keeps its words under the apps' own tabs.
            lens, look = lens * 1.16, (look[0], look[1], look[2] + 0.75)
        self.camera.data.lens = lens
        self.camera.put(at, look, roll, (x, z), pan)
        if self.scatter:
            self.scatter.drift(t)


def hop(t, start, end, height, a, b):
    """A jump from a to b: position, and how stretched the jumper is."""
    x = clamp((t - start) / (end - start))
    z = 4 * x * (1 - x) * height
    at = mix(a, b, x)
    return (at[0], at[1], at[2] + z)


def squash(t, *hits, force=1.0):
    """Squash on each landing, with a wobble back to normal."""
    value = 1.0
    for when in hits:
        value -= 0.42 * force * math.exp(-11 * (t - when)) * math.cos(TAU * 3.4 * (t - when)) if t >= when else 0
    return max(0.45, value)


def stretch(t, start, end, amount=0.2):
    """Taller in the air, fastest at both ends of the arc."""
    x = (t - start) / (end - start)
    return 1 + amount * abs(1 - 2 * x) if 0 < x < 1 else 1.0


def groove(who, t, beat=B, height=0.35, phase=0.0, sway=0.12):
    """Dances in place on every beat."""
    x = t / beat + phase
    up = abs(math.sin(math.pi * x))
    side = math.sin(math.pi * x)
    who.at = (who.at[0], who.at[1], who.at[2] + up * height)
    who.squash = 0.86 + 0.24 * up
    who.roll = side * sway
    who.tilt = -side * sway * 1.3
    who.arms = [1.3 + 0.9 * side, 1.3 - 0.9 * side]
    return up


def blinks(t, *when):
    return max([0.0] + [1 - abs((t - w) / 0.07) for w in when if abs(t - w) < 0.07])


# ---------- 1. Zu knocks on the screen from inside ----------


def knock(options):
    s = Set(options, 6, "blue", seed=12)
    zu = Zu(s.shot, "white")
    ask = s.head("ask", s.pick(1.75, 1.42), s.pick((0, 2.6, 6.0), (0, 1.5, 8.6)))
    ripple = [torus("ripple", 1, 0.035, material("ripple", "#ffffff", glow=1.3)) for _ in range(2)]
    mitt = ball("mitt", (0.27, 0.27, 0.3), material("zu-limb", "#3fcfa9"))
    dust = Shock()
    s.jolt(0.0, 0.9)
    s.jolt(B, 1.2)
    s.jolt(3 * B, 1.4)
    near, home = (0, s.pick(-8.0, -7.0), 0), (0, -3.4, 0)

    @s.shot.on
    def go(t):
        tap = max(math.exp(-13 * abs(t - w)) for w in (0.0, B))
        back = ramp(t, 1.9 * B, 3 * B)
        zu.at = hop(t, 1.9 * B, 3 * B, 2.6, near, home)
        zu.squash = squash(t, 3 * B) * stretch(t, 1.9 * B, 3 * B, 0.25)
        zu.pitch = -TAU * smooth(back) if 0 < back < 1 else 0
        zu.nod = 0.1 * tap - 0.25 * ramp(t, 3.2 * B, 3.6 * B)
        mitt.location = (s.pick(0.95, 0.36) - 0.1 * tap, near[1] - 1.45 - 0.22 * tap, s.pick(1.02, 0.78) + 0.1 * tap)
        away = 1 - smooth(ramp(t, 1.5 * B, 1.8 * B))
        mitt.scale = (away * (1 + 0.12 * tap), away * (1 - 0.25 * tap), away * (1 + 0.12 * tap))
        zu.face = "happy" if t < 0.5 * B else "wow" if t < 1.45 * B else "cheer" if t < 3.1 * B or t > 4 * B else "wow"
        zu.look = (0.1 * math.sin(t * 9), 0.1) if t < 3 * B else (0, 0.9)
        zu.blink = blinks(t, 0.45 * B, 3.6 * B)
        if t > 4 * B:
            groove(zu, t - 4 * B, height=0.9)
        zu.pose(t)
        for loop, when in zip(ripple, (0.0, B)):
            x = clamp((t - when) / 0.32)
            size = s.pick(0.2, 0.12) + s.pick(0.5, 0.22) * out_cubic(x)
            loop.location = (s.pick(0.85, 0.3), near[1] - 1.7, s.pick(1.1, 0.86))
            loop.scale = (size, size, 1 - x) if 0 <= t - when < 0.32 else (0, 0, 0)
        dust.hit(t, 3 * B, home)
        ask.land(t, 2.35 * B, 0.014)
        ask.bounce(t, B, 0.1, 4 * B)
        pull = smooth(ramp(t, 1.7 * B, 3.1 * B))
        at = mix((0, -11.45 if s.wide else -10.4, 1.42 if s.wide else 1.62), s.pick((0, -17.5, 2.6), (0, -19, 3.4)), pull)
        look = mix((0, 0, 1.42 if s.wide else 1.62), s.pick((0, 0, 3.35), (0, 0, 4.2)), pull)
        s.shoot(t, at, look, mix(s.pick(30, 34), 40, pull), 0.05 * math.sin(t * 5) * (1 - pull), leave=1)

    return s


# ---------- 2. Goals flip under Zu's feet ----------

GOAL_GROUNDS = ("purple", "mint", "peach", "night")


def goal(index):
    def build(options):
        s = Set(options, 2, GOAL_GROUNDS[index], seed=20 + index)
        width = s.pick(10.6, 7.1)
        crop = (0.014, 0.06, 0.986, 0.66)
        log = empty("log")
        cards = []
        for name, turn in ((index, 0), ((index - 1) % 4, 1)):
            side = empty("side", parent=log)
            card = s.screen(f"goal-{name}", width, crop=crop, depth=0.3, radius=0.36, parent=side)
            side.rotation_euler = (turn * math.pi / 2, 0, 0)
            cards.append(card)
        high = cards[0].height
        for card in cards:
            card.root.location = (0, -high / 2 + 0.15, -high / 2)
        box("core", (width - 0.25, high - 0.25, high - 0.25), material("card", "#f3f6ff", glow=0.25), parent=log, round=0.3)
        zu = Zu(s.shot, "white", 1.2)
        toys = goal_toys(s, index)
        pops = Confetti(26, seed=index + 4, size=0.14)
        base = s.pick(1.6, 2.6)
        flip = 0.26
        s.jolt(flip, 0.7)

        @s.shot.on
        def go(t):
            turn = 1 - out_back(clamp(t / flip), 1.4)
            log.rotation_euler = (-turn * math.pi / 2, 0, 0)
            log.location = (0, 0, base + 0.12 * ring(t, flip, 4, 8))
            top = high / 2 * (abs(math.cos(turn * math.pi / 2)) + abs(math.sin(turn * math.pi / 2)))
            zu.at = (0, 0.1, base + high / 2)
            zu.squash = 1.0
            zu.arms = [0.4, 0.4]
            if t < flip:
                x = t / flip
                zu.at = (0, 0.1, base + top + 0.9 * 4 * x * (1 - x))
                zu.squash = stretch(t, 0, flip, 0.2)
                zu.arms, zu.roll, zu.tilt = [2.0, 2.0], 0, 0
                zu.feet = [(0.2 * math.sin(t * 50), 0), (-0.2 * math.sin(t * 50), 0)]
                zu.face = "wow"
            else:
                zu.feet = [(0, 0), (0, 0)]
                zu.squash = squash(t, flip, force=0.8)
                zu.face = ("happy", "cheer", "happy", "wow")[index]
                zu.look = ((0.5, 0.5), (0, 0), (-0.5, 0.3), (0, 1))[index]
                if t > B:
                    groove(zu, t - B, height=0.55)
            zu.pose(t)
            toys(t)
            pops.burst(t, 0.12, (0, 1.6, base + 1), power=10, life=1.4)
            push = t / s.length
            s.shoot(t, s.pick((0, -17.6 + push, 3.4), (0, -19.2 + push, 4.2)), s.pick((0, 0, 3.55), (0, 0, 4.4)), 40, (0.02, -0.025, 0.03, -0.02)[index], come=1 if index == 0 else 0)

        return s

    return build


def goal_toys(s, index):
    """What each goal looks like as a toy, bursting up from behind the box."""
    x, z = s.pick(5.0, 2.6), s.pick(5.3, 8.2)
    if index == 0:
        left, right, extra = pencil(1.35), Tick(1.15).root, None
        spins = ((0, 0.5, 0), (0, -0.18, 0))
    elif index == 1:
        left = Bubble(s.text("hello"), s.pick(1.05, 0.72), tail=1).root
        globe = Earth()
        globe.front.rotation_euler = (0, 0, 0)
        right, extra = empty("globe"), None
        globe.root.parent, globe.root.scale = right, (s.pick(0.62, 0.5),) * 3
        spins = ((0, -0.1, 0), (0, 0.1, 0.4))
    elif index == 2:
        left, right, extra = Bars((150, 270, 420), 0.72, 1 / 150, 0.18, "#144af2").root, camera_toy(1.0), None
        right.scale = (0, 0, 0)
        right = magnifier(1.0)
        spins = ((0, 0, 0.15), (0, 0.4, 0))
    else:
        left, right, extra = hole(1.45), rocket(0.95)[0], None
        spins = ((0.42, 0.3, 0), (0, 0.6, 0))
    low = 2.4 if index == 1 else 1.5 if index == 2 else 0

    def move(t):
        for side, toy, spin, wait in ((-1, left, spins[0], 0.1), (1, right, spins[1], 0.2)):
            up = spring(t, wait, 2.6, 6.5)
            toy.location = (side * x, 1.8, z - low - (1 - up) * 5 + 0.22 * math.sin(t * 7 + side))
            toy.rotation_euler = (spin[0], spin[1] + 0.1 * math.sin(t * 6), spin[2] + (1 - up) * side * 2.5)
            toy.scale = (min(1.1, up),) * 3

    return move


def magnifier(size):
    root = empty("magnifier")
    torus("rim", 0.95 * size, 0.17 * size, material("rim-pink", "#ff5fa8", rough=0.2, coat=0.8), parent=root)
    ball("glass", (0.88 * size, 0.08, 0.88 * size), material("lens-clear", "#dff2ff", rough=0.03, coat=1, clear=0.35), parent=root)
    cylinder("handle", 0.17 * size, 1.25 * size, material("ink-handle", "#22242e", coat=0.6), (0.98 * size, 0, -0.98 * size), (0, -math.pi / 4, 0), root, 0.06)
    return root


# ---------- 3. The stomp ----------


def stomp(options):
    s = Set(options, 6, "blue", seed=31)
    hit = 2 * B
    zu = Zu(s.shot, "white", 1.12)
    button = Button(s.words["head"]["build"][0], s.pick(7.6, 6.9), 1.45)
    title = s.head("title", s.pick(3.1, 2.9), s.pick((1.5, 2.2, 6.05), (0, 1.6, 7.7)), "title1", width=s.pick(9.6, 7.6))
    mark = logo(s.pick(2.5, 1.9))
    bits, more, dust = Confetti(120, 7), Confetti(60, 8, size=0.13), Shock(puffs=14)
    s.jolt(hit, 3.2)
    top = 0.25 + 1.45

    @s.shot.on
    def go(t):
        push = 0.62 * (1 if t >= hit else 0) * math.exp(-5 * (t - hit)) * (1 + 0.3 * math.cos(30 * (t - hit))) if t >= hit else 0
        button.cap.location = (0, 0, 0.3 - push)
        land = (0, 0.1, top + 0.3 - push)
        if t < 0.45 * B:
            zu.at, zu.squash, zu.face = land, 1 - 0.42 * smooth(t / (0.45 * B)), "squeeze"
            zu.arms = [0.1, 0.1]
        elif t < hit:
            x = ramp(t, 0.45 * B, hit)
            # Up fast, a hang at the top, then straight down.
            zu.at = (0, 0.1, land[2] + s.pick(4.6, 6.6) * (1 - abs(2 * x - 1) ** 2.6))
            zu.squash = 1 + 0.28 * abs(1 - 2 * x)
            zu.roll = TAU * smooth(ramp(x, 0.15, 0.75))
            zu.face, zu.arms = ("wow" if x < 0.6 else "squeeze"), [2.1, 2.1]
        else:
            zu.at, zu.roll = land, 0
            zu.squash = squash(t, hit, force=1.25)
            zu.face, zu.arms = "cheer", [2.1, 2.1]
            zu.reach = [1.35, 1.35]
            if t > 3 * B:
                groove(zu, t - 3 * B, height=0.4)
        zu.pose(t)
        title.land(t, hit + 0.04, 0.02, drop=-2.4)
        title.bounce(t, B, 0.09, 4 * B)
        grow = spring(t, hit + 0.02, 2.8, 6)
        side = 1.5 - title.width * title.root.scale.x / 2 - 1.65
        mark.location = s.pick((side, 2.2, 7.05), (0, 1.6, 10.9))
        mark.scale = (grow,) * 3
        mark.rotation_euler = (0, 0.12 * math.sin(t * 6.7) + (1 - grow) * 2, 0)
        bits.burst(t, hit, (0, 1.6, top), power=20, spread=1.1)
        more.burst(t, hit + B, (0, 0, top + 1), power=15, spread=1.4)
        dust.hit(t, hit, (0, 0, 0.1), 11, 0.6)
        crane = smooth(ramp(t, 0.3 * B, 1.3 * B)) * (1 - smooth(ramp(t, 1.5 * B, hit)))
        kick = math.exp(-4 * (t - hit)) if t >= hit else 0
        at = s.pick((0, -17.8 - 1.6 * kick, 3.2), (0, -20.5 - 1.6 * kick, 4.6))
        look = s.pick((0, 0, 3.5 + crane * 1.6), (0, 0, 5.2 + crane * 1.4))
        s.shoot(t, at, look, 40, leave=1)

    return s


# ---------- 4. The plan ----------


def plan(options):
    s = Set(options, 8, "light", seed=42)
    zu = Zu(s.shot, "white")
    gap, rise = s.pick(2.75, 2.45), 0.34
    stops = []
    kinds = (None, "book", "book", "book", "work", "book", "work", "boss")
    for i, kind in enumerate(kinds):
        at = (i * gap, -0.5 + 0.75 * math.sin(i * 1.1), i * rise)
        step = empty("stop", at)
        face = cylinder("disc", 1.12, 0.5, material("disc", "#ffffff", rough=0.3, coat=0.5, tint=True, glow=0.18), (0, 0, 0.25), parent=step, round=0.12)
        s.shot.tints.add(face)
        cylinder("leg", 0.8, 9, material("leg", "#c8dbff", rough=0.5), (0, 0, -4.5), parent=step, round=0)
        toy = {"book": lambda: book(0.85), "work": lambda: dumbbell(0.95)}.get(kind, lambda: None)()
        stops.append((step, face, toy, at))
    boss = Trickster(s.shot, 0.8)
    card = s.screen("ready", s.pick(6.2, 5.4), crop=(0, 0, 1, 0.775), depth=0.36)
    first = s.head("plan", s.pick(1.95, 1.6), s.pick((11.4, 3.4, 7.9), (13.7, 1.8, 10.9)), width=s.pick(8.2, 6.6))
    for beat_index in range(1, 8):
        s.jolt(beat_index * B, 0.35)

    @s.shot.on
    def go(t):
        n = min(7, int(t / B))
        x = t / B - n
        for i, (step, face, toy, at) in enumerate(stops):
            up = spring(t, max(0.0, (i - 1.2) * 0.34 * B), 2.6, 7)
            dip = 0.22 * math.exp(-7 * (t - i * B)) if t >= i * B and i else 0
            step.location = (at[0], at[1], at[2] - (1 - up) * 7 - dip)
            done = t >= i * B and i > 0
            face.color = linear("#2f7bff" if done and i < 7 else "#8450f7" if i == 7 else "#ffffff")
            if toy:
                gone = ramp(t, i * B - 0.02, i * B + 0.16)
                size = (1 - gone) * min(1.15, up)
                toy.location = (at[0], at[1], step.location.z + 0.55 + 1.4 * out_cubic(gone) + 0.06 * math.sin(t * 8 + i))
                toy.rotation_euler = (0, 0, 5 * gone + 0.25 * math.sin(t * 4 + i))
                toy.scale = (size,) * 3
        here, there = stops[n][3], stops[min(7, n + 1)][3]
        lift = 0.5
        if n < 6:
            zu.at = hop(t, n * B + 0.1 * B, (n + 1) * B, 1.5, (here[0], here[1], here[2] + lift), (there[0], there[1], there[2] + lift))
            zu.squash = squash(t, n * B, force=0.7) * stretch(t, n * B + 0.1 * B, (n + 1) * B, 0.16)
            zu.yaw = 0.55
            zu.arms = [0.5 + 1.5 * math.sin(math.pi * x)] * 2
            zu.face = "cheer" if n % 2 else "happy"
            zu.look = (0.7, 0.1)
        else:
            # The last stop is taken.
            spot = stops[6][3]
            zu.at, zu.yaw = (spot[0], spot[1], spot[2] + lift), 0.45
            zu.squash = squash(t, 6 * B, 6.6 * B, force=0.6)
            zu.face, zu.look, zu.arms = "wow", (1, 0.3), [1.6, 1.6]
        zu.pose(t)
        up = spring(t, 6.3 * B, 2.4, 6)
        spot = stops[7][3]
        boss.at = (spot[0] + 0.1, spot[1], spot[2] + 0.4 - (1 - up) * 5)
        boss.face, boss.look, boss.yaw = "sly", (-0.9, 0), -0.25
        boss.tail = 0.15 * math.sin(t * 9)
        boss.laugh = 1 if t > 7 * B else 0
        boss.pose(t)
        lean = spring(t, 0.05, 2.2, 6)
        card.root.location = (s.pick(-0.9, 0.7), 3.4, s.pick(0.2, 3.0) - (1 - lean) * 8)
        card.root.rotation_euler = (-0.05, 0.05, 0.1)
        first.land(t, s.pick(3.7, 4.5) * B, 0.022, row_gap=0.42)
        first.bounce(t, B, 0.07, 6 * B)
        track = keys(t, *s.pick(((0, 0.8), (2.3 * B, 2.1), (6.2 * B, 14.2), (8 * B, 15.4)), ((0, 1.4), (1.3 * B, 2.2), (6.2 * B, 13.8), (8 * B, 15.1))))
        high = track / gap * rise
        s.shoot(t, s.pick((track - 1.2, -17.8, 4.2 + high * 0.6), (track - 0.8, -19.6, 5.2 + high * 0.6)), s.pick((track, 0, 3.0 + high), (track, 0, 4.0 + high)), 40, come=1, leave=1)

    return s


# ---------- 5. Learn by doing: six toys, one bar each ----------


def verb_card(s, name, wide_at, tall_at, width=(4.3, 3.7), turn=-0.22, **more):
    card = s.screen(name, s.pick(*width), **more)
    at = s.pick(wide_at, tall_at)

    def move(t, start=0.02):
        up = spring(t, start, 1.5, 11)
        card.root.location = (at[0], at[1], at[2] - (1 - up) * 9)
        card.root.rotation_euler = (-0.04, s.pick(0.05, 0.03) + 0.015 * math.sin(t * 5), s.pick(turn, turn * 0.5))

    return card, move


def play(options):
    s = Set(options, 4, "purple", seed=53)
    zu = Zu(s.shot, "white", 1.05)
    piano = Piano(s.pick(8.6, 7.4))
    piano.root.location = (s.pick(-2.2, 0), -0.8, 0)
    chord = ("0", "b1", "4")
    for name in chord:
        piano.dot(name)
    card, slide = verb_card(s, "lesson", (4.95, 1.9, 1.0), (0.0, 3.4, 2.6), (5.5, 5.6), crop=(0, 0.09, 1, 0.688))
    title = s.head("play", s.pick(1.9, 2.1), s.pick((-3.0, 3.2, 6.2), (0, 2.4, 9.3)))
    colors = ("#ff5fa8", "#ffd23e", "#acfff0", "#ff8a3d")
    notes = [note(0.62, colors[i % 4]) for i in range(9)]
    for i in range(4):
        s.jolt(i * B, 0.7)

    def spot(name):
        x, y, z = piano.top(name)
        return (piano.root.location.x + x, piano.root.location.y + y, z)

    route = [(spot("0")[0] - 3.5, -4, 3.5), spot("0"), spot("b1"), spot("4"), spot("4")]

    @s.shot.on
    def go(t):
        n = min(3, int(t / B))
        zu.at = hop(t, n * B + 0.08, (n + 1) * B, 1.3, route[n + 1], route[min(4, n + 2)]) if n < 3 else hop(t, 3 * B + 0.1, 4 * B, 1.5, route[3], route[4])
        zu.squash = squash(t, n * B) * stretch(t, n * B + 0.08, (n + 1) * B)
        zu.yaw = 0.25 + (TAU * smooth(ramp(t, 3.1 * B, 4 * B)) if n == 3 else 0)
        zu.arms = [0.5 + 1.6 * math.sin(math.pi * clamp(t / B - n))] * 2
        zu.face, zu.look = ("cheer" if n in (0, 3) else "happy"), (0.4, -0.4)
        zu.pose(t)
        for i, name in enumerate(chord):
            down = 1 if t >= i * B else 0
            piano.press(name, down * (0.75 + 0.6 * math.exp(-9 * (t - i * B))) if down else 0)
        for i, toy in enumerate(notes):
            start = (i % 3) * B + (3 * B if i >= 9 else 0) + (i // 3) * 0.09
            x = t - start
            home = spot(chord[i % 3])
            if x <= 0:
                toy.scale = (0, 0, 0)
                continue
            lane = (i // 3 - 1) * 1.5
            toy.location = (home[0] + lane * min(1, x * 1.6) + 0.25 * math.sin(x * 7 + i), home[1] + 0.8, home[2] + 0.8 + s.pick(3.4, 4.0) * out_cubic(clamp(x / 1.3)))
            toy.rotation_euler = (0, 0.35 * math.sin(x * 6 + i), 0.3)
            toy.scale = (spring(t, start, 3, 8) * (1 - ramp(x, 0.55, 1.0)),) * 3
        slide(t)
        title.land(t, 0.03)
        title.bounce(t, B, 0.1, B)
        push = t / s.length
        s.shoot(t, s.pick((0.6 - push, -17.8 + push * 1.4, 4.6), (0, -19.8 + push, 5.6)), s.pick((0.35, 0, 3.3), (0, 0, 4.7)), 40, -0.015, come=1, leave=1)

    return s


def balance(options):
    s = Set(options, 4, "peach", seed=64)
    zu = Zu(s.shot, "white", s.pick(0.95, 0.9))
    scale = Scale(arm=s.pick(3.2, 2.35))
    base = (s.pick(2.5, 0), -0.6, 0)
    scale.root.location = base
    # The card's own equation: 4x + 1 on the left, 2x + 7 on the right.
    left_load = [(sack(size=0.44), x, 0.1, z) for x, z in ((-1.05, 0), (-0.25, 0), (0.55, 0), (-0.65, 0.78))]
    left_load.append((crate(size=0.5), 1.25, 0.1, 0))
    right_load = [(sack(size=0.44), x, 0.1, 0) for x in (-1.15, -0.35)]
    right_load += [(crate(size=0.5), 0.45 + 0.52 * (n // 4), 0.1, 0.51 * (n % 4)) for n in range(7)]
    card, slide = verb_card(s, "balance", (-4.75, 1.9, 0.7), (0.0, 3.4, 3.2), (5.5, 5.4), 0.22, crop=(0, 0.09, 1, 0.588))
    title = s.head("balance", s.pick(1.75, 1.75), s.pick((2.7, 3.2, 6.55), (0, 2.4, 9.9)), width=s.pick(8.2, 7.6))
    tick = Tick(0.75)
    dust = Shock("#fff0d0")
    slam, leave, level = B, 2.1 * B, 2.9 * B
    s.jolt(slam, 1.8)
    s.jolt(level, 0.6)

    @s.shot.on
    def go(t):
        # Level, until Zu drops on one side. Zu hops to the middle and it's level again.
        tip = 0.03 * math.sin(t * 9) * (1 - ramp(t, 0, B))
        tip += keys(t, (slam, 0.0), (slam + 0.12, 0.36, out_cubic), (leave, 0.32), (leave + 0.3, 0.0, out_cubic))
        tip += 0.07 * ring(t, leave + 0.3, 2.4, 5)
        scale.tip(tip)
        left, right = scale.pan_at(-1, tip), scale.pan_at(1, tip)
        for n, (toy, x, y, z) in enumerate(left_load):
            u = clamp((t - slam) / (leave + 0.3 - slam))
            fly = 4 * u * (1 - u) * (2.2 + 0.5 * (n % 3))
            toy.location = (base[0] + left[0] + x, base[1] + y, left[2] + z + fly)
            toy.rotation_euler = (0, fly * (0.4 if n % 2 else -0.4), fly * 0.5)
        for toy, x, y, z in right_load:
            toy.location = (base[0] + right[0] + x, base[1] + y, right[2] + z)
        pan = (base[0] + right[0] - 0.1, base[1] - 1.0, right[2])
        top = (base[0], base[1] - 0.1, 2.95)
        if t < slam:
            zu.at = (pan[0], pan[1], pan[2] + 8.5 * (1 - in_cubic(ramp(t, 0.0, slam)) ** 0.7))
            zu.squash, zu.face, zu.arms = 1.22, "squeeze", [2.2, 2.2]
        elif t < leave:
            zu.at, zu.squash = pan, squash(t, slam)
            zu.face, zu.roll = "wow", 0.12 * math.sin(t * 15)
            zu.arms = [1.2 + 0.4 * math.sin(t * 22), 1.2 - 0.4 * math.sin(t * 22)]
        else:
            zu.at = hop(t, leave, level, 1.3, pan, top)
            zu.squash, zu.roll = squash(t, level) * stretch(t, leave, level), 0.1 * ring(t, level, 2.5, 5)
            zu.face, zu.arms = "cheer" if t > level else "happy", [1.5, 1.5]
        zu.look, zu.yaw = (-1, 0.5), -0.2
        zu.pose(t)
        dust.hit(t, slam, (pan[0], pan[1], pan[2] - 0.2), 2.6, 0.4)
        grow = spring(t, level + 0.05, 3, 7)
        tick.root.location = (base[0], base[1] - 1.0, 1.35)
        tick.root.scale = (grow,) * 3
        tick.root.rotation_euler = (0, (1 - grow) * 2, 0)
        slide(t)
        title.land(t, 0.03)
        push = t / s.length
        at = s.pick((-0.4 - push * 0.6, -17.8 + push * 1.2, 4.2), (0, -19.8 + push, 5.4))
        s.shoot(t, at, s.pick((0.1, 0, 3.75), (0, 0, 4.9)), 40, 0.02, come=1, leave=1)

    return s


# Where each layer is named (label, then the layer), from the planet's center.
PINS = (((2.4, 1.4), (1.55, 1.25)), ((2.75, 0.3), (1.25, 0.25)), ((2.4, -0.9), (0.15, -0.1)))


def open_earth(options):
    s = Set(options, 4, "blue", seed=75)
    zu = Zu(s.shot, "white", s.pick(0.88, 0.86))
    earth = Earth()
    whole = s.pick(0.84, 0.92)
    base = (s.pick(-0.6, 0.0), 0.0, s.pick(2.05, 2.7))
    earth.root.location = base
    card, slide = verb_card(s, "earth", (5.35, 2.2, 3.95), (-2.35, 3.4, 5.9), (4.6, 3.7), crop=(0, 0.085, 1, 0.415))
    title = s.head("open", s.pick(2.1, 2.0), s.pick((-4.95, 1.6, 6.0), (0, 2.4, 9.7)), width=s.pick(4.8, 7.6))
    pins = []
    for i, label in enumerate(s.text("layers")):
        pill = Bubble([label], s.pick(0.44, 0.38), "#0e1632", "#ffffff", tail=0)
        (x, z), (to_x, to_z) = PINS[i]
        x *= s.pick(1, 0.72)
        lead = tube("lead", [(x, -0.75, z), (to_x, -0.75, to_z)], 0.045, material("lead-line", "#ffffff", glow=0.6))
        dot = ball("dot", 0.13, material("lead-line", "#ffffff"), (to_x, -0.75, to_z), parent=lead, detail=16)
        pins.append((pill, lead, dot, x, z))
    s.jolt(B, 1.8)

    @s.shot.on
    def go(t):
        earth.spin.rotation_euler = (0, 0, -5.2 * (1 - out_cubic(ramp(t, 0, B))))
        crack = keys(t, (0, 0.0), (B, 0.0), (1.5 * B, 1.0, lambda x: out_back(x, 1.1))) if t < 1.5 * B else 1.0
        angle = -2.25 * crack
        hinge = -2.6
        earth.front.rotation_euler = (0, 0, angle)
        earth.front.location = (hinge - hinge * math.cos(angle), -hinge * math.sin(angle), 0)
        bump = whole * (1 + 0.05 * ring(t, B, 5, 7))
        earth.root.scale = (bump,) * 3
        pulse = 1 + (0.1 * abs(math.sin(math.pi * t / B)) if t > 1.5 * B else 0)
        earth.core.scale = (pulse,) * 3
        top = (base[0], base[1] + 0.35, base[2] + 2.55 * whole)
        if t < B:
            zu.at = (top[0], top[1], top[2] + 5.5 * (1 - in_cubic(ramp(t, 0.1, B))))
            zu.squash, zu.face, zu.arms = 1.2, "squeeze", [2.1, 2.1]
        else:
            zu.at, zu.squash = top, squash(t, B, force=1.1)
            zu.face, zu.look, zu.nod = "wow", (0, -1), 0.35
            zu.arms = [1.0, 1.0]
            if t > 3 * B:
                zu.face, zu.nod = "cheer", 0
                groove(zu, t - 3 * B, height=0.5)
        zu.pose(t)
        for i, (pill, lead, _, x, z) in enumerate(pins):
            grow = spring(t, (1.75 + i * 0.5) * B, 3, 8)
            pill.root.location = (base[0] + x + pill.width / 2 - 0.1, base[1] - 0.9, base[2] + z - pill.height / 2)
            pill.root.scale = (grow,) * 3
            lead.location = base
            lead.scale = (1, 1, 1) if grow > 0.5 else (0, 0, 0)
        slide(t)
        title.land(t, 0.03)
        push = smooth(ramp(t, B, 3.6 * B))
        s.shoot(t, s.pick((0.2, -17.4 + push * 1.6, 3.8), (0, -19.8 + push * 1.4, 5.2)), s.pick((0.0, 0, 3.7), (0, 0, 4.9)), 40, -0.02, come=1, leave=1)

    return s


def build_molecule(options):
    s = Set(options, 4, "light", seed=86)
    zu = Zu(s.shot, "white", s.pick(0.92, 1.0))
    size = s.pick(1.12, 0.86)
    toy = Molecule(size=size)
    base = (0, 0, s.pick(1.45, 3.1))
    toy.root.location = base
    title = s.head("build3", s.pick(2.0, 2.1), s.pick((0, 3.2, 6.6), (0, 2.0, 9.3)))
    sparks = Confetti(44, 11, ("#ffd23e", "#ffffff", "#144af2", "#ff4f55"), 0.13)
    gap = 2.75 * size
    s.jolt(B, 1.3)
    s.jolt(2 * B, 1.3)
    s.jolt(0.0, 0.5)

    @s.shot.on
    def go(t):
        for i, (atom_toy, when, side) in enumerate(((toy.atoms[0], B, -1), (toy.atoms[2], 2 * B, 1))):
            x = in_cubic(ramp(t, when - 0.9 * B, when))
            atom_toy.location = (side * (gap + (1 - x) * 11), 0, (1 - x) * 1.6 + 0.12 * ring(t, when, 5, 7))
            atom_toy.rotation_euler = (0, side * (1 - x) * 7, 0)
        toy.atoms[1].location = (0.1 * ring(t, B, 5, 7) - 0.1 * ring(t, 2 * B, 5, 7), 0, -(1 - spring(t, 0.0, 3, 8)) * 5)
        for (pair, side), when in zip(toy.bonds, (B, 2 * B)):
            grow = spring(t, when, 4, 9) if t > when else 0
            pair.location = (side * gap / 2, 0, 0)
            pair.scale = (gap, grow, grow) if grow else (0, 0, 0)
        # Zu rides the first oxygen in, then hops to the carbon and strikes a pose.
        ride = toy.atoms[0].location
        a = (ride.x, 0, base[2] + ride.z + 0.98 * size)
        b = (0, 0, base[2] + 1.1 * size)
        if t < 1.15 * B:
            zu.at, zu.face, zu.arms, zu.roll = a, "squeeze" if t < B else "wow", [1.9, 1.9], -0.25 * (1 - ramp(t, 0.8 * B, B))
            zu.squash = squash(t, B, force=0.6)
        else:
            zu.at = hop(t, 1.15 * B, 2 * B, 0.5, a, b)
            zu.squash, zu.roll = squash(t, 2 * B) * stretch(t, 1.15 * B, 2 * B), 0
            zu.face, zu.arms = "cheer", [2.0, 2.0]
            if t > 3 * B:
                groove(zu, t - 3 * B, height=0.45)
        zu.pose(t)
        sparks.burst(t, 2 * B, (0, -0.5, base[2] + 0.3), power=13, life=1.1)
        toy.root.rotation_euler = (0, 0.03 * math.sin(t * 5), 0.12 * math.sin(t * 2.4))
        title.land(t, 0.03)
        title.bounce(t, B, 0.1, 2 * B)
        s.shoot(t, s.pick((-0.5 + t * 0.5, -17.6, 3.0), (0, -19.8, 4.4)), s.pick((0, 0, 3.45), (0, 0, 4.6)), 40, 0.02, come=1, leave=1)

    return s


def solve(options):
    s = Set(options, 4, "purple", seed=97)
    values = (320, 400, 500) if s.lang == "en" else (500, 400, 300)
    zu = Zu(s.shot, "white", 0.95)
    bars = Bars(values, s.pick(1.95, 1.75), s.pick(1 / 205, 1 / 135), 0.3, "#19c7ab")
    base = (s.pick(3.0, 0), -0.4)
    bars.root.location = (*base, 0)
    card, slide = verb_card(s, "exam", (-4.3, 1.9, 1.1), (0.0, 3.6, 4.2), (6.4, 6.0), 0.2, crop=(0, 0.452, 1, 0.728))
    title = s.head("solve", s.pick(1.85, 1.95), s.pick((3.0, 3.2, 6.5), (0, 2.4, 9.9)), width=s.pick(8, 7.6))
    tick = Tick(s.pick(1.05, 0.68))
    bits = Confetti(50, 13)
    for i in range(4):
        s.jolt(i * B, 0.6)

    def spot(i):
        bar = bars.bars[i]
        return (base[0] + bar.location.x, base[1], bars.tops[i])

    @s.shot.on
    def go(t):
        for i in range(3):
            lift = spring(t, (i - 0.55) * B if i else -0.2, 2.8, 8)
            bars.rise(i, lift - (0.05 * math.exp(-8 * (t - i * B)) if t >= i * B else 0))
        n = min(3, int(t / B))
        here, there = spot(min(2, n)), spot(min(2, n + 1))
        if n < 2:
            zu.at = hop(t, n * B + 0.1, (n + 1) * B, 1.1, here, there)
            zu.squash = squash(t, n * B, force=0.8) * stretch(t, n * B + 0.1, (n + 1) * B)
        else:
            zu.at = hop(t, 2 * B + 0.12, 3 * B, 1.2, here, here)
            zu.squash = squash(t, n * B) * stretch(t, 2 * B + 0.12, 3 * B)
        zu.yaw = 0.3 if t < 2 * B else TAU * smooth(ramp(t, 2.2 * B, 2.95 * B))
        zu.arms = [0.4 + 1.7 * math.sin(math.pi * clamp(t / B - n))] * 2 if n < 3 else [2.0, 2.0]
        zu.face, zu.look = ("happy" if n < 2 else "cheer"), (0.8, 0.4)
        zu.pose(t)
        grow = spring(t, 3 * B, 3, 7)
        tick.root.location = s.pick((-1.35, -0.2, 3.0), (-3.2, 2.6, 6.1))
        tick.root.scale = (grow,) * 3
        bits.burst(t, 3 * B, (*spot(2)[:2], spot(2)[2] + 1), power=12)
        slide(t)
        title.land(t, 0.03)
        push = t / s.length
        s.shoot(t, s.pick((-0.4 + push * 0.8, -17.8 + push * 1.2, 4.0), (0, -19.8 + push, 5.2)), s.pick((0.1, 0, 3.7), (0, 0, 4.9)), 40, -0.02, come=1, leave=1)

    return s


def say(options):
    s = Set(options, 4, "mint", seed=108)
    zu = Zu(s.shot, "white", 1.25)
    base = (s.pick(-4.6, -1.7), -1.0, 0)
    card, slide = verb_card(s, "call", (4.6, 1.9, 2.05), (0.3, 3.0, 5.9), (5.9, 6.4), crop=(0, 0.09, 1, 0.318))
    title = s.head("say", s.pick(1.95, 2.1), s.pick((-4.4, 3.2, 6.4), (0, 2.4, 9.5)))
    hello = Bubble(s.text("hello"), s.pick(0.95, 0.85), tail=s.pick(1, 1))
    reply = Bubble(s.text("rent"), s.pick(0.62, 0.35), "#0e1632", "#ffffff", tail=-1)
    s.jolt(1.5 * B, 0.6)

    @s.shot.on
    def go(t):
        talk = 1.5 * B < t < 3.4 * B
        zu.at = base
        zu.yaw = 0.42
        zu.face = ("happy" if t < 1.3 * B else ("cheer" if int(t * 16) % 3 else "wow")) if talk or t < 1.5 * B else "cheer"
        zu.squash = 1 + (0.05 * math.sin(t * 40) if talk else 0) - (0.2 * math.exp(-10 * (t - 1.5 * B)) if t > 1.5 * B else 0) + (0.06 * smooth(ramp(t, B, 1.45 * B)) if t < 1.5 * B else 0)
        zu.nod = -0.12 if talk else 0
        zu.tilt = 0.1 * math.sin(t * 7)
        zu.look = (0.7, 0.4)
        zu.arms = [0.5, 1.5 + 0.4 * math.sin(t * 14)] if talk else [0.4, 0.6]
        if t < 0.35:
            zu.at = (base[0] - 6 * (1 - out_cubic(t / 0.35)), base[1], base[2])
        zu.pose(t)
        up = spring(t, 0.45 * B, 3, 7)
        hello.root.location = s.pick((-0.2, -0.6, 4.1), (1.8, -0.6, 3.5))
        hello.root.scale = (up,) * 3
        hello.root.rotation_euler = (0, -0.06 + 0.05 * math.sin(t * 6), 0)
        up = spring(t, 1.6 * B, 3, 7)
        reply.root.location = s.pick((0.45, -2.2, 0.65), (1.6, -2.2, 0.8))
        reply.root.scale = (up,) * 3
        reply.root.rotation_euler = (0, 0.05 + 0.03 * math.sin(t * 7), 0)
        slide(t)
        title.land(t, 0.03)
        title.bounce(t, B, 0.1, B)
        s.shoot(t, s.pick((0.3, -17.6 + t * 0.6, 3.6), (0, -19.8 + t * 0.5, 4.9)), s.pick((0.3, 0, 3.55), (0, 0, 4.75)), 40, 0.02, come=1, leave=1)

    return s


# ---------- 6. Stuck? Just ask. ----------


def stuck(options):
    s = Set(options, 8, "peach", seed=141)
    zu = Zu(s.shot, "white", s.pick(1.65, 1.5))
    toy = Molecule(size=s.pick(0.8, 0.62))
    asked, told = s.words["head"]["stuck"]
    spot_words = s.pick((-3.8, 2.4, 6.35), (0, 2.0, 9.9))
    first = Words([asked], s.pick(2.1, 2.0), (s.ground[2],)).fit(s.pick(6.8, 7.6))
    second = Words([told], s.pick(2.1, 2.0), (s.ground[3],)).fit(s.pick(6.8, 7.6))
    first.root.location = second.root.location = spot_words
    question = Bubble(s.text("ask"), s.pick(0.68, 0.56), "#0e1632", "#ffffff", tail=1)
    chat = s.screen("tutor", s.pick(7.3, 7.3), crop=(0, 0.09, 1, 0.33 if s.lang == "en" else 0.368), depth=0.4)
    spot = s.pick((4.1, -1.4, 0), (0.9, -1.6, 0))
    flash = Confetti(24, 21, ("#ffd23e", "#ffffff", "#ff8a3d"), 0.12)
    s.jolt(4 * B, 0.5)

    @s.shot.on
    def go(t):
        rise = spring(t, 1.4 * B, 2.2, 6)
        zu.at = (spot[0], spot[1], spot[2] - (1 - rise) * 5.5)
        idea = 3 * B
        zu.face = "think" if t < idea else "cheer" if t < 3.8 * B or t > 7 * B else "happy"
        zu.look = (-0.8, 0.9) if t < idea else (0, 0)
        zu.tilt = 0.22 * smooth(ramp(t, 1.6 * B, 2.2 * B)) * (1 - smooth(ramp(t, idea - 0.08, idea + 0.05)))
        zu.squash = squash(t, idea, force=0.55)
        zu.wink = 1 if 6.15 * B < t < 6.75 * B else 0
        zu.arms = [0.3, 0.3] if t < idea else [0.6, 2.1 + 0.25 * math.sin(t * 13)]
        zu.nod = 0.06 * math.sin(t * 11) if 4 * B < t < 6 * B else 0
        zu.pose(t)
        flash.burst(t, idea, (spot[0], spot[1] + 0.4, 4.4 if s.wide else 4.0), power=8, life=0.9)
        here = s.pick((-3.5, 0.2, 1.3), (0, 1.4, 7.85))
        toy.join(1)
        pulse = 0.5 + 0.5 * math.sin(t * TAU / B) if t > 4 * B else 0
        toy.root.location = here
        toy.root.rotation_euler = (0, 0.05 * math.sin(t * 3), 0.2 * math.sin(t * 1.8))
        grow = spring(t, 0.15, 2.6, 7)
        toy.root.scale = (grow * (1 if s.wide else 1 - smooth(ramp(t, 3.6 * B, 3.9 * B))),) * 3
        for pair, _ in toy.bonds:
            pair.scale = (pair.scale[0], 1 + pulse * 0.7, 1 + pulse * 0.35)
        ask = spring(t, 0.7 * B, 2.6, 9)
        away = 1 - smooth(ramp(t, 3.7 * B, 4 * B))
        question.root.location = s.pick((-2.9, -0.9, 3.05), (-1.1, -1.2, 4.35))
        question.root.scale = (ask * away,) * 3
        question.root.rotation_euler = (0, -0.04, 0)
        reply = spring(t, 3.75 * B, 1.4, 10)
        chat.root.location = s.pick((-3.5, 0.5, 2.75), (0, 0.6, 5.2))
        chat.root.location.z -= (1 - reply) * 13
        chat.root.rotation_euler = (-0.04, -0.03 + 0.012 * math.sin(t * 5), 0.12)
        first.land(t, 0.02, out=idea - 0.1)
        second.land(t, idea)
        second.bounce(t, B, 0.07, 5 * B)
        push = smooth(ramp(t, 0, s.length))
        s.shoot(t, s.pick((0, -17.6 + push * 1.2, 3.4), (0, -19.6 + push, 4.8)), s.pick((0.1, 0, 3.7), (0, 0, 4.9)), 40, come=1)

    return s


# ---------- 7. The boss ----------


def boss_enter(options):
    s = Set(options, 4, "night", glow=0.62, seed=119)
    boss = Trickster(s.shot, s.pick(2.05, 1.8))
    zu = Zu(s.shot, "white", 0.95)
    title = s.head("boss", s.pick(1.75, 1.6), s.pick((-3.75, 1.6, 5.5), (0, 0.5, 10.0)), width=s.pick(6.7, 7.8))
    dust = Shock("#b79cff", puffs=16)
    glare = lamp("glare", (-5, -7, 0.6), (3, 0, 4), 3, 420, "#ff5fc8")
    spot = s.pick((3.3, 0.8), (0.9, 1.0))
    s.jolt(0.0, 3.0)
    for k in range(4):
        s.jolt((1.5 + k * 0.5) * B, 0.9)

    @s.shot.on
    def go(t):
        boss.at = (*spot, 0)
        boss.squash = squash(t, 0.0, force=0.9)
        laughing = 1.5 * B < t < 3.4 * B
        shake = abs(math.sin(TAU * t / B)) if laughing else 0
        boss.squash += 0.07 * shake
        boss.laugh = shake > 0.35
        boss.face = "sly" if t < 1.3 * B or t > 3.5 * B else "smug"
        boss.look = (-0.9, -0.8)
        boss.yaw, boss.roll = -0.12, 0.05 * math.sin(t * 5)
        boss.tail = 0.16 * math.sin(t * 6) + 0.4 * ring(t, 0.0, 3, 4)
        boss.crown_up = 0.35 * shake + (0.9 * math.exp(-6 * t) * abs(math.sin(9 * t)))
        boss.guard_at = (-1.25, -1.0, 0.82 + 0.06 * math.sin(t * 6))
        boss.arms = [0.4, 0.6 + 0.4 * shake]
        boss.pose(t)
        home = s.pick((-3.4, -3.4, 0), (-2.0, -3.4, 0))
        jump = abs(math.sin(math.pi * clamp(t / 0.35))) * 1.1
        zu.at = (home[0], home[1], jump)
        zu.yaw = keys(t, (0, 0.0), (0.3 * B, 0.0), (0.7 * B, 2.3), (2.9 * B, 2.3), (3.3 * B, 0.25))
        zu.face = "wow" if t < 3.0 * B else "proud"
        zu.look = (1, 1) if t < 3.0 * B else (0, 0)
        zu.nod = -0.25 if 0.7 * B < t < 2.9 * B else 0
        zu.arms = [0.3 + 0.12 * math.sin(t * 40), 0.3 + 0.12 * math.sin(t * 40)] if t < 2.9 * B else [0.75, 0.75]
        zu.squash = squash(t, 3.3 * B, force=0.5)
        zu.pose(t)
        dust.hit(t, 0.0, (*spot, 0.1), 9, 0.7)
        title.land(t, 0.4 * B, 0.022, row_gap=0.12)
        title.bounce(t, B / 2 if laughing else B, 0.06, 1.5 * B)
        push = smooth(ramp(t, 0, 4 * B))
        at = s.pick((-0.8 + push * 0.8, -16.8 + push * 1.8, 1.5), (0, -20.2 + push * 1.4, 2.3))
        s.shoot(t, at, s.pick((0, 0, 3.9), (0, 0, 5.6)), 40, 0.03 - 0.05 * push)

    return s


def boss_fight(options):
    s = Set(options, 8, "night", glow=0.8, seed=130)
    boss = Trickster(s.shot, s.pick(1.75, 1.6))
    zu = Zu(s.shot, "white", 1.1)
    width = s.pick(6.2, 6.8)
    crop = (0, 0.19, 1, 0.8)
    before = s.screen("duel", width, crop=crop, depth=0.4)
    after = s.screen("duel-picked", width, crop=crop, depth=0.4)
    s.shot.hold(before.root)
    tick = Tick(0.55)
    bits, more, dust = Confetti(80, 31), Confetti(34, 33, ("#ffb921", "#fff0b8", "#ff63bd")), Shock("#acfff0", 14)
    strike = bolt(1.5)
    trail = [ball("trail", 0.17, material("trail", "#acfff0", glow=1.6), detail=16) for _ in range(9)]
    lamp("glare", (-5, -7, 1), (3, 0, 4), 3, 160, "#ff5fc8")
    kick, crack = 4 * B, 4.6 * B
    s.jolt(0.55 * B, 1.6)
    s.jolt(kick, 1.8)
    s.jolt(crack, 3.0)
    spot, slab = s.pick((3.7, 1.6), (1.2, 2.0)), s.pick((-4.1, 0.4, 0.75), (0, 0.2, 4.6))

    @s.shot.on
    def go(t):
        down = in_cubic(ramp(t, 0.0, 0.55 * B))
        slab_at = (slab[0], slab[1], slab[2] + (1 - down) * 11)
        picked = t >= kick
        lean = 0.05 * ring(t, 0.55 * B, 3, 6) - 0.16 * ring(t, kick, 3, 7)
        for card, on in ((before, not picked), (after, picked)):
            card.root.location = slab_at
            card.root.rotation_euler = (-0.05 + lean, 0.03, 0.12)
            card.root.scale = (1, 1, 1) if on else (0, 0, 0)
        answer = after.spot(0.91, 0.395)
        target = (slab[0] + answer[0], slab[1] + answer[1] - 0.2, slab[2] + answer[2])
        start = s.pick((-0.15, -2.8, 0), (-2.4, -3.4, 0))
        rest = s.pick((0.35, -2.6, 0), (-1.9, -3.0, 0))
        if t < 3.2 * B:
            zu.at, zu.face = start, "proud"
            zu.squash = 1 - 0.35 * smooth(ramp(t, 2.7 * B, 3.15 * B))
            zu.yaw, zu.arms = 0.5, [0.8, 0.8]
            zu.tilt = 0.12 * math.sin(t * 6)
            zu.face = "think" if B < t < 2.6 * B else "proud"
            zu.look = (0.6, 0.9)
        elif t < kick:
            zu.at = hop(t, 3.2 * B, kick, 1.6, start, (target[0], target[1] - 0.7, target[2] - 1.5))
            zu.face, zu.squash, zu.roll, zu.arms = "squeeze", 1.2, 0.5 * ramp(t, 3.2 * B, kick), [2.1, 2.1]
        else:
            zu.at = hop(t, kick, 5.1 * B, 2.2, (target[0], target[1] - 0.7, target[2] - 1.5), rest)
            zu.roll = TAU * smooth(ramp(t, kick, 5.0 * B)) if t < 5.1 * B else 0
            zu.squash = squash(t, 5.1 * B)
            zu.face, zu.yaw, zu.arms = "cheer", 0.1, [2.0, 2.0]
            if t > 6.3 * B:
                groove(zu, t - 6.3 * B, height=0.8)
        zu.pose(t)
        grow = spring(t, kick, 3.2, 7)
        tick.root.location = (target[0], target[1] - 0.12, target[2])
        tick.root.scale = (grow,) * 3
        # The right answer strikes: the logo's bolt, from the tick to the shield.
        end = (spot[0] - 1.6, spot[1] - 2.2, 1.7)
        x = ramp(t, kick, crack)
        strike.location = hop(t, kick, crack, 0.7, target, end)
        strike.rotation_euler = (0, 1.0 + 3 * x, 0)
        strike.scale = (0.5 + 0.9 * x,) * 3 if 0 < x < 1 else (0, 0, 0)
        for i, spark in enumerate(trail):
            when = kick + (crack - kick) * (i + 0.5) / 9
            fade = 1 - ramp(t, when, when + 0.22) if t >= when else 0
            spark.location = hop(when, kick, crack, 0.7, target, end)
            spark.scale = (fade,) * 3
        hit = t >= crack
        x = t - crack
        boss.at = (spot[0] + (0.9 * out_cubic(clamp(x / 0.35)) if hit else 0), spot[1], 0)
        boss.squash = squash(t, crack, force=1.0)
        boss.roll = 0.32 * ring(t, crack, 2.4, 4)
        boss.face = "smug" if not hit else "shocked" if x < 1.2 * B else "defeated"
        boss.look = (-0.9, 0) if x < 1.2 * B else (-0.6, -0.8)
        boss.laugh = 1 if 0.6 * B < t < 3.6 * B and int(t * 10) % 2 else 0
        boss.tail = 0.12 * math.sin(t * 7) + (1.1 * ring(t, crack, 3, 3) + 0.35 * smooth(ramp(t, crack, crack + 0.5)) if hit else 0)
        boss.arms = [0.3, 0.5] if not hit else [1.8, 1.8] if x < 1.1 * B else [0.0, 0.0]
        apart = clamp(x / 1.25) if hit else 0
        boss.break_apart = out_cubic(apart) * 1.5
        boss.guard = 1.0 if apart < 0.75 else 1 - smooth((apart - 0.75) / 0.25)
        boss.crown_up = 0.0
        boss.pose(t)
        # The crown leaves the boss, spins across and lands on Zu. It belongs to no one in this shot.
        cx, cy, cz = boss.crown_home
        worn = (boss.at[0] + cx * boss.size, boss.at[1] + cy * boss.size, (1.0 + cz) * boss.size * boss.squash)
        boss.crown.parent = None
        boss.crown.location = worn
        boss.crown.rotation_euler = (0, -0.42, 0)
        boss.crown.scale = (boss.size,) * 3
        if hit:
            land = 6 * B
            origin = (spot[0] + cx * boss.size, spot[1] + cy * boss.size, (1.0 + cz) * boss.size)
            head = (zu.at[0], zu.at[1], zu.at[2] + 2.42 * zu.squash * zu.size)
            u = ramp(t, crack, land)
            place = hop(t, crack, land, 3.2, origin, head)
            turn = (1 - u) * 9
            world = place if u < 1 else head
            boss.crown.location = world
            boss.crown.rotation_euler = (turn, turn * 0.6, turn * 0.8) if u < 1 else (0, zu.roll + zu.tilt - 0.1, 0)
            boss.crown.scale = (mix(boss.size, 1.15, u),) * 3
        bits.burst(t, crack, (spot[0] - 0.4, spot[1] + 1.4, 2.6), power=18)
        more.burst(t, 6 * B, (rest[0], rest[1] + s.pick(1.2, 4.6), 4.4), power=15)
        dust.hit(t, crack, (spot[0], spot[1], 0.1), 9, 0.6)
        push = smooth(ramp(t, crack, 7 * B))
        slow = math.exp(-5 * x) if hit else 0
        at = s.pick((0.2, -17.4 + push * 1.2 - slow, 2.8), (0, -20 + push * 1.2 - slow, 3.8))
        s.shoot(t, at, s.pick((0.2, 0, 3.4), (0, 0, 4.4)), 40, 0.02 * math.sin(t * 2))

    return s


# ---------- 8. Belts ----------

INK_ON, WHITE_ON = ("#0e1632", "#144af2"), ("#ffffff", "#acfff0")
BELT_RUN = (
    ("white", ("#0f3df0", "#4b8afa", *WHITE_ON)),
    ("yellow", ("#6d28d9", "#a978ff", *WHITE_ON)),
    ("orange", ("#0f3df0", "#4b8afa", *WHITE_ON)),
    ("green", ("#ffb800", "#ffe27a", *INK_ON)),
    ("blue", ("#ff7a1a", "#ffc48a", *WHITE_ON)),
    ("purple", ("#5fe0cd", "#d8fff5", *INK_ON)),
    ("red", ("#a9c6ff", "#f2f6ff", *INK_ON)),
    ("black", ("#ff4f9a", "#ffc2dd", *WHITE_ON)),
)


def belt(index):
    def build(options):
        name, ground = BELT_RUN[index]
        s = Set(options, 1, ground, scatter=False)
        size = s.pick(1.3, 1.45) + index * 0.04
        zu = Zu(s.shot, name, size)
        title = s.head("level", s.pick(1.75, 1.8), s.pick((0, 2.4, 6.45), (0, 1.8, 9.4)))
        hoop = cylinder("hoop", 1.0, 0.5, material(f"hoop:{name}", BELTS[name], rough=0.5, coat=0.2, glow=0.1), round=0.05)
        dust = Shock(ground[1], 12)
        bits = Confetti(90 if index == 7 else 20, 40 + index)
        s.jolt(0.0, 0.8 if index < 7 else 2.2)

        @s.shot.on
        def go(t):
            x = t / B
            last = index == 7
            up = 4 * x * (1 - x) if not last else 0
            zu.at = (0, -1.0, (1.1, 1.9, 1.1, 1.7)[index % 4] * up)
            hoop.location = (0, -1.0, 9.0 * (1 - out_cubic(clamp(x / 0.32))) + 0.44 * size)
            wide = 1.9 - 1.1 * out_cubic(clamp(x / 0.32))
            hoop.scale = (wide, wide, 1) if x < 0.3 else (0, 0, 0)
            turn = TAU * smooth(clamp(x)) if not last else 0.0
            # A new move for every belt: spin, flip, spin back, cartwheel.
            zu.yaw = (turn, 0, -turn, 0)[index % 4]
            zu.pitch = -turn if index % 4 == 1 else 0
            zu.roll = turn if index % 4 == 3 else 0
            zu.squash = squash(t, 0.0, force=0.9 if not last else 1.2) * (1 + 0.12 * up)
            zu.face = "proud" if last else "cheer"
            zu.arms = [0.75, 0.75] if last else [0.6 + 1.5 * up] * 2
            zu.pose(t)
            title.land(t + (1 if index else 0), 0.02)
            title.bounce(t, B, 0.12)
            dust.hit(t, 0.0, (0, -1, 0.05), 6, 0.4)
            bits.burst(t, 0.0, (0, 0.4, 0.6), power=20 if last else 12, life=1.2)
            push = (index + x) / 8
            s.shoot(t, s.pick((0, -17.8 + push * 1.5, 2.7), (0, -20 + push * 1.5, 3.6)), s.pick((0, 0, 3.6), (0, 0, 4.4)), 40, 0.02 * (1 if index % 2 else -1))

        return s

    return build


# ---------- 9. Everyone ----------


def party(options):
    s = Set(options, 8, "purple", scatter=False)
    zu = Zu(s.shot, "black", 1.1)
    crew = [Beep(s.shot, "green", 1.0), Noodle(s.shot, "yellow", 1.0), Otto(s.shot, "red", 1.0)]
    boss = Trickster(s.shot, 1.0)
    title = s.head("any", s.pick(1.95, 1.75), s.pick((0, 2.0, 6.9), (0, 2.0, 10.0)), "any1")
    spots = s.pick(((-2.8, 0.3), (2.75, 0.3), (-5.6, 0.8)), ((-2.35, 1.0), (2.35, 1.0), (-2.2, 3.4)))
    boss_at = s.pick((5.6, 1.0), (2.4, 3.6))
    ship, flame = rocket(0.9)
    toys = [
        (ship, 0, 0.9), (atom(0.95), 1, 1.0), (helix(0.8), 2, 1.0), (note(1.1, "#ffd23e"), 3, 1.0), (pencil(0.85), 4, 1.0),
        (flask(0.85), 5, 1.0), (hole(0.62), 6, 1.0), (camera_toy(0.85), 7, 1.0),
    ]
    rain = Confetti(90, 51)

    @s.shot.on
    def go(t):
        zu.at = (0, -1.4, 0)
        groove(zu, t, height=0.95)
        zu.face = "cheer"
        zu.yaw = TAU * smooth(ramp(t, 3.5 * B, 4.5 * B))
        zu.pose(t)
        for i, (who, spot) in enumerate(zip(crew, spots)):
            enter = spring(t, 0.05 + i * 0.12, 2.4, 6)
            who.at = (spot[0], spot[1], -(1 - enter) * 6)
            groove(who, t, height=0.6, phase=0.5 if i % 2 else 0)
            who.face = ("cheer", "happy", "wow")[(i + int(t / (2 * B))) % 3]
            who.look = (0.3 * math.sin(t * 3 + i), 0.3)
            who.yaw = 0.15 * (1 if spot[0] < 0 else -1)
            who.pose(t)
        enter = spring(t, 2.0 * B, 2.4, 6)
        up = abs(math.sin(math.pi * t / B))
        boss.at = (*boss_at, 0.35 * up - (1 - enter) * 7)
        boss.squash, boss.roll = 0.9 + 0.18 * up, 0.12 * math.sin(math.pi * t / B)
        boss.face, boss.laugh, boss.look = "smug", up > 0.5, (-0.6, -0.2)
        boss.tail, boss.crown_up = 0.25 * math.sin(math.pi * t / B), 0.25 * up
        boss.guard_at = (-1.12, -0.95, 0.72 + 0.1 * up)
        boss.pose(t)
        for toy, slot, size in toys:
            # Things to learn, hung over the cast in an arc.
            grow = spring(t, 0.1 + slot * 0.13, 2.6, 7)
            along = (slot + 0.5) / 8 * 2 - 1
            reach = s.pick(8.6, 4.6)
            high = s.pick(5.0, 7.2) - s.pick(1.3, 1.9) * along * along - s.pick(0.0, 1.7) * (slot % 2)
            toy.location = (along * reach, 4.6, high + 0.35 * math.sin(t * 6.7 + slot * 1.9))
            toy.rotation_euler = (0.25 * math.sin(t * 3 + slot), 0.35 * math.sin(t * 2.6 + slot * 2), 0.5 * math.sin(t * 2 + slot))
            toy.scale = (grow * size * s.pick(0.86, 0.78),) * 3
        flame.scale = (1, 1, 1 + 0.35 * math.sin(t * 60))
        rain.rain(t, 0.0, s.pick(18, 11), 5, s.pick(9, 13))
        title.land(t, 0.05)
        title.bounce(t, B, 0.13, B)
        push = smooth(ramp(t, 0, s.length))
        s.shoot(t, s.pick((-1.6 + 3.2 * push, -18.8 + push * 1.6, 3.4), (-0.8 + 1.6 * push, -21 + push * 1.6, 4.6)), s.pick((0, 0, 3.75), (0, 0, 5.4)), 40, 0.02 * math.sin(t * 1.7), leave=1)

    return s


# ---------- 10. What's your goal? ----------


def cta(options):
    s = Set(options, 16, "blue", seed=152)
    zu = Zu(s.shot, "black", s.pick(0.98, 0.95))
    crew = [Beep(s.shot, "green", s.pick(0.88, 0.86)), Noodle(s.shot, "yellow", s.pick(0.82, 0.86)), Otto(s.shot, "red", s.pick(0.82, 0.86))]
    boss = Trickster(s.shot, 0.8)
    title = s.head("cta", s.pick(1.8, 1.75), s.pick((0, 1.6, 6.7), (0, 1.2, 10.1)), "cta1", width=s.pick(12, 7.8))
    width = s.pick(8.4, 6.7)
    fields = [s.screen(f"goal-{name}", width, crop=(0.014, 0.06, 0.986, 0.94), depth=0.4, radius=0.42) for name in (4, 5, 6, 7, 8)]
    level = s.pick(2.95, 5.35)
    url = Words(s.words["head"]["url"], s.pick(1.12, 1.12), ("#ffffff",))
    mark = logo(s.pick(1.1, 1.2))
    free = Bubble(s.words["head"]["free"], s.pick(0.62, 0.6), "#10121e", "#ffffff", tail=0, style="head")
    gap = 0.4
    mark_width = s.pick(1.1, 1.2)
    row = mark_width + gap + url.width
    low = s.pick(0.7, 3.4)
    spots = s.pick(((-5.15, -0.9), (5.2, -0.9), (-7.1, 0.3), (7.05, 0.3)), ((-1.9, -1.6), (1.9, -1.6), (-3.4, 2.6), (3.4, 2.6)))
    bits = Confetti(80, 61)
    s.jolt(0.3, 0.9)
    s.jolt(2 * B, 0.9)
    s.jolt(12 * B, 1.8)

    @s.shot.on
    def go(t):
        drop = spring(t, 0.06, 2.0, 5.5)
        # The box keeps taking new goals, so the last picture never sits still.
        typed = 0 if t < 6 * B else min(4, 1 + int((t - 6 * B) / (1.5 * B)))
        since = t - (6 + 1.5 * (typed - 1)) * B if typed else 9
        for order, field in enumerate(fields):
            field.root.location = (0, 0, level + (1 - drop) * 9 + 0.12 * math.exp(-9 * since))
            field.root.rotation_euler = (-0.5 * math.exp(-13 * since), 0.012 * math.sin(t * 3.3), 0)
            field.root.scale = (1, 1, 1) if order == typed else (0, 0, 0)
        for i, (who, spot) in enumerate(zip((zu, *crew), spots)):
            enter = spring(t, (0.4 + i * 0.3) * B, 2.4, 6)
            who.at = (spot[0], spot[1], -(1 - enter) * 7)
            groove(who, t, height=0.5, phase=0.5 if i % 2 else 0)
            who.face = ("cheer", "happy", "cheer")[(i + int(t / (4 * B))) % 3]
            who.look = (0.5 if spot[0] < 0 else -0.5, 0.5)
            who.yaw = 0.25 if spot[0] < 0 else -0.25
            if t > 11.7 * B:
                who.face = "wow"
            who.pose(t)
        # One last look from the boss, on the final hit.
        peek = spring(t, 11.6 * B, 2.6, 7)
        edge = width / 2
        boss.at = (edge - 1.6 + s.pick(2.35, 1.8) * peek, 1.1, level + s.pick(0.55, 0.5))
        boss.roll = 0.32 * peek
        boss.face, boss.look, boss.laugh = "sly", (-0.9, -0.2), t > 12.2 * B
        boss.tail = 0.12 * math.sin(t * 7)
        boss.guard = 0.0
        boss.pose(t)
        boss.root.scale = (0, 0, 0) if t < 11.5 * B else boss.root.scale
        title.land(t, 0.05, 0.02)
        title.bounce(t, B, 0.06, 2 * B)
        pop, tag = spring(t, 2 * B, 2.8, 7), spring(t, 4 * B, 2.8, 7)
        mark.location = (-row / 2 + mark_width / 2, -0.9, low + 0.47)
        url.root.location = (row / 2 - url.width / 2, -0.9, low)
        # A sticker slapped on the corner of the goal box.
        free.root.location = s.pick((width / 2 - 1.05, -0.7, level - 0.7), (width / 2 - 1.5, -0.7, level - 0.85))
        free.root.rotation_euler = (0, -0.08 + (1 - tag) * 0.6, 0)
        mark.scale, free.root.scale = (pop,) * 3, (tag,) * 3
        url.land(t, 2 * B, 0.024)
        url.bounce(t, 2 * B, 0.06, 4 * B)
        bits.burst(t, 2 * B, (0, 1.4, 3), power=16)
        push = smooth(ramp(t, 0, s.length))
        s.shoot(t, s.pick((0, -18.2 + push * 0.7, 3.6), (0, -21.4 + push * 0.9, 5.0)), s.pick((0, 0, 3.75), (0, 0, 5.4)), 40, come=1)

    return s


# ---------- the still for a video's cover ----------


def cover(options):
    """Not in the cut: one frame that says "this is fun" at the size of a stamp."""
    s = Set(options, 1, "blue", scatter=False)
    zu = Zu(s.shot, "black", s.pick(2.0, 1.9))
    boss = Trickster(s.shot, s.pick(1.45, 1.35))
    s.head("any", s.pick(2.5, 2.05), s.pick((-3.9, 0.6, 5.0), (0, 1.0, 10.2)), width=s.pick(7.4, 7.6))
    toys = [note(1.0, "#ffd23e"), rocket(0.85)[0], atom(0.85), pencil(0.62)]
    spots = s.pick(((-6.3, 0, 0.7), (-4.1, 0, 1.8), (-1.8, 0, 1.55), (6.2, 3.0, 7.2)), ((-3.0, 1, 5.9), (3.0, 1, 7.0), (0.2, 2, 7.3), (-3.2, 2, 3.4)))
    for toy, spot, turn in zip(toys, spots, (0.2, 0.45, 0.2, 0.7)):
        toy.location, toy.rotation_euler = spot, (0, turn, 0)
    bits = Confetti(70, 71)

    @s.shot.on
    def go(t):
        zu.at, zu.yaw, zu.tilt = s.pick((2.9, -1.6, -0.2), (-0.9, -1.6, 0)), -0.12, -0.08
        zu.face, zu.arms, zu.reach = "cheer", [2.2, 2.2], [1.5, 1.5]
        zu.pose(0)
        boss.at, boss.roll, boss.yaw = s.pick((6.1, 1.8, 0.3), (2.3, 1.8, 0.2)), 0.1, -0.15
        boss.face, boss.look, boss.guard = "shocked", (-0.9, 0.1), 0.0
        boss.pose(0)
        bits.burst(0.55, 0.0, (1.0, 7.5, 2.5), power=22, spread=1.2)
        s.shoot(1.0, s.pick((0, -17.0, 3.2), (0, -19.6, 4.6)), s.pick((0, 0, 3.7), (0, 0, 4.8)), 40)

    return s


# ---------- the cut ----------

SCENES = {
    "knock": knock, "stomp": stomp, "plan": plan, "play": play, "balance": balance, "open": open_earth,
    "build": build_molecule, "solve": solve, "say": say, "stuck": stuck, "enter": boss_enter, "fight": boss_fight,
    "party": party, "cta": cta, "cover": cover,
    **{f"goal{i}": goal(i) for i in range(4)}, **{f"belt{i}": belt(i) for i in range(8)},
}

# The order and length of every shot, in beats. The sound mix reads the same file.
FILM = [(name, beats, SCENES[name]) for name, beats in json.loads((HERE / "cut.json").read_text())]


def timeline():
    """(name, first film frame, frame count) for each shot. Cuts round to the frame nearest the beat."""
    out, beat = [], 0
    for name, beats, _ in FILM:
        # Half up, like the renderer's Math.round. Python's own round would put some cuts a frame early.
        first, last = (int(edge * B * FPS + 0.5) for edge in (beat, beat + beats))
        out.append((name, first, last - first))
        beat += beats
    return out


def main():
    import time


    parser = argparse.ArgumentParser()
    parser.add_argument("--lang", default="en")
    parser.add_argument("--cut", default="wide", choices=("wide", "tall"))
    parser.add_argument("--shot", required=True)
    parser.add_argument("--assets", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--still")
    parser.add_argument("--part", default="0/1")
    parser.add_argument("--every", type=int, default=1)
    parser.add_argument("--scale", type=int, default=100)
    parser.add_argument("--samples", type=int, default=32)
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    options.words = json.loads((HERE / "words.json").read_text())[options.lang]
    lettering.load(Path(options.assets) / "outlines.json")
    out = Path(options.out)
    out.mkdir(parents=True, exist_ok=True)
    spans = {name: (first, count) for name, first, count in timeline()}
    for name in options.shot.split(","):
        begin = time.time()
        scene = reset()
        s = SCENES[name](options)
        first, count = spans.get(name, (0, 1))
        size = (3840, 2160) if options.cut == "wide" else (2160, 3840)
        quality(scene, *size, options.samples, not options.still, options.scale)
        if options.still:
            frames = [min(count - 1, round(float(b) * B * FPS)) for b in options.still.split(",")]
        else:
            part, parts = map(int, options.part.split("/"))
            frames = list(range(count))[part::parts][:: options.every]
        s.shot.record(0, count)
        for frame in frames:
            target = out / (f"{name}-{frame:03d}.png" if options.still else f"{first + frame:05d}.png")
            if target.exists() and not options.still:
                continue
            scene.frame_set(frame)
            scene.render.filepath = str(target)
            bpy.ops.render.render(write_still=True)
        print(f"SHOT {name} {len(frames)} frames {time.time() - begin:.1f}s", flush=True)


if __name__ == "__main__":
    main()
