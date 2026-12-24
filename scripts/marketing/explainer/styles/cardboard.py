"""Cardboard: a miniature cut from corrugated board and painted by hand, moved one pose at a time."""

import functools
import math
from pathlib import Path

import moderngl
import numpy as np
import skia

import paper
from draw import (
    COLORS,
    FACES,
    SMOOTH,
    cue,
    ease,
    laid_out,
    listening,
    noise,
    outline,
    paint,
    place,
    rounded_path,
    seed,
)
from layer import Layer, frame_size
from solid import SUNLIGHT, Mesh, Stage, flat, move, scale, turn
from sounds import (
    bank_note,
    clock_tick,
    drawer,
    marker,
    paper_slap,
    paper_slide,
    paper_tear,
    paper_turn,
    pencil_scratch,
    tag_tap,
)
from sounds import cardboard as thump

COLORS.update(
    kraft="#CB9C66",
    dark="#9A6B3C",
    cream="#F7EFDD",
    red="#D63E2A",
    yellow="#F3B52F",
    green="#2D9A68",
    blue="#2B69AE",
    pink="#F2A08F",
    ink="#2B211A",
    mat="#1C5A4B",
    sky="#A9D3D6",
    mustard="#E2A93B",
    salmon="#EDA08A",
    sand="#EBDDBE",
    teal="#2F6F78",
    purple="#6B4C86",
    shade="#140E08",
)

FONTS = Path(__file__).resolve().parents[1] / "fonts"
FACES.update(poster=FONTS / "LondrinaSolid-Black.ttf", poster_thin=FONTS / "LondrinaSolid-Regular.ttf")

SOUNDS = {
    "change": lambda c, luck: [(paper_turn(), -0.05, -18)],
    "drawer": lambda c, luck: [(drawer(), 0, -13)],
    "drop": lambda c, luck: [(thump(0.8 + 0.5 * luck), 0, -14, 0.3 * (luck - 0.5))],
    "land": lambda c, luck: [(thump(1.7 + luck)[:5760], 0, -24, 0.6 * (luck - 0.5))],
    "line": lambda c, luck: [(marker(0.4, 1), 0, -26)],
    "note": lambda c, luck: [(bank_note(), 0, -21, 0.4 * (luck - 0.5))],
    "open": lambda c, luck: [(paper_turn(), 0, -16)],
    "screen": lambda c, luck: [(paper_slide(0.26), 0, -20), (paper_slap(0.9), 0.13, -19)],
    "slide": lambda c, luck: [(paper_slide(0.5), 0, -20), (clock_tick(False), 0.5, -18)],
    "tag": lambda c, luck: [(tag_tap(), 0, -18, 0.4 * (luck - 0.5))],
    "tear": lambda c, luck: [(paper_tear(), 0, -20)],
    "title": lambda c, luck: [(paper_slap(1.25), 0, -21)],
    "write": lambda c, luck: [(pencil_scratch(0.34), 0, -26)],
}

# Stop motion: twelve poses a second, and the frames in between show the same one.
STEPS = 12
OPENING = 0.36
CAPTION_FACE = "poster"


def finish(canvas):
    """Nothing covers the frame: the light of the model is enough."""


