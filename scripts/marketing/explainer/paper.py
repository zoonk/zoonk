"""Paper that is slapped down, slid in and pulled away, for the styles made of it."""

import functools
import math

import skia

from draw import (
    REPO,
    SHRINK,
    SMOOTH,
    cue,
    noise,
    paint,
    polygon,
    popped,
    pose,
    rounded,
    rounded_path,
    seed,
    shadow,
)
from layer import Layer

SCREENS = REPO / "apps/main/public/marketing/stills"

SLIDE = [1, 0.46, 0.14, -0.05, 0.018, 0]
SLAP = [1.7, 1.24, 1, 0.955, 1.012, 1]
AIR = [1, 0.7, 0.25, 0.12, 0.1, 0.1]
PULL = [0, -0.05, 0.12, 0.5, 1.1, 1.8]


def twitch(name, t, amount=1):
    """Turn, x and y of something at rest, new three times a second."""
    beat = math.floor(t * 3 + noise(seed(name)))
    turn, x, y = ((noise(seed(name) + beat * 7.3 + part) - 0.5) * 2 * amount for part in (1, 2, 3))
    return turn * 0.4, x * 1.6, y * 1.6


class Placed:
    """Paper centered at (x, y). It lands at `at`, sliding from `start` when given, and leaves at `until` toward `end`.
    `sound` names another cue than the slap or slide it makes.

    Use it as `with Placed(...) as piece:` and draw around (0, 0) when `piece.on`, with `piece.lift` for the shadow.
    """

    def __init__(
        self,
        canvas,
        t,
        name,
        x,
        y,
        turn=0,
        at=None,
        start=None,
        until=None,
        end=(0, -1400),
        loose=1,
        scale=1,
        sound=None,
    ):
        self.canvas = canvas
        self.on = (at is None or t >= at - 1e-6) and not (until is not None and t >= until + 0.25)
        self.lift = 8
        self.place, self.going = (0, 0, 0, 1), None
        if not self.on:
            return
        tilt, dx, dy = twitch(name, t, loose)
        size, left, gone = 1, 0, 0
        if at is not None:
            cue(sound or ("slide" if start else "slap"), at, name)
            if start:
                left = pose(t, at, SLIDE)
                dx, dy, tilt = dx + start[0] * left, dy + start[1] * left, tilt + left * 14
                self.lift = 8 + abs(left) * 26
            else:
                size = pose(t, at, SLAP)
                tilt += (size - 1) * 12
                self.lift = 4 + pose(t, at, AIR) * 40
        if until is not None and t >= until:
            gone = pose(t, until, PULL)
            dx, dy, tilt = dx + end[0] * gone, dy + end[1] * gone, tilt - gone * 18
            self.lift = 8 + abs(gone) * 30
        self.place = (x + dx, y + dy, turn + tilt, size * scale)
        if isinstance(canvas, Layer) and (left or gone or size != 1):
            self.going = x, y

    def __enter__(self):
        x, y, turn, size = self.place
        if self.going:
            self.canvas.moving(*self.going)
        self.canvas.save()
        self.canvas.translate(x, y)
        self.canvas.rotate(turn)
        self.canvas.scale(size, size)
        return self

    def __exit__(self, *_):
        self.canvas.restore()
        if self.going:
            self.canvas.moved()


def _torn_side(length, start, depth):
    count = max(4, round(length / 13))
    wave = lambda i: (
        (math.sin(i / 5.1 + start) * 0.5 + math.sin(i / 2.3 + start * 3) * 0.3) + noise(start * 91 + i) * 0.9
    )
    return [(i / count * length, wave(i) * depth) for i in range(count)]


def _torn_outline(width, height, start, inset, depth):
    right, bottom = width - inset, height - inset
    across, down = width - 2 * inset, height - 2 * inset
    return polygon(
        [(inset + u, inset + v) for u, v in _torn_side(across, start, depth)]
        + [(right - v, inset + u) for u, v in _torn_side(down, start + 1, depth)]
        + [(right - u, bottom - v) for u, v in _torn_side(across, start + 2, depth)]
        + [(inset + v, bottom - u) for u, v in _torn_side(down, start + 3, depth)]
    )


@functools.lru_cache(600)
def torn_paths(width, height, start):
    """The white edge and the colored face inside it."""
    return _torn_outline(width, height, start, 3, 8), _torn_outline(width, height, start + 0.4, 11, 9)


def torn(canvas, width, height, name, start=1, lift=8):
    edge, face = torn_paths(round(width), round(height), start)
    if lift:
        shadow(canvas, edge, lift)
    canvas.drawPath(edge, paint("white"))
    canvas.drawPath(face, paint(name))


def cut(canvas, path, name, lift=8, rim=9):
    """A shape cut out with scissors, with the white rim they leave."""
    if lift:
        shadow(canvas, path, lift)
    if rim:
        canvas.drawPath(path, paint("white", 1, rim))
    canvas.drawPath(path, paint(name))


@functools.lru_cache(60)
def load_picture(path, width):
    image = skia.Image.open(path)
    height = round(image.height() * width / image.width())
    return image.resize(round(width), height, SHRINK) if width < image.width() else image


