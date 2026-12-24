"""One video: its folder, its script and the moment each line is said.

<video>/video.json    the script, the voices, the music and the style
<video>/scenes.py     what each scene draws
<video>/audio/        the recordings, made by `make-audio.mts`
<video>/work/         what the commands make on the way
<video>/out/          the finished files
"""

import hashlib
import importlib
import json
import math
import runpy
import sys
from pathlib import Path

import skia

import draw
import sounds
from layer import HEIGHT, WIDTH, set_frame_size

# Characters a second in a lively narration. A slower recording is sped up to it, and a script with no recording yet is
# timed by it.
PACE = 17.5
LEAD = 0.14
# A pause this short is the narrator's own breath once it's recorded, kept within these bounds.
BREATH, SHORTEST, LONGEST = 0.35, 0.12, 0.45
# How long the last scene stays while a new one opens. A style can set its own.
OPENING = 0.24


class Moments:
    """When a line of the scene is said, in seconds from the scene's start: `at("a1")`, or halfway, `at("a1", 0.5)`."""

    def __init__(self, video, scene):
        self.video, self.start = video, video.starts[scene]

    def __call__(self, line, part=0.0):
        begins, ends = self.video.said[line]
        return begins - self.start + (ends - begins) * part

    def end(self, line):
        return self(line, 1)

    def thinking(self, line, t):
        """The share left of the pause after a line, from 1 to 0, for a countdown."""
        return 1 - draw.share((t - self.end(line)) / max(0.1, self.video.pauses[line] - 0.15))


