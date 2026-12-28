import { join } from "node:path";
import { VIEWPORTS, VIEWPORT_NAMES } from "../verify/viewports.mts";
import { type Sides, pairShots } from "./media.mts";
import { type Box, type Pixels, UNSEEN_LEVELS, offsetOf, readPixels } from "./pixels.mts";
import { differsBy } from "./place-edges.mts";
import { CELL, placesOf } from "./places.mts";
import { statusBarAreas } from "./status-bar.mts";

/** How many device pixels make one CSS pixel in a shot taken at this viewport. */
function viewportScale(viewport: string): number | undefined {
  const name = VIEWPORT_NAMES.find((candidate) => candidate === viewport);
  return name ? (VIEWPORTS[name].deviceScaleFactor ?? 1) : undefined;
}

/**
 * In the shots' own pixels; `share` is the part of them that differ. `places` are the separate
 * spots that changed, with a margin, top to bottom; empty when nothing did, or when the change
 * covers the screen.
 */
export type ShotChange = { box?: Box; height: number; places: Box[]; share: number; width: number };

function differs(first: Pixels, second: Pixels, x: number, y: number): boolean {
  const left = offsetOf(first, x, y);
  const right = offsetOf(second, x, y);

  if (left === undefined || right === undefined) {
    return left !== right;
  }

  if (first.data.readUInt32BE(left) === second.data.readUInt32BE(right)) {
    return false;
  }

  return differsBy({ first, left, levels: UNSEEN_LEVELS, right, second });
}

function inside(areas: Box[], x: number, y: number): boolean {
  return areas.some(
    (area) => x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height,
  );
}

/**
 * Shots of different sizes compare from their top-left corner: what only one covers changed. In a
 * `deviceScreenshot` the system's status bar doesn't count, since its clock differs in every pair.
 */
export async function compareShots({
  after,
  before,
  deviceScreenshot = false,
  scale,
}: {
  after: Buffer | string;
  before: Buffer | string;
  deviceScreenshot?: boolean;
  scale: number;
}): Promise<ShotChange> {
  const [first, second] = await Promise.all([readPixels(before), readPixels(after)]);
  const width = Math.max(first.width, second.width);
  const height = Math.max(first.height, second.height);
  const columns = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  const cells = new Uint8Array(columns * rows);
  const ignored = deviceScreenshot ? statusBarAreas(second) : [];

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
      if (differs(first, second, x, y) && !inside(ignored, x, y)) {
        changed += 1;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
        cells[Math.floor(y / CELL) * columns + Math.floor(x / CELL)] = 1;
      }
    }
  }

  if (changed === 0) {
    return { height, places: [], share: 0, width };
  }

  return {
    box: { height: bottom - top + 1, width: right - left + 1, x: left, y: top },
    height,
    places: placesOf({ cells, columns, images: [first, second], rows, scale }),
    share: changed / covered,
    width,
  };
}

/** `stem` is the pair's `<viewport>/<scheme>/<name>`, which names the pictures made from it. */
export type PairChange = {
  after: string;
  before: string;
  change: ShotChange;
  row: string;
  scale: number;
  stem: string;
};

export async function compareSides(out: string, sides: Sides): Promise<PairChange[]> {
  const changes: PairChange[] = [];

  for (const { after, before, row } of pairShots(sides, "shot")) {
    if (after && before) {
      const files = {
        after: join(out, "after", after.file),
        before: join(out, "before", before.file),
      };

      const scale = viewportScale(after.viewport) ?? 1;

      // oxlint-disable-next-line no-await-in-loop -- A full-page shot decodes to tens of megabytes, so pairs compare one at a time.
      const change = await compareShots({ ...files, scale });

      changes.push({ ...files, change, row, scale, stem: after.file.replace(/\.png$/u, "") });
    }
  }

  return changes;
}

function percent(share: number): string {
  const shown = (share * 100).toFixed(1);
  return shown === "0.0" ? "under 0.1%" : `${shown}%`;
}

function placeText(box: Box): string {
  return `x ${box.x}–${box.x + box.width}, y ${box.y}–${box.y + box.height}`;
}

export function describeChange({
  change: { box, height, places, share, width },
  row,
}: Pick<PairChange, "change" | "row">): string {
  if (!box) {
    return `${row}: nothing changed, left out of media.md`;
  }

  const where =
    places.length === 0
      ? "across the screen"
      : `in ${places.length === 1 ? "1 place" : `${places.length} places`}: ${places.map((place) => placeText(place)).join("; ")}`;

  return `${row}: ${percent(share)} changed ${where} of ${width}×${height} px`;
}
