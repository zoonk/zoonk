"""Renders filled sheets lying on a desk, seen by a phone. Run by sheets.mts."""

import json
import math
import os
import random
import sys

import bpy
from mathutils import Matrix, Vector, noise

plan = json.load(open(sys.argv[sys.argv.index("--") + 1]))


def material(name, color=None, image=None, roughness=0.8):
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    nodes, links = made.node_tree.nodes, made.node_tree.links
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = roughness

    if image:
        texture = nodes.new("ShaderNodeTexImage")
        texture.image = bpy.data.images.load(image, check_existing=True)
        texture.interpolation = "Cubic"
        links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    else:
        shader.inputs["Base Color"].default_value = (*color, 1)

    return made


def paper_mesh(width, height, shot):
    """The page with its folds and curl. Its left top corner is at -x, +y."""
    columns, rows = 60, 84
    points, faces, places = [], [], []
    folds, curl = shot["folds"], shot["curl"]

    def rise(u, v):
        z = 0.0004
        for fold in folds:
            along = (u if fold["across"] else v) - fold["at"]
            z += fold["height"] * max(0, 1 - abs(along) / fold["reach"])
        z += curl["left"] * max(0, 0.35 - u) ** 2 * 8 + curl["top"] * max(0, 0.3 - v) ** 2 * 10
        z += shot["wrinkle"] * abs(noise.noise(Vector((u * 5, v * 7, shot["seed"]))))
        return z

    for row in range(rows + 1):
        for column in range(columns + 1):
            u, v = column / columns, row / rows
            points.append(((u - 0.5) * width, (0.5 - v) * height, rise(u, v)))
            places.append((u, 1 - v))

    for row in range(rows):
        for column in range(columns):
            at = row * (columns + 1) + column
            faces.append((at, at + columns + 1, at + columns + 2, at + 1))

    mesh = bpy.data.meshes.new("paper")
    mesh.from_pydata(points, [], faces)
    layer = mesh.uv_layers.new()

    for loop in mesh.loops:
        layer.data[loop.index].uv = places[loop.vertex_index]

    for face in mesh.polygons:
        face.use_smooth = True

    return mesh


def tube(start, end, thickness, mat):
    start, end = Vector(start), Vector(end)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.5, depth=1, vertices=16)
    made = bpy.context.object
    made.location, made.scale = (start + end) / 2, (thickness, thickness, (end - start).length)
    made.rotation_euler = (end - start).to_track_quat("Z", "Y").to_euler()
    made.data.materials.append(mat)


def render(shot):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    rng = random.Random(shot["seed"])
    width, height = shot["paper"]["width"] / 1000, shot["paper"]["height"] / 1000

    bpy.ops.mesh.primitive_plane_add(size=1)
    desk = bpy.context.object
    desk.scale = (1.4, 1.4, 1)
    desk.rotation_euler = (0, 0, rng.uniform(0, 3))
    desk.data.materials.append(material("desk", image=os.path.join(plan["textures"], shot["desk"]), roughness=0.35))

    sheet = bpy.data.objects.new("sheet", paper_mesh(width, height, shot))
    sheet.data.materials.append(material("sheet", image=shot["texture"], roughness=0.7))
    scene.collection.objects.link(sheet)

    if shot["thumb"]:
        skin = material("skin", rng.choice([(0.72, 0.5, 0.38), (0.36, 0.2, 0.12), (0.06, 0.032, 0.022)]), roughness=0.5)
        side = shot["thumb"]["side"]
        x, y = side * width / 2, shot["thumb"]["along"] * height
        tube((x + side * 0.06, y - 0.03, 0.02), (x - side * shot["thumb"]["reach"], y, 0.013), 0.02, skin)

    for lamp in shot["lamps"]:
        light = bpy.data.lights.new("lamp", "AREA")
        away = Vector(lamp["at"]).length
        light.energy = lamp["light"] * math.pi**2 * away**3 / lamp["at"][2]
        light.size = lamp["size"]
        made = bpy.data.objects.new("lamp", light)
        made.location = lamp["at"]
        made.rotation_euler = (-Vector(lamp["at"])).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(made)

    if shot["shadow"]:
        # The phone and the hand that holds it, between the lamp and the page.
        dark = material("phone", (0.02, 0.02, 0.02))
        x, y, z = shot["shadow"]
        tube((x - 0.04, y - 0.08, z), (x + 0.04, y + 0.08, z), 0.08, dark)
        tube((x, y - 0.05, z), (x + 0.3, y - 0.4, z + 0.05), 0.07, dark)

    world = bpy.data.worlds.new("world")
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == "BACKGROUND").inputs["Color"].default_value = (*[shot["fill"]] * 3, 1)
    scene.world = world

    lens = bpy.data.cameras.new("camera")
    lens.sensor_fit, lens.sensor_width, lens.angle = "HORIZONTAL", 36, math.radians(52)
    camera = bpy.data.objects.new("camera", lens)
    camera.location = shot["camera"]["at"]
    back = (camera.location - Vector(shot["camera"]["aim"])).normalized()
    right = Vector((0, 1, 0)).cross(back).normalized()
    upright = Matrix((right, back.cross(right), back)).transposed()
    camera.rotation_euler = (upright @ Matrix.Rotation(shot["camera"]["turn"], 3, "Z")).to_euler()
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 12
    scene.render.resolution_x, scene.render.resolution_y = 3000, 4000
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 98
    scene.render.filepath = os.path.join(plan["out"], f"{shot['name']}.jpg")
    bpy.ops.render.render(write_still=True)


for shot in plan["shots"]:
    render(shot)
