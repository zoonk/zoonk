"""The same video on a tall frame, for Reels and TikTok: same scenes, voices, music and times.

It isn't a crop. A scene still draws on the stage, and the parts that matter are cut out of it, enlarged and put one
over the other. `VERTICAL`, in `scenes.py`, says which parts, and from when.
"""

import sys

import skia

import draw
from layer import HEIGHT, WIDTH, Layer, broken
from video import Video

WIDE, TALL = 1080, 1920
# The apps put the profile, the buttons and the post's text over the rest of the frame.
ROOM = 70, 262, 1010, 1244
CREDIT, CAPTION, MARK = 1286, 1310, 96
ACROSS, DOWN = 24, 40
LARGEST = 1.75
# In a 3D scene, the most of the room that the words over or under the picture take.
WORDS = 0.38
MOVE, TURN = 0.34, 0.6


class Shot:
    """What the tall frame shows from one moment on."""

    def __init__(self, asked, start, end):
        self.start, self.end = start, end
        asked = asked if isinstance(asked, dict) else {"above": asked}
        self.above, self.below, self.look = (asked.get(name, []) for name in ("above", "below", "look"))

    def place(self, top):
        """Finds the room for every part, under headlines that end at `top`."""
        left, _, right, bottom = ROOM
        if not self.look:
            self.parts = _stacked(self.above, (left, top, right, bottom))
            return
        most = (bottom - ROOM[1]) * WORDS
        above, below = _stacked(self.above, (left, top, right, top + most)), []
        if above:
            higher = min(y for _, _, y, _ in above) - top
            above = [(box, x, y - higher, scale) for box, x, y, scale in above]
            top = _low(above) + DOWN
        if self.below:
            below = _stacked(self.below, (left, bottom - most, right, bottom))
            lower = bottom - _low(below)
            below = [(box, x, y + lower, scale) for box, x, y, scale in below]
            bottom = min(y for _, _, y, _ in below) - DOWN
        self.parts = above + below
        x0, y0, x1, y1 = self.look
        scale = min((right - left + 40) / (x1 - x0), (bottom - top) / (y1 - y0))
        self.camera = (WIDE - scale * (x0 + x1)) / 2, (top + bottom - scale * (y0 + y1)) / 2, scale


def _low(parts):
    return max(y + (box[3] - box[1]) * scale for box, _, y, scale in parts)


def _stacked(rows, room):
    """Each box with its left, top and scale: every row as large as it fits, all smaller together when too tall."""
    if not rows:
        return []
    left, top, right, bottom = room
    widths = [sum(x1 - x0 for x0, _, x1, _ in row) + ACROSS * (len(row) - 1) for row in rows]
    heights = [max(y1 - y0 for _, y0, _, y1 in row) for row in rows]
    scales = [min(LARGEST, (right - left) / width) for width in widths]
    free, high = bottom - top - DOWN * (len(rows) - 1), LARGEST
    tall = lambda most: sum(min(scale, most) * height for scale, height in zip(scales, heights))
    if tall(high) > free:
        low = 0
        for _ in range(30):
            middle = (low + high) / 2
            low, high = (low, middle) if tall(middle) > free else (middle, high)
        high = low
    scales = [min(scale, high) for scale in scales]
    gap = min(90, DOWN + (free - tall(high)) / (len(rows) + 1))
    y, placed = (top + bottom - tall(high) - gap * (len(rows) - 1)) / 2, []
    for row, width, height, scale in zip(rows, widths, heights, scales):
        x = (left + right - width * scale) / 2
        for box in row:
            placed.append((box, x, y + (height - box[3] + box[1]) / 2 * scale, scale))
            x += (box[2] - box[0] + ACROSS) * scale
        y += height * scale + gap
    return placed


def _shared(a, b):
    return max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))


def _windows(shot, before, t):
    """Each part's box, scale, and where the stage's corner goes. A part slides from where the last shot had it."""
    moved = draw.ease((t - shot.start) / MOVE) if before else 1
    for box, x, y, scale in shot.parts:
        x, y = x - box[0] * scale, y - box[1] * scale
        old = max(before.parts, key=lambda part: _shared(box, part[0]), default=None) if moved < 1 else None
        if old and _shared(box, old[0]):
            was, old_x, old_y, old_scale = old
            x = draw.between(old_x - was[0] * old_scale, x, moved)
            y = draw.between(old_y - was[1] * old_scale, y, moved)
            scale = draw.between(old_scale, scale, moved)
        yield box, x, y, scale


def _around(windows, point):
    """The window that shows a point, if any."""
    inside = lambda box: box[0] <= point.x() <= box[2] and box[1] <= point.y() <= box[3]
    return [window for window in windows if inside(window[0])][:1]


