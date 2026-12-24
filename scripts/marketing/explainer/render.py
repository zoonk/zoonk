"""Draws the frames, several parts of the video at once, and joins them with the sound."""

import os
import subprocess
import sys
import time
from multiprocessing import get_context

import numpy as np
import skia

import captions
import mix
from draw import FPS, SHRINK, paint, text
from layer import HEIGHT, WIDTH

GROUP = 48
LANGUAGES = {"en": "eng", "es": "spa", "pt": "por"}
BT709 = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"]
_video = None


def _open(kind, folder):
    global _video
    _video = kind(folder)


def _part(job):
    path, first, last, quality, preset = job
    width, height = _video.size
    encode = ["-c:v", "libx264", "-preset", preset, "-tune", "animation", "-threads", "2", "-crf", str(quality)]
    command = [
        *("ffmpeg -y -v error -f rawvideo -pix_fmt rgba".split()),
        *("-s", f"{width}x{height}", "-r", str(FPS), "-i", "-"),
        *("-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p"),
        *(*encode, "-g", str(GROUP), "-bf", "2", *BT709, str(path)),
    ]
    pixels = np.zeros((height, width, 4), np.uint8)
    surface = skia.Surface(pixels)
    canvas = surface.getCanvas()
    with subprocess.Popen(command, stdin=subprocess.PIPE) as pipe:
        for frame in range(first, last):
            _video.draw(canvas, frame / FPS)
            surface.flushAndSubmit()
            pipe.stdin.write(pixels.tobytes())
    if pipe.returncode:
        raise RuntimeError(f"FFmpeg couldn't write {path}")
    return path


def _span(video, scenes):
    if not scenes:
        return 0, int(video.length * FPS)
    if unknown := [name for name in scenes if name not in video.starts]:
        sys.exit(f"No scene named {', '.join(unknown)}. Scenes: {', '.join(video.names)}")
    first, last = min(video.starts[name] for name in scenes), max(video.ends[name] for name in scenes)
    return round(first * FPS), min(round(last * FPS), int(video.length * FPS))


def run(video, scenes=(), draft=False, out=None):
    started = time.time()
    first, last = _span(video, scenes)
    mixed, subtitles = video.work / "mix.wav", video.out / "captions.srt"
    if not draft:
        video.need_voice()
        captions.run(video)
        if not mix.current(video):
            mix.run(video)
    sound, whole = mix.current(video), not scenes and not draft
    out = out or video.out / f"{'draft' if draft or scenes else video.name}.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    parts = video.work / "parts"
    parts.mkdir(parents=True, exist_ok=True)
    workers = max(1, (os.cpu_count() or 2) // 2)
    count = max(1, min(4 * workers, (last - first) // GROUP))
    edges = [first + (last - first) * i // count // GROUP * GROUP for i in range(count)] + [last]
    edges[0] = first
    quality, preset = (28, "veryfast") if draft else (21, "medium")
    jobs = [(parts / f"{i:03d}.mp4", *edges[i : i + 2], quality, preset) for i in range(count)]
    with get_context("spawn").Pool(workers, _open, (type(video), video.folder)) as pool:
        for i, _ in enumerate(pool.imap(_part, jobs)):
            print(f"\rDrawing {100 * (i + 1) // count}%", end="", flush=True)
    listed = parts / "list.txt"
    listed.write_text("".join(f"file '{path.name}'\n" for path, *_ in jobs))
    command = ["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(listed)]
    maps = ["-map", "0:v", "-c:v", "copy"]
    if sound:
        command += ["-ss", str(first / FPS), "-t", str((last - first) / FPS), "-i", str(mixed)]
        maps += ["-map", "1:a", "-c:a", "aac", "-b:a", "192k"]
    if whole and not video.burnt:
        command += ["-i", str(subtitles)]
        spoken = LANGUAGES.get(video.spec["lang"].split("-")[0], "und")
        maps += ["-map", "2", "-c:s", "mov_text", "-metadata:s:s:0", f"language={spoken}"]
    subprocess.run([*command, *maps, "-movflags", "+faststart", str(out)], check=True)
    for path, *_ in jobs:
        path.unlink()
    print(f"\r{out} · {(last - first) / FPS:.0f} s of video in {time.time() - started:.0f} s")


def _snapshot(run, size=(WIDTH, HEIGHT), scale=1.0):
    surface = skia.Surface(*(int(side * scale) for side in size))
    canvas = surface.getCanvas()
    canvas.scale(scale, scale)
    run(canvas)
    return surface.makeImageSnapshot()


def _grid(canvas, name, t):
    """Where things are on the stage, to write the boxes of a vertical version."""
    for x in range(0, WIDTH, 200):
        canvas.drawLine(x, 0, x, HEIGHT, paint("#FF00FF", 0.55, 3))
        text(canvas, x + 6, 34, str(x), 36, "#FF00FF")
    for y in range(200, HEIGHT, 200):
        canvas.drawLine(0, y, WIDTH, y, paint("#FF00FF", 0.55, 3))
        text(canvas, 6, y + 34, str(y), 36, "#FF00FF")
    text(canvas, WIDTH / 2, HEIGHT - 24, f"{name} {t:.1f}", 48, "#FF00FF", align="center")


def sheet(video, scenes=(), count=4, out=None, grid=False):
    """One picture with `count` moments of each scene, to look at before rendering."""
    _span(video, scenes)
    columns, scale, gap = (8 if video.size[1] > video.size[0] else 4), 0.25, 6
    moments = [
        (name, (video.ends[name] - video.starts[name]) * (i + 0.6) / count)
        for name in scenes or video.names
        for i in range(count)
    ]
    wide, high = (int(side * scale) + gap for side in video.size)
    surface = skia.Surface(columns * wide - gap, -(-len(moments) // columns) * high - gap)
    canvas = surface.getCanvas()
    canvas.clear(skia.ColorGRAY)
    for i, (name, t) in enumerate(moments):

        def run(canvas):
            video.draw(canvas, video.starts[name] + t)
            if grid:
                _grid(canvas, name, t)

        small = _snapshot(run, video.size, scale)
        canvas.drawImage(small, i % columns * wide, i // columns * high)
    out = out or video.work / f"{video.name}.jpg"
    out.parent.mkdir(parents=True, exist_ok=True)
    surface.makeImageSnapshot().save(str(out), skia.kJPEG, 88)
    print(out)


def thumbnail(video):
    if video.thumbnail is None:
        sys.exit("scenes.py has no `thumbnail(canvas)`.")
    video.out.mkdir(exist_ok=True)
    out = video.out / "thumbnail.png"

    def run(canvas):
        video.thumbnail(canvas)
        video.style.finish(canvas)

    _snapshot(run).resize(1280, 720, SHRINK).save(str(out))
    print(out)
