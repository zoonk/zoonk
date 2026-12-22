"""Builds the machine and renders frames of it, named by number, into a folder.

Blender --background --factory-startup --python build.py -- --assets <folder> --out <folder> [--cut wide] [--lang en]
  [--look grey|final|screens] [--textures <folder>] [--frames 0:816] [--every 1] [--resume] [--size 960] [--samples 128]
  [--save <file.blend>]

`final` needs `--textures`. `--cover` renders the cover instead, as `cover-<cut>.png`. `--resume` keeps every frame
already in the folder, so leave it out to render a stretch again.
"""

import argparse
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))

import kit
import machines
import run as physics
import shots

SHAPES = {"tall": (9, 16), "wide": (16, 9)}


def options():
    parser = argparse.ArgumentParser()
    for name, value in (("assets", None), ("out", None), ("cut", "wide"), ("lang", "en"), ("look", "grey"), ("frames", None), ("save", None), ("textures", None)):
        parser.add_argument(f"--{name}", default=value)
    for name, value in (("every", 1), ("size", 960), ("samples", 128), ("room", 0)):
        parser.add_argument(f"--{name}", type=int, default=value)
    for name in ("resume", "cover"):
        parser.add_argument(f"--{name}", action="store_true")
    parser.add_argument("--exposure", type=float, default=0.34)
    chosen = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    if not chosen.assets or not chosen.out:
        parser.error("--assets and --out are needed")
    if chosen.look == "final" and not chosen.textures:
        parser.error("--look final needs --textures: the folder with what textures.json lists")
    return chosen


def camera(run, cut, cover):
    data = bpy.data.cameras.new("camera")
    thing = bpy.data.objects.new("camera", data)
    bpy.context.scene.collection.objects.link(thing)
    data.lens, data.sensor_width, data.clip_start, data.clip_end = shots.LENS, 36, 0.5, 5000
    bpy.context.view_layer.update()
    look, spot = shots.cover(run, cut)[:2] if cover else shots.move(run, cut)
    turns = [(Vector(a - b)).to_track_quat("-Z", "Y") for a, b in zip(look, spot)]
    turns = np.array([tuple(q) for q in turns])
    for i in range(1, len(turns)):
        if turns[i] @ turns[i - 1] < 0:
            turns[i] = -turns[i]
    thing.rotation_mode = "QUATERNION"
    kit.key(thing, "location", spot)
    kit.key(thing, "rotation_quaternion", turns)
    far, stop = shots.focus(run, look, spot, {thing.name: thing.matrix_world.translation for thing in bpy.data.objects if thing.name.endswith("phone") and not thing.parent})
    far = shots.cover(run, cut)[2] if cover else far
    kit.key(data, "dof.focus_distance", far)
    # The scene is in centimeters and Blender reads meters, so an f-number is a hundredth of the lens's.
    kit.key(data, "dof.aperture_fstop", stop / 100)
    bpy.context.scene.camera = thing
    return thing


def grey(scene):
    scene.render.engine = "BLENDER_WORKBENCH"
    shade = scene.display.shading
    shade.light, shade.color_type = "STUDIO", "TEXTURE"
    shade.show_shadows, shade.shadow_intensity = True, 0.35
    shade.show_cavity, shade.cavity_type = True, "BOTH"
    scene.display.light_direction = (0.5, 0.45, 0.74)
    scene.display.render_aa = "8"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 1.1


def main():
    chosen = options()
    began = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    run = physics.Run()
    machines.everything(run, Path(chosen.assets) / chosen.lang, chosen.cut)
    camera(run, chosen.cut, chosen.cover)
    across, down = SHAPES[chosen.cut]
    render = scene.render
    render.resolution_x = chosen.size * across // max(across, down)
    render.resolution_y = chosen.size * down // max(across, down)
    render.fps, scene.frame_start, scene.frame_end = physics.FPS, 0, int(physics.LENGTH * physics.FPS) - 1
    render.image_settings.file_format = "PNG"
    render.image_settings.compression = 20
    if chosen.look == "grey":
        grey(scene)
    else:
        import light

        # `final` is everything but the screens' light, and `screens` is only that.
        (light.screens if chosen.look == "screens" else light.up)(scene, chosen)
    print(f"built in {time.time() - began:.1f} s, {len(bpy.data.objects)} objects")
    if chosen.save:
        bpy.ops.wm.save_as_mainfile(filepath=chosen.save)
    out = Path(chosen.out)
    out.mkdir(parents=True, exist_ok=True)
    frames = physics.listed(chosen.frames, chosen.every)
    if chosen.cover:
        frames = [round(shots.COVER[chosen.cut][0] * physics.BEAT * physics.FPS)]
    for frame in frames:
        # A long render picks up where it stopped.
        name = f"cover-{chosen.cut}" if chosen.cover else f"{frame:05d}"
        done = out / f"{name}.png"
        if chosen.resume and done.exists() and done.stat().st_size > 0:
            continue
        began = time.time()
        scene.frame_set(frame)
        # Written under another name first, so a render that's stopped never leaves half a frame behind.
        half = out / f"half-{name}.png"
        render.filepath = str(half.with_suffix(""))
        bpy.ops.render.render(write_still=True)
        half.replace(done)
        print(f"frame {frame}: {time.time() - began:.2f} s", flush=True)


main()