def change(canvas, gone, last_frame, new_frame):
    """The transition: the two flaps of a box open over the new scene."""
    new_frame()
    left, (width, height) = 1 - gone * gone, frame_size()
    for side in (-1, 1):
        wide, low = (width / 2 + 14) * left, (1 - left) * 90
        outer, inner = (0, wide) if side < 0 else (width, width - wide)
        flap = _outline(((outer, -10), (inner, low - 10), (inner, height + 10 - low), (outer, height + 10)))
        _cast(canvas, flap, 26, 0, 14, 0.5)
        canvas.drawPath(flap, paint("kraft"))
        canvas.save()
        canvas.clipPath(flap, skia.ClipOp.kIntersect, True)
        for i in range(width // 2 // 22):
            x = outer - side * i * 22 * left
            canvas.drawLine(x, 0, x, height, paint("dark", 0.16, 5))
        _speckle(canvas, flap)
        canvas.restore()


# Moves


def _step(t, at):
    return max(0, math.floor((t - at) * STEPS + 1e-4))


def appeared(t, at, sizes=(0.5, 1.1, 0.97, 1.0)):
    """The size of something small, one pose after the other since it appeared."""
    return sizes[min(len(sizes) - 1, _step(t, at))]


def glide(t, start, end):
    """From 0 to 1, slow at both ends."""
    return ease((t - start) / max(1e-6, end - start))


def nudged(name, t, amount=1.0):
    """The hand never puts a piece back in quite the same place."""
    turned = math.floor(t * 4 + noise(seed(name)))
    off = lambda part: (noise(seed(name) * 1.7 + turned * 5.3 + part) - 0.5) * amount
    return move(off(1) * 0.02, 0, off(2) * 0.02) @ turn("y", off(3) * 1.6)


def dropped(t, at, height=2.4, name="piece", heard="drop"):
    """How high a piece is while it drops into place at `at`, with one small bounce, or None before that."""
    cue(heard, at + 0.25, name)
    since = t - at
    if since < 0:
        return None
    if since < 0.25:
        return height * (1 - (since / 0.25) ** 2)
    bounce = (since - 0.25) / 0.17
    return 1.12 * bounce * (1 - bounce) * min(1, height) if bounce < 1 else 0.0


def hop(t, start, end, at, seconds=0.5, height=1.1):
    """Where a piece is while it jumps from one place to another."""
    gone = ease((t - at) / seconds)
    x, y, z = (a + (b - a) * gone for a, b in zip(start, end))
    return x, y + height * 4 * gone * (1 - gone), z


def walking(steps):
    """How high someone is and how much they lean, `steps` into a walk."""
    return 0.10 * abs(math.sin(steps * math.pi * 3)), 5 * math.sin(steps * math.pi * 3)


# Board. A side that isn't painted shows the brown paper, and a cut edge shows the wave inside.

RAW, EDGE, _, GLOSSY, PAINTED, WRITTEN, MAT = range(7)
THICK = 0.075


def rectangle(x, y, width, height):
    return [(x, y), (x + width, y), (x + width, y + height), (x, y + height)]


def arc(x, y, radius, start, end, count=10):
    """Points around (x, y), from one angle to another, in degrees."""
    angles = [math.radians(start + (end - start) * i / count) for i in range(count + 1)]
    return [(x + radius * math.cos(angle), y + radius * math.sin(angle)) for angle in angles]


def disc(x, y, radius, count=18):
    return arc(x, y, radius, 0, 360, count)[:-1]


def round_corners(x, y, width, height, radius=0.06):
    right, top = x + width - radius, y + height - radius
    corners = ((right, y + radius, -90), (right, top, 0), (x + radius, top, 90), (x + radius, y + radius, 180))
    return [point for a, b, start in corners for point in arc(a, b, radius, start, start + 90, 4)]


def _turns(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def _triangles(points):
    """Cuts any outline without holes into triangles, one corner at a time."""
    left, found = list(range(len(points))), []

    def is_ear(k):
        corner = [points[left[(k + i) % len(left)]] for i in (-1, 0, 1)]
        if _turns(*corner) <= 1e-12:
            return False
        sides = list(zip(corner, corner[1:] + corner[:1]))
        used = {left[(k + i) % len(left)] for i in (-1, 0, 1)}
        return not any(all(_turns(a, b, points[i]) > -1e-12 for a, b in sides) for i in left if i not in used)

    while len(left) > 3:
        ear = next((k for k in range(len(left)) if is_ear(k)), None)
        if ear is None:
            break
        found.append((left[ear - 1], left[ear], left[(ear + 1) % len(left)]))
        left.pop(ear)
    return [*found, tuple(left)] if len(left) == 3 else found


class Board(Mesh):
    """A piece made of sheets of board. The methods of `Mesh` work too, with the kinds above."""

    def sheet(self, points, name="kraft", at=None, thick=THICK, edge=True):
        """A shape cut from a sheet, painted on its front. `at` puts it somewhere, such as `move(...) @ turn(...)`."""
        points = [tuple(map(float, point)) for point in points]
        around = lambda: zip(points, points[1:] + points[:1])
        if sum(a[0] * b[1] - b[0] * a[1] for a, b in around()) < 0:
            points = points[::-1]
        cut = Mesh()
        face = np.array([points[i] for corners in _triangles(points) for i in corners])
        for side, color in ((1, name), (-1, "kraft")):
            layer = np.column_stack([face, np.full(len(face), side * thick / 2)])
            cut.triangles(layer, (0, 0, side), color, RAW if color == "kraft" else PAINTED)
        run = 0
        for a, b in around() if edge else ():
            long = math.dist(a, b)
            if long < 1e-6:
                continue
            back, front = -thick / 2, thick / 2
            corners = ((*a, back), (*b, back), (*b, front), (*a, back), (*b, front), (*a, front))
            # The edge has no color of its own: the light carries how far along it a point is, for the wave.
            wave = [(run, 0, 0), (run + long, 0, 0), (run + long, 1, 0), (run, 0, 0), (run + long, 1, 0), (run, 1, 0)]
            cut.triangles(corners, ((b[1] - a[1]) / long, (a[0] - b[0]) / long, 0), wave, EDGE)
            run += long
        return self.join(cut, at)

    def carton(self, x, y, z, wide, high, deep, name="kraft", lid=True):
        """A box made of sheets, from its lower left back corner."""
        half, inner = THICK / 2, deep - 2 * THICK
        for front in (z + deep - half, z + half):
            self.sheet(rectangle(0, 0, wide, high), name, move(x, y, front))
        for side in (x + half, x + wide - half):
            self.sheet(rectangle(0, 0, inner, high), name, move(side, y, z + deep - THICK) @ turn("y", 90))
        if lid:
            self.sheet(rectangle(0, 0, wide, deep), name, move(x, y + high, z + deep) @ turn("x", -90))
        return self


LOOK = (
    SUNLIGHT
    + """
uniform sampler2D ink;
uniform float glow;
const vec3 KRAFT = vec3(.600, .340, .131);

float speck(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  float low = mix(speck(i), speck(i + vec2(1, 0)), f.x);
  return mix(low, mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y);
}

float grid(vec2 p, float cells, vec2 thin) {
  vec2 off = .5 - abs(fract(p * cells) - .5), wide = fwidth(p);
  vec2 line = 1. - smoothstep(wide * thin.x, wide * thin.y, off);
  return max(line.x, line.y);
}

void main() {
  vec3 n = normalize(facing), v = normalize(eye - at), own = shade;
  if (dot(n, v) < 0.) n = -n;
  vec3 a = abs(side);
  vec2 q = a.z > a.x && a.z > a.y ? spot.xy : (a.x > a.y ? spot.zy : spot.xz);
  float fine = length(fwidth(q)), solid = alpha;
  bool raw = how < .5, edge = how > .5 && how < 1.5, painted = how > 3.5 && how < 4.5;
  bool written = how > 4.5 && how < 5.5, mat = how > 5.5;
  float ribs = sin(q.x * 52.) * .055 / (1. + fine * 55.), near = 1. / (1. + fine * 90.);

  if (raw) {
    float fiber = cloud(q * vec2(26., 150.)) * .5 + cloud(q * vec2(210., 60.)) * .35 + cloud(q * 7.) * .5;
    own *= .80 + .30 * fiber * mix(.75, 1., near) + ribs;
    own = mix(own, own * .62, step(.965, speck(floor(q * 70.))) * near * .7);
  }
  if (painted) {
    own *= .90 + .16 * (cloud(q * vec2(5., 42.)) * .6 + cloud(q * vec2(17., 130.)) * .4) + ribs * .8;
    float worn = cloud(q * vec2(9., 70.) + 3.7) * .62 + cloud(q * 31.) * .38;
    own = mix(own, KRAFT * .95, smoothstep(.80, .90, worn) * .55);
  }
  if (edge) {
    float along = shade.x, across = shade.y, wave = .105;
    float off = abs(across - .5 - .33 * sin(along * 6.2832 / wave));
    float filled = max(1. - smoothstep(.10, .20, off), max(step(across, .13), step(.87, across)));
    own = mix(KRAFT * .34, KRAFT * 1.12, mix(filled, .62, clamp(fwidth(along) / wave * 2.2, 0., 1.)));
  }
  if (mat) {
    own = shade * (.90 + .09 * cloud(at.xz * 60.) + .10 * cloud(at.xz * .9));
    float lines = grid(at.xz, 1., vec2(.8, 2.)) * .42 + grid(at.xz, 4., vec2(3., 8.)) * .10;
    own = mix(own, vec3(.42, .66, .52), lines);
    own = mix(own, shade * .7, smoothstep(.93, .97, cloud(at.xz * vec2(.7, 33.) + 7.)) * .5);
  }
  if (written) {
    vec4 mark = texture(ink, shade.xy);
    if (mark.a < .01) discard;
    solid *= mark.a;
    own = pow(mark.rgb / max(mark.a, .001), vec3(2.2)) * (.94 + .10 * cloud(spot.xy * 60.));
  }

  float direct = max(dot(n, sun), 0.);
  float open = direct > 0. ? sunny(mat ? .0012 : .0030, softness) : 0.;
  float touching = mat ? sunny(.0012, softness * 5.) : 1.;
  vec3 around = mix(vec3(.30, .27, .24), vec3(.50, .50, .52), n.y * .5 + .5) * (.75 + .25 * touching);
  vec3 fill = vec3(.10, .13, .18) * max(dot(n, normalize(vec3(.8, .3, .5))), 0.);
  float lamp = 1. - .22 * smoothstep(3., 11., length(at - vec3(0., 1., 1.)));
  vec3 light = own * (around + vec3(1.20, 1.08, .88) * direct * open * 1.02 + fill) * glow * lamp;
  vec2 u = gl_FragCoord.xy / size;
  light *= mix(1.05, .74, smoothstep(.35, .98, length((u - vec2(.5, .52)) * vec2(1.2, 1.))));
  color = seen(light / (1. + max(max(light.r, max(light.g, light.b)) - .90, 0.)), solid);
}"""
)


class Model(Stage):
    """The miniature on a cutting mat. Add its pieces, then `draw`, and put words over it.

    `wall` is the color of the board behind it. It stands on the floor at y = 0, and a shop is about five wide.
    """

    look = LOOK
    KEPT = 420

    def __init__(self, canvas, t, wall="sky", eye=(1.2, 3.4, 9.2), target=(0, 1.1, 0), field=30, back=-3.2):
        light = {"sun": (-0.52, 0.92, 0.62), "reach": 6.2, "center": (0, 0.6, 0), "softness": 0.0032}
        super().__init__(canvas, "cream", eye, target, field, **light)
        # The lamp is a little brighter or darker in every pose.
        self.glow = 1 + 0.024 * (noise(t * STEPS * 3.3 + 1) - 0.5)
        self.words = []
        if wall:
            high = 40 if isinstance(canvas, Layer) else 14
            built = lambda: Board().sheet(rectangle(-14, -0.2, 28, high), wall)
            self.add(f"wall {wall} {high}", built, move(0, 0, back))

    def write(self, name, at, width, height, draw, lift=THICK / 2 + 0.004):
        """Something drawn on a sheet whose lower left corner is `at`.

        `draw` gets a canvas with 200 px for each unit. What it draws is kept under `name`, so put in it everything
        that changes.
        """
        if not listening():
            self.words.append((self._written(name, int(width * 200), int(height * 200), draw), at, width, height, lift))

    def _written(self, name, width, height, draw):
        kept = self.drawer.kept.setdefault("model words", {})
        if name not in kept:
            pixels = np.zeros((height, width, 4), np.uint8)
            surface = skia.Surface(pixels, colorType=skia.kRGBA_8888_ColorType)
            draw(surface.getCanvas())
            surface.flushAndSubmit()
            ink = self.drawer.context.texture((width, height), 4, pixels.tobytes())
            ink.build_mipmaps()
            ink.filter, ink.anisotropy = (moderngl.LINEAR_MIPMAP_LINEAR, moderngl.LINEAR), 8.0
            kept[name] = ink
            if len(kept) > self.KEPT:
                kept.pop(next(iter(kept))).release()
        return kept[name]

    def card(self, name, at, width, height, draw=None, color="cream"):
        """A painted card with something on it, from its lower left corner."""
        cut = lambda: Board().sheet(round_corners(0, 0, width, height, 0.05), color)
        self.add(f"card {width:.2f} {height:.2f} {color}", cut, at)
        if draw:
            self.write(name, at, width, height, draw)

    def backdrop(self, drawer, view):
        kept = drawer.kept
        if "model mat" not in kept:
            square = [[[a * 40, 0, b * 40] for b in (-1, 1)] for a in (-1, 1)]
            kept["model mat"] = drawer.load(Mesh().surface(square, "mat", MAT))
            page = np.array([[x, y, 0] for x, y in ((0, 0), (1, 0), (1, 1), (0, 0), (1, 1), (0, 1))], float)
            # The light carries which part of the drawing each corner shows.
            kept["model page"] = drawer.load(Mesh().triangles(page, (0, 0, 1), page * (1, -1, 0) + (0, 1, 0), WRITTEN))
        drawer.set(glow=self.glow, ink=1)
        drawer.show(kept["model mat"], np.eye(4))

    def finish(self, drawer):
        for ink, at, width, height, lift in self.words:
            ink.use(1)
            drawer.show(drawer.kept["model page"], flat(at @ move(0, 0, lift) @ scale(width, height, 1)), alpha=1.0)


# Words


def words_width(line, size, thin=False):
    return outline(line, size, 400, 0.005, "poster_thin" if thin else "poster")[1]


def words(canvas, x, y, line, size, name="ink", align="left", thin=False, alpha=1.0):
    path, width = outline(line, size, 400, 0.005, "poster_thin" if thin else "poster")
    place(canvas, path, x - {"left": 0, "center": width / 2, "right": width}[align], y, paint(name, alpha))
    return width


def fit(line, size, width, thin=False):
    return min(size, size * width / max(1, words_width(line, size, thin)))


def _outline(points):
    path = skia.Path()
    path.addPoly([skia.Point(*point) for point in points], True)
    return path


def _cast(canvas, path, blur=16, right=10, down=18, dark=0.42):
    """The shadow of a card that lies over the picture."""
    brush = paint("shade", dark)
    brush.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, blur))
    canvas.save()
    canvas.translate(right, down)
    canvas.drawPath(path, brush)
    canvas.restore()