@functools.lru_cache(60)
def screen_path(name, lang):
    """The site's picture of an app screen, in the video's language."""
    code = lang.split("-")[0]
    found = [path for path in sorted((SCREENS / name).glob("*light-*.webp")) if path.name[:3] in (f"{code}-", "lig")]
    if not found:
        raise RuntimeError(f"The site has no picture named {name} in {lang}.")
    if found[0].read_bytes().startswith(b"version https://git-lfs"):
        raise RuntimeError("The site's pictures aren't here yet. Get them with `pnpm site-pictures:pull`.")
    return str(found[0])


@functools.lru_cache(60)
def _picture_shadow(path, width):
    image, small = load_picture(path, width), 0.25
    wide, high = int(image.width() * small), int(image.height() * small)
    surface = skia.Surface(wide + 40, high + 40)
    canvas = surface.getCanvas()
    canvas.clear(0)
    dark = skia.Paint(
        ColorFilter=skia.ColorFilters.Blend(skia.Color(0, 0, 0, 86), skia.BlendMode.kSrcIn),
        ImageFilter=skia.ImageFilters.Blur(1.6, 1.6),
    )
    canvas.drawImageRect(image, skia.Rect.MakeXYWH(20, 20, image.width() * small, image.height() * small), SMOOTH, dark)
    return surface.makeImageSnapshot()


def picture(canvas, path, width, lift=10):
    """A cutout with a transparent background, centered at (0, 0)."""
    image, under = load_picture(str(path), width), _picture_shadow(str(path), width)
    height = image.height() * width / image.width()
    grow = 4 * width / image.width()
    canvas.drawImageRect(
        under,
        skia.Rect.MakeXYWH(
            -width / 2 - 20 * grow + lift * 0.35,
            -height / 2 - 20 * grow + lift,
            under.width() * grow,
            under.height() * grow,
        ),
        SMOOTH,
    )
    canvas.drawImageRect(image, skia.Rect.MakeXYWH(-width / 2, -height / 2, width, height), SMOOTH)


class Screen:
    """One of the site's pictures of the app, with its top left corner at (x, y) and `width` wide.

    Inside `with Screen(...):`, the coordinates are the picture's own, 1080 across. It slides in at `at` from `start`,
    and leaves at `until` toward `end`. Without `at` it's there from the scene's first frame.
    """

    def __init__(self, canvas, t, name, lang, x, y, width, turn=0, at=None, start=(0, 900), until=None, end=(0, -1300)):
        self.canvas, self.scale = canvas, width / 1080
        self.on, self.going = (at is None or t >= at) and (until is None or t < until + 0.25), None
        if not self.on:
            return
        self.image = load_picture(screen_path(name, lang), 1080)
        self.height = self.image.height() * 1080 / self.image.width()
        left = 0
        if at is not None:
            cue("screen", at, name)
            left = pose(t, at, SLIDE)
        gone = pose(t, until, PULL) if until is not None and t >= until else 0
        if isinstance(canvas, Layer) and (left or gone):
            self.going = x + self.scale * 540, y + self.scale * self.height / 2
        tilt, dx, dy = twitch(name, t, 0.18)
        self.place = (
            x + start[0] * left + end[0] * gone + dx,
            y + start[1] * left + end[1] * gone + dy,
            turn + left * 5 - gone * 8 + tilt,
        )

    def __enter__(self):
        canvas = self.canvas
        if self.going:
            canvas.moving(*self.going)
        canvas.save()
        if not self.on:
            canvas.clipRect(skia.Rect.MakeEmpty())
            return self
        x, y, turn = self.place
        canvas.translate(x + self.scale * 540, y + self.scale * self.height / 2)
        canvas.rotate(turn)
        canvas.scale(self.scale, self.scale)
        canvas.translate(-540, -self.height / 2)
        self.card()
        return self

    def __exit__(self, *_):
        self.canvas.restore()
        if self.going:
            self.canvas.moved()

    def card(self):
        """What the picture lies on. A style draws its own around `picture`."""
        card = rounded_path(-26, -26, 1132, self.height + 52, 64)
        shadow(self.canvas, card, 20 / self.scale)
        self.canvas.drawPath(card, paint("white"))
        self.picture(card)

    def picture(self, inside):
        self.canvas.save()
        self.canvas.clipPath(inside, skia.ClipOp.kIntersect, True)
        self.canvas.drawImageRect(self.image, skia.Rect.MakeWH(1080, self.height), SMOOTH)
        self.canvas.restore()


def ring(canvas, t, x, y, width, height, at, name="pink"):
    """Marks an option on a screen."""
    grown = popped(t - at)
    if grown <= 0:
        return
    canvas.save()
    canvas.translate(x + width / 2, y + height / 2)
    canvas.scale(grown, grown)
    rounded(canvas, -width / 2, -height / 2, width, height, 44, name, 0.16)
    rounded(canvas, -width / 2, -height / 2, width, height, 44, name, 1, 10)
    canvas.restore()
