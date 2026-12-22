"""Low afternoon sun through a window, and the camera's own glass."""

import bpy
import numpy as np
from mathutils import Matrix, Vector

import kit
import looks
import run as physics
import shots

# Where the sun stands: degrees round from the front, to the left, and degrees up.
SUN = (-50, 34)
# A shutter of 108 degrees: the ball streaks and the machines stay sharp.
SHUTTER = 0.3
# The window whose sun lands behind the funnel.
BOWL = 2
BACK, RIM = 5.0, 3.2


def pane(name, center, turn, size, gap, clear=False):
    """A window's frame and bars between the sun and the table, only there to throw a shadow.

    A `clear` one has a single sheet of glass in its upper half, so a plain patch of sun lands on the wall.
    """
    look = bpy.data.materials.get("window") or bpy.data.materials.new("window")
    look.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.1, 0.08, 0.06, 1)
    across, up = size
    holder = kit.empty(name, at=center, turn=turn)
    for x in np.arange(-across / 2, across / 2 + 1, gap[0]):
        tall = up / 2 + 12 if clear else up
        kit.box("bar", (gap[2], 3, tall), "floor", 0, parent=holder, at=(x, 0, (tall - up) / 2))
    for z in np.arange(-up / 2, up / 2 + 1, gap[1]):
        if clear and up / 2 > z > 12:
            continue
        kit.box("bar", (across, 3, gap[2]), "floor", 0, parent=holder, at=(0, 0, z))
    for thing in holder.children:
        thing.visible_camera = False
        thing.visible_glossy = False
        thing.visible_transmission = False


def leaves(center, turn, count=260):
    """A tree outside, a little of it across the light."""
    rng = np.random.default_rng(8)
    holder = kit.empty("tree", at=center, turn=turn)
    for _ in range(count):
        x, z = rng.normal(0, 55), rng.normal(0, 34)
        leaf = kit.plate("leaf", [(4 * np.cos(a) * (1 + 0.5 * np.cos(a)), 2.2 * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 14, endpoint=False)], 0.1, "floor", 0.02, parent=holder, at=(x, rng.uniform(-20, 20), z), turn=tuple(rng.uniform(-1.2, 1.2, 3)))
        leaf.visible_camera = leaf.visible_glossy = leaf.visible_transmission = False


def engine(scene, samples):
    """Cycles on the graphics card."""
    scene.render.engine = "CYCLES"
    cycles = scene.cycles
    settings = bpy.context.preferences.addons["cycles"].preferences
    settings.compute_device_type = "METAL"
    settings.refresh_devices()
    for device in settings.devices:
        device.use = device.type == "METAL"
    cycles.device = "GPU"
    cycles.samples, cycles.use_adaptive_sampling, cycles.adaptive_threshold = samples, True, 0.02
    cycles.use_denoising, cycles.denoiser, cycles.denoising_use_gpu = True, "OPENIMAGEDENOISE", True
    scene.render.use_persistent_data = True
    scene.render.use_motion_blur, scene.render.motion_blur_shutter = True, SHUTTER
    scene.camera.data.dof.use_dof = True
    scene.camera.data.dof.aperture_blades = 9


