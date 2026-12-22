"""The run itself: where every moving part is at every moment, worked out from physics.

Lengths are in centimeters and times in seconds. `x` runs along the table, `y` away from the camera, `z` up.
Nothing here needs Blender: `build.py` keys these motions and `cues.py` takes the sound's times from them.

Each stretch of rail is given how long the ball should take, and its slope follows from that: rolling without
slipping turns height into speed, so a hit lands on its beat without the ball ever cheating.
"""

import numpy as np

BEAT = 0.5
FPS = 24
BEATS = 68
LENGTH = BEATS * BEAT
G = 981.0
BALL = 1.0
RAIL = 0.2
GAUGE = 0.65
# The ball sits between two rails, so its center is this far over theirs.
SEAT = float(np.sqrt((BALL + RAIL) ** 2 - GAUGE**2))
# What rolling on rails costs, as the slope that keeps a ball at one speed.
DRAG = 0.012
STEP = 1 / 960
T = np.arange(0, LENGTH + STEP, STEP)
PLINTH = 33.0


def listed(frames=None, every=1):
    """Frame numbers from a range such as `0:240` or a list such as `0,204`. The whole film by default."""
    if frames and ":" not in frames:
        return [int(n) for n in frames.split(",")]
    first, last = (int(n) for n in frames.split(":")) if frames else (0, int(LENGTH * FPS))
    return list(range(first, last, every))


def smooth(u):
    u = np.clip(u, 0, 1)
    return u * u * (3 - 2 * u)


def spline(points, step=0.1):
    """A Catmull-Rom curve through the points, resampled evenly along its length."""
    p = np.array(points, float)
    if len(p) == 2:
        dense = np.linspace(p[0], p[1], 400)
    else:
        ends = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
        out = []
        for a, b, c, d in zip(ends, ends[1:], ends[2:], ends[3:]):
            # Centripetal knots never loop or overshoot.
            k = np.cumsum([0, *(np.linalg.norm(q - r) ** 0.5 for q, r in ((b, a), (c, b), (d, c)))])
            t = np.linspace(k[1], k[2], 200, endpoint=False)[:, None]
            a1 = (k[1] - t) / (k[1] - k[0]) * a + (t - k[0]) / (k[1] - k[0]) * b
            a2 = (k[2] - t) / (k[2] - k[1]) * b + (t - k[1]) / (k[2] - k[1]) * c
            a3 = (k[3] - t) / (k[3] - k[2]) * c + (t - k[2]) / (k[3] - k[2]) * d
            b1 = (k[2] - t) / (k[2] - k[0]) * a1 + (t - k[0]) / (k[2] - k[0]) * a2
            b2 = (k[3] - t) / (k[3] - k[1]) * a2 + (t - k[1]) / (k[3] - k[1]) * a3
            out.append((k[2] - t) / (k[2] - k[1]) * b1 + (t - k[1]) / (k[2] - k[1]) * b2)
        dense = np.vstack([*out, p[-1:]])
    size = np.r_[0, np.cumsum(np.linalg.norm(np.diff(dense, axis=0), axis=1))]
    even = np.linspace(0, size[-1], max(2, int(size[-1] / step)))
    return np.stack([np.interp(even, size, dense[:, i]) for i in range(dense.shape[1])], 1), even


