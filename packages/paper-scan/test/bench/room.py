"""Renders classrooms of students holding cards. Run by rooms.mts, which writes the plan it reads."""

import json
import math
import os
import random
import sys

import bpy
from mathutils import Euler, Matrix, Vector

plan = json.load(open(sys.argv[sys.argv.index("--") + 1]))
TEXTURES = plan["textures"]
OUT = plan["out"]
SIDE = plan["cardSide"] / 1000

SKIN = [(0.72, 0.50, 0.38), (0.55, 0.34, 0.23), (0.36, 0.20, 0.12), (0.17, 0.09, 0.055), (0.06, 0.032, 0.022)]
HAIR = [(0.01, 0.008, 0.006), (0.06, 0.03, 0.015), (0.25, 0.14, 0.05), (0.02, 0.015, 0.012)]


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color=None, image=None, roughness=0.8, emission=0.0, scale=None):
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    nodes, links = made.node_tree.nodes, made.node_tree.links
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = roughness

    if image:
        texture = nodes.new("ShaderNodeTexImage")
        texture.image = bpy.data.images.load(os.path.join(TEXTURES, image), check_existing=True)
        texture.interpolation = "Cubic"
        links.new(texture.outputs["Color"], shader.inputs["Base Color"])

        if scale:
            place = nodes.new("ShaderNodeTexCoord")
            mapping = nodes.new("ShaderNodeMapping")
            mapping.inputs["Scale"].default_value = (scale, scale, scale)
            links.new(place.outputs["UV"], mapping.inputs["Vector"])
            links.new(mapping.outputs["Vector"], texture.inputs["Vector"])
    elif color:
        shader.inputs["Base Color"].default_value = (*color, 1)

    if emission:
        shader.inputs["Emission Color"].default_value = (*(color or (1, 1, 1)), 1)
        shader.inputs["Emission Strength"].default_value = emission

    return made


def add(kind, location, scale, mat, rotation=(0, 0, 0)):
    maker = {
        "box": lambda: bpy.ops.mesh.primitive_cube_add(size=1),
        "ball": lambda: bpy.ops.mesh.primitive_uv_sphere_add(radius=0.5, segments=20, ring_count=12),
        "tube": lambda: bpy.ops.mesh.primitive_cylinder_add(radius=0.5, depth=1, vertices=16),
        "plane": lambda: bpy.ops.mesh.primitive_plane_add(size=1),
    }[kind]
    maker()
    made = bpy.context.object
    made.location, made.scale, made.rotation_euler = location, scale, rotation
    made.data.materials.append(mat)

    if kind in ("ball", "tube"):
        bpy.ops.object.shade_smooth()

    return made


def limb(start, end, thickness, mat):
    start, end = Vector(start), Vector(end)
    along = end - start
    made = add("tube", (start + end) / 2, (thickness, thickness, along.length), mat)
    made.rotation_euler = along.to_track_quat("Z", "Y").to_euler()


def card_mesh(bend):
    """A square with its corner cut, curved by hand pressure. It faces -Y with its top at +Z."""
    steps = 12
    cut = 0.1
    points, faces, places = [], [], []

    for row in range(steps + 1):
        for column in range(steps + 1):
            u, v = column / steps, row / steps
            short = cut - (u + 1 - v)

            if short > 0:
                u, v = u + short / 2, v - short / 2

            points.append(((u - 0.5) * SIDE, bend * SIDE * ((2 * u - 1) ** 2 - 0.4), (v - 0.5) * SIDE))
            places.append((u, v))

    for row in range(steps):
        for column in range(steps):
            at = row * (steps + 1) + column
            faces.append((at, at + 1, at + steps + 2, at + steps + 1))

    mesh = bpy.data.meshes.new("card")
    mesh.from_pydata(points, [], faces)
    layer = mesh.uv_layers.new()

    for loop in mesh.loops:
        layer.data[loop.index].uv = places[loop.vertex_index]

    for face in mesh.polygons:
        face.use_smooth = True

    return mesh