def _ink(layer):
    """The box around everything a scene draws on its backdrop."""
    small = skia.Surface(WIDTH // 8, HEIGHT // 8)
    canvas = small.getCanvas()
    canvas.clear(0)
    canvas.scale(1 / 8, 1 / 8)
    for kind, what in layer.items:
        if kind == "pieces":
            canvas.drawPicture(what)
    drawn = small.makeImageSnapshot().toarray()[..., 3] > 40
    across, down = drawn.any(0).nonzero()[0], drawn.any(1).nonzero()[0]
    return (across[0] * 8, down[0] * 8, across[-1] * 8 + 8, down[-1] * 8 + 8) if len(across) else None


class Vertical(Video):
    size = WIDE, TALL
    name = "vertical"
    burnt = True

    def __init__(self, folder, recorded=True):
        super().__init__(folder, recorded)
        self.top = getattr(self.style, "TALL_TOP", ROOM[1])
        if unknown := set(self.drawn.get("VERTICAL", {})) - set(self.names):
            sys.exit(f"VERTICAL in scenes.py names no scene of this video: {', '.join(sorted(unknown))}")
        self.shots, self.captions = {}, list(self._captions())

    def _layer(self, name, t, region=(0, 0, WIDTH, HEIGHT), zoom=0.1):
        run, at = self.scenes[name]
        layer = Layer(region, zoom, (ROOM[0], self.top, ROOM[2], ROOM[3]))
        run(layer, t, at)
        return layer.finish()

    def _shots(self, name):
        """A scene's shots, each placed under the headlines that are up while it lasts."""
        if name in self.shots:
            return self.shots[name]
        at, length = self.scenes[name][1], self.ends[name] - self.starts[name]
        asked = self.drawn.get("VERTICAL", {}).get(name, {})
        moment = lambda when: at(*when) if isinstance(when, tuple) else at(when) if isinstance(when, str) else when
        starts = sorted(((moment(when), shot) for when, shot in asked.items()), key=lambda each: each[0])
        if not starts or starts[0][0] > 0:
            starts.insert(0, (0, []))
        ends = [start for start, _ in starts[1:]] + [length]
        shots = [Shot(shot, start, end) for (start, shot), end in zip(starts, ends)]
        for shot in shots:
            seen = [self._layer(name, draw.between(shot.start, shot.end, i / 6)) for i in range(1, 6)]
            if any(kind == "solid" for layer in seen for kind, _ in layer.items):
                shot.look = shot.look or (0, 0, WIDTH, HEIGHT)
            elif not shot.above:
                inks = [ink for ink in map(_ink, seen) if ink]
                if inks:
                    shot.above = [[tuple(pick(side) for pick, side in zip((min, min, max, max), zip(*inks)))]]
            shot.place(max(layer.headlines_end for layer in seen))
        self.shots[name] = shots
        return shots

    def _scene(self, canvas, name, moment):
        t, shots = moment - self.starts[name], self._shots(name)
        index = max((i for i, shot in enumerate(shots) if shot.start <= t + 1e-6), default=0)
        shot, before = shots[index], shots[index - 1] if index else None
        camera, region = None, (0, 0, WIDTH, HEIGHT)
        if shot.look:
            camera = shot.camera
            if before and before.look:
                turned = draw.ease((t - shot.start) / TURN)
                camera = [draw.between(old, new, turned) for old, new in zip(before.camera, camera)]
            x, y, scale = camera
            region = -x / scale, -y / scale, WIDE / scale, TALL / scale
        layer = self._layer(name, t, region, min(1, abs(canvas.getTotalMatrix().getScaleX()) or 1))
        windows = list(_windows(shot, before, t))
        boxes = [window[0] for window in windows]
        solid = False
        canvas.save()
        self._push(canvas, name, moment)
        for kind, what in layer.items:
            if kind == "backdrop":
                arriving = what(canvas)
                if arriving:
                    canvas.clipPath(arriving, skia.ClipOp.kIntersect, True)
                continue
            if kind == "solid":
                solid = True
                self._behind(canvas, camera, lambda: canvas.drawImageRect(*what, draw.SMOOTH))
                continue
            shown = windows
            if kind == "moving":
                what, point = what
                shown = _around(windows, point)
            if solid and not (kind == "moving" and shown):
                self._behind(canvas, camera, lambda: canvas.drawPicture(what), boxes)
            for box, x, y, scale in shown:
                canvas.save()
                canvas.translate(x, y)
                canvas.scale(scale, scale)
                if kind != "moving":
                    canvas.clipRect(skia.Rect.MakeLTRB(*box))
                canvas.drawPicture(what)
                canvas.restore()
        canvas.drawPicture(layer.headlines)
        for tool, point in layer.held:
            for _, x, y, scale in _around(windows, point):
                canvas.save()
                canvas.translate(x + point.x() * scale, y + point.y() * scale)
                canvas.scale(scale, scale)
                tool(canvas)
                canvas.restore()
        canvas.restore()
        self._credits(canvas, layer.credits)

    def _behind(self, canvas, camera, run, boxes=()):
        """The 3D picture, and the labels that point at it. The words in a box are left out, since they go elsewhere."""
        x, y, scale = camera
        canvas.save()
        canvas.translate(x, y)
        canvas.scale(scale, scale)
        for box in boxes:
            canvas.clipRect(skia.Rect.MakeLTRB(*box), skia.ClipOp.kDifference)
        run()
        canvas.restore()

    def _credits(self, canvas, words):
        if not words:
            return
        line = " · ".join(dict.fromkeys(words))
        size = 30 * min(1, 880 / draw.text_width(line, 30, 600))
        width = draw.text_width(line, size, 600) + 32
        draw.rounded(canvas, (WIDE - width) / 2, CREDIT - size * 1.08, width, size * 1.5, 10, "#FFFFFF", 0.72)
        draw.text(canvas, WIDE / 2, CREDIT, line, size, "#1B1C22", 600, "center")

    def _captions(self):
        """What's said, in pieces of two short lines: when each starts and ends, and its words with their times."""
        for i, line in enumerate(self.lines):
            begins, ends = self.said[line["id"]]
            after = self.said[self.lines[i + 1]["id"]][0] if i + 1 < len(self.lines) else self.length
            words = line.get("caption", line["say"]).split()
            letters = sum(map(len, words)) + len(words) - 1
            said, now = [], 0
            for word in words:
                said.append((word, begins + (ends - begins) * now / letters))
                now += len(word) + 1
            pieces = [[]]
            for word, when in said:
                so_far = " ".join(each for each, _ in pieces[-1])
                stopped = so_far.rstrip("”\"’'")[-1:]
                enough = {",": 30, **dict.fromkeys(".!?:;", 16)}.get(stopped, 46 - len(word))
                if len(so_far) >= min(enough, 46 - len(word)):
                    pieces.append([])
                pieces[-1].append((word, when))
            if len(pieces) > 1 and len(" ".join(each for each, _ in pieces[-1])) < 12:
                last = pieces.pop()
                pieces[-1] += last
            starts = [piece[0][1] - 0.04 for piece in pieces]
            yield from zip(starts, [*starts[1:], min(ends + 0.45, after - 0.04)], pieces)

    def _over(self, canvas, moment):
        width = draw.text_width(draw.MARK, 36, 600)
        draw.rounded(canvas, (WIDE - width) / 2 - 22, MARK, width + 44, 58, 29, "#121216", 0.55)
        draw.text(canvas, WIDE / 2, MARK + 41, draw.MARK, 36, "white", 600, "center", 0.95)
        for start, end, words in self.captions:
            if start <= moment < end:
                self._caption(canvas, moment - start, moment, words)

    def _caption(self, canvas, shown, moment, words):
        face = getattr(self.style, "CAPTION_FACE", "sans")
        if not all(draw.knows(word, face) for word, _ in words):
            face = "sans"
        written = lambda word, size: draw.outline(word, size, 800, -0.02, face)
        width = lambda word, size: written(word, size)[1]
        size, space, wide = 60, 0.25, 780
        widths = [width(word, size) for word, _ in words]
        half = (sum(widths) + space * size * (len(words) - 1)) / 2 + max(widths) / 2
        numbers = broken(widths, space * size, max(wide, half))
        rows = [[i for i, number in enumerate(numbers) if number == row] for row in range(numbers[-1] + 1)]
        longest = max(sum(widths[i] for i in row) + space * size * (len(row) - 1) for row in rows)
        size *= min(1, wide / longest)
        longest = min(wide, longest)
        height, spoken = size * 1.16 * len(rows) + 34, sum(when <= moment + 0.03 for _, when in words) - 1
        grown = min(1, 0.9 + shown * 1.6)
        canvas.save()
        canvas.translate(WIDE / 2, CAPTION + 89)
        canvas.scale(grown, grown)
        draw.rounded(canvas, -longest / 2 - 28, -height / 2, longest + 56, height, 26, "#101014", 0.9)
        for number, row in enumerate(rows):
            line = sum(width(words[i][0], size) for i in row) + space * size * (len(row) - 1)
            x, y = -line / 2, -height / 2 + 17 + size * (1.16 * number + 0.88)
            for i in row:
                name = getattr(self.style, "SPOKEN", "yellow") if i == spoken else "white"
                draw.place(canvas, written(words[i][0], size)[0], x, y, draw.paint(name))
                x += width(words[i][0], size) + space * size
        canvas.restore()
