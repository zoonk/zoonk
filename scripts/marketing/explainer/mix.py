"""Mixes the voice, the music looped on its own bars, and the sound of everything that moves."""

import json
import subprocess
import sys

import numpy as np
import skia
import soundfile as sf
from scipy.signal import fftconvolve

import draw
from sounds import RATE, band, clock, clock_tick, high, hiss, low

MUSIC_UNDER_VOICE = -12
SAMPLES = 8
TOGETHER = 0.045
THINKING = 1.5


def _peak(clip, level):
    return clip / (np.abs(clip).max() + 1e-9) * 10 ** (level / 20)


def _cues(video):
    """Every cue in the video, from running each scene once: (moment, cue)."""
    surface, found = skia.Surface(64, 36), {}
    canvas = surface.getCanvas()
    canvas.scale(1 / 30, 1 / 30)
    for name in video.names:
        run, at = video.scenes[name]
        length = video.ends[name] - video.starts[name]
        for heard in draw.listen(lambda: [run(canvas, i / SAMPLES, at) for i in range(int(length * SAMPLES))]):
            if 0 <= heard.at < length:
                found[name, heard.kind, round(heard.at, 3), heard.name] = (video.starts[name] + heard.at, heard)
    if hasattr(video.style, "change") and "change" in video.sounds:
        found |= {(name, "change"): (video.starts[name], draw.Cue("change", 0, name)) for name in video.names[1:]}
    return sorted(found.values(), key=lambda pair: pair[0])


class Effects:
    def __init__(self, size):
        self.sound = np.zeros((size, 2))

    def add(self, clip, moment, level, side=0):
        start = max(0, int(moment * RATE))
        clip = _peak(clip, level)[: max(0, len(self.sound) - start)]
        self.sound[start : start + len(clip), 0] += clip * (1 - max(0, side) * 0.6)
        self.sound[start : start + len(clip), 1] += clip * (1 + min(0, side) * 0.6)


def _effects(video, size, cues):
    effects, last = Effects(size), {}
    for moment, heard in cues:
        if heard.kind == "hush":
            continue
        # Cues with a length follow each other without a gap. The rest would only be louder together.
        if not heard.seconds and moment - last.get(heard.kind, -9) < TOGETHER:
            continue
        last[heard.kind] = moment
        if heard.kind not in video.sounds:
            sys.exit(f"No sound for the cue “{heard.kind}”. Add it to SOUNDS in the style.")
        for clip, delay, level, *side in video.sounds[heard.kind](heard, draw.noise(draw.seed(heard.name))):
            effects.add(clip, moment + delay, level, *side)
    for start, end in _thinking(video):
        for i in range(int((end - start) / video.half_beat) + 1):
            effects.add(clock_tick(i % 2 == 0), start + i * video.half_beat, -19 if i % 2 == 0 else -21, 0.3)
    return effects.sound


def _thinking(video):
    """The pauses long enough for the viewer to answer, which tick like a clock."""
    ends = {line["id"]: video.said[line["id"]][1] for line in video.lines[:-1]}
    return [
        (end + 0.05, end + video.pauses[name] - 0.15) for name, end in ends.items() if video.pauses[name] >= THINKING
    ]


def _on_the_phone(clip):
    return np.tanh(band(clip / np.abs(clip).max(), 280, 3800, 3) * 1.5)