class Roll:
    """A ball on a rail. `marks` are (distance along the rail, time) it has to pass, from the first to the last."""

    def __init__(self, plan, height, speed, marks):
        self.xy, self.s = spline(plan)
        length = self.s[-1]
        marks = [(length if s is None else s, t) for s, t in marks]
        self.start, self.end = marks[0][1], marks[-1][1]
        knots, speeds, slopes = [marks[0][1]], [speed], []
        for (s0, t0), (s1, t1) in zip(marks, marks[1:]):
            last = 2 * (s1 - s0) / (t1 - t0) - speeds[-1]
            pull = (last - speeds[-1]) / (t1 - t0)
            slopes.append(1.4 * pull / G + DRAG)
            knots.append(t1)
            speeds.append(last)
        if min(speeds) < 0:
            raise ValueError(f"This rail asks the ball to roll back: {speeds}")
        self.speeds = speeds
        self.marks = marks
        # Constant pull between two marks, so the rail between them is straight in height.
        fall = np.interp(self.s, [m[0] for m in marks], np.r_[0, np.cumsum([k * (b[0] - a[0]) for k, a, b in zip(slopes, marks, marks[1:])])])
        width = 25
        kernel = np.hanning(2 * width + 1)
        soft = np.convolve(np.pad(fall, width, "reflect", reflect_type="odd"), kernel / kernel.sum(), "valid")
        self.z = height - soft
        self.knots = np.array(knots)

    def distance(self, t):
        t = np.clip(t, self.start, self.end)
        i = np.clip(np.searchsorted(self.knots, t, "right") - 1, 0, len(self.knots) - 2)
        s0 = np.array([m[0] for m in self.marks])[i]
        v = np.array(self.speeds)
        u = t - self.knots[i]
        pull = (v[i + 1] - v[i]) / (self.knots[i + 1] - self.knots[i])
        return s0 + v[i] * u + pull * u * u / 2

    def at(self, t):
        s = self.distance(np.asarray(t, float))
        return np.stack([np.interp(s, self.s, self.xy[:, 0]), np.interp(s, self.s, self.xy[:, 1]), np.interp(s, self.s, self.z)], -1)

    def path(self):
        return np.column_stack([self.xy, self.z])


# When each thing happens, in beats.
PRESS = 3.0
LOOSE = 5.0
TOPPLE = 8.0
TOPPLED = 12.0
PAN = 22.0
TRIP = 23.0
NOTES = 28.0
TALK = 36.0
GATE = 44.0
TICKS = (46.0, 47.0, 48.0)
OPEN = 49.0
BELL = 52.0


# --- Dominoes -----------------------------------------------------------------------------------------------
TALL, THICK, WIDE, APART = 4.0, 0.62, 2.1, 1.95


def domino_line():
    """Three passes across the plinth, joined by two turns."""
    turn = 6.5
    line = [np.column_stack([np.linspace(27, 60, 200), np.full(200, -13.0)])]
    a = np.linspace(-np.pi / 2, np.pi / 2, 200)
    line.append(np.column_stack([60 + turn * np.cos(a), -6.5 + turn * np.sin(a)]))
    line.append(np.column_stack([np.linspace(60, 34, 200), np.zeros(200)]))
    line.append(np.column_stack([34 - turn * np.cos(a), 6.5 + turn * np.sin(a)]))
    line.append(np.column_stack([np.linspace(34, 69.5, 200), np.full(200, 13.0)]))
    p = np.vstack(line)
    size = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    count = int(round(size[-1] / APART)) + 1
    even = np.linspace(0, size[-1], count)
    spots = np.stack([np.interp(even, size, p[:, i]) for i in (0, 1)], 1)
    ahead = np.stack([np.interp(np.clip(even + 0.2, 0, size[-1]), size, p[:, i]) for i in (0, 1)], 1)
    behind = np.stack([np.interp(np.clip(even - 0.2, 0, size[-1]), size, p[:, i]) for i in (0, 1)], 1)
    way = ahead - behind
    return spots, np.arctan2(way[:, 1], way[:, 0]), size[-1] / (count - 1)


class Dominoes:
    """The front one falls; every one behind leans on the next, touching it and never passing through."""

    def __init__(self):
        self.spots, self.yaw, self.gap = domino_line()
        count = len(self.spots)
        bend = np.abs(np.angle(np.exp(1j * np.diff(self.yaw))))
        self.room = np.r_[THICK + WIDE / 2 * np.sin(bend), THICK]
        # The wave starts gently and settles to the speed dominoes this tall really run at.
        speed = 1 - 0.55 * np.exp(-np.arange(count - 1) / 5)
        wait = 1 / speed
        self.hits = TOPPLE * BEAT + np.r_[0, np.cumsum(wait)] / wait.sum() * (TOPPLED - TOPPLE) * BEAT
        self.speed = self.gap * (count - 1) / ((TOPPLED - TOPPLE) * BEAT)

    def lean(self, ahead, i):
        reach = (self.gap * np.cos(ahead) - self.room[i]) / TALL
        return ahead + np.arcsin(np.clip(reach, 0, 0.98))

    def angles(self, t):
        count = len(self.hits)
        out = np.zeros(count)
        if t <= self.hits[0]:
            return out
        front = min(np.searchsorted(self.hits, t, "right") - 1, count - 1)
        if front == count - 1:
            # The last one falls against the ball's stop and rests there.
            u = (t - self.hits[-1]) / 0.12
            out[-1] = self.rest() * min(u, 1) ** 1.6
        else:
            u = (t - self.hits[front]) / (self.hits[front + 1] - self.hits[front])
            out[front] = self.lean(0.0, front) * (0.7 * u + 0.3 * u * u)
        for i in range(front - 1, -1, -1):
            out[i] = self.lean(out[i + 1], i)
        return np.minimum(out, np.pi / 2 - 0.02)

    @staticmethod
    def rest():
        return 0.62