@functools.cache
def _fibers():
    luck = np.random.default_rng(4).random((256, 256))
    luck = sum(np.roll(luck, i, 1) for i in range(4)) / 4
    dark = np.zeros((256, 256, 4), np.uint8)
    dark[..., 3] = np.clip((luck - 0.52) * 3, 0, 1) * 46
    dark[..., :3] = 60 * (dark[..., 3:] / 255)
    return skia.Image.fromarray(dark, skia.kRGBA_8888_ColorType)


def _speckle(canvas, path):
    brush = skia.Paint(AntiAlias=True)
    brush.setShader(_fibers().makeShader(skia.TileMode.kRepeat, skia.TileMode.kRepeat, SMOOTH))
    canvas.save()
    canvas.clipPath(path, skia.ClipOp.kIntersect, True)
    canvas.drawPaint(brush)
    canvas.restore()


def _thick(canvas, path, name):
    """A card with its edge showing under it."""
    canvas.save()
    canvas.translate(4, 9)
    canvas.drawPath(path, paint("dark"))
    canvas.restore()
    canvas.drawPath(path, paint(name))
    _speckle(canvas, path)


def tag(canvas, t, x, y, line, at, size=84, name="cream", ink="ink", align="center", until=None, turned=-1.5):
    """A price tag tied over the picture."""
    if t < at or (until is not None and t >= until):
        return
    cue("tag", at, line)
    grown, pad, hole = appeared(t, at, (1.5, 1.12, 0.97, 1.0)), size * 0.42, size * 0.34
    width, height = words_width(line, size) + 3 * pad, size * 1.28
    x += {"left": width / 2, "center": 0, "right": -width / 2}[align]
    luck = noise(seed(line) + math.floor(t * 4 + noise(seed(line))) * 3.1) - 0.5
    shape = _outline(
        ((hole, 0), (width, 0), (width, height), (hole, height), (0, height * 0.74), (0, height * 0.26)),
    )
    canvas.save()
    canvas.translate(x, y - size * 0.34)
    canvas.rotate(turned + luck * 0.5)
    canvas.scale(grown, grown)
    canvas.translate(-width / 2, -height / 2)
    _cast(canvas, shape)
    canvas.save()
    canvas.translate(3, 8)
    canvas.drawPath(shape, paint("dark"))
    canvas.clipPath(shape, skia.ClipOp.kIntersect, True)
    for i in range(int(width / 13) + 1):
        canvas.drawLine(i * 13, height - 9, i * 13 + 6, height, paint("kraft", 1, 3))
    canvas.restore()
    canvas.drawPath(shape, paint(name))
    _speckle(canvas, shape)
    canvas.drawCircle(size * 0.36, height / 2, size * 0.11, paint("dark"))
    canvas.drawCircle(size * 0.36, height / 2 + 1, size * 0.075, paint("ink"))
    words(canvas, 2 * pad, height / 2 + size * 0.345, line, size, ink)
    canvas.restore()


