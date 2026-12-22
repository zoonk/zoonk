"""The sounds a machine makes, shaped by its own motion: rolling, and hammers on strings. A film's `cues.py` places them."""

import subprocess
import wave

import numpy as np

import run as physics

RATE = 48000


def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def save(folder, name, left, right):
    """Saves a clip without the quiet before its first sound, and says how long that was."""
    both = np.stack([left, right], 1)
    both /= np.abs(both).max() * 1.05
    level = np.abs(both).max(1)
    first = int(np.argmax(level > 0.05))
    with wave.open(str(folder / f"{name}.wav"), "wb") as out:
        out.setnchannels(2), out.setsampwidth(2), out.setframerate(RATE)
        out.writeframes((both[first:] * 32767).astype("<i2").tobytes())
    return first / RATE


def side(where, center, width=24.0):
    """Left and right, by where the ball is in the frame."""
    a = np.clip((where - center) / width, -1, 1) * 0.7
    return np.cos((a + 1) * np.pi / 4), np.sin((a + 1) * np.pi / 4)


def steady(source, begin=3.0, end=6.2):
    """The middle of a recording at one level: a ball filmed on its own passes the microphone and fades."""
    middle = source[int(begin * RATE) : int(end * RATE)]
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
    # And eases 3 to 6 kHz, where steel on steel turns shrill.
    dip = 1 - 0.68 * np.exp(-((np.log2(np.maximum(pitches, 1) / 4200) / 0.75) ** 2))
    return np.fft.irfft(np.fft.rfft(sound) * dip / (1 + (pitches / top) ** 4), len(sound))


def ease(sound, pitch, level, width=1.0):
    """Turns one part of a sound's range up or down: by `level` dB around `pitch`, `width` octaves to each side."""
    pitches = np.fft.rfftfreq(len(sound), 1 / RATE)
    bell = np.exp(-((np.log2(np.maximum(pitches, 1) / pitch) / width) ** 2))
    return np.fft.irfft(np.fft.rfft(sound) * 10 ** (level * bell / 20), len(sound))


def rolling(source, ball, start, end, center=None, bend=1.0, quiet=()):
    """The sound of a ball between two times: louder and higher as it speeds up."""
    t = np.arange(int((end - start) * RATE)) / RATE + start
    slow = np.arange(start - 0.01, end + 0.01, 0.004)
    path = ball(slow)
    speed = np.r_[0, np.linalg.norm(np.diff(path, axis=0), axis=1)] / 0.004
    speed = np.interp(t, slow, np.convolve(np.pad(speed, 6, "edge"), np.ones(13) / 13, "valid"))
    pace = 0.72 + bend * np.clip(speed, 0, 110) / 200
    where = np.cumsum(pace) % (len(source) - 2)
    sound = np.interp(where, np.arange(len(source)), source) * (np.clip(speed, 9, 110) / 40) ** 0.5
    # It steps back while someone speaks.
    if quiet:
        sound *= 1 - 0.72 * physics.smooth((t - quiet[0]) / 0.25) * (1 - physics.smooth((t - quiet[1]) / 0.4))
    edge = int(0.02 * RATE)
    sound[-edge:] *= np.linspace(1, 0, edge)
    x = np.interp(t, slow, path[:, 0])
    left, right = side(x, x.mean() if center is None else center)
    return sound * left, sound * right


# Two recorded notes and the pitch each was really played at, in hertz.
KEYS = (("piano-c4", 258.2), ("piano-c5", 523.2))


def string(folder, pitch):
    """A felt hammer on its strings: the nearer recorded note, played faster or slower to its pitch."""
    name, was = min(KEYS, key=lambda note: abs(np.log(note[1] / pitch)))
    note = load(folder / f"{name}.mp3")
    note = note[max(0, int(np.argmax(np.abs(note) > np.abs(note).max() * 0.05)) - 200) :]
    out = np.interp(np.arange(0, len(note) - 1, pitch / was), np.arange(len(note)), note)
    # The room the notes ring in, since a single key was recorded dry.
    size = int(1.6 * RATE)
    tail = np.random.default_rng(4).normal(size=size) * np.exp(-np.arange(size) / (0.42 * RATE))
    width = len(out) + size
    ring = np.fft.irfft(np.fft.rfft(out, width) * np.fft.rfft(soften(tail, 3000), width), width)
    return np.r_[out, np.zeros(size)] + ring / np.abs(ring).max() * np.abs(out).max() * 0.16