# --- The glass funnel ---------------------------------------------------------------------------------------
class Funnel:
    """A gravity well: the ball orbits faster and tighter until it drops down the middle."""

    center = np.array([98.0, 0.6])
    pull = 25.0
    cone = 0.24
    rim = 14.3
    throat = 1.7

    def __init__(self, enter, leave, speed, top):
        self.enter, self.leave, self.speed = enter, leave, speed
        self.lift = top + self.pull / self.rim - self.cone * self.rim
        low, high = 1e-4, 0.08
        for _ in range(40):
            self.drag = (low + high) / 2
            spent = self.solve()
            low, high = (self.drag, high) if spent > leave - enter else (low, self.drag)
        self.solve(True)

    def height(self, r):
        return self.lift - self.pull / r + self.cone * r

    def slope(self, r):
        return self.pull / r**2 + self.cone

    def solve(self, keep=False):
        k, dt = self.pull, STEP / 2
        r, f = self.rim, np.arccos(-self.side())
        # Enters along the rail, straight along the table.
        vr, vf = self.speed * np.cos(f), -self.speed * np.sin(f) / r
        track, t = [], 0.0
        while r > self.throat and t < 12:
            d1, d2 = self.slope(r), -2 * k / r**3
            pace = np.sqrt((1 + d1 * d1) * vr * vr + (r * vf) ** 2) + 1e-6
            press = G / np.sqrt(1 + d1 * d1) + (r * vf) ** 2 / r * d1 / np.sqrt(1 + d1 * d1)
            brake = self.drag * press / pace / 1.4
            ar = (r * vf * vf - G * d1 / 1.4 - d1 * d2 * vr * vr) / (1 + d1 * d1) - brake * vr
            af = -2 * vr * vf / r - brake * vf
            if keep:
                track.append((t, r, f, vr, vf))
            vr += ar * dt
            vf += af * dt
            r = min(r + vr * dt, self.rim + 0.15)
            f += vf * dt
            t += dt
        if keep:
            self.track = np.array(track)
        return t

    def side(self):
        """How far before the funnel's middle the ball comes over the rim, as a share of the radius."""
        return 0.46

    def at(self, t):
        u = np.clip(t - self.enter, 0, self.track[-1, 0])
        r, f = (np.interp(u, self.track[:, 0], self.track[:, i]) for i in (1, 2))
        return np.stack([self.center[0] + r * np.cos(f), self.center[1] + r * np.sin(f), self.height(r)], -1)

    def turns(self):
        """The times the ball passes the front of the funnel."""
        f = self.track[:, 2]
        laps = np.floor((f + np.pi / 2) / (2 * np.pi))
        return self.enter + self.track[1:, 0][np.diff(laps) != 0]