class Video:
    size = WIDTH, HEIGHT
    # What this version of the video is called in `out/` and `work/`.
    name = "video"
    # If the captions are part of the picture.
    burnt = False

    def __init__(self, folder, recorded=True):
        """With `recorded` off, the times come from the script alone, even when its voice is already cut."""
        set_frame_size(self.size)
        self.folder = Path(folder).resolve()
        self.audio, self.work, self.out = (self.folder / name for name in ("audio", "work", "out"))
        self.spec = json.loads((self.folder / "video.json").read_text())
        said = {line["id"]: line for line in self.spec["lines"]}
        # A line with `again` plays another one's recording once more.
        self.lines = [{**said[line["again"]], **line} if "again" in line else line for line in self.spec["lines"]]
        names = [line["id"] for line in self.lines]
        if repeated := {name for name in names if names.count(name) > 1}:
            sys.exit(f"Two lines share an id: {', '.join(sorted(repeated))}")
        if any(line["scene"] == "music" for line in self.lines):
            sys.exit("A scene can't be called music: that's the name of the track.")
        self.names = list(dict.fromkeys(line["scene"] for line in self.lines))
        self.speakers = self.spec.get("speakers", {})
        if unknown := {line["speaker"] for line in self.lines if "speaker" in line} - set(self.speakers):
            sys.exit(f"Nobody in `speakers` is called {', '.join(sorted(unknown))}.")
        self.half_beat = 30 / self.spec["music"]["bpm"]
        self.voices = self.work / "voice"
        self._time(recorded)
        self.style = importlib.import_module(f"styles.{self.spec['style'].replace('-', '_')}")
        self.sounds = {**sounds.SOUNDS, **self.style.SOUNDS}
        drawn = runpy.run_path(str(self.folder / "scenes.py"))
        self.drawn, self.thumbnail = drawn, drawn.get("thumbnail")
        if missing := [name for name in self.names if name not in drawn["SCENES"]]:
            sys.exit(f"SCENES in scenes.py has nothing for {', '.join(missing)}")
        self._shown = None, None
        self.scenes = {name: (drawn["SCENES"][name], Moments(self, name)) for name in self.names}

    def _time(self, recorded):
        """Lays the lines end to end. A scene starts on a half beat, so every cut lands on the music."""
        timing = self.voices / "timing.json"
        self.recorded = recorded and timing.exists()
        spoken = json.loads(timing.read_text()) if self.recorded else {}
        changed = [line["id"] for line in self.lines if spoken.get(line["id"], {}).get("say") != line["say"]]
        if self.recorded and changed:
            print(f"The script changed since the voice was cut ({', '.join(changed)}), so the times are estimates.")
            self.recorded, spoken = False, {}
        leads = self.spec.get("leads", {})
        now, last = 0.0, None
        self.said, self.pauses, self.starts, self.ends = {}, {}, {}, {}
        for line in self.lines:
            scene, name, pause = line["scene"], line["id"], line.get("pause", 0.25)
            if scene != last:
                now = self._on_beat(now)
                if last:
                    self.ends[last] = now
                self.starts[scene] = now
                now += leads.get(scene, LEAD)
            length = spoken[name]["seconds"] if self.recorded else len(line["say"]) / PACE
            breath = spoken.get(name, {}).get("breath")
            if breath is not None and pause <= BREATH:
                pause = min(LONGEST, max(SHORTEST, breath))
            self.said[name], self.pauses[name] = (now, now + length), pause
            now, last = now + length + pause, scene
        self.length = self._on_beat(now)
        self.ends[last] = self.length

    def lang(self, line):
        return self.speakers.get(line.get("speaker"), {}).get("lang", self.spec["lang"])

    def clips(self):
        """The recordings and their lines: one for each scene's narrator, and one for each other speaker in it."""
        found = {}
        for line in self.lines:
            if "again" not in line:
                name = f"{line['scene']}-{line['speaker']}" if "speaker" in line else line["scene"]
                found.setdefault(name, []).append(line)
        return found

    def need_voice(self):
        if not self.recorded:
            sys.exit("The voice isn't cut for this script yet. Run the `voice` command.")

    def fingerprint(self):
        """Changes with anything the mix depends on."""
        made = [self.folder / "video.json", self.folder / "scenes.py", *sorted(self.audio.glob("music.*"))]
        cut = [self.voices / "timing.json", *(self.voices / f"{line['id']}.wav" for line in self.lines)]
        code = [Path(self.style.__file__), Path(sounds.__file__), Path(__file__).with_name("mix.py")]
        return hashlib.sha256(b"".join(path.read_bytes() for path in [*made, *cut, *code])).hexdigest()

    def _on_beat(self, seconds):
        return math.ceil(seconds / self.half_beat - 1e-6) * self.half_beat

    def _push(self, canvas, name, moment):
        if amount := getattr(self.style, "PUSH", 0):
            lines = [self.said[line["id"]][0] for line in self.lines if line["scene"] == name]
            draw.push_in(canvas, moment, lines, self.ends[name], name, amount)

    def _scene(self, canvas, name, moment):
        run, at = self.scenes[name]
        canvas.save()
        self._push(canvas, name, moment)
        run(canvas, moment - self.starts[name], at)
        canvas.restore()

    def _over(self, canvas, moment):
        """What stays over every scene."""
        draw.watermark(canvas)

    def draw(self, canvas, moment):
        moment = min(moment, self.length - 1e-3)
        index, name = next(
            (i, name) for i, name in enumerate(self.names) if self.starts[name] - 1e-9 <= moment < self.ends[name]
        )
        now, t = moment, moment - self.starts[name]
        steps = getattr(self.style, "STEPS", 0)
        if steps:
            # In stop motion, the frames between two poses show the same picture.
            t = math.floor(t * steps + 1e-4) / steps
            moment = self.starts[name] + t
            shown = name, t, canvas.getTotalMatrix().getScaleX()
            if shown == self._shown[0]:
                canvas.drawImageRect(self._shown[1], skia.Rect.MakeWH(*self.size), draw.SMOOTH)
                self._over(canvas, now)
                return
        length = getattr(self.style, "OPENING", OPENING)
        change = getattr(self.style, "change", None)

        # A scene without a backdrop would show the last frame wherever it draws nothing.
        canvas.drawPaint(draw.paint("white"))
        new_frame = lambda: self._scene(canvas, name, moment)
        last_frame = lambda: self._scene(canvas, self.names[index - 1], self.ends[self.names[index - 1]] - 1e-3)
        if t >= length or index == 0:
            new_frame()
        elif change:
            change(canvas, t / length, last_frame, new_frame)
        else:
            last_frame()
            new_frame()
        self.style.finish(canvas)
        if steps:
            self._shown = shown, canvas.getSurface().makeImageSnapshot()
        self._over(canvas, now)