def title(canvas, t, x, y, line, at, size=130, name="cream", align="left", until=None, gap=0.09):
    """Letters cut from painted board, one word at a time."""
    if t < at or (until is not None and t >= until):
        return
    cue("title", at, line)
    width = sum(words_width(word, size) + size * 0.31 for word in line.split(" ")) - size * 0.31
    x -= {"left": 0, "center": width / 2, "right": width}[align]
    canvas, size, placed = laid_out(canvas, x, y, [line], size, words_width, 0.31)
    for i, (word, left, base) in enumerate(placed):
        if t >= at + i * gap:
            grown = appeared(t, at + i * gap, (1.2, 1.05, 0.98, 1.0))
            canvas.save()
            canvas.translate(left + words_width(word, size) / 2, base - size * 0.34)
            canvas.rotate((noise(i * 7.7 + seed(line) + math.floor(t * 4 + i) * 2.3) - 0.5) * 1.6)
            canvas.scale(grown, grown)
            words(canvas, 7, size * 0.34 + 12, word, size, "shade", "center", alpha=0.35)
            for deep in (8, 6, 4, 2):
                words(canvas, deep / 2, size * 0.34 + deep, word, size, "dark", "center")
            words(canvas, 0, size * 0.34, word, size, name, "center")
            canvas.restore()