def build_room(room, rng):
    wall = material("wall", rng.choice([(0.75, 0.73, 0.68), (0.55, 0.65, 0.68), (0.8, 0.76, 0.6)]))
    floor = material("floor", image=rng.choice(["checker.png", "tiles.png", "wood.png"]), scale=8, roughness=0.4)
    add("plane", (0, 5, 0), (10, 12, 1), floor)
    add("plane", (0, 9.6, 1.5), (10, 3.2, 1), wall, (math.pi / 2, 0, 0))
    add("plane", (-5, 5, 1.5), (12, 3.2, 1), wall, (math.pi / 2, 0, math.pi / 2))
    add("plane", (5, 5, 1.5), (12, 3.2, 1), wall, (math.pi / 2, 0, -math.pi / 2))
    add("plane", (0, 5, 3.1), (10, 12, 1), material("ceiling", (0.8, 0.8, 0.8)), (math.pi, 0, 0))

    for i in range(room["posters"]):
        image = rng.choice(plan["posters"])
        size = rng.uniform(0.3, 1.1)
        add("plane", (-4.3 + i * 8.6 / max(room["posters"] - 1, 1), 9.57, rng.uniform(1.1, 2.4)),
            (size, size, 1), material("poster", image=image, roughness=0.5), (math.pi / 2, rng.uniform(-0.05, 0.05), 0))

    shelf = material("shelf", (0.3, 0.18, 0.09))
    for i in range(room["books"]):
        x = -4 + rng.random() * 8
        add("box", (x, 9.3, 0.9), (1.2, 0.3, 0.04), shelf)
        for j in range(18):
            tall = rng.uniform(0.18, 0.3)
            add("box", (x - 0.55 + j * 0.065, 9.28, 0.92 + tall / 2), (rng.uniform(0.02, 0.06), 0.2, tall),
                material("book", (rng.random() ** 2, rng.random() ** 2, rng.random() ** 2)))

    # Daylight: panes that glow, and an area lamp for each so the light reaches the room.
    day = room["day"]
    if day:
        glass = material("glass", (0.85, 0.93, 1), emission=day * 3)
        frame = material("frame", (0.05, 0.05, 0.05))
        spots = [(-4.95, 2.5 + i * 2.3, 1.7) for i in range(3)] if room["window"] == "side" else [(-3 + i * 3, 9.5, 1.7) for i in range(3)]
        for x, y, z in spots:
            side = room["window"] == "side"
            turn = (math.pi / 2, 0, math.pi / 2) if side else (math.pi / 2, 0, 0)
            add("plane", (x, y, z), (1.7, 1.5, 1), glass, turn)
            for k in (-0.85, 0, 0.85):
                add("box", (x + (0.03 if side else k), y + (k if side else -0.03), z), (0.05, 0.05, 1.5), frame)
            lamp = bpy.data.lights.new("day", "AREA")
            lamp.energy, lamp.size, lamp.color = day * 60, 1.6, (0.85, 0.93, 1)
            made = bpy.data.objects.new("day", lamp)
            made.location = (x + 0.15, y, z) if side else (x, y - 0.15, z)
            made.rotation_euler = (0, -math.pi / 2, 0) if side else (-math.pi / 2, 0, 0)
            bpy.context.collection.objects.link(made)

    for x in (-2, 2):
        for y in (2, 5, 8):
            lamp = bpy.data.lights.new("lamp", "AREA")
            lamp.shape, lamp.size, lamp.size_y = "RECTANGLE", 1.2, 0.3
            lamp.energy = room["lamps"] * 28
            made = bpy.data.objects.new("lamp", lamp)
            made.location = (x, y, 3)
            bpy.context.collection.objects.link(made)

    if room["projector"]:
        beam = bpy.data.lights.new("projector", "SPOT")
        beam.energy, beam.spot_size, beam.spot_blend = room["projector"] * 900, 0.5, 0.1
        made = bpy.data.objects.new("projector", beam)
        made.location = (rng.uniform(-0.8, 0.8), -0.5, 2.7)
        made.rotation_euler = (Vector((rng.uniform(-1, 1), 5, 1.3)) - made.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.collection.objects.link(made)

    world = bpy.data.worlds.new("world")
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == "BACKGROUND").inputs["Color"].default_value = (*[0.25 * room["fill"]] * 3, 1)
    bpy.context.scene.world = world


def build_student(card, rng):
    x, y, z = card["x"], card["y"], card["z"]
    skin = material("skin", SKIN[card["skin"]], roughness=0.55)
    shirt_image = card["shirt"]
    shirt = material("shirt", image=shirt_image, scale=3) if shirt_image else material("shirt", tuple(rng.random() ** 2.2 for _ in range(3)))
    hair = material("hair", rng.choice(HAIR), roughness=0.4)
    body_x = x + rng.uniform(-0.05, 0.05)
    behind = y + 0.32
    add("ball", (body_x, behind, 0.72), (0.42, 0.26, 0.75), shirt)
    add("ball", (body_x, behind, 1.2), (0.19, 0.21, 0.25), skin)
    add("ball", (body_x, behind + 0.025, 1.235), (0.215, 0.23, 0.24), hair)
    add("box", (body_x, y + 0.02, 0.66), (0.65, 0.42, 0.03), material("desk", (0.5, 0.36, 0.2), roughness=0.4))

    holder = bpy.data.objects.new("card", card_mesh(card["bend"]))
    sheet = material("sheet", image=f"card-{card['number']}.png", roughness=card["gloss"])
    holder.data.materials.append(sheet)
    lean = Euler((card["pitch"], 0, card["yaw"]), "XYZ").to_matrix()
    face = lean @ Euler((0, card["roll"], 0)).to_matrix()
    turned = lean @ Euler((0, card["roll"] - card["answer"] * math.pi / 2, 0)).to_matrix()
    holder.matrix_world = Matrix.Translation((x, y, z)) @ turned.to_4x4()
    bpy.context.collection.objects.link(holder)
    middle = Vector((x, y, z))

    for thumb in card["thumbs"]:
        out, along, reach = thumb["side"], thumb["along"], thumb["reach"] / 1000
        # `out` picks an edge of the card as it's held: 0 right, 1 bottom, 2 left.
        edge = {0: Vector((1, 0, 0)), 1: Vector((0, 0, -1)), 2: Vector((-1, 0, 0))}[out]
        across = Vector((0, 0, 1)) if out != 1 else Vector((1, 0, 0))
        root = middle + face @ (edge * (SIDE / 2 + 0.02) + across * along * SIDE + Vector((0, -0.004, 0)))
        tip = middle + face @ (edge * (SIDE / 2 - reach + 0.008) + across * (along * SIDE + rng.uniform(-0.01, 0.01)) + Vector((0, -0.007, 0)))
        limb(root, tip, 0.019, skin)
        add("ball", tip, (0.019, 0.017, 0.019), skin)
        palm = middle + face @ (edge * (SIDE / 2 + 0.03) + across * along * SIDE + Vector((0, 0.03, 0)))
        add("ball", palm, (0.08, 0.06, 0.08), skin)
        elbow = Vector((body_x + (edge.x or rng.choice([-1, 1])) * 0.27, behind - 0.12, 0.8))
        limb(palm, elbow, 0.055, skin)
        limb(elbow, (body_x + (0.17 if elbow.x > body_x else -0.17), behind, 1.0), 0.085, shirt)

    return holder


