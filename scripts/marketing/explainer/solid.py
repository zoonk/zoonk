"""Solid 3D shapes for a style: made of points, lit by one sun, and drawn onto the frame with OpenGL."""

import functools
import math
import sys

import moderngl
import numpy as np
import skia

from draw import HEIGHT, SMOOTH, WIDTH, listening, rgb
from layer import Layer, frame_size

PLAIN, STRIPED, GLOWING, GLOSSY = range(4)
SHADOWS = 2048

# Places: matrices to put a shape somewhere, joined with `@`. The last one written happens first. y points up, and the
# viewer is toward z.


def move(x, y, z=0):
    place = np.eye(4)
    place[:3, 3] = x, y, z
    return place


def scale(x, y=None, z=None):
    return np.diag([x, x if y is None else y, x if z is None else z, 1.0])


def turn(axis, degrees):
    i, j = {"x": (1, 2), "y": (2, 0), "z": (0, 1)}[axis]
    cos, sin = math.cos(math.radians(degrees)), math.sin(math.radians(degrees))
    place = np.eye(4)
    place[i, i] = place[j, j] = cos
    place[i, j], place[j, i] = -sin, sin
    return place


def _look(eye, target, up=(0, 1, 0)):
    eye, target = np.asarray(eye, float), np.asarray(target, float)
    forward = (target - eye) / np.linalg.norm(target - eye)
    right = np.cross(forward, up)
    right /= np.linalg.norm(right)
    view = np.eye(4)
    view[:3, :3] = right, np.cross(right, forward), -forward
    view[:3, 3] = -view[:3, :3] @ eye
    return view


def _lens(field, near=0.1, far=80):
    zoom = 1 / math.tan(math.radians(field) / 2)
    lens = np.diag([zoom * HEIGHT / WIDTH, zoom, (far + near) / (near - far), 0])
    lens[2, 3], lens[3, 2] = 2 * far * near / (near - far), -1
    return lens


def _flat_lens(reach, near=0.1, far=40):
    lens = np.diag([1 / reach, 1 / reach, -2 / (far - near), 1])
    lens[2, 3] = -(far + near) / (far - near)
    return lens


def linear(name):
    """A color's light, which is what the sun multiplies."""
    return tuple((part / 255) ** 2.2 for part in rgb(name))


def _unit(vectors):
    return vectors / np.maximum(np.linalg.norm(vectors, axis=-1, keepdims=True), 1e-9)


def _circle(count, start=0, end=2 * np.pi, closed=True):
    around = np.linspace(start, end, count, endpoint=not closed)
    return np.cos(around), np.sin(around)