def verdict(canvas, t, x, y, right, at, size=116):
    """A disc of board that says if something is right."""
    if t < at:
        return
    cue("ding" if right else "buzz", at, f"{x}")
    strokes = [[(-25, 3), (-7, 22), (27, -19)]] if right else [[(-20, -20), (20, 20)], [(20, -20), (-20, 20)]]
    shape, grown = skia.Path(), appeared(t, at) * size / 100
    shape.addCircle(0, 0, 54)
    canvas.save()
    canvas.translate(x, y)
    canvas.scale(grown, grown)
    _cast(canvas, shape, 14, 8, 14, 0.4)
    canvas.drawCircle(3, 7, 54, paint("dark"))
    canvas.drawPath(shape, paint("green" if right else "red"))
    for stroke in strokes:
        line = skia.Path()
        line.addPoly([skia.Point(*point) for point in stroke], False)
        canvas.drawPath(line, paint("cream", 1, 15))
    canvas.restore()


def countdown(canvas, t, x, y, width, start, end, name="yellow", count=10, size=46):
    """Squares of board that fall one by one from `start` to `end`, while the viewer thinks."""
    for i in range(count):
        gone = max(0, t - start - (end - start) * (i + 1) / count) * 7
        if gone >= 1:
            continue
        canvas.save()
        canvas.translate(x + (i + 0.5) * width / count, y + size / 2 + gone * 60)
        canvas.rotate((noise(i * 3.3) - 0.5) * 8 + gone * 50)
        canvas.drawRect(skia.Rect.MakeXYWH(4 - size / 2, 6 - size / 2, size, size), paint("shade", 0.35 * (1 - gone)))
        solid = paint(name, min(1, 2 - 2 * gone))
        canvas.drawRect(skia.Rect.MakeXYWH(-size / 2, -size / 2, size, size), solid)
        canvas.restore()


