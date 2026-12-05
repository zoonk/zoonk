import sharp from "sharp";
import { type CaptureItem, type ManifestItem, type Read, isRecorded } from "./media.mts";
import { type Problem } from "./report.mts";
import { type DrawnSketch } from "./sketches.mts";

/** A phone's width in points: narrower is a crop, wider a tablet or an unfolded screen. */
const PHONE_WIDTH = { max: 480, min: 320 };

/** A whole screen is taller than this for its width; a shot of one part of it is shorter. */
const WHOLE_SCREEN = 1.5;

async function sizeOf(path: string): Promise<{ height: number; width: number } | null> {
  return sharp(path)
    .metadata()
    .then(
      ({ height, width }) => ({ height, width }),
      () => null,
    );
}

/**
 * The scan is asked of a still of a whole screen at a phone's width, where its rules are judged.
 * A video, a shot of one part of a screen, or a file that isn't an image has no squint copy to scan.
 */
export async function takesScan(item: ManifestItem, path: string): Promise<boolean> {
  if (!isRecorded(item) || item.kind !== "shot") {
    return false;
  }

  const size = await sizeOf(path);

  if (!size) {
    return false;
  }

  const width = size.width / item.scale;

  return (
    width >= PHONE_WIDTH.min && width <= PHONE_WIDTH.max && size.height >= size.width * WHOLE_SCREEN
  );
}

/**
 * Each screen's recorded sketches, and in `shown` the bytes of every picture a PR body shows: a
 * sketch is known by its bytes, so one drawn for several platforms serves each of them.
 */
export type Sketches = { byScreen: Map<string, DrawnSketch[]>; shown: Set<string> };

/** A body that shows a new screen shows its sketch too; a check of no body asks only that one is recorded. */
export async function scanProblems({
  item,
  picture,
  read,
  sketches,
}: {
  item: CaptureItem;
  picture: string;
  read: Read;
  sketches: Sketches;
}): Promise<Problem[]> {
  if (!read.scan) {
    return (await takesScan(item, picture)) ? [{ kind: "unscanned", picture }] : [];
  }

  if (!read.scan.new || item.kind !== "shot") {
    return [];
  }

  const [sketch, ...more] = sketches.byScreen.get(item.name) ?? [];

  if (!sketch) {
    return [{ kind: "no-sketch", picture }];
  }

  const { shown } = sketches;

  return shown.has(item.sha256) && ![sketch, ...more].some(({ sha256 }) => shown.has(sha256))
    ? [{ detail: sketch.path, kind: "sketch-not-shown", picture }]
    : [];
}
