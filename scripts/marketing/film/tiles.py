"""Finds frames of a 4K film that lost a piece: compares each with the same frame of a small draft.

python tiles.py <4k.mp4> <draft.mp4>

Chrome can leave a tile out of a large screenshot without an error. Moving pictures differ by up to about 15, so a
frame far above the rest is the one to open.
"""

import subprocess
import sys

import numpy as np

WIDTH, HEIGHT, TILE = 480, 270, 15
SHOWN = 8


def frames(path):
    shape = f"scale={WIDTH}:{HEIGHT}:flags=area"
    command = ["ffmpeg", "-v", "error", "-i", path, "-vf", shape, "-pix_fmt", "rgb24", "-f", "rawvideo", "-"]
    size = WIDTH * HEIGHT * 3
    with subprocess.Popen(command, stdout=subprocess.PIPE) as pipe:
        while len(data := pipe.stdout.read(size)) == size:
            yield np.frombuffer(data, np.uint8).reshape(HEIGHT, WIDTH, 3).astype(np.int16)
    if pipe.returncode:
        sys.exit(f"FFmpeg couldn't read {path}")


def difference(big, small):
    """The biggest difference any one tile has."""
    gap = np.abs(big - small).mean(2)
    return gap.reshape(HEIGHT // TILE, TILE, WIDTH // TILE, TILE).mean((1, 3)).max()


pairs = zip(frames(sys.argv[1]), frames(sys.argv[2]), strict=True)
found = [(difference(big, small), n) for n, (big, small) in enumerate(pairs)]
print(f"{len(found)} frames compared. The biggest differences:")
for size, n in sorted(found, reverse=True)[:SHOWN]:
    print(f"  frame {n}: {size:.1f}")