class Screen(paper.Screen):
    """On a card of brown board."""

    def card(self):
        board = rounded_path(-44, -44, 1168, self.height + 88, 50)
        _cast(self.canvas, board, 22 / self.scale, 12 / self.scale, 22 / self.scale, 0.45)
        _thick(self.canvas, board, "kraft")
        glass = rounded_path(0, 0, 1080, self.height, 28)
        self.canvas.drawPath(glass, paint("white"))
        self.picture(glass)


# Pieces


def person(coat="blue", hair="ink", skin="#C98B5E"):
    """Someone cut from board, on a small stand. Use it with `model.add`: `model.add("ana", person("red"), place)`."""

    def build():
        body = [(-0.30, 0), (0.30, 0), (0.34, 0.50), (0.27, 0.86), (0.12, 0.97)]
        smile = [(-0.08, 1.10), (-0.04, 1.07), (0.04, 1.07), (0.08, 1.10), (0.03, 1.05), (-0.03, 1.05)]
        made = Board().sheet([*body, *((-x, y) for x, y in reversed(body[2:]))], coat)
        made.sheet(disc(0, 1.17, 0.21), skin, move(0, 0, 0.03))
        made.sheet(arc(0, 1.20, 0.235, -6, 186, 14), hair, move(0, 0.02, -0.03))
        made.sheet(rectangle(-0.36, 0, 0.72, 0.30), "kraft", move(0, 0.02, 0.15) @ turn("x", -90))
        for x in (-0.075, 0.075):
            made.sheet(disc(x, 1.19, 0.024, 8), "ink", move(0, 0, 0.075), 0.02, edge=False)
        return made.sheet(smile, "ink", move(0, 0, 0.075), 0.02, edge=False)

    return build


