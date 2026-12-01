import { join } from "node:path";
import sharp from "sharp";
import { type Sides, pairItems } from "./media.mts";

const BYTES_PER_PIXEL = 4;

/**
 * Chromium can redraw the same SVG with anti-aliasing a level off from one paint to the next; no
 * eye or reader sees a channel move this little, so a retake keeps its read.
 */
const UNSEEN_LEVELS = 2;

type Box = { height: number; width: number; x: number; y: number };

/** In the shots' own pixels; `share` is the part of them that differ. */
type ShotChange = { box?: Box; height: number; share: number; width: number };

async function readPixels(image: Buffer | string) {
  const { data, info } = await sharp(image)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return { data, height: info.height, width: info.width };
}

type Pixels = Awaited<ReturnType<typeof readPixels>>;

function offsetOf(image: Pixels, x: number, y: number): number | undefined {
  return x < image.width && y < image.height ? (y * image.width + x) * BYTES_PER_PIXEL : undefined;
}

/** A pixel only one shot covers changed; one both cover changed when a channel moved past the noise. */
function differs(first: Pixels, second: Pixels, x: number, y: number): boolean {
  const left = offsetOf(first, x, y);
  const right = offsetOf(second, x, y);

  if (left === undefined || right === undefined) {
    return left !== right;
  }

  if (first.data.readUInt32BE(left) === second.data.readUInt32BE(right)) {
    return false;
  }

  for (let channel = 0; channel < BYTES_PER_PIXEL; channel += 1) {
    const moved = first.data.readUInt8(left + channel) - second.data.readUInt8(right + channel);

    if (Math.abs(moved) > UNSEEN_LEVELS) {
      return true;
    }
  }

  return false;
}

/** Shots of different sizes compare from their top-left corner: what only one covers changed. */
export async function compareShots(
  before: Buffer | string,
  after: Buffer | string,
): Promise<ShotChange> {
  const [first, second] = await Promise.all([readPixels(before), readPixels(after)]);
  const width = Math.max(first.width, second.width);
  const height = Math.max(first.height, second.height);

  const covered =
    first.width * first.height +
    second.width * second.height -
    Math.min(first.width, second.width) * Math.min(first.height, second.height);

  let changed = 0;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (differs(first, second, x, y)) {
        changed += 1;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
    }
  }

  return {
    box:
      changed > 0
        ? { height: bottom - top + 1, width: right - left + 1, x: left, y: top }
        : undefined,
    height,
    share: changed / covered,
    width,
  };
}

type PairChange = { change: ShotChange; row: string };

export async function compareSides(out: string, sides: Sides): Promise<PairChange[]> {
  const changes: PairChange[] = [];

  for (const { after, before, row } of pairItems(sides, "shot")) {
    if (after && before) {
      // oxlint-disable-next-line no-await-in-loop -- A full-page shot decodes to tens of megabytes, so pairs compare one at a time.
      const change = await compareShots(
        join(out, "before", before.file),
        join(out, "after", after.file),
      );

      changes.push({ change, row });
    }
  }

  return changes;
}

function percent(share: number): string {
  const shown = (share * 100).toFixed(1);
  return shown === "0.0" ? "under 0.1%" : `${shown}%`;
}

export function describeChange({ change: { box, height, share, width }, row }: PairChange): string {
  return box
    ? `${row}: ${percent(share)} changed, x ${box.x}–${box.x + box.width}, y ${box.y}–${box.y + box.height} of ${width}×${height} px`
    : `${row}: nothing changed, left out of media.md`;
}