# --- Everything, in order -----------------------------------------------------------------------------------
class Run:
    def __init__(self):
        t = BEAT
        self.dominoes = Dominoes()

        # Ball one: from the phone to the first domino.
        first = self.dominoes.spots[0]
        self.one = Roll([(9.0, 0.5), (15, -1.5), (19.5, -8.5), (first[0] - THICK - BALL, first[1])], PLINTH + 3.5, 0.0, [(0, LOOSE * t), (None, TOPPLE * t)])

        # Ball two: the last domino pushes it into the funnel.
        last = self.dominoes.spots[-1]
        well = Funnel.center
        over = (well[0] - Funnel.rim * 0.46, well[1] + Funnel.rim * np.sqrt(1 - 0.46**2))
        begin = (last[0] + 0.35 + TALL * np.sin(0.42) + BALL * 0.8, last[1])
        kick = TOPPLED * t + 0.106
        plan = [begin, ((begin[0] + over[0]) / 2, over[1]), over]
        size = spline(plan)[1][-1]
        pace = 40.0
        self.two = Roll(plan, PLINTH + 2.9, 22.0, [(0, kick), (None, kick + size / pace)])
        into = self.two.at(self.two.end)
        self.pan_x, self.pan_y = 131.0, well[1]
        drop = 0.07
        # The chute under the funnel, then a short rail to the balance.
        self.fall, self.elbow = 0.09, 0.17
        ride = 0.8
        leave = PAN * t - drop - ride - self.elbow - self.fall
        self.funnel = Funnel(self.two.end, leave, self.two.speeds[-1], into[2])
        bottom = self.funnel.height(Funnel.throat)
        self.chute = (bottom - 3.0, 3.4)
        out = (well[0] + self.chute[1], well[1], self.chute[0] - self.chute[1])
        self.three = Roll([out[:2], (self.pan_x - 3.0, self.pan_y)], out[2], 38.0, [(0, leave + self.fall + self.elbow), (None, PAN * t - drop)])

        # The balance starts tipped, since one side weighs more, and the ball makes both sides equal.
        self.arm = 9.0
        self.hang = 10.0
        self.pivot = np.array([self.pan_x + self.arm, self.pan_y])
        self.tilt0 = np.radians(16)
        # What a pan's floor is under the beam's end, so the ball drops two centimeters onto it.
        self.level = self.three.z[-1] - BALL - G * drop**2 / 2 - self.arm * np.sin(self.tilt0)

        # Ball four: let go by the balance, over the piano's levers, past the tape and up to the exam's gate.
        start = self.pan_x + 2 * self.arm + 6.5
        speed = 16.8
        self.space = speed * t / 2
        self.keys = [start + speed * (NOTES - TRIP) * t / 2 + i * self.space for i in range(8)]
        y = 0.6
        self.play = self.keys[-1] + 34.0
        self.gate = self.play + 46.0
        self.four = Roll(
            [(start, y), (start + 30, y), (self.play, y), (self.play + 20, y - 2.5), (self.play + 40, y - 1.0), (self.gate, y)],
            19.5,
            0.0,
            [(0, TRIP * t), (self.keys[0] - start, NOTES * t), (self.keys[-1] - start, (NOTES + 3.5) * t), (self.play - start, TALK * t), (None, GATE * t)],
        )
        # Ball four again, once the gate is up: down the last rail to the bell.
        rest = self.four.at(self.four.end)
        self.five = Roll([(self.gate, y), (self.gate + 13, y - 0.5), (self.gate + 31, y - 3.5)], rest[2], 0.0, [(0, (OPEN + 0.12) * t), (None, BELL * t)])

    # Balls ---------------------------------------------------------------------------------------------------
    def ball_one(self, t):
        p = self.one.at(t)
        # It gives its push to the domino and settles back on the rail.
        u = np.maximum(t - self.one.end, 0)
        p[..., 0] -= 0.9 * (1 - np.exp(-u * 5))
        return p

    def beam(self, t):
        """The beam's turn. Positive lifts the pan the ball lands in."""
        u = np.asarray(t) - PAN * BEAT
        swing = np.exp(-1.25 * u) * (np.cos(5.6 * u) + 0.22 * np.sin(5.6 * u))
        return np.where(u < 0, self.tilt0, self.tilt0 * swing)

    def pan(self, t, side):
        """The floor of a pan: -1 is where the ball lands, 1 the side with the weights."""
        a = self.beam(t)
        x = self.pivot[0] + side * self.arm * np.cos(a)
        z = self.level - side * self.arm * np.sin(a)
        return np.stack([x, np.full_like(x, self.pivot[1]), z], -1)

    def ball_two(self, t):
        t = np.asarray(t, float)
        out = self.two.at(t)
        f = self.funnel
        orbit = (t >= f.enter) & (t < f.leave)
        out[orbit] = f.at(t[orbit])
        # Down the stem, still turning, then round the elbow.
        _, r0, f0, _, w0 = f.track[-1]
        stem = (t >= f.leave) & (t < f.leave + self.fall)
        u = (t[stem] - f.leave) / self.fall
        r = 0.45 + (r0 - 0.45) * (1 - u) ** 2
        a = f0 + w0 * self.fall * u
        z0 = f.height(r0)
        out[stem] = np.stack([f.center[0] + r * np.cos(a) * (1 - smooth((u - 0.6) / 0.4)), f.center[1] + r * np.sin(a) * (1 - smooth((u - 0.6) / 0.4)), z0 + (self.chute[0] - z0) * (0.6 * u + 0.4 * u * u)], -1)
        bend = (t >= f.leave + self.fall) & (t < self.three.start)
        a = (t[bend] - f.leave - self.fall) / self.elbow * np.pi / 2
        size = self.chute[1]
        out[bend] = np.stack([f.center[0] + size * (1 - np.cos(a)), np.full(a.shape, f.center[1]), self.chute[0] - size * np.sin(a)], -1)
        rail = (t >= self.three.start) & (t < self.three.end)
        out[rail] = self.three.at(t[rail])
        land = PAN * BEAT
        air = (t >= self.three.end) & (t < land)
        u = t[air] - self.three.end
        end, v = self.three.at(self.three.end), self.three.speeds[-1]
        out[air] = np.stack([end[0] + v * u, np.full(u.shape, end[1]), end[2] - G * u * u / 2], -1)
        rest = t >= land
        u = t[rest] - land
        side = (end[0] + v * (land - self.three.end) - self.pan(np.array([land]), -1)[0, 0]) * np.exp(-1.8 * u) * np.cos(8.5 * u)
        side += v / 8.5 * np.exp(-1.8 * u) * np.sin(8.5 * u) * 0.5
        floor = self.pan(t[rest], -1)
        hop = 0.22 * np.abs(np.sin(np.minimum(u, 0.16) / 0.08 * np.pi)) * np.exp(-u * 8)
        # The pan is a shallow bowl, so the ball rises a little as it rolls to its side.
        out[rest] = floor + np.stack([side, np.zeros_like(u), BALL + side**2 / 26 + hop], -1)
        return out

    def ball_three(self, t):
        t = np.asarray(t, float)
        out = self.four.at(t)
        # A short knock back from the gate.
        u = t - self.four.end
        held = (u >= 0) & (t < self.five.start)
        out[held, 0] -= 0.5 * np.abs(np.sin(np.minimum(u[held], 0.44) / 0.22 * np.pi)) * np.exp(-u[held] * 6)
        go = t >= self.five.start
        out[go] = self.five.at(t[go])
        after = t >= self.five.end
        u = t[after] - self.five.end
        way = self.five.at(self.five.end) - self.five.at(self.five.end - 0.02)
        way = way / np.linalg.norm(way)
        out[after] -= way * (2.4 * (1 - np.exp(-u * 3)))[:, None]
        return out

    # Parts ---------------------------------------------------------------------------------------------------
    def finger(self, t):
        """How far the finger is from the glass: 1 away, 0 touching, a little under 0 while it pushes the phone."""
        u = np.asarray(t) - PRESS * BEAT
        come = 1 - smooth((u + 0.42) / 0.42) ** 1.4
        push = np.where((u > 0) & (u < 0.34), -0.05 * np.sin(np.clip(u / 0.34, 0, 1) * np.pi), 0)
        back = smooth((u - 0.34) / 0.6) * 0.75
        return np.where(u < 0, come, push + back)

    @staticmethod
    def weight(t):
        """How far the steel weight still has to slide before it lands on the finger's tail."""
        touch = PRESS * BEAT - 0.42
        t = np.asarray(t, float)
        return np.where(t < touch, 10.0 * (1 - np.clip((t + 0.1) / (touch + 0.1), 0, 1) ** 1.25), 0)

    def nod(self, t):
        """The phone tips back in its cradle when it's pressed, which lets the ball go."""
        u = np.asarray(t) - PRESS * BEAT
        return np.where(u < 0, 0, np.radians(4) * (1 - np.exp(-u * 11) * np.cos(17 * u)))

    @staticmethod
    def flip(t, beat, quick=16.0, bounce=0.15):
        """A small part that snaps from one stop to the other."""
        u = np.asarray(t) - beat * BEAT
        done = 1 - np.exp(-quick * np.maximum(u, 0)) * (1 + quick * np.maximum(u, 0) * 0.6)
        return np.where(u < 0, 0, done + bounce * np.exp(-9 * np.maximum(u, 0)) * np.sin(np.minimum(np.maximum(u, 0) * 22, np.pi)))

    def strike(self, i):
        return (NOTES + i / 2) * BEAT

    def hammer(self, t, i):
        """0 at rest, 1 on the string."""
        u = np.asarray(t) - self.strike(i)
        rise = np.clip((u + 0.075) / 0.075, 0, 1) ** 1.7
        fall = 0.45 + 0.55 * np.exp(-np.maximum(u, 0) * 26)
        back = 1 - smooth((u - 0.32) / 0.3)
        return np.where(u < 0, rise, fall * back)

    def lever(self, t, x, roll):
        """How far a lever between the rails is pushed down, from the ball over it."""
        p = roll(np.asarray(t))
        return np.exp(-(((p[..., 0] - x) / 0.95) ** 4))

    def paddles(self, t, x, reach):
        """A wheel over the rail: the ball pushes one blade along, then the wheel runs on by itself."""
        t = np.asarray(t, float)
        push = np.arcsin(np.clip((self.four.at(t)[:, 0] + BALL - x) / reach, 0, np.sin(0.72)))
        free = int(np.argmax(push >= 0.72 - 1e-3))
        speed = (push[free] - push[free - 2]) / (t[free] - t[free - 2])
        u = np.maximum(t - t[free], 0)
        return np.where(t < t[free], push, 0.72 + speed * 1.4 * (1 - np.exp(-u / 1.4)))

    def reels(self, t):
        """The reels' turn, in radians: they spin up when the key goes down and keep going."""
        u = np.maximum(np.asarray(t) - TALK * BEAT, 0)
        return -3.4 * (u - 0.25 * (1 - np.exp(-u / 0.25)))

    def dial(self, t):
        """The lock's number wheel, in numbers: it starts on a blank and clicks round to the answer."""
        out = np.zeros_like(np.asarray(t, float))
        for beat in TICKS:
            out = out + self.flip(t, beat - 0.12, 38, 0.12)
        return out

    def lift(self, t):
        return self.flip(t, OPEN, 22, 0.12)

    def swing(self, t):
        """The bell on its hanger, in radians."""
        u = np.maximum(np.asarray(t) - BELL * BEAT, 0)
        return np.radians(13) * np.exp(-0.7 * u) * np.sin(6.8 * u)


