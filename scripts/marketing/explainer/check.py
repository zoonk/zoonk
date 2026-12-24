"""Listens to the finished video and measures it, since an agent can't hear it."""

import subprocess
import sys
from multiprocessing import get_context

import numpy as np

from mix import loudness
from sounds import RATE
from voice import MATCH, WORKERS, hear, likeness, listener, misread, need_model

# The speech model reads 30 seconds at most.
LONGEST = 28


def _hear_line(job):
    path, lang, line, start, end = job
    span = ["-ss", str(max(0, start - 0.1)), "-t", str(min(LONGEST, end - start + 0.2))]
    command = ["ffmpeg", "-v", "error", *span, "-i", str(path), "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"]
    clip = np.frombuffer(subprocess.run(command, capture_output=True, check=True).stdout, np.float32)
    heard = hear(listener(lang), clip, 0.3, 0.5)
    return likeness(line, heard, lang), heard


def run(video):
    path = video.out / f"{video.name}.mp4"
    if not path.exists():
        sys.exit(f"{path} doesn't exist yet. Run the `render` command.")
    need_model()
    video.need_voice()
    jobs = [(path, video.lang(line), line, *video.said[line["id"]]) for line in video.lines]
    unclear = 0
    with get_context("spawn").Pool(WORKERS) as pool:
        for line, (match, heard) in zip(video.lines, pool.imap(_hear_line, jobs)):
            if match < MATCH or misread(line, heard, video.lang(line)):
                unclear += 1
                print(f"{line['id']}: “{line['say']}” sounds like “{heard}”")
    measured = loudness(path)
    print(f"{len(jobs) - unclear} of {len(jobs)} lines are clear over the music")
    print(
        f"Loudness {measured['input_i']:.1f} LUFS (aim for −14), peak {measured['input_tp']:.1f} dBTP (keep under −1)"
    )