def money(model, at, line, name="green"):
    """A bank note standing up, centered at `at`."""
    model.add(
        f"money {name}", lambda: Board().sheet(round_corners(-0.42, -0.21, 0.84, 0.42, 0.04), name, thick=0.05), at
    )

    def draw(canvas):
        canvas.drawPath(rounded_path(9, 9, 150, 66, 8), paint("cream", 0.95, 4))
        words(canvas, 84, 58, line, fit(line, 46, 130), "cream", "center")

    model.write(f"money {line}", at @ move(-0.42, -0.21), 0.84, 0.42, draw, 0.03)


def notebook(model, at, title, lines, width=3.0, height=2.5):
    """An open notebook that stands up. Each line is (what, how much, color), and a fourth True underlines a total.

    Give it only the lines already written.
    """

    def draw(canvas):
        wide, high = width * 200, height * 200
        for i in range(8):
            canvas.drawLine(40, 120 + i * 52, wide - 24, 120 + i * 52, paint("blue", 0.30, 3))
        canvas.drawLine(84, 20, 84, high - 16, paint("red", 0.45, 3))
        words(canvas, 104, 76, title, 62)
        for i, (what, amount, name, *total) in enumerate(lines):
            y = 170 + i * 104
            words(canvas, 104, y, what, 60, name, thin=True)
            words(canvas, wide - 30, y, amount, 70, name, "right")
            if any(total):
                canvas.drawLine(104, y - 88, wide - 34, y - 92, paint("ink", 1, 6))

    cover = round_corners(-0.08, -0.08, width + 0.16, height + 0.16, 0.08)
    model.add(f"cover {width} {height}", lambda: Board().sheet(cover, "blue"), at @ move(0, 0, -THICK))
    model.card(f"notebook {title} {lines}", at, width, height, draw)
    ring = [(0.07 * math.cos(a), 0.07 * math.sin(a), 0) for a in np.linspace(0, 6.28, 14)]
    for i in range(6):
        hole = move(-0.01, 0.25 + i * (height - 0.5) / 5, 0.04) @ turn("x", 90) @ turn("y", 20)
        model.add("notebook ring", lambda: Mesh().thread(ring, 0.014, "#A9A297", GLOSSY, 6), at @ hole)


def calendar(model, at, month, name="red"):
    """A small desk calendar, centered at `at`."""

    def draw(canvas):
        canvas.drawRect(skia.Rect.MakeWH(260, 62), paint(name))
        words(canvas, 130, 176, month, fit(month, 104, 225), align="center")
        for x in (60, 200):
            canvas.drawCircle(x, 30, 11, paint("cream"))

    model.card(f"calendar {month} {name}", at @ move(-0.65, 0), 1.3, 1.1, draw)
    foot = [(-0.5, 0), (0.5, 0), (0.4, 0.5), (-0.4, 0.5)]
    model.add("calendar foot", lambda: Board().sheet(foot, "dark"), at @ move(0, 0, -0.12) @ turn("x", -12))


# The shop: how wide, high and deep it is, and how high the drawer under it is.
WIDE, HIGH, DEEP, UNDER = 4.4, 2.35, 2.3, 0.70


def _shop_walls():
    left, made = -WIDE / 2, Board()
    made.sheet(rectangle(0, 0, WIDE, HIGH), at=move(left, UNDER, THICK / 2 - DEEP))
    for x in (left + THICK / 2, -left - THICK / 2):
        made.sheet(rectangle(0, 0, DEEP - THICK, HIGH), at=move(x, UNDER, 0) @ turn("y", 90))
    for y in (UNDER + HIGH + 0.03, UNDER):
        made.sheet(rectangle(0, 0, WIDE + 0.3, DEEP + 0.25), at=move(left - 0.15, y, 0.13) @ turn("x", -90))
    for x in (left - 0.05, 0.05 - left):
        made.sheet(rectangle(0, 0, DEEP + 0.1, UNDER), at=move(x, 0, 0.05) @ turn("y", 90))
    return made.sheet(rectangle(0, 0, WIDE + 0.1, UNDER), at=move(left - 0.05, 0, -DEEP))