if __name__ == "__main__":
    run = Run()
    print("dominoes", len(run.dominoes.hits), "at", round(run.dominoes.speed), "cm/s; first lean", np.degrees(run.dominoes.angles(40)[[0, 20, -2, -1]]).round())
    print("ball two in", run.two.end, run.two.speeds, "leaves", run.funnel.leave, "drag", round(run.funnel.drag, 5), "laps", len(run.funnel.turns()))
    print("funnel top", run.funnel.height(14.3), "throat", run.funnel.height(1.7), "chute", run.chute)
    for name in ("one", "two", "three", "four", "five"):
        r = getattr(run, name)
        print(name, "from", r.path()[0].round(1), "to", r.path()[-1].round(1), "speeds", np.round(r.speeds, 1), "time", round(r.start, 2), round(r.end, 2))
    print("pan", run.pan(np.array([0.0, 20.0]), -1), "keys", np.round(run.keys, 1), "play", run.play, "gate", run.gate)
    for ball in (run.ball_one, run.ball_two, run.ball_three):
        p = ball(T)
        jump = np.linalg.norm(np.diff(p, axis=0), axis=1) / STEP
        i = int(jump.argmax())
        print(ball.__name__, "top speed", round(jump[i]), "cm/s at beat", round(T[i] / BEAT, 2))