def _voice(video, size):
    out = np.zeros(size)
    for line in video.lines:
        clip, rate = sf.read(video.voices / f"{line['id']}.wav")
        if rate != RATE:
            sys.exit(f"{line['id']}.wav is at {rate} Hz. Run the `voice` command again.")
        if video.speakers.get(line.get("speaker"), {}).get("phone"):
            clip = _on_the_phone(clip)
        clip = high(clip, 85)
        clip = clip + 0.12 * high(clip, 4000, 1)
        loud = np.sort(clip**2)
        clip *= 0.105 / np.sqrt(loud[len(loud) // 2 :].mean())
        level = np.sqrt(np.maximum(low(clip**2, 18, 1), 1e-9))
        clip *= np.where(level > 0.09, (level / 0.09) ** -0.4, 1)
        edge = int(0.012 * RATE)
        clip[:edge] *= np.linspace(0, 1, edge)
        clip[-3 * edge :] *= np.linspace(1, 0, 3 * edge)
        start = int(video.said[line["id"]][0] * RATE)
        out[start : start + len(clip)] += clip
    return out


def _onsets(track):
    mono = high(track.mean(1), 120) ** 2
    level = np.sqrt(np.convolve(mono, np.ones(960) / 960, "same")[::480] + 1e-9)
    return np.maximum(0, np.diff(np.log(level), prepend=np.log(level[0])))


def _tempo(track, bpm):
    """The track's real tempo, looked for around `bpm`: the one whose beats all find their echo, up to 32 later."""
    onsets = _onsets(track)
    onsets -= onsets.mean()
    size = len(onsets)
    echo = np.fft.irfft(np.abs(np.fft.rfft(onsets, 2 * size)) ** 2)[:size] / np.arange(size, 0, -1)
    tries = np.arange(bpm * 0.82, bpm * 1.18, 0.05)
    beats = np.arange(1, 33)
    return tries[np.argmax([np.interp(beats * 6000 / each, np.arange(size), echo).sum() for each in tries])]


def _bed(video, size):
    """The track, brought to the exact tempo and looped on a whole number of bars."""
    source = next(iter(sorted(video.audio.glob("music.*"))), None)
    if source is None:
        sys.exit(f"No music in {video.audio}. Copy the playlist's track there.")
    bpm = video.spec["music"]["bpm"]
    decode = ["ffmpeg", "-v", "error", "-i", str(source), "-ac", "2", "-ar", str(RATE)]

    def load(*change):
        raw = subprocess.run([*decode, *change, "-f", "f32le", "-"], capture_output=True, check=True).stdout
        track = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
        level = np.abs(track).max(1)
        return track[max(0, int(np.argmax(level > level.max() * 0.06)) - 96) :]

    track, bar = load(), 240 / bpm
    if len(track) < 12 * bar * RATE:
        sys.exit(f"The music has {len(track) / RATE:.0f} s. It needs {12 * bar:.0f} s at least, 12 bars at {bpm} BPM.")
    measured = _tempo(track, bpm)
    if abs(bpm / measured - 1) > 0.03:
        sys.exit(f"The music is at {measured:.1f} BPM, not {bpm}. Set `bpm` in video.json to it, or record it again.")
    print(f"Music: {len(track) / RATE:.0f} s at {measured:.1f} BPM")
    if abs(bpm / measured - 1) > 0.0015:
        track = load("-af", f"rubberband=tempo={bpm / measured:.5f}")
    size_of = lambda i: int(i * bar * RATE)
    levels = [np.sqrt((track[size_of(i) : size_of(i + 1)] ** 2).mean()) for i in range(int(len(track) / RATE / bar))]
    bars = len(levels)
    while bars > 8 and levels[bars - 1] < 0.6 * np.median(levels):
        bars -= 1
    loop, fade = round((bars - bars % 4) * bar * RATE), int(0.03 * RATE)
    out, at = np.zeros((size, 2)), 0
    while at < size:
        lap = track[: loop + fade].copy()
        if at:
            lap[:fade] *= np.linspace(0, 1, fade)[:, None]
        rest = len(lap) - loop
        if rest > 0:
            lap[loop:] *= np.linspace(1, 0, rest)[:, None]
        lap = lap[: size - at]
        out[at : at + len(lap)] += lap
        at += loop
    return out / np.sqrt((out**2).mean())


def _step_back(video, size, cues):
    """How loud the music may be: lower while the viewer thinks, and at a scene's `hush`."""
    room = np.ones(size)
    dips = [(start - 0.05, end + 0.1, 0.28) for start, end in _thinking(video)]
    dips += [(moment, moment + heard.seconds, heard.level) for moment, heard in cues if heard.kind == "hush"]
    for start, end, level in dips:
        a, b, fade = int(start * RATE), int(end * RATE), int(0.06 * RATE)
        room[a:b] = np.minimum(room[a:b], level)
        before = min(fade, a)
        room[a - before : a] = np.minimum(room[a - before : a], np.linspace(1, level, before))
    return room


def _duck(voice):
    speaking = np.convolve((np.abs(voice) > 0.02).astype(float)[::480], np.ones(24) / 24, "same") > 0.05
    curve = np.convolve(np.where(speaking, 0.5, 1.0), np.ones(18) / 18, "same")
    return np.interp(np.arange(len(voice)), np.arange(len(curve)) * 480, curve)


def _room(voice):
    echo = hiss(0.25) * np.exp(-clock(0.25) / 0.05)
    return fftconvolve(voice, echo / np.sqrt((echo**2).sum()))[: len(voice)]


def master(sound, out):
    """One gain and a limiter, to −14 LUFS, with room for the peaks that encoding adds."""
    raw = out.with_suffix(".raw.wav")
    sf.write(raw, sound.astype(np.float32), RATE, subtype="FLOAT")
    level = -14 - loudness(raw)["input_i"]
    limit = (
        f"volume={level}dB,aresample=192000,alimiter=limit={10 ** (-3.5 / 20):.4f}:attack=2:release=60:level=disabled"
    )
    command = [
        "ffmpeg",
        "-y",
        "-v",
        "error",
        "-i",
        str(raw),
        "-af",
        limit,
        "-ar",
        str(RATE),
        "-c:a",
        "pcm_s16le",
        str(out),
    ]
    subprocess.run(command, check=True)
    raw.unlink()


def loudness(path):
    probe = ["ffmpeg", "-hide_banner", "-i", str(path), "-vn", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json"]
    said = subprocess.run([*probe, "-f", "null", "-"], capture_output=True, text=True, check=True).stderr
    return {
        key: float(value)
        for key, value in json.loads(said[said.rindex("{") : said.rindex("}") + 1]).items()
        if key.startswith("input")
    }


def current(video):
    """Whether the mix still fits the script, the scenes and the voice."""
    made = video.work / "mix.txt"
    return video.recorded and made.exists() and made.read_text() == video.fingerprint()


def run(video):
    video.need_voice()
    length = int(video.length * RATE)
    size = length + RATE
    cues = _cues(video)
    effects, voice = _effects(video, size, cues), _voice(video, size)
    music = _bed(video, size) * _step_back(video, size, cues)[:, None]
    ending = int(2.2 * RATE)
    music[length - ending : length] *= np.linspace(1, 0, ending)[:, None] ** 1.5
    # Room for the voice: less of its range in the music, and the music lower while it speaks.
    music -= 0.35 * np.stack([band(music[:, side], 900, 3600, 1) for side in (0, 1)], 1)
    spoken = np.sqrt((voice[np.abs(voice) > 0.02] ** 2).mean())
    music *= spoken * 10 ** (MUSIC_UNDER_VOICE / 20) * _duck(voice)[:, None]
    air = low(hiss(size / RATE), 900) * 10 ** (-62 / 20) * 4
    total = (effects * 0.9 + music + (voice + _room(voice) * 0.10 + air)[:, None])[:length]
    fade = int(1.2 * RATE)
    total[-fade:] *= np.linspace(1, 0, fade)[:, None]
    video.work.mkdir(exist_ok=True)
    master(total, video.work / "mix.wav")
    (video.work / "mix.txt").write_text(video.fingerprint())
    print(f"Mixed {video.length:.1f} s with {len(cues)} cues")
