"""Cuts each scene's recording into its lines, and measures when each one is said."""

import difflib
import functools
import json
import re
import shutil
import subprocess
import sys
import unicodedata
from multiprocessing import get_context
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

from sounds import RATE
from video import PACE

HOP = RATE // 100
HEARD_AT = 16000
MATCH = 0.85
SURE = 0.95
# How far from the likely pause the real one is looked for, in hundredths of a second.
FAR = 250
MODEL = Path.home() / ".cache/zoonk-explainer/sherpa-onnx-whisper-small"
SOURCE = "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-small.tar.bz2"
WORKERS = 4


def need_model():
    if not MODEL.exists():
        get = f"mkdir -p {MODEL.parent} && curl -L {SOURCE} | tar xj -C {MODEL.parent}"
        sys.exit(f"The speech model is missing. Get it once:\n  {get}")


@functools.cache
def listener(lang):
    import sherpa_onnx

    return sherpa_onnx.OfflineRecognizer.from_whisper(
        encoder=str(MODEL / "small-encoder.int8.onnx"),
        decoder=str(MODEL / "small-decoder.int8.onnx"),
        tokens=str(MODEL / "small-tokens.txt"),
        language=lang.split("-")[0],
        task="transcribe",
        num_threads=1,
    )


def hear(model, clip, before=0.5, after=1.0):
    """The words in a mono clip. Silence around it keeps the model from dropping the first and last."""
    quiet = lambda seconds: np.zeros(int(seconds * HEARD_AT))
    heard = np.concatenate([quiet(before), resample_poly(clip, HEARD_AT, RATE), quiet(after)]).astype(np.float32)
    stream = model.create_stream()
    stream.accept_waveform(HEARD_AT, heard)
    model.decode_stream(stream)
    return stream.result.text.strip()


def _numbers(words, tens):
    small = {word: str(value) for value, word in enumerate(words.split())}
    return {**small, **{word: str(value * 10) for value, word in enumerate(tens.split(), 3)}}


# The model writes “10” where the script says “dez”. Any other number matches through the caption.
NUMBERS = {
    "en": _numbers(
        "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
        "seventeen eighteen nineteen twenty",
        "thirty forty fifty sixty seventy eighty ninety",
    ),
    "pt": _numbers(
        "zero um dois tres quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete "
        "dezoito dezenove vinte",
        "trinta quarenta cinquenta sessenta setenta oitenta noventa",
    ),
}


def _plain(words, lang):
    """Only what both a script and a transcript write: no money signs, accents or commas in numbers."""
    words = re.sub(r"\b[zs](?:oo|o|u)[mn][ckq]\w*", "zoonk", words.lower())
    words = re.sub(r"(?<=\d)[.,](?=\d{3})|r?\$|\breais\b|\bdollars\b", "", words)
    letters = unicodedata.normalize("NFD", words)
    found = re.findall(r"[a-z]+|[0-9]+", "".join(c for c in letters if not unicodedata.combining(c)))
    numbers = NUMBERS.get(lang.split("-")[0], {})
    return " ".join(numbers.get(word, word) for word in found)


def likeness(line, heard, lang):
    """From 0 to 1. The caption counts too, since it writes numbers the way the model does."""
    written = (line["say"], line.get("caption", line["say"]))
    return max(difflib.SequenceMatcher(None, _plain(words, lang), _plain(heard, lang)).ratio() for words in written)


def misread(line, heard, lang):
    """The numbers in a recording that its line doesn't have. One wrong digit hardly changes how alike they are."""
    written = f"{line['say']} {line.get('caption', '')}"
    # A line can say a number in the other language, such as “fifteen” in a video in Portuguese.
    script = " ".join(_plain(written, known) for known in (lang, *NUMBERS)).split()
    return [word for word in _plain(heard, "").split() if word.isdigit() and word not in script]


def _silences(sounding, first, last):
    found, i = [], first
    while i < last:
        if sounding[i]:
            i += 1
            continue
        end = i
        while end < last and not sounding[end]:
            end += 1
        if end - i >= 6:
            found.append((i, end))
        i = end
    return found


def _likely_pauses(silences, lines, first, last):
    """The silences that split the lines: long ones, near where the script says a line ends."""
    lengths = np.array([len(line["say"]) for line in lines])
    ends, seconds = np.cumsum(lengths) / lengths.sum(), (last - first) / 100
    best = {-1: (0.0, [])}
    for end in ends[:-1]:
        found = {}
        for i, (a, b) in enumerate(silences):
            off = (((a + b) / 2 - first) / (last - first) - end) * seconds / 0.9
            cost = off**2 - 1.1 * min(1, (b - a) / 45)
            ways = [(total + cost, [*chosen, i]) for before, (total, chosen) in best.items() if before < i]
            if ways:
                found[i] = min(ways)
        best = found
    return min(best.values())[1] if best else None


