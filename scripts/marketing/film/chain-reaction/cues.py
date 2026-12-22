"""The sound's times, taken from the run, and the sounds only the run can make: rolling, dominoes and strings.

python cues.py <audio folder>

Writes `films/chain-reaction/sound.json`, and those clips into the folder's `fx/`.
"""

import json
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

import run as physics

FILM = Path(__file__).resolve().parents[1] / "films/chain-reaction"
RATE = 48000
BEAT = physics.BEAT
# The film's shots, as beats. The picture never cuts: they only give words and sounds a place to start from.
SHOTS = {"press": 0, "history": 8, "gravity": 13, "algebra": 21, "music": 28, "speak": 34, "exam": 43, "end": 52}


def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def place(beat):
    name = [shot for shot, start in SHOTS.items() if start <= beat + 1e-6][-1]
    return name, round(beat - SHOTS[name], 3)


def save(folder, name, left, right):
    """Saves a clip without the quiet before its first sound, and says how long that was."""
    both = np.stack([left, right], 1)
    both /= np.abs(both).max() * 1.05
    level = np.abs(both).max(1)
    first = int(np.argmax(level > 0.09))
    with wave.open(str(folder / f"{name}.wav"), "wb") as out:
        out.setnchannels(2), out.setsampwidth(2), out.setframerate(RATE)
        out.writeframes((both[first:] * 32767).astype("<i2").tobytes())
    return first / RATE


def side(where, center, width=24.0):
    """Left and right, by where the ball is in the frame."""
    a = np.clip((where - center) / width, -1, 1) * 0.7
    return np.cos((a + 1) * np.pi / 4), np.sin((a + 1) * np.pi / 4)


def steady(source):
    """The middle of a recording at one level: a ball filmed on its own passes the microphone and fades."""
    middle = source[int(3 * RATE) : int(6.2 * RATE)]
    size = int(0.12 * RATE)
    level = np.sqrt(np.convolve(np.pad(middle**2, size, "reflect"), np.ones(2 * size + 1) / (2 * size + 1), "valid"))
    middle = middle / (level + 1e-4)
    # Its end runs into its start, so it can go round without a click.
    lap = int(0.2 * RATE)
    fade = np.linspace(0, 1, lap)
    return np.r_[middle[:lap] * fade + middle[-lap:] * (1 - fade), middle[lap:-lap]]


def soften(sound, top):
    """Takes the tinny edge off a recording made very close to the metal."""
    pitches = np.fft.rfftfreq(len(sound), 1 / RATE)
    return np.fft.irfft(np.fft.rfft(sound) / (1 + (pitches / top) ** 4), len(sound))


def rolling(source, ball, start, end, center=None, bend=1.0, quiet=()):
    """The sound of a ball between two times: louder and higher as it speeds up."""
    t = np.arange(int((end - start) * RATE)) / RATE + start
    slow = np.arange(start - 0.01, end + 0.01, 0.004)
    path = ball(slow)
    speed = np.r_[0, np.linalg.norm(np.diff(path, axis=0), axis=1)] / 0.004
    speed = np.interp(t, slow, np.convolve(np.pad(speed, 6, "edge"), np.ones(13) / 13, "valid"))
    pace = 0.72 + bend * np.clip(speed, 0, 110) / 200
    where = np.cumsum(pace) % (len(source) - 2)
    sound = np.interp(where, np.arange(len(source)), source) * (np.clip(speed, 3, 110) / 40) ** 0.5
    # It steps back while someone speaks.
    if quiet:
        sound *= 1 - 0.72 * physics.smooth((t - quiet[0]) / 0.25) * (1 - physics.smooth((t - quiet[1]) / 0.4))
    edge = int(0.02 * RATE)
    sound[-edge:] *= np.linspace(1, 0, edge)
    x = np.interp(t, slow, path[:, 0])
    left, right = side(x, x.mean() if center is None else center)
    return sound * left, sound * right


