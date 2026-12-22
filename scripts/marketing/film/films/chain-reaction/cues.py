"""The film's score: every sound's time, taken from the machine's run, and the clips only that run can make.

python films/chain-reaction/cues.py <audio folder>

Reads the clips `film:sound` made. Writes the `sound.json` beside it, which `sound.py` mixes, and its own clips into the
folder's `fx/`.
"""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np

FILM = Path(__file__).resolve().parent
sys.path.insert(0, str(FILM.parents[1] / "chain-reaction"))

import run as physics
from sounds import RATE, ease, load, rolling, save, side, soften, steady, string

BEAT = physics.BEAT


def shots():
    """The beat each shot starts on. The film decides them, so they are read from it."""
    read = "const { film } = await import(process.argv[1]); console.log(JSON.stringify(film.shots.map((s) => [s.name, s.beats])))"
    out, beat = {}, 0
    for name, beats in json.loads(subprocess.check_output(["node", "--input-type=module", "-e", read, (FILM / "film.mts").as_uri()])):
        out[name] = beat
        beat += beats
    return out


SHOTS = shots()


def place(beat):
    name = [shot for shot, start in SHOTS.items() if start <= beat + 1e-6][-1]
    return name, round(beat - SHOTS[name], 3)


def main(audio):
    folder = Path(audio) / "fx"
    run = physics.Run()
    cues = []

    def add(beat, name, level, *more):
        cues.append([*place(beat), name, level, *more])

    def made(beat, name, level, sound):
        add(beat + save(folder, name, *sound) / BEAT, f"fx/{name}", level)

    rail = soften(steady(load(folder / "roll.mp3")), 1700)
    # The ball in the funnel is the same steel on something hard, with glass answering under it.
    raw, bowl = steady(load(folder / "roll.mp3")), steady(load(folder / "glass4.mp3"), 0.3, 3.8)
    size = min(len(raw), len(bowl))
    glass = soften(raw[:size] / np.abs(raw).std() + 0.7 * bowl[:size] / np.abs(bowl).std(), 2800)
    tick = soften(load(folder / "domino.mp3"), 3000)

    # Hits, where things touch.
    down = physics.PRESS * BEAT - 0.42
    made(0, "run-weight", -21, rolling(rail, lambda t: np.column_stack([t * 0, t * 0, run.weight(t) * 4]), 0.0, down))
    add(down / BEAT, "fx/stop", -4, -9)
    add(physics.PRESS, "fx/tap", -5)
    add(physics.PRESS + 0.3, "app/mission", -13)
    # The cradle settles back, a breath before it lets the ball go.
    add(physics.PRESS + 1.2, "fx/stop", -15, -6)
    add(physics.LOOSE - 0.1, "fx/latch", -9)
    made(physics.LOOSE, "run-first", -12, rolling(rail, run.ball_one, run.one.start, run.one.end))

    # Seventy hits in two seconds blur into a buzz, so a real line of dominoes plays under a few clear ones.
    line = run.dominoes
    fall = line.hits[-1] - line.hits[0]
    falling = soften(steady(load(folder / "cascade.mp3"), 0.4, 2.8), 2200)
    size = int((fall + 0.5) * RATE)
    t = np.arange(size) / RATE
    body = np.interp(np.arange(size) * 0.94 % (len(falling) - 2), np.arange(len(falling)), falling)
    # The line settles after its last hit. Stopped dead, it sounds like a cut.
    body *= np.clip(t / 0.35, 0.25, 1) * np.exp(-np.maximum(t - fall, 0) / 0.09) * 0.55
    left, right = (body * s for s in side(np.interp(t + line.hits[0], line.hits, line.spots[:, 0]), 48))
    one = tick[int(np.argmax(np.abs(tick) > np.abs(tick).max() * 0.1)) :][: int(0.12 * RATE)]
    one = one / np.abs(one).max() * np.linspace(1, 0, len(one)) * np.abs(body).max() * 1.4
    # Every third clack is a clear one, never twice at the same pitch, so the ear can follow the line.
    rng = np.random.default_rng(5)
    for i in (*range(0, len(line.hits), 3), len(line.hits) - 1):
        at = int((line.hits[i] - line.hits[0]) * RATE)
        clack = np.interp(np.arange(0, len(one) - 1, rng.uniform(0.7, 1.05)), np.arange(len(one)), one)
        clack *= 0.55 if i in (0, len(line.hits) - 1) else rng.uniform(0.3, 0.5)
        clack = clack[: len(left) - at]
        left[at : at + len(clack)] += clack
        right[at : at + len(clack)] += clack
    made(physics.TOPPLE, "run-dominoes", -12, (left, right))

    made(run.two.start / BEAT, "run-second", -16, rolling(rail, run.ball_two, run.two.start, run.two.end))
    circling = rolling(glass, run.ball_two, run.funnel.enter, run.funnel.leave, 98.0, 0.6)
    # Glass rings around 1.3 kHz, and the ball's speed turns that into a whistle. So the ring is held back,
    # and the sound darkens as the ball sinks into the neck.
    clear = [ease(ease(one, 1350, -15, 0.8), 330, 6, 0.9) for one in circling]
    deep = physics.smooth(np.linspace(0, 1, len(circling[0])) * 1.5 - 0.5) * 0.8
    circling = [one * (1 - deep) + ease(one, 2200, -24, 1.3) * deep for one in clear]
    # Nearer the camera is louder, so every turn can be heard, quicker and quicker.
    t = np.linspace(run.funnel.enter, run.funnel.leave, len(circling[0]))
    near = 0.78 - 0.22 * np.sin(np.interp(t - run.funnel.enter, run.funnel.track[:, 0], run.funnel.track[:, 2]))
    made(run.funnel.enter / BEAT, "run-funnel", -14, tuple(one * near for one in circling))
    # The drop into the neck is glass on steel at its sharpest, right where the ear is already full.
    clink = ease(load(folder / "drop.mp3"), 3200, -14, 0.9)
    made(run.funnel.leave / BEAT, "run-drop", -17, (clink, clink))
    made(run.three.start / BEAT, "run-third", -17, rolling(rail, run.ball_two, run.three.start, run.three.end))
    add(physics.PAN, "fx/pan", -6)
    add(physics.PAN + 1.6, "app/right", -17)
    add(physics.TRIP, "fx/latch", -10, 2)
    made(run.four.start / BEAT, "run-fourth", -17, rolling(rail, run.ball_three, run.four.start, run.four.end, quiet=((physics.TALK + 0.4) * BEAT, (physics.TALK + 6.6) * BEAT)))
    for i, step in enumerate((0, 4, 7, 12, 14, 16, 19, 24)):
        sound = string(folder, 261.63 * 2 ** (step / 12))
        made(run.strike(i) / BEAT, f"string-{i}", -12, tuple(sound * s for s in side(np.array(run.keys[i]), 185.0)))
    t = np.arange(physics.NOTES * BEAT, physics.TALK * BEAT, 0.005)
    under = t[np.argmax(run.four.at(t)[:, 0] + physics.BALL > run.keys[-1] + 17.0)]
    add(under / BEAT, "fx/latch", -14, -3)
    add(physics.TALK, "fx/playkey", -7)
    add(physics.TALK + 0.2, "fx/reels", -24)
    add(physics.TALK + 0.4, {"en": "vo/sirvo", "pt": "vo/getyou"}, -2, 0, "phone")
    add(physics.TALK + 3.2, {"en": "vo/cafe", "pt": "vo/coffee"}, -2)
    add(physics.GATE, "fx/stop", -8)
    for i, beat in enumerate(physics.TICKS):
        add(beat, "fx/ratchet", -5 + i, i)
    add(physics.TICKS[-1] + 0.1, "app/right", -12)
    add(physics.OPEN, "fx/gate", -5)
    made(run.five.start / BEAT, "run-fifth", -20, rolling(rail, run.ball_three, run.five.start, run.five.end))
    add(physics.BELL, "fx/bell", -4)
    # The hammers' own chord, low, under the last of the band.
    for i, step in enumerate((-12, 0, 7, 16)):
        sound = string(folder, 261.63 * 2 ** (step / 12))
        made(physics.BELL + 12 + i * 0.06, f"close-{i}", -13, (sound, sound))

    # The track's dry clicks slip in under the funnel, its strings after the last hammer, its band when the gate opens.
    spec = {
        "phase": {"song2": 0.0},
        "score": [["song2", 0, 4, -60], ["song2", 0, 4, -5], ["song2", 4, 4, -1], ["song2", 8, 2, -1], ["song2", 18, 2, -1], ["song2", 20, 1, 0]],
        "gaps": [[0, 16]],
        "music": -8,
        "duck": -8,
        "ring": -60,
        "cues": cues,
    }
    rows = ",\n".join(f"    {json.dumps(cue, ensure_ascii=False)}" for cue in spec.pop("cues"))
    head = json.dumps(spec, indent=2)[:-2]
    (FILM / "sound.json").write_text(f'{head},\n  "cues": [\n{rows}\n  ]\n}}\n')


main(sys.argv[1])