def _shop_front():
    left, made = -WIDE / 2, Board()
    made.sheet(rectangle(left, 0, WIDE, 0.42), "cream").sheet(rectangle(left, 1.55, WIDE, HIGH - 1.55), "cream")
    for x, wide in ((left, 0.28), (-0.62, 0.22), (0.40, 0.22), (-left - 0.28, 0.28)):
        made.sheet(rectangle(x, 0.42, wide, 1.13), "cream")
    return made


def _door():
    made = Board().sheet(rectangle(0, -0.42, 0.80, 1.53), "blue")
    made.sheet(rectangle(0.14, 0.55, 0.52, 0.80), "sky", move(0, 0, 0.05), 0.03)
    return made.sheet(disc(0.68, 0.42, 0.05, 10), "yellow", move(0, 0, 0.07), 0.05)


def _awning():
    made, stripes = Board(), 8
    wide = (WIDE + 0.2) / stripes
    hem = [(0, 0), (0, -0.16), *arc(wide / 2, -0.16, wide / 2, 180, 360, 8)[1:-1], (wide, -0.16), (wide, 0)]
    for i in range(stripes):
        x, name = i * wide - (WIDE + 0.2) / 2, "cream" if i % 2 else "red"
        made.sheet(rectangle(0, 0, wide, 0.86), name, move(x, 1.62, 0.74) @ turn("x", -52), 0.05)
        made.sheet(hem, name, move(x, 1.63, 0.75), 0.05)
    return made


def _tray():
    wide, high, deep = WIDE - 0.12, UNDER - 0.16, DEEP - 0.2
    made = Board().sheet(rectangle(-wide / 2, 0, wide, deep), "dark", move(0, 0.05) @ turn("x", -90))
    made.sheet(rectangle(-wide / 2 - 0.02, 0, wide + 0.04, high + 0.02), "yellow", move(0, 0.03))
    made.sheet(rectangle(-wide / 2, 0, wide, high), at=move(0, 0.03, -deep))
    for x in (THICK / 2 - wide / 2, wide / 2 - THICK / 2):
        made.sheet(rectangle(0, 0, deep, high - 0.02), at=move(x, 0.03) @ turn("y", 90))
    return made.sheet(round_corners(-0.42, 0.17, 0.84, 0.24, 0.1), "red", move(0, 0, 0.08), 0.10)


def till(model, at, line):
    """The drawer where the money goes, alone or in a shop. `line` is what its handle says."""
    model.add("shop tray", _tray, at)
    handle = lambda canvas: words(canvas, 80, 43, line, fit(line, 44, 140), "cream", "center")
    model.write(f"till {line}", at @ move(-0.40, 0.16, 0.08), 0.80, 0.26, handle, 0.056)


def shop(model, line, drawer, at=None, out=0.0, front=True, door=0.0, name="green"):
    """A shop with its sign, over a drawer that says `drawer`.

    `out` is how far the drawer is open, from 0 to 1, and `door` the door's angle. Without its `front`, the shop shows
    what's inside: things there stand at y = `UNDER`.
    """
    at = np.eye(4) if at is None else at
    model.add("shop walls", _shop_walls, at)
    till(model, at @ move(0, 0, 0.10 + out * 1.75), drawer)
    if not front:
        return
    face = at @ move(0, UNDER, 0.06)
    model.add("shop front", _shop_front, face)
    model.add("shop awning", _awning, face)
    model.add("shop door", _door, face @ move(-0.40, 0.44, -0.03) @ turn("y", -door))
    sign = at @ move(-1.75, UNDER + HIGH - 0.16, 0.20)
    model.add(f"sign {name}", lambda: Board().sheet(round_corners(0, 0, 3.5, 0.72, 0.08), name), sign)
    painted = lambda canvas: words(canvas, 350, 104, line, fit(line, 96, 640), "cream", "center")
    model.write(f"sign {line}", sign, 3.5, 0.72, painted)
