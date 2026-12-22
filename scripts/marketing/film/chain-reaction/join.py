"""Adds one language's screens to the machine, as light.

python join.py <machine folder> <screens folder> <out folder> [0:816 or 0,204]

Every frame asked for has to be in both folders, and it's the whole film by default. Nothing is written otherwise.
"""

import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

import run as physics

# Screen white, a touch under paper white, so a phone sits in the room's light.
WHITE = 0.93
CURVE = np.where(np.arange(256) <= 10, np.arange(256) / 255 / 12.92, ((np.arange(256) / 255 + 0.055) / 1.055) ** 2.4).astype(np.float32)


def join(names):
    machine, screens, out = names
    light = CURVE[np.asarray(Image.open(screens).convert("RGB"))]
    picture = Image.open(machine).convert("RGB")
    # Added in light, not in stored values, so a blurred edge has no bright rim.
    if light.max() > 0:
        # A lit screen drowns most of what its glass mirrors. Left whole, a thin reflection looks like a scratch.
        room = CURVE[np.asarray(picture)] * (1 - 0.7 * light.max(2, keepdims=True))
        total = np.minimum(room + light * WHITE, 1)
        shown = np.where(total <= 0.0031308, total * 12.92, 1.055 * total ** (1 / 2.4) - 0.055)
        picture = Image.fromarray((shown * 255 + 0.5).astype(np.uint8))
    picture.save(out, compress_level=1)


if __name__ == "__main__":
    machine, screens, out = map(Path, sys.argv[1:4])
    names = [f"{frame:05d}.png" for frame in physics.listed(*sys.argv[4:5])]
    missing = [str(folder / name) for folder in (machine, screens) for name in names if not (folder / name).exists()]
    if missing:
        sys.exit(f"{len(missing)} frames are missing, so nothing was joined: {', '.join(missing[:6])}")
    out.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(8) as pool:
        list(pool.map(join, [(machine / name, screens / name, out / name) for name in names], chunksize=8))
    print(len(names), "frames")