def cut_scene(job):
    """The clips of one scene's lines: (id, sound, likeness, what was heard, the breath after it)."""
    path, lang, lines = job
    command = ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"]
    clip = np.frombuffer(subprocess.run(command, capture_output=True, check=True).stdout, np.float32).astype(np.float64)
    level = np.sqrt(np.convolve(clip**2, np.ones(2 * HOP) / (2 * HOP), "same")[::HOP])
    sounding = level > max(level.max() * 0.035, 1e-4)
    first, last = int(np.argmax(sounding)), int(len(sounding) - np.argmax(sounding[::-1]))
    silences = _silences(sounding, first, last)
    chosen = _likely_pauses(silences, lines, first, last)
    if chosen is None:
        return None
    model, scored = listener(lang), {}

    def whispered(end):
        """Where the line really ends, since a last syllable can be too quiet to count as sound."""
        again = next((i for i in range(end + 1, len(sounding)) if sounding[i : i + 3].all()), len(sounding))
        quiet = [i for i in range(end, min(end + 24, again - 4)) if level[i] > level.max() * 0.005]
        return quiet[-1] if quiet else end

    def piece(start, end):
        end = whispered(end)
        sound = clip[max(0, (start - 2) * HOP) : min(len(clip), (end + 4) * HOP)].copy()
        sound[:HOP] *= np.linspace(0, 1, HOP)
        sound[-2 * HOP :] *= np.linspace(1, 0, 2 * HOP)
        return sound

    def score(i, start, end):
        if (i, start, end) not in scored:
            heard = hear(model, piece(start, end))
            # A number of the next line's, such as “2.”, hardly changes how alike they are.
            scored[i, start, end] = likeness(lines[i], heard, lang) - 0.1 * len(misread(lines[i], heard, lang)), heard
        return scored[i, start, end]

    def spans():
        edges = [first, *(edge for i in chosen for edge in silences[i]), last]
        return list(zip(edges[::2], edges[1::2]))

    # Where the words don't match the script, try the other silences between the two neighbors.
    for _ in range(2):
        for i in range(len(lines) - 1):
            (start, a), (b, end) = spans()[i : i + 2]
            here = score(i, start, a)[0], score(i + 1, b, end)[0]
            if min(here) >= SURE:
                continue
            low = chosen[i - 1] + 1 if i else 0
            top = chosen[i + 1] if i + 1 < len(chosen) else len(silences)
            near = [k for k in range(low, top) if abs(silences[k][0] - a) <= FAR]
            tries = [(score(i, start, silences[k][0])[0] + score(i + 1, silences[k][1], end)[0], k) for k in near]
            chosen[i] = max(tries)[1]
    cuts = spans()
    breaths = [(cuts[i + 1][0] - cuts[i][1]) / 100 for i in range(len(cuts) - 1)] + [None]
    return [
        (line["id"], piece(*span), *score(i, *span), breath)
        for i, (line, span, breath) in enumerate(zip(lines, cuts, breaths))
    ]


def run(video):
    need_model()
    jobs = []
    # The recorder keeps the words of each clip here. A recording from somewhere else has none to compare.
    kept = video.audio / "said.json"
    said = json.loads(kept.read_text()) if kept.exists() else {}
    recorded = video.clips()
    for name, lines in recorded.items():
        found = sorted(video.audio.glob(f"{name}.*"))
        if not found:
            sys.exit(f"No recording of {name} in {video.audio}. Make it with explainer:audio.")
        if name in said and said[name] != "\n".join(line["say"] for line in lines):
            sys.exit(f"{name} was recorded with other words. Run explainer:audio again to record it.")
        jobs.append((found[0], video.lang(lines[0]), lines))
    clips = []
    with get_context("spawn").Pool(WORKERS) as pool:
        for name, found in zip(recorded, pool.imap(cut_scene, jobs)):
            if found is None:
                sys.exit(f"{name} has fewer pauses than lines. Record it again: explainer:audio <video> {name}")
            clips += found
    video.voices.mkdir(parents=True, exist_ok=True)
    lines = {line["id"]: line for line in video.lines}
    follows = dict(zip(lines, [*list(lines.values())[1:], None]))
    # One tempo for the whole narration, so the voice stays even. It's only ever sped up, and by 15% at most.
    # Anyone else who speaks keeps their own.
    narrated = [len(clip) / RATE for name, clip, *_ in clips if "speaker" not in lines[name]]
    letters = sum(len(line["say"]) for line in video.lines if "speaker" not in line)
    tempo = min(1.15, max(1, sum(narrated) / (letters / PACE))) if letters else 1
    timing = {}
    for name, clip, match, heard, breath in clips:
        out = video.voices / f"{name}.wav"
        line, after = lines[name], follows[name]
        faster = "speaker" not in line and tempo > 1.02
        change = ["-af", f"rubberband=tempo={tempo:.4f}"] if faster else []
        if after and ("again" in after or after.get("speaker") != line.get("speaker")):
            breath = None
        source = ["-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-"]
        command = ["ffmpeg", "-y", "-v", "error", *source, *change, str(out)]
        subprocess.run(command, input=clip.astype(np.float32).tobytes(), check=True)
        timing[name] = {"breath": breath, "say": line["say"], "seconds": sf.info(out).duration}
        if match < MATCH or misread(line, heard, video.lang(line)):
            print(f"Check {name}: it should say “{line['say']}” and sounds like “{heard}”")
    for line in video.lines:
        if "again" in line:
            shutil.copy(video.voices / f"{line['again']}.wav", video.voices / f"{line['id']}.wav")
            timing[line["id"]] = {**timing[line["again"]], "breath": None}
    (video.voices / "timing.json").write_text(json.dumps(timing, indent=2))
    print(f"{len(timing)} lines, {sum(line['seconds'] for line in timing.values()):.1f} s of voice, tempo ×{tempo:.2f}")