class Mesh:
    """A shape made of triangles. Every method adds to it and returns it, so they chain.

    `kind` is how a part takes the light: `PLAIN`, `STRIPED` for a cut face, `GLOWING` for its flat color, or `GLOSSY`.
    """

    def __init__(self):
        self.parts = []

    def join(self, other, place=None):
        """Adds another shape, put in its place."""
        place = np.eye(4) if place is None else place
        for part in other.parts:
            part = part.copy()
            part[:, :3] = part[:, :3] @ place[:3, :3].T + place[:3, 3]
            part[:, 3:6] = part[:, 3:6] @ np.linalg.inv(place[:3, :3])
            self.parts.append(part)
        return self

    def triangles(self, points, normals, name, kind=PLAIN):
        """Three points each. `name` is a color, or the light of every point."""
        points = np.asarray(points, float).reshape(-1, 3)
        light = np.asarray(linear(name) if isinstance(name, str) else name, float)
        spread = [np.broadcast_to(np.asarray(each, float), points.shape) for each in (normals, light)]
        self.parts.append(np.hstack([points, *spread, np.full((len(points), 1), kind)]).astype("f4"))
        return self

    def surface(self, points, name, kind=PLAIN, closed=(False, False), smooth=True, lights=None):
        """A skin over a grid of points, `[u, v, xyz]`. A `closed` side joins its last points to its first.

        `lights` gives every point its own color, from `linear`.
        """
        points = np.asarray(points, float)
        count = points.shape[:2]
        i, j = (
            grid.ravel()
            for grid in np.meshgrid(*(np.arange(n if ring else n - 1) for n, ring in zip(count, closed)), indexing="ij")
        )
        after, beside = (i + 1) % count[0], (j + 1) % count[1]
        corners = ((i, j), (after, j), (after, beside), (i, j), (after, beside), (i, beside))
        spread = lambda grid: np.stack([grid[corner] for corner in corners], 1).reshape(-1, 3)
        flat = spread(points)
        if smooth:
            slopes = []
            for axis, ring in enumerate(closed):
                slope = np.roll(points, -1, axis) - np.roll(points, 1, axis)
                if not ring:
                    line, ends = np.moveaxis(points, axis, 0), np.moveaxis(slope, axis, 0)
                    ends[0], ends[-1] = line[1] - line[0], line[-1] - line[-2]
                slopes.append(slope)
            normals = spread(_unit(np.cross(*slopes)))
        else:
            sides = flat.reshape(-1, 3, 3)
            normals = np.repeat(_unit(np.cross(sides[:, 1] - sides[:, 0], sides[:, 2] - sides[:, 0])), 3, 0)
        if lights is not None:
            name = np.repeat(np.broadcast_to(lights, points.shape)[i, j], 6, 0)
        return self.triangles(flat, normals, name, kind)

    def box(self, x, y, z, wide, high, deep, name, kind=PLAIN):
        """A block from its lower left back corner."""
        corner, size = np.array([x, y, z], float), np.diag([wide, high, deep]).astype(float)
        for axis in range(3):
            one, other = size[(axis + 1) % 3], size[(axis + 2) % 3]
            for far in (0, 1):
                start = corner + far * size[axis]
                face = [start, start + one, start + one + other, start, start + one + other, start + other]
                self.triangles(face, np.eye(3)[axis] * (2 * far - 1), name, kind)
        return self

    def turned(self, profile, name, axis="x", kind=PLAIN, count=40, lights=None):
        """A shape from a lathe. `profile` is a list of points along the axis and how far the skin is from it."""
        profile = np.asarray(profile, float)
        (cos, sin), along = _circle(count), np.repeat(profile[:, :1], count, 1)
        a, b = profile[:, 1:] * cos, profile[:, 1:] * sin
        grid = {"x": (along, a, b), "y": (a, along, -b), "z": (-b, a, along)}[axis]
        return self.surface(np.stack(grid, 2), name, kind, (False, True), lights=lights)

    def half(self, profile, name, cut, axis="y", kind=PLAIN, face=STRIPED, hollow=None, inside=None, lift=0.0):
        """Half of a `turned` shape, open toward the viewer, with its face in the color `cut`.

        `hollow` is the profile of an empty space in it, whose walls are `inside`. Give each layer inside another a
        little more `lift`, such as 0.004, so its face shows over the one around it.
        """
        profile = np.asarray(profile, float)
        upright = lambda along, across, deep: np.stack(
            (along, across, deep) if axis == "x" else (across, along, deep), 2
        )

        def skin(line, color, how):
            cos, sin = _circle(28, np.pi, 2 * np.pi, closed=False)
            along = np.repeat(line[:, :1], len(cos), 1)
            self.surface(upright(along, line[:, 1:] * cos, line[:, 1:] * sin + lift), color, how)

        skin(profile, name, kind)
        gap = np.zeros(len(profile))
        if hollow is not None:
            hollow = np.asarray(hollow, float)
            ends = [hollow[0, 0], hollow[-1, 0]]
            fine = np.unique(
                np.concatenate([profile[:, 0], hollow[:, 0], [end + d for end in ends for d in (-1e-4, 1e-4)]])
            )
            fine = fine[(fine >= profile[0, 0]) & (fine <= profile[-1, 0])]
            profile = np.column_stack([fine, np.interp(fine, *profile.T)])
            gap = np.minimum(np.interp(fine, *hollow.T, left=0, right=0), profile[:, 1])
            skin(hollow, inside or name, PLAIN)
        for side in (-1, 1):
            across = np.stack([gap, profile[:, 1]], 1) * side
            along = np.repeat(profile[:, :1], 2, 1)
            self.surface(upright(along, across, np.full(across.shape, lift)), cut, face, smooth=False)
        return self

    def ball(self, x, y, z, radius, name, kind=PLAIN, count=20, squash=1.0):
        down = np.linspace(0, np.pi, count // 2 + 1)[:, None]
        cos, sin = _circle(count)
        across, up = radius * np.sin(down), np.broadcast_to(y + radius * squash * np.cos(down), (len(down), count))
        return self.surface(np.stack([x + across * cos, up, z + across * sin], 2), name, kind, (False, True))

    def thread(self, points, radius, name, kind=PLAIN, count=7, tapered=True):
        """A round thread along points."""
        points = np.asarray(points, float)
        if len(points) < 2:
            return self
        along = _unit(np.gradient(points, axis=0))
        side = np.cross(along, [0, 0, 1.0])
        long = np.linalg.norm(side, axis=1, keepdims=True)
        side = np.where(long > 0.05, side / np.maximum(long, 1e-9), [0, 1.0, 0])
        thick = np.full(len(points), float(radius))
        if tapered:
            thick[[0, -1]] *= 0.05
        cos, sin = (part[None, :, None] for part in _circle(count))
        ring = side[:, None] * cos + np.cross(along, side)[:, None] * sin
        return self.surface(points[:, None] + thick[:, None, None] * ring, name, kind, (False, True))

    def arrow(self, start, end, radius, name, kind=PLAIN):
        """A solid arrow. One that's still too short to see is left out, so it can grow from nothing."""
        start, end = np.asarray(start, float), np.asarray(end, float)
        length = np.linalg.norm(end - start)
        if length < 1e-4:
            return self
        along = (end - start) / length
        neck = end - along * min(length * 0.6, radius * 4.2)
        side = np.cross(along, [0, 0, 1.0])
        side = _unit(side) if np.linalg.norm(side) > 0.05 else np.array([1.0, 0, 0])
        cos, sin = (part[:, None] for part in _circle(24))
        ring = lambda center, size: center + size * (side * cos + np.cross(along, side) * sin)
        rings = ((start, 1e-4), (start, radius), (neck, radius), (neck, radius * 2.5), (end, 1e-4))
        for i, (one, other) in enumerate(zip(rings, rings[1:])):
            self.surface(np.stack([ring(*one), ring(*other)]), name, kind, (False, True), smooth=i in (1, 3))
        return self


VERTEX = """#version 330
in vec3 point; in vec3 normal; in vec3 light; in float kind;
uniform mat4 view, place, sunlight;
out vec3 at, facing, shade, spot, side; out vec4 lit; flat out float how;
void main() {
  vec4 world = place * vec4(point, 1.);
  at = world.xyz;
  facing = mat3(transpose(inverse(place))) * normal;
  shade = light;
  spot = point;
  side = normal;
  how = kind;
  lit = sunlight * world;
  gl_Position = view * world;
}"""

# What every look needs: `at` in the world, `spot` on the shape itself, and how much sun gets there.
SUNLIGHT = """#version 330
in vec3 at, facing, shade, spot, side; in vec4 lit; flat in float how;
out vec4 color;
uniform vec3 eye, sun, background;
uniform sampler2DShadow shadows;
uniform int ground;
uniform vec2 size;
uniform float alpha, softness;
const vec2 AROUND[12] = vec2[](
  vec2(-.326, -.406), vec2(-.840, -.074), vec2(-.696, .457), vec2(-.203, .621), vec2(.962, -.195), vec2(.473, -.480),
  vec2(.519, .767), vec2(.185, -.893), vec2(.507, .064), vec2(.896, .412), vec2(-.322, -.933), vec2(-.792, -.598)
);

float sunny(float bias, float spread) {
  vec3 q = lit.xyz / lit.w * .5 + .5;
  if (any(lessThan(q, vec3(0.))) || any(greaterThan(q, vec3(1.)))) return 1.;
  float angle = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.283;
  mat2 spin = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
  float sum = 0.;
  for (int i = 0; i < 12; i++) sum += texture(shadows, vec3(q.xy + spin * AROUND[i] * spread, q.z - bias));
  return sum / 12.;
}

vec4 seen(vec3 light, float a) { return vec4(pow(clamp(light, 0., 1.), vec3(1. / 2.2)), a); }
"""

# Smooth shapes in a studio. A style with another material writes its own `main`.
STUDIO = (
    SUNLIGHT
    + """
void main() {
  if (ground > 0) {
    vec2 u = gl_FragCoord.xy / size;
    float far = length((u - vec2(.5, .56)) * vec2(1.25, 1.));
    vec3 wall = background * mix(1.10, .80, smoothstep(.1, .95, far));
    float open = ground > 1 ? sunny(.0015, softness) * .55 + sunny(.0015, softness * 3.) * .45 : 1.;
    color = seen(wall * mix(vec3(.50, .47, .56), vec3(1.), open), 1.);
    return;
  }
  vec3 n = normalize(facing), v = normalize(eye - at), own = shade;
  if (dot(n, v) < 0.) n = -n;
  bool glossy = how > 2.5;
  if (how > 1.5 && !glossy) { color = seen(own, alpha); return; }
  if (how > .5 && !glossy) {
    float stripe = (at.x + at.y) * 9., edge = fwidth(stripe) * 1.2;
    own *= mix(1., .80, smoothstep(.14 - edge, .14 + edge, .5 - abs(fract(stripe) - .5)));
  }
  float direct = max(dot(n, sun), 0.);
  float open = direct > 0. ? sunny(.0022, softness * .55) : 0.;
  vec3 bounce = vec3(.40, .36, .42) * mix(vec3(1.), background * 1.5, .45);
  vec3 around = mix(bounce, vec3(.66, .70, .78), n.y * .5 + .5);
  float fill = max(dot(n, normalize(vec3(-.7, .25, .5))), 0.);
  vec3 light = own * (around * .78 + vec3(1.02, .97, .90) * direct * open * .95 + vec3(.20, .24, .34) * fill);
  float shine = pow(max(dot(n, normalize(sun + v)), 0.), glossy ? 70. : 26.);
  light += shine * open * (glossy ? 1. : .28) * .45;
  light += vec3(.75, .85, 1.) * pow(1. - max(dot(n, v), 0.), 3.5) * (glossy ? .35 : .13);
  color = seen(light / (1. + max(max(light.r, max(light.g, light.b)) - .92, 0.)), alpha);
}"""
)

CAST = """#version 330
in vec3 point;
uniform mat4 sunlight, place;
void main() { gl_Position = sunlight * place * vec4(point, 1.); }"""


class _Drawer:
    """What stays on the graphics card between frames. Without a card, Mesa draws the same in software."""

    def __init__(self, look):
        where = {"backend": "egl"} if sys.platform == "linux" else {}
        self.context = moderngl.create_standalone_context(**where)
        self.color = self.context.program(VERTEX, look)
        self.cast = self.context.program(CAST, "#version 330\nvoid main() {}")
        self.shadows = self.context.depth_texture((SHADOWS, SHADOWS))
        self.shadows.compare_func = "<="
        self.shadows.repeat_x = self.shadows.repeat_y = False
        self.sunlit = self.context.framebuffer(depth_attachment=self.shadows)
        self.kept, self.frames = {}, {}
        wide = lambda size, y=None: [
            [[a * size, b * size, 0] if y is None else [a * size, y, b * size] for b in (-1, 1)] for a in (-1, 1)
        ]
        self.wall = self.load(Mesh().surface(wide(1), "white"))
        self.floor = self.load(Mesh().surface(wide(60, 0), "white"))

    def load(self, mesh):
        """The shape as it's drawn and as it casts its shadow, and the memory both read."""
        if not mesh.parts:
            return None
        points = self.context.buffer(np.concatenate(mesh.parts).tobytes())
        seen = self.context.vertex_array(self.color, [(points, "3f 3f 3f 1f", "point", "normal", "light", "kind")])
        return seen, self.context.vertex_array(self.cast, [(points, "3f 28x", "point")]), points

    def set(self, **values):
        """What the look asks for. The names it doesn't use are skipped."""
        for name, value in values.items():
            if name not in self.color:
                continue
            if isinstance(value, bytes):
                self.color[name].write(value)
            else:
                self.color[name].value = value

    def show(self, shape, place, **values):
        self.set(place=place if isinstance(place, bytes) else flat(place), **values)
        shape[0].render()

    def frame(self, size):
        """Where a picture of this size is drawn, with soft edges, and where it's read from."""
        if size not in self.frames:
            soft = [self.context.renderbuffer(size, 4, samples=4)], self.context.depth_renderbuffer(size, samples=4)
            self.frames[size] = [
                self.context.framebuffer(*soft),
                self.context.framebuffer([self.context.renderbuffer(size, 4)]),
            ]
        return self.frames[size]


@functools.cache
def _drawer(look):
    return _Drawer(look)


def flat(matrix):
    return np.asarray(matrix, "f4").T.tobytes()


class Stage:
    """One 3D picture that fills the frame. Add its shapes, then `draw`, and put words over it with `on_screen`.

    `eye` is where the viewer is, `target` what they look at, and `field` how wide they see, in degrees. The backdrop is
    one color with no horizon, and only shadows show where the `floor` is. None takes the floor away, for the sky.
    Shadows reach as far as `reach` around `center`.
    """

    look = STUDIO

    def __init__(
        self,
        canvas,
        background,
        eye=(0, 2.2, 7),
        target=(0, 0, 0),
        field=30,
        floor=0.0,
        sun=(-0.45, 0.95, 0.55),
        reach=4.2,
        center=(0, 0, 0),
        softness=0.006,
    ):
        self.canvas, self.background, self.eye = canvas, background, eye
        self.floor, self.softness = floor, softness
        self.view = _lens(field) @ _look(eye, target)
        self.sun = _unit(np.asarray(sun, float))
        center = np.asarray(center, float)
        up = (0, 0, -1) if abs(self.sun[1]) > 0.98 else (0, 1, 0)
        self.sunlight = _flat_lens(reach) @ _look(center + self.sun * 18, center, up)
        self.shapes, self.passing = [], []

    @property
    def drawer(self):
        return _drawer(self.look)

    def add(self, name, build, place=None, alpha=1.0, casts=True):
        """A shape that never changes. `build` makes its mesh once, and it's kept under `name`."""
        if listening():
            return
        kept = self.drawer.kept
        if name not in kept:
            kept[name] = self.drawer.load(build())
        self._put(kept[name], place, alpha, casts)

    def once(self, mesh, place=None, alpha=1.0, casts=True):
        """A shape made for this frame only, such as a thread that grows."""
        shape = None if listening() else self.drawer.load(mesh)
        if shape:
            self._put(shape, place, alpha, casts)
            self.passing.append(shape)

    def _put(self, shape, place, alpha, casts):
        self.shapes.append((shape, flat(np.eye(4) if place is None else place), alpha, casts))

    def _framed(self):
        """The camera, how many pixels it draws, and the part of the stage they fill."""
        if isinstance(self.canvas, Layer):
            x, y, wide, high = region = self.canvas.region
            to_region = np.eye(4)
            to_region[0, 0], to_region[0, 3] = WIDTH / wide, (WIDTH - 2 * x) / wide - 1
            to_region[1, 1], to_region[1, 3] = HEIGHT / high, 1 - (HEIGHT - 2 * y) / high
            view, (width, height), zoom = to_region @ self.view, frame_size(), self.canvas.zoom
        else:
            view, (width, height), region = self.view, (WIDTH, HEIGHT), (0, 0, WIDTH, HEIGHT)
            zoom = min(1, abs(self.canvas.getTotalMatrix().getScaleX()) or 1)
        return view, (max(16, round(width * zoom)), max(9, round(height * zoom))), skia.Rect.MakeXYWH(*region)

    def on_screen(self, point):
        """Where a point of the picture is in the frame."""
        x, y, _, depth = self.view @ np.append(np.asarray(point, float), 1)
        return (x / depth * 0.5 + 0.5) * WIDTH, (0.5 - y / depth * 0.5) * HEIGHT

    def backdrop(self, drawer, view):
        """What's behind and under the shapes."""
        drawer.context.disable(moderngl.DEPTH_TEST)
        drawer.show(drawer.wall, np.eye(4), ground=1, view=flat(np.eye(4)))
        drawer.set(view=flat(view))
        if self.floor is not None:
            drawer.show(drawer.floor, move(0, self.floor), ground=2)
        drawer.set(ground=0)
        drawer.context.enable(moderngl.DEPTH_TEST)

    def finish(self, drawer):
        """What goes on last, over the shapes."""

    def draw(self):
        if listening():
            return
        drawer = self.drawer
        context, cast = drawer.context, drawer.cast
        view, size, region = self._framed()
        soft, plain = drawer.frame(size)

        context.enable(moderngl.DEPTH_TEST)
        context.disable(moderngl.CULL_FACE | moderngl.BLEND)
        drawer.sunlit.use()
        drawer.sunlit.clear(depth=1.0)
        cast["sunlight"].write(flat(self.sunlight))
        for (_, shadow, _), place, _, casts in self.shapes:
            if casts:
                cast["place"].write(place)
                shadow.render()

        soft.use()
        soft.clear(0, 0, 0, 1, depth=1.0)
        drawer.shadows.use(0)
        drawer.set(shadows=0, sunlight=flat(self.sunlight), view=flat(view), size=size, softness=self.softness)
        drawer.set(eye=tuple(self.eye), sun=tuple(self.sun), background=linear(self.background), alpha=1.0)
        self.backdrop(drawer, view)
        context.blend_func = (
            *(moderngl.SRC_ALPHA, moderngl.ONE_MINUS_SRC_ALPHA),
            *(moderngl.ONE, moderngl.ONE),
        )
        # What's see-through goes last, over everything behind it.
        for shape, place, alpha, _ in sorted(self.shapes, key=lambda each: each[2] < 1):
            if alpha < 1:
                context.enable(moderngl.BLEND)
                soft.depth_mask = False
            drawer.show(shape, place, alpha=float(alpha))
        context.enable(moderngl.BLEND)
        soft.depth_mask = False
        self.finish(drawer)
        soft.depth_mask = True

        context.copy_framebuffer(plain, soft)
        pixels = np.frombuffer(plain.read(components=4, alignment=1), np.uint8).reshape(size[1], size[0], 4)
        pixels = pixels[::-1].copy()
        pixels[..., 3] = 255
        for shape in self.passing:
            for each in shape:
                each.release()
        self.passing = []
        picture = skia.Image.fromarray(pixels, skia.kRGBA_8888_ColorType)
        if isinstance(self.canvas, Layer):
            self.canvas.add("solid", (picture, region))
        else:
            self.canvas.drawImageRect(picture, region, SMOOTH)
