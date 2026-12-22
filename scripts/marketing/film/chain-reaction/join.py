"""Adds each language's screens to the machine, as light: python join.py <machine> <screens> <out> [first:last]"""

import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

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
    out.mkdir(parents=True, exist_ok=True)
    first, last = (int(n) for n in (sys.argv[4] if len(sys.argv) > 4 else "0:99999").split(":"))
    files = [f for f in sorted(machine.glob("*.png")) if first <= int(f.stem) < last and (screens / f.name).exists()]
    with ProcessPoolExecutor(8) as pool:
        list(pool.map(join, [(f, screens / f.name, out / f.name) for f in files], chunksize=8))
    print(len(files), "frames")
