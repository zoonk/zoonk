"""The set: scene, light, color, camera, materials and the frame-by-frame animation recorder."""

import math

import bpy
from mathutils import Euler, Vector

FPS = 60
BPM = 128
BEAT = 60 / BPM

# The five store grounds (scripts/marketing/store/composition.mts) as (floor, glow, headline, accent).
GROUNDS = {
    "blue": ("#0f3df0", "#4b8afa", "#ffffff", "#acfff0"),
    "mint": ("#5fe0cd", "#d8fff5", "#0e1632", "#00705f"),
    "light": ("#a9c6ff", "#f2f6ff", "#0e1632", "#144af2"),
    "purple": ("#4a24c4", "#8f70ff", "#ffffff", "#acfff0"),
    "peach": ("#ffb45c", "#fff0d0", "#0e1632", "#a63a00"),
    "night": ("#1a0b4a", "#5a2fd6", "#ffffff", "#ff9ad5"),
}


def linear(color, alpha=1.0):
    """A hex color as the linear RGBA Blender works in."""
    text = color.lstrip("#")
    channels = [int(text[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return (*[c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels], alpha)


# ---------- easing ----------


def clamp(x, low=0.0, high=1.0):
    return max(low, min(high, x))


def ramp(t, start, end):
    """0 before start, 1 after end, linear between."""
    return clamp((t - start) / (end - start)) if end > start else float(t >= end)


def smooth(x):
    return x * x * (3 - 2 * x)


def out_cubic(x):
    return 1 - (1 - x) ** 3


def out_expo(x):
    return 1.0 if x >= 1 else 1 - 2 ** (-10 * x)


def in_cubic(x):
    return x**3


def in_out(x):
    return 4 * x**3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


def out_back(x, over=1.70158):
    return 1 + (over + 1) * (x - 1) ** 3 + over * (x - 1) ** 2


def mix(a, b, x):
    if isinstance(a, (tuple, list, Vector)):
        return tuple(mix(p, q, x) for p, q in zip(a, b))
    return a + (b - a) * x


def spring(t, start, freq=3.2, damp=7.0):
    """0 to 1 with a decaying overshoot: how everything lands."""
    x = t - start
    return 0.0 if x <= 0 else 1 - math.exp(-damp * x) * math.cos(2 * math.pi * freq * x)


def ring(t, start, freq=4.0, damp=6.0):
    """A struck thing: 0, a jolt, then a decaying wobble around 0."""
    x = t - start
    return 0.0 if x <= 0 else math.exp(-damp * x) * math.sin(2 * math.pi * freq * x)


def keys(t, *points, ease=smooth):
    """Value at t through (time, value) points. A point's third item overrides the ease into it."""
    if t <= points[0][0]:
        return points[0][1]
    for before, after in zip(points, points[1:]):
        if t <= after[0]:
            how = after[2] if len(after) > 2 else ease
            return mix(before[1], after[1], how(ramp(t, before[0], after[0])))
    return points[-1][1]


# ---------- materials ----------

_materials = {}


def material(name, color, rough=0.32, coat=0.35, glow=0.0, metal=0.0, soft=0.0, clear=1.0, tint=False, shine=0.5):
    """Toy vinyl. `glow` is self-light, `soft` is subsurface, `tint` takes the object's own color."""
    if name in _materials:
        return _materials[name]
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    tree = mat.node_tree
    shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    put = shader.inputs
    put["Base Color"].default_value = linear(color)
    put["Roughness"].default_value = rough
    put["Metallic"].default_value = metal
    put["Coat Weight"].default_value = coat
    put["Coat Roughness"].default_value = 0.12
    put["Subsurface Weight"].default_value = soft
    put["Subsurface Radius"].default_value = (0.25, 0.25, 0.25)
    put["Emission Color"].default_value = linear(color)
    put["Emission Strength"].default_value = glow
    put["Alpha"].default_value = clear
    put["Specular IOR Level"].default_value = shine
    if clear < 1:
        mat.surface_render_method = "BLENDED"
    if tint:
        info = tree.nodes.new("ShaderNodeObjectInfo")
        tree.links.new(info.outputs["Color"], put["Base Color"])
        if glow:
            tree.links.new(info.outputs["Color"], put["Emission Color"])
    _materials[name] = mat
    return mat


def picture(path, glow=0.95):
    """A captured screen. Mostly self-lit, so its colors stay the app's own."""
    name = f"picture:{path}"
    if name in _materials:
        return _materials[name]
    mat = material(name, "#ffffff", rough=0.9, coat=0, shine=0)
    tree = mat.node_tree
    shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    image = tree.nodes.new("ShaderNodeTexImage")
    image.image = bpy.data.images.load(str(path), check_existing=True)
    image.extension = "EXTEND"
    dim = tree.nodes.new("ShaderNodeMix")
    dim.data_type = "RGBA"
    dim.inputs[0].default_value = 1 - glow
    tree.links.new(image.outputs["Color"], dim.inputs[6])
    dim.inputs[7].default_value = (0, 0, 0, 1)
    tree.links.new(image.outputs["Color"], shader.inputs["Emission Color"])
    shader.inputs["Emission Strength"].default_value = glow
    back = tree.nodes.new("ShaderNodeMix")
    back.data_type = "RGBA"
    back.inputs[0].default_value = glow
    back.inputs[7].default_value = (0, 0, 0, 1)
    tree.links.new(image.outputs["Color"], back.inputs[6])
    tree.links.new(back.outputs[2], shader.inputs["Base Color"])
    tree.nodes.remove(dim)
    return mat


# ---------- objects ----------


def link(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def empty(name="pivot", at=(0, 0, 0), parent=None):
    obj = link(bpy.data.objects.new(name, None), parent)
    obj.location = at
    return obj


def mesh(name, make, mat=None, at=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), parent=None, soft=True):
    """An object from a bmesh recipe."""
    import bmesh

    data = bpy.data.meshes.new(name)
    build = bmesh.new()
    make(build)
    build.to_mesh(data)
    build.free()
    if soft:
        data.shade_smooth()
    if mat:
        data.materials.append(mat)
    obj = link(bpy.data.objects.new(name, data), parent)
    obj.location, obj.rotation_euler, obj.scale = at, rot, scale
    return obj


def ball(name, radii, mat, at=(0, 0, 0), rot=(0, 0, 0), parent=None, detail=48):
    import bmesh

    radii = (radii,) * 3 if isinstance(radii, (int, float)) else radii

    def make(build):
        bmesh.ops.create_uvsphere(build, u_segments=detail, v_segments=detail // 2, radius=1)
        bmesh.ops.scale(build, vec=radii, verts=build.verts)

    return mesh(name, make, mat, at, rot, parent=parent)


def box(name, size, mat, at=(0, 0, 0), rot=(0, 0, 0), parent=None, round=0.1, steps=5):
    import bmesh

    def make(build):
        bmesh.ops.create_cube(build, size=1)
        bmesh.ops.scale(build, vec=size, verts=build.verts)

    obj = mesh(name, make, mat, at, rot, parent=parent)
    bevel = obj.modifiers.new("round", "BEVEL")
    bevel.width, bevel.segments = min(round, min(size) * 0.49), steps
    return obj


def cylinder(name, radius, depth, mat, at=(0, 0, 0), rot=(0, 0, 0), parent=None, round=0.04, top=None):
    import bmesh

    def make(build):
        bmesh.ops.create_cone(
            build, cap_ends=True, segments=72, radius1=radius, radius2=radius if top is None else top, depth=depth
        )

    obj = mesh(name, make, mat, at, rot, parent=parent)
    if round:
        bevel = obj.modifiers.new("round", "BEVEL")
        bevel.width, bevel.segments, bevel.limit_method = round, 4, "ANGLE"
    return obj


def torus(name, radius, tube, mat, at=(0, 0, 0), rot=(math.pi / 2, 0, 0), parent=None):
    def make(build):
        rows = []
        for i in range(64):
            turn = 2 * math.pi * i / 64
            rows.append(
                [
                    build.verts.new(
                        (
                            (radius + tube * math.cos(a)) * math.cos(turn),
                            (radius + tube * math.cos(a)) * math.sin(turn),
                            tube * math.sin(a),
                        )
                    )
                    for a in (2 * math.pi * j / 16 for j in range(16))
                ]
            )
        for i in range(64):
            for j in range(16):
                build.faces.new(
                    (rows[i][j], rows[(i + 1) % 64][j], rows[(i + 1) % 64][(j + 1) % 16], rows[i][(j + 1) % 16])
                )

    return mesh(name, make, mat, at, rot, parent=parent)


def tube(name, points, radius, mat, at=(0, 0, 0), rot=(0, 0, 0), parent=None, radii=None, closed=False):
    """A round line through points. `radii` scales it at each point, for tapers."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution = "3D", radius, 6
    curve.use_fill_caps = True
    line = curve.splines.new("NURBS" if len(points) > 3 else "POLY")
    line.points.add(len(points) - 1)
    for i, point in enumerate(points):
        line.points[i].co = (*point, 1)
        line.points[i].radius = radii[i] if radii else 1
    if len(points) > 3:
        line.order_u, line.use_endpoint_u, line.resolution_u = 4, True, 10
    line.use_cyclic_u = closed
    curve.materials.append(mat)
    obj = link(bpy.data.objects.new(name, curve), parent)
    obj.location, obj.rotation_euler = at, rot
    return obj


def flat(name, points, depth, mat, at=(0, 0, 0), rot=(math.pi / 2, 0, 0), parent=None, round=0.02, resolution=10):
    """An extruded outline drawn in x and y, standing up to face the camera."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions, curve.fill_mode = "2D", "BOTH"
    curve.extrude, curve.bevel_depth, curve.bevel_resolution = depth / 2, round, 3
    curve.offset = -round
    line = curve.splines.new("POLY")
    line.points.add(len(points) - 1)
    for i, (x, y) in enumerate(points):
        line.points[i].co = (x, y, 0, 1)
    line.use_cyclic_u = True
    curve.materials.append(mat)
    obj = link(bpy.data.objects.new(name, curve), parent)
    obj.location, obj.rotation_euler = at, rot
    return obj


def bezier(points, steps=14):
    """Points along an SVG-style path: a start, then (control, end) or (control, control, end) tuples."""
    out = [points[0]]
    for part in points[1:]:
        start = out[-1]
        for i in range(1, steps + 1):
            u = i / steps
            if len(part) == 2:
                c, e = part
                out.append(tuple((1 - u) ** 2 * s + 2 * u * (1 - u) * p + u * u * q for s, p, q in zip(start, c, e)))
            else:
                c, d, e = part
                out.append(
                    tuple(
                        (1 - u) ** 3 * s + 3 * u * (1 - u) ** 2 * p + 3 * u * u * (1 - u) * r + u**3 * q
                        for s, p, r, q in zip(start, c, d, e)
                    )
                )
    return out


def rounded(width, height, radius, steps=10):
    """A rounded rectangle's outline, centered."""
    out = []
    for cx, cy, turn in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(steps + 1):
            a = math.radians(turn + 90 * i / steps)
            out.append((cx * (width / 2 - radius) + radius * math.cos(a), cy * (height / 2 - radius) + radius * math.sin(a)))
    return out


# ---------- recorder ----------

CHANNELS = (("location", 3), ("rotation_euler", 3), ("scale", 3))


class Shot:
    """One shot: updates run for every frame, then every moving object's channels become keyframes.

    Times are seconds from the shot's start. `beat(n)` is the n-th beat, so cuts and landings sit on the music.
    """

    def __init__(self, beats, ground="blue", wide=True, lead=0.0):
        self.beats, self.wide = beats, wide
        self.length = beats * BEAT
        self.updates, self.steps, self.tints, self.data = [], set(), set(), []
        self.ground = GROUNDS[ground]
        self.camera = None

    @staticmethod
    def beat(n):
        return n * BEAT

    def on(self, update):
        self.updates.append(update)
        return update

    def hold(self, *objects):
        """These jump between values (a mouth swap), never ease or blur between them."""
        self.steps.update(objects)

    def record(self, first, last):
        """Bakes frames first..last (shot frames), with one spare on each side for motion blur."""
        scene = bpy.context.scene
        frames = list(range(first - 1, last + 2))
        objects = [o for o in scene.objects if o.type != "LIGHT" or True]
        tracks = {o: [] for o in objects}
        colors = {o: [] for o in self.tints}
        extra = [[] for _ in self.data]
        for frame in frames:
            t = max(0.0, frame / FPS)
            for update in self.updates:
                update(t)
            for obj in objects:
                tracks[obj].append((*obj.location, *obj.rotation_euler, *obj.scale))
            for obj in colors:
                colors[obj].append(tuple(obj.color))
            for values, (holder, path) in zip(extra, self.data):
                values.append(getattr(holder, path))
        for obj, rows in tracks.items():
            offset = 0
            for path, size in CHANNELS:
                for index in range(size):
                    values = [row[offset + index] for row in rows]
                    if max(values) - min(values) > 1e-6:
                        write(obj, path, index, frames, values, obj in self.steps)
                offset += size
        for obj, rows in colors.items():
            for index in range(3):
                write(obj, "color", index, frames, [row[index] for row in rows], True)
        for values, (holder, path) in zip(extra, self.data):
            write(holder, path, None, frames, values, False)


def write(holder, path, index, frames, values, step):
    """Keyframes for one channel in one go."""
    if index is None:
        holder.keyframe_insert(path, frame=frames[0])
        curve = find(holder, path, 0)
    else:
        holder.keyframe_insert(path, index=index, frame=frames[0])
        curve = find(holder, path, index)
    points = curve.keyframe_points
    points.add(len(frames) - 1)
    flat_values = [n for pair in zip(frames, values) for n in pair]
    points.foreach_set("co", flat_values)
    kind = "CONSTANT" if step else "LINEAR"
    for point in points:
        point.interpolation = kind
    curve.update()


def find(holder, path, index):
    action = holder.animation_data.action
    slot = holder.animation_data.action_slot
    for layer in action.layers:
        for strip in layer.strips:
            bag = strip.channelbag(slot)
            for curve in bag.fcurves if bag else ():
                if curve.data_path == path and curve.array_index == index:
                    return curve
    raise KeyError(path)


# ---------- set ----------


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _materials.clear()
    scene = bpy.context.scene
    scene.render.fps = FPS
    return scene


def quality(scene, width, height, samples=32, blur=True, scale=100):
    render = scene.render
    render.engine = "BLENDER_EEVEE"
    render.resolution_x, render.resolution_y, render.resolution_percentage = width, height, scale
    render.use_motion_blur = blur
    render.motion_blur_shutter = 0.55
    render.image_settings.file_format = "PNG"
    render.image_settings.compression = 15
    eevee = scene.eevee
    eevee.taa_render_samples = samples
    eevee.use_raytracing = True
    eevee.motion_blur_steps = 1
    eevee.use_shadows = True
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"


def backdrop(ground, reach=70, wall=16, bend=9):
    """A seamless studio sweep in the ground's colors: floor in front, a glow rising behind."""
    floor, glow = ground[0], ground[1]

    def make(build):
        rows = []
        profile = [(-reach, 0.0), (wall - bend, 0.0)]
        profile += [
            (wall - bend + bend * math.sin(a), bend - bend * math.cos(a))
            for a in (math.pi / 2 * i / 16 for i in range(1, 17))
        ]
        profile += [(wall, reach)]
        for y, z in profile:
            rows.append([build.verts.new((x, y, z)) for x in (-reach * 1.6, reach * 1.6)])
        for a, b in zip(rows, rows[1:]):
            build.faces.new((a[0], a[1], b[1], b[0]))

    mat = material(f"sweep:{floor}", floor, rough=0.6, coat=0)
    tree = mat.node_tree
    shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    place = tree.nodes.new("ShaderNodeNewGeometry")
    split = tree.nodes.new("ShaderNodeSeparateXYZ")
    fade = tree.nodes.new("ShaderNodeMapRange")
    fade.interpolation_type = "SMOOTHERSTEP"
    fade.inputs["From Min"].default_value, fade.inputs["From Max"].default_value = 0.0, 15.0
    colors = tree.nodes.new("ShaderNodeMix")
    colors.data_type = "RGBA"
    colors.inputs[6].default_value, colors.inputs[7].default_value = linear(floor), linear(glow)
    tree.links.new(place.outputs["Position"], split.inputs[0])
    tree.links.new(split.outputs["Z"], fade.inputs["Value"])
    tree.links.new(fade.outputs[0], colors.inputs[0])
    tree.links.new(colors.outputs[2], shader.inputs["Base Color"])
    tree.links.new(colors.outputs[2], shader.inputs["Emission Color"])
    shader.inputs["Emission Strength"].default_value = mix(0.42, 0.36, paleness(ground))
    return mesh("sweep", make, mat, soft=True)


def lamp(name, at, look, size, power, color="#ffffff"):
    data = bpy.data.lights.new(name, "AREA")
    data.shape, data.size, data.energy, data.color = "DISK", size, power, linear(color)[:3]
    obj = link(bpy.data.objects.new(name, data))
    obj.location = at
    obj.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    return obj


def paleness(ground):
    """0 for a deep ground, 1 for a pastel one, which needs less light to keep its color."""
    r, g, b, _ = linear(ground[0])
    return smooth(clamp((0.3 * r + 0.6 * g + 0.1 * b) / 0.55))


def light(ground, strength=1.0):
    """A big soft key, a fill, and a rim that lifts characters off the ground color."""
    scene = bpy.context.scene
    strength *= mix(1.0, 0.8, paleness(ground))
    world = bpy.data.worlds.new("sky")
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    sky = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    sky.inputs[0].default_value = mix(linear("#ffffff"), linear(ground[1]), 0.35)
    sky.inputs[1].default_value = mix(0.75, 0.7, paleness(ground))
    return [
        lamp("key", (-7, -10, 12), (0, 0, 1.5), 7, 1900 * strength),
        lamp("fill", (9, -9, 5), (0, 0, 1.5), 8, 650 * strength),
        lamp("rim", (5, 9, 10), (0, 0, 2), 5, 1300 * strength),
    ]


class Camera:
    """A camera aimed at a point. `put` places it; `shake` adds impact."""

    def __init__(self, lens=50):
        data = bpy.data.cameras.new("camera")
        data.lens, data.sensor_fit, data.sensor_width = lens, "AUTO", 36
        self.data = data
        self.obj = link(bpy.data.objects.new("camera", data))
        bpy.context.scene.camera = self.obj

    def put(self, at, look, roll=0.0, shake=(0.0, 0.0), pan=0.0):
        at, look = Vector(at), Vector(look)
        turn = (look - at).to_track_quat("-Z", "Y").to_euler()
        turn.rotate(Euler((0, 0, pan)))
        turn.rotate_axis("Z", roll)
        turn.rotate_axis("X", shake[1])
        turn.rotate_axis("Y", shake[0])
        self.obj.location, self.obj.rotation_euler = at, turn


__all__ = [name for name in globals() if not name.startswith("_")]