def string(pitch):
    """A felt hammer on a pair of strings."""
    t = np.arange(int(3.2 * RATE)) / RATE
    out = np.zeros_like(t)
    for n in range(1, 11):
        tone = pitch * n * np.sqrt(1 + 0.0004 * n * n)
        for drift in (-0.35, 0.4):
            out += np.sin(2 * np.pi * (tone + drift) * t) / n**1.7 * np.exp(-t * (0.9 + 0.55 * n) * (pitch / 330) ** 0.4)
    knock = np.random.default_rng(3).normal(size=len(t)) * np.exp(-t * 220)
    knock = np.convolve(knock, np.ones(24) / 24, "same")
    return (out + knock * 0.9) * np.minimum(t / 0.002, 1)


def main(audio):
    folder = Path(audio) / "fx"
    run = physics.Run()
    cues = []

    def add(beat, name, level, *more):
        cues.append([*place(beat), name, level, *more])

    def made(beat, name, level, sound):
        add(beat + save(folder, name, *sound) / BEAT, f"fx/{name}", level)

    rail, glass = soften(steady(load(folder / "roll.mp3")), 2600), soften(steady(load(folder / "glass2.mp3")), 3800)
    tick = soften(load(folder / "domino.mp3"), 4200)

    # Hits, where things touch.
    down = physics.PRESS * BEAT - 0.42
    made(0, "run-weight", -21, rolling(rail, lambda t: np.column_stack([t * 0, t * 0, run.weight(t) * 4]), 0.0, down))
    add(down / BEAT, "fx/stop", -4, -9)
    add(physics.PRESS, "fx/tap", -5)
    add(physics.PRESS + 0.3, "app/mission", -9)
    # The cradle settles back, a breath before it lets the ball go.
    add(physics.PRESS + 1.2, "fx/stop", -15, -6)
    add(physics.LOOSE - 0.1, "fx/latch", -9)
    made(physics.LOOSE, "run-first", -14, rolling(rail, run.ball_one, run.one.start, run.one.end))

    line = run.dominoes
    size = int((line.hits[-1] - line.hits[0] + 0.6) * RATE)
    left, right = np.zeros(size), np.zeros(size)
    one = tick[int(np.argmax(np.abs(tick) > np.abs(tick).max() * 0.1)) :][: int(0.09 * RATE)]
    one = one * np.linspace(1, 0, len(one))
    rng = np.random.default_rng(5)
    for i, hit in enumerate(line.hits):
        pace = 0.92 + 0.2 * i / len(line.hits) + rng.uniform(-0.05, 0.05)
        clip = np.interp(np.arange(0, len(one) - 1, pace), np.arange(len(one)), one) * (1.5 if i in (0, len(line.hits) - 1) else rng.uniform(0.7, 1))
        at = int((hit - line.hits[0]) * RATE)
        a, b = side(line.spots[i, 0], 48)
        left[at : at + len(clip)] += clip * a
        right[at : at + len(clip)] += clip * b
    made(physics.TOPPLE, "run-dominoes", -9, (left, right))

    made(run.two.start / BEAT, "run-second", -16, rolling(rail, run.ball_two, run.two.start, run.two.end))
    made(run.funnel.enter / BEAT, "run-funnel", -15, rolling(glass, run.ball_two, run.funnel.enter, run.funnel.leave, 98.0, 0.25))
    add(run.funnel.leave / BEAT, "fx/drop", -12)
    made(run.three.start / BEAT, "run-third", -17, rolling(rail, run.ball_two, run.three.start, run.three.end))
    add(physics.PAN, "fx/pan", -6)
    add(physics.PAN + 0.62, "app/right", -14)
    add(physics.TRIP, "fx/latch", -10, 2)
    made(run.four.start / BEAT, "run-fourth", -17, rolling(rail, run.ball_three, run.four.start, run.four.end, quiet=((physics.TALK + 0.4) * BEAT, (physics.TALK + 6.6) * BEAT)))
    for i, step in enumerate((0, 4, 7, 12, 14, 16, 19, 24)):
        sound = string(261.63 * 2 ** (step / 12))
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
        sound = string(261.63 * 2 ** (step / 12))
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
