"""Cuts a film's score to its bars and mixes it with the voices, the effects and the app's own sounds.

python sound.py <film> <en|pt> <audio folder> <out.wav>

The audio folder holds `music/`, `vo/` and `fx/`, made by `make-sound.mts`. Every cue in the film's `sound.json`
is (shot, beat in the shot, clip, dB[, pitch in semitones[, "end" or "phone"]]), so a cue moves with its shot.
"""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import median_filter
from scipy.signal import istft, stft

HERE = Path(__file__).resolve().parent
APP = HERE.parents[2] / "apps/main/public/sounds"
RATE = 48000
FILM = HERE / "films" / sys.argv[1]
SPEC = json.loads((FILM / "sound.json").read_text())
# The film decides its shots, so they are read from it instead of being written down twice.
READ = "const { film } = await import(process.argv[1]); console.log(JSON.stringify([film.bpm, film.shots.map((s) => [s.name, s.beats])]))"
BPM, SHOTS = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", READ, (FILM / "film.mts").as_uri()]))
BEAT = 60 / BPM
BAR = 4 * BEAT


def starts():
    out, beat = {}, 0
    for name, beats in SHOTS:
        out[name] = beat
        beat += beats
    return out, beat


def load(path, semitones=0.0):
    """Stereo samples at 48 kHz, optionally pitched by speed."""
    rate = round(RATE * 2 ** (-semitones / 12))
    command = ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "2", "-ar", str(rate), "-f", "f32le", "-"]
    raw = subprocess.run(command, capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def gain(db):
    return 10 ** (db / 20)


def loudness(clip):
    """A clip's level: the average of its loudest tenth."""
    power = np.sort((clip**2).mean(1))
    return np.sqrt(power[-max(1, len(power) // 10) :].mean()) + 1e-9


def tight(clip):
    """Starts on the sound itself, so a hit lands on its beat."""
    level = np.abs(clip).max(1)
    first = np.argmax(level > level.max() * 0.08)
    clip = clip[max(0, first - int(0.004 * RATE)) :].copy()
    fade = min(len(clip) // 4, int(0.03 * RATE))
    clip[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return clip


def room(dry):
    """A short, bright room, so every voice sounds like it stands in the same place."""
    size = int(0.32 * RATE)
    noise = np.random.default_rng(7).normal(size=(size, 2)) * np.exp(-np.arange(size) / (0.07 * RATE))[:, None]
    noise /= np.sqrt((noise**2).sum(0))
    width = len(dry) + size
    wet = np.fft.irfft(np.fft.rfft(dry, width, axis=0) * np.fft.rfft(noise, width, axis=0), width, axis=0)
    return wet[: len(dry)]


STEPS = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}


def note(name):
    """An electric piano note, such as `D#4`."""
    pitch = 261.63 * 2 ** ((STEPS[name[:-1]] + 12 * (int(name[-1]) - 4)) / 12)
    t = np.arange(int(2.2 * RATE)) / RATE
    bell = np.sin(2 * np.pi * pitch * 14 * t) * np.exp(-t * 26) * 0.35
    body = np.sin(2 * np.pi * pitch * t + bell + 0.9 * np.exp(-t * 3) * np.sin(2 * np.pi * pitch * t))
    wave = (body + 0.3 * np.sin(2 * np.pi * pitch / 2 * t)) * np.exp(-t * 1.9) * np.minimum(1, t / 0.003)
    return np.stack([wave, wave], 1)


def tail(beat, length=1.6):
    """What's left ringing in the room after the last beat of a section, so the next one never cuts in dry."""
    size = int(length * RATE)
    noise = np.random.default_rng(11).normal(size=(size, 2)) * np.exp(-np.arange(size) / (0.38 * RATE))[:, None]
    noise /= np.sqrt((noise**2).sum(0))
    width = len(beat) + size
    wet = np.fft.irfft(np.fft.rfft(beat, width, axis=0) * np.fft.rfft(noise, width, axis=0), width, axis=0)
    return wet[len(beat) :]


def phone(clip):
    """A voice on the other end of a call."""
    spectrum, pitches = np.fft.rfft(clip, axis=0), np.fft.rfftfreq(len(clip), 1 / RATE)
    band = 1 / (1 + (380 / np.maximum(pitches, 1)) ** 6) / (1 + (pitches / 3400) ** 8)
    return np.tanh(np.fft.irfft(spectrum * band[:, None], len(clip), axis=0) * 2.5)


def drums(clip):
    """Only the beat: what's sharp in time stays, what holds a pitch goes. Nothing left to clash with."""
    out = np.zeros_like(clip)
    for side in (0, 1):
        _, _, wave = stft(clip[:, side], RATE, nperseg=2048, noverlap=1536)
        level = np.abs(wave)
        held, struck = median_filter(level, (1, 41)), median_filter(level, (41, 1))
        keep = struck**2 / (struck**2 + (1.6 * held) ** 2 + 1e-12)
        _, back = istft(wave * keep, RATE, nperseg=2048, noverlap=1536)
        size = min(len(back), len(clip))
        out[:size, side] = back[:size]
    return out


def score(folder, bars):
    """Lays the chosen bars end to end: (track, first bar, bars, dB[, dB of what rings after][, "drums"])."""
    total = np.zeros((int((bars + 2) * BAR * RATE), 2))
    lap = int(0.012 * RATE)
    tracks = {}
    at = 0
    for piece in SPEC["score"]:
        name, first, count, level, *more = piece
        if name not in tracks:
            track = load(folder / "music" / f"{name}.mp3")
            tracks[name] = track / loudness(track)
        begin = int((SPEC["phase"][name] + first * BAR) * RATE)
        size = int(count * BAR * RATE)
        clip = tracks[name][max(0, begin - lap) : begin + size + lap].copy()
        if "drums" in more:
            clip = drums(clip)
        clip[:lap] *= np.linspace(0, 1, lap)[:, None]
        clip[-lap:] *= np.linspace(1, 0, lap)[:, None]
        spot = int(at * BAR * RATE) - (lap if begin >= lap else begin)
        clip, spot = (clip[-spot:], 0) if spot < 0 else (clip, spot)
        total[spot : spot + len(clip)] += clip * gain(level)
        at += count
        end = int(at * BAR * RATE)
        ring = tail(total[end - int(BEAT * RATE) : end]) * gain(next((x for x in more if x != "drums"), SPEC["ring"]))
        total[end : end + len(ring)] += ring[: len(total) - end]
    for start, end in SPEC["gaps"]:
        a, b, edge = int(start * BEAT * RATE), int(end * BEAT * RATE), int(0.02 * RATE)
        total[a : a + edge] *= np.linspace(1, 0, edge)[:, None]
        total[a + edge : b] = 0
    return total


def main(lang, folder, out):
    folder = Path(folder)
    begins, beats = starts()
    length = int(beats * BEAT * RATE)
    bed = score(folder, beats // 4)[:length]
    voice, effects = np.zeros((length, 2)), np.zeros((length, 2))
    for cue in SPEC["cues"]:
        shot, beat, name, level, *more = cue
        if isinstance(name, dict):
            name = name.get(lang)
        # A line only one language says.
        if name is None:
            continue
        kind, _, clip_name = name.partition("/")
        if kind == "note":
            clip = note(clip_name)
        else:
            source = APP / f"{clip_name}.wav" if kind == "app" else next((folder / kind).glob(f"{clip_name}.*"))
            clip = tight(load(source, more[0] if more else 0.0))
        if "phone" in more:
            clip = phone(clip)
        clip *= gain(level) / loudness(clip)
        time = (begins[shot] + beat) * BEAT
        # "end" cues finish on their beat, such as a riser into a drop.
        if "end" in more:
            time -= len(clip) / RATE
        spot = max(0, int(time * RATE))
        clip = clip[: max(0, length - spot)]
        (voice if kind == "vo" else effects)[spot : spot + len(clip)] += clip
    voice += room(voice) * gain(-13)
    # The music steps back while someone speaks.
    block = int(0.02 * RATE)
    speaking = np.array([np.abs(voice[i : i + block]).max() for i in range(0, length, block)]) > 0.05
    duck = np.where(speaking, gain(SPEC["duck"]), 1.0)
    smooth = np.convolve(np.pad(duck, 10, "edge"), np.ones(21) / 21, "valid")
    curve = np.interp(np.arange(length), np.arange(len(smooth)) * block, smooth)
    mix = bed * curve[:, None] * gain(SPEC["music"]) + effects + voice
    tail = int(0.25 * RATE)
    mix[-tail:] *= np.linspace(1, 0, tail)[:, None]
    mix = np.tanh(mix * 0.7) / 0.7
    raw = Path(out).with_suffix(".raw.wav")
    pipe = ["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-"]
    subprocess.run([*pipe, "-c:a", "pcm_f32le", str(raw)], input=mix.astype(np.float32).tobytes(), check=True)
    target = "loudnorm=I=-14:TP=-1.5:LRA=11"
    probe = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(raw), "-af", f"{target}:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    ).stderr
    seen = json.loads(probe[probe.rindex("{") : probe.rindex("}") + 1])
    level = min(-14 - float(seen["input_i"]), 24)
    # One gain and a limiter: no level that moves by itself. A film whose finished files still peak over
    # -1 dBTP, since encoding adds a little, asks for a lower `ceiling`.
    ceiling = gain(SPEC.get("ceiling", -1.7))
    limit = f"volume={level}dB,aresample=192000,alimiter=limit={ceiling:.4f}:attack=2:release=60:level=disabled"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(raw), "-af", limit, "-ar", str(RATE), "-c:a", "pcm_s16le", out], check=True)
    raw.unlink()


if __name__ == "__main__":
    main(*sys.argv[2:5])
