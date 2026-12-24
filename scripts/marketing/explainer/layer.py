"""What lets one scene fill two frames.

A scene always draws on the stage, 1920 by 1080. A horizontal video's frame is the stage. A vertical one gives the scene
a `Layer` instead of a canvas, which keeps the drawing in order, for `vertical.py` to lay out again on a tall frame.
"""

import contextlib
import functools
import math

import skia

WIDTH, HEIGHT = 1920, 1080
# From this size, words on the bare stage are a headline.
HEADLINE = 76
_EVERYWHERE = skia.Rect.MakeLTRB(-4000, -4000, 6000, 6000)
_size = WIDTH, HEIGHT


def frame_size():
    """The finished frame's size, for what covers all of it. Everything else is placed on the stage."""
    return _size


def set_frame_size(size):
    global _size
    _size = size


def broken(widths, space, wide):
    """Which line each word goes on, with as few lines as fit `wide` and those as even as they can be."""

    def lines(limit):
        numbers, line, end = [], 0, 0
        for width in widths:
            if end and end + width > limit:
                line, end = line + 1, 0
            numbers.append(line)
            end += width + space
        return numbers

    narrow, wide = max(widths), max(wide, *widths)
    fewest = lines(wide)[-1]
    for _ in range(14):
        middle = (narrow + wide) / 2
        narrow, wide = (middle, wide) if lines(middle)[-1] > fewest else (narrow, middle)
    return lines(wide)


class Layer:
    """Stands in for the canvas. `items` is what was drawn, from the back to the front:

    - ("backdrop", run): covers the frame, and is painted again at the frame's own size
    - ("solid", picture): a 3D picture of `region`, the part of the stage that the tall frame shows
    - ("moving", (picture, point)): a piece on its way to `point`, whole even where it's outside its box
    - ("pieces", picture): everything else, in the stage's coordinates
    """

    def __init__(self, region, zoom, room):
        self.region, self.zoom, self.room = region, zoom, room
        self.items, self.credits, self.held = [], [], []
        self.headlines_end, self._saved, self._deep = room[1], [], 0
        self._titles = skia.PictureRecorder()
        self._title_canvas = self._titles.beginRecording(_EVERYWHERE)
        self._start()

    def __getattr__(self, name):
        return getattr(self._canvas, name)

    def save(self):
        self._saved.append(self._canvas.getTotalMatrix())
        self._canvas.save()

    def saveLayer(self, *args):
        self._saved.append(self._canvas.getTotalMatrix())
        self._canvas.saveLayer(*args)

    def saveLayerAlpha(self, *args):
        self._saved.append(self._canvas.getTotalMatrix())
        self._canvas.saveLayerAlpha(*args)

    def restore(self):
        self._saved.pop()
        self._canvas.restore()

    def _start(self):
        self._recorder = skia.PictureRecorder()
        self._canvas = self._recorder.beginRecording(_EVERYWHERE)
        for matrix in self._saved:
            self._canvas.setMatrix(matrix)
            self._canvas.save()

    def _drawn(self):
        """Takes what was drawn since the last time."""
        matrix, drawn = self._canvas.getTotalMatrix(), self._recorder.finishRecordingAsPicture()
        self._start()
        self._canvas.setMatrix(matrix)
        return drawn

    def add(self, kind, what):
        self.items += [("pieces", self._drawn()), (kind, what)]

    def moving(self, x, y):
        """What's drawn from here to `moved` is on its way to this point. What moves inside it goes along."""
        self._deep += 1
        if self._deep == 1:
            self.items.append(("pieces", self._drawn()))
            self._going = self._canvas.getTotalMatrix().mapXY(x, y)

    def moved(self):
        self._deep -= 1
        if self._deep == 0:
            self.items.append(("moving", (self._drawn(), self._going)))

    def finish(self):
        self.items.append(("pieces", self._drawn()))
        self.headlines = self._titles.finishRecordingAsPicture()
        return self

    def hold(self, tool, x, y):
        """A tool in someone's hand, over the point it works on. It's never cut at the edge of a box."""
        self.held.append((tool, self._canvas.getTotalMatrix().mapXY(x, y)))

    def takes_headline(self, size):
        matrix = self._canvas.getTotalMatrix()
        straight = abs(matrix.getScaleX() - 1) < 0.02 and abs(matrix.getSkewY()) < 0.02
        return size >= HEADLINE and straight and math.hypot(matrix.getTranslateX(), matrix.getTranslateY()) < 60

    def headline(self, words, size, width, space):
        """Sets a headline again, under the ones already up: its canvas, left, first baseline, size and lines."""
        left, _, right, _ = self.room
        wide, size = right - left, min(116, size * 0.95)
        while True:
            widths = [width(word, size) for word in words]
            numbers = broken(widths, space * size, wide)
            if (max(widths) <= wide and numbers[-1] < 3) or size < 60:
                break
            size *= 0.95
        lines = [
            " ".join(word for word, number in zip(words, numbers) if number == line) for line in range(numbers[-1] + 1)
        ]
        first = self.headlines_end + size * 0.78
        self.headlines_end += size * (len(lines) * 1.02 + 0.12)
        return self._title_canvas, left, first, size, lines


@contextlib.contextmanager
def on_the_way(canvas, x, y, moving):
    """Around a piece that isn't at rest yet, so a vertical video doesn't cut it."""
    going = moving and isinstance(canvas, Layer)
    if going:
        canvas.moving(x, y)
    yield
    if going:
        canvas.moved()


def backdrop(run):
    """Marks a function that covers the whole frame. It has to read `frame_size`, and paint nothing else.

    One that arrives, such as a turning page, returns its outline, so nothing on it is seen before it's there.
    """

    @functools.wraps(run)
    def paints(canvas, *args, **more):
        if isinstance(canvas, Layer):
            canvas.add("backdrop", lambda frame: run(frame, *args, **more))
        else:
            run(canvas, *args, **more)

    return paints