def screens(scene, chosen):
    """Only the phones' screens, on black, in the same lens: white stays white and the app keeps its contrast."""
    looks.screens_only()
    scene.world = bpy.data.worlds.new("dark")
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0
    engine(scene, max(24, chosen.samples // 2))
    scene.cycles.max_bounces = 0
    scene.cycles.transparent_max_bounces = 16
    scene.view_settings.view_transform = "Standard"


def up(scene, chosen):
    looks.real(chosen.textures)
    looks.screens_off()
    world = bpy.data.worlds.new("room")
    scene.world = world
    tree = world.node_tree
    sky = tree.nodes.new("ShaderNodeTexEnvironment")
    sky.image = bpy.data.images.load(f"{chosen.textures}/artist_workshop.hdr")
    turn = tree.nodes.new("ShaderNodeMapping")
    turn.inputs["Rotation"].default_value = (0, 0, np.radians(chosen.room))
    tree.links.new(tree.nodes.new("ShaderNodeTexCoord").outputs["Generated"], turn.inputs[0])
    tree.links.new(turn.outputs[0], sky.inputs[0])
    # Blue sky fills the shade the warm sun leaves.
    cool = tree.nodes.new("ShaderNodeMix")
    cool.data_type, cool.blend_type = "RGBA", "MULTIPLY"
    cool.inputs[0].default_value, cool.inputs[7].default_value = 1, (0.66, 0.94, 1.45, 1)
    tree.links.new(sky.outputs[0], cool.inputs[6])
    tree.links.new(cool.outputs[2], tree.nodes["Background"].inputs[0])
    tree.nodes["Background"].inputs[1].default_value = 0.17

    around, height = np.radians(SUN[0]), np.radians(SUN[1])
    way = Vector((np.sin(around) * np.cos(height), -np.cos(around) * np.cos(height), np.sin(height)))
    data = bpy.data.lights.new("sun", "SUN")
    data.energy, data.angle, data.color = 17.0, np.radians(0.32), (1.0, 0.85, 0.68)
    sun = bpy.data.objects.new("sun", data)
    scene.collection.objects.link(sun)
    sun.rotation_euler = way.to_track_quat("Z", "Y").to_euler()
    # Windows all along the room, so light and shade cross every machine.
    face = (0, 0, around)
    for i in range(-3, 9):
        spot = Vector((-90 + i * 74, 0, 34)) + way * 330
        pane("window", spot, face, (52, 128), (17.4, 32, 3.4), i == BOWL)
        side = Vector((np.cos(around), np.sin(around), 0))
        # The wall between two windows, and the one over them, which keeps the sun off the top of the back wall.
        pier = ((15, 6, 144), side * 32 - Vector((0, 0, 60))) if i == BOWL - 1 else ((15, 6, 260), side * 32)
        for size, at in (pier, ((64, 6, 400), Vector((0, 0, 263)))):
            wall = kit.box("window wall", size, "floor", 0, at=spot + at, turn=face)
            wall.visible_camera = wall.visible_glossy = wall.visible_diffuse = False
    # Tall panes of plain light that only reflections see, so glass and brass get the long highlights a window gives.
    for x, y, z, wide in ((250, -90, 90, 18),):
        glow = bpy.data.lights.new("glow", "AREA")
        glow.shape, glow.size, glow.size_y = "RECTANGLE", wide, 60
        glow.energy, glow.color = 6.0 * np.pi * wide * 60, (0.9, 0.96, 1.0)
        thing = bpy.data.objects.new("glow", glow)
        scene.collection.objects.link(thing)
        thing.location = (x, y, z)
        thing.rotation_euler = (Vector((x, y, z)) - Vector((x + 14, 2, 20))).to_track_quat("Z", "Y").to_euler()
        thing.visible_diffuse = thing.visible_camera = thing.visible_transmission = False
    # Sun from behind and over the funnel, off a high window we never see. One light warms the table under the glass.
    # The other is a thin strip that only reflections see: it draws the bowl's rim and curve, and tops the ball.
    for name, deep, bright in (("back", 11, BACK), ("rim", 1.8, RIM)):
        back = bpy.data.lights.new(name, "AREA")
        back.shape, back.size, back.size_y = "ELLIPSE", 74, deep
        back.energy, back.color, back.spread = bright * np.pi * 74 * deep, (1.0, 0.9, 0.76), np.radians(76)
        thing = bpy.data.objects.new(name, back)
        scene.collection.objects.link(thing)
        # Two lights in one place hide each other.
        spot = Vector((106, 45, 78) if name == "back" else (106, 42, 76))
        thing.location = spot
        thing.rotation_euler = (spot - Vector((103, 6, 14))).to_track_quat("Z", "Y").to_euler()
        thing.visible_camera = False
        thing.visible_diffuse, thing.visible_glossy = name == "back", name == "rim"
    for x in (-60, 190, 400):
        leaves(Vector((x, 0, 52)) + way * 420, face, 130)

    engine(scene, chosen.samples)
    cycles = scene.cycles
    cycles.max_bounces, cycles.diffuse_bounces, cycles.glossy_bounces = 10, 3, 5
    cycles.transmission_bounces, cycles.transparent_max_bounces = 10, 12
    cycles.caustics_reflective = cycles.caustics_refractive = False
    cycles.sample_clamp_indirect, cycles.blur_glossy = 6.0, 0.6
    view = scene.view_settings
    view.view_transform, view.look, view.exposure = "AgX", "AgX - High Contrast", chosen.exposure