def share_seen(scene, camera, holder, own):
    """How much of the mark other people hide, and how much its own student's fingers do."""
    graph = bpy.context.evaluated_depsgraph_get()
    origin = camera.matrix_world.translation
    clear_of_others, clear_of_all, count = 0, 0, 12

    for i in range(count):
        for j in range(count):
            u, v = ((i + 0.5) / count - 0.5) * 0.82, ((j + 0.5) / count - 0.5) * 0.82
            point = holder.matrix_world @ Vector((u * SIDE, -0.001, v * SIDE))
            away = (point - origin)
            hit, _, _, _, thing, _ = scene.ray_cast(graph, origin, away.normalized(), distance=away.length - 0.012)

            if not hit or thing.name == holder.name:
                clear_of_others += 1
                clear_of_all += 1
            elif thing.name in own:
                clear_of_others += 1

    return clear_of_others / count**2, clear_of_all / count**2


def corners_in(scene, camera, holder):
    from bpy_extras.object_utils import world_to_camera_view

    half = 0.41 * SIDE
    spots = [(-half, half), (half, half), (half, -half), (-half, -half)]
    seen = [world_to_camera_view(scene, camera, holder.matrix_world @ Vector((x, 0, z))) for x, z in spots]

    return [(spot.x, 1 - spot.y) for spot in seen]


def render(shot):
    clear()
    scene = bpy.context.scene
    rng = random.Random(shot["seed"])
    build_room(shot["room"], rng)
    truth = []

    for card in shot["cards"]:
        before = {thing.name for thing in scene.objects}
        holder = build_student(card, rng)
        truth.append((card, holder, {thing.name for thing in scene.objects} - before))

    lens = bpy.data.cameras.new("camera")
    lens.sensor_width, lens.angle = 36, math.radians(plan["fieldOfView"])
    camera = bpy.data.objects.new("camera", lens)
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = plan["samples"]
    scene.render.resolution_x, scene.render.resolution_y = plan["width"], plan["height"]
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 98
    answers = []

    for index, frame in enumerate(shot["frames"]):
        camera.location = frame["at"]
        camera.rotation_euler = (math.pi / 2 + frame["pitch"], frame["roll"], frame["yaw"])

        for (card, holder, _), move in zip(truth, frame["moves"] or [None] * len(truth)):
            if move:
                holder.rotation_euler = (Matrix.Rotation(move["yaw"], 3, "Z") @ holder.rotation_euler.to_matrix()).to_euler()

        bpy.context.view_layer.update()
        scene.render.filepath = os.path.join(OUT, f"{shot['name']}-{index:02d}.jpg")
        bpy.ops.render.render(write_still=True)
        answers.append([
            {
                "number": card["number"], "answer": card["answer"], "corners": corners_in(scene, camera, holder),
                "distance": (holder.matrix_world.translation - camera.location).length,
                "turnedAway": math.degrees(holder.matrix_world.to_quaternion().to_matrix().col[1].angle(holder.matrix_world.translation - camera.location)),
                "seen": share_seen(scene, camera, holder, own), "thumbs": len(card["thumbs"]), "skin": card["skin"], "gloss": card["gloss"],
            }
            for card, holder, own in truth
        ])

    json.dump({"frames": answers, "room": shot["room"]}, open(os.path.join(OUT, f"{shot['name']}.json"), "w"))


for shot in plan["shots"]:
    render(shot)
    print("DONE", shot["name"], flush=True)
