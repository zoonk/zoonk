import { resolve } from "node:path";
import { findManifests } from "./locate.mts";
import {
  type Finding,
  type ManifestItem,
  type PictureItem,
  type Read,
  isRecorded,
  isSketch,
  pathWithin,
  readManifest,
  readOf,
} from "./media.mts";
import { takesScan } from "./scan.mts";
import { sketchesIn } from "./sketches.mts";
import { type Picture } from "./tile-pairs.mts";

/** Each screen's sketch, by the screen's name. */
export type ScreenSketches = Map<string, string>;

export async function collectPictures(
  root: string,
): Promise<{ folders: string[]; pictures: Picture[]; sketches: ScreenSketches }> {
  const manifests = await findManifests(root);

  const loaded = await Promise.all(
    manifests.map(async (folder) => ({ folder, items: (await readManifest(folder)) ?? [] })),
  );

  const pictures = loaded.flatMap(({ folder, items }) =>
    items.flatMap((item) => {
      const path = resolve(folder, item.file);
      return isSketch(item) ? [] : [{ folder, id: pathWithin(root, path), item, path }];
    }),
  );

  const sketches = new Map(
    loaded.flatMap(({ folder, items }) =>
      sketchesIn(folder, items).map(({ path, screen }) => [screen, path] as const),
    ),
  );

  // A folder that holds only sketches has no side to measure.
  const folders = [...new Set(pictures.map(({ folder }) => folder))];
  return { folders, pictures, sketches };
}

export function sketchOf({ item }: Picture, sketches: ScreenSketches): string | undefined {
  return isRecorded(item) && item.kind === "shot" ? sketches.get(item.name) : undefined;
}

/** Whether the retake a read checks the fixes of answers for this finding: open, or marked fixed. */
export function isAsked({ state }: Finding): boolean {
  return state === "open" || state === "fixed";
}

/** The read a retake keeps, when its sheet checks the fixes against the picture read before. */
export function checkedRetake(item: ManifestItem): Read | undefined {
  return "retakes" in item && item.retakes?.file ? item.retakes.read : undefined;
}

/** The after pictures a read covers, native ones still pending included. */
export async function readablePictures(root: string): Promise<Picture[]> {
  const { pictures } = await collectPictures(root);
  return pictures.filter(({ item }) => item.side === "after");
}

export function describeItem(item: PictureItem): string {
  if (!isRecorded(item)) {
    return `${item.platform} · pending: no native capture record yet`;
  }

  return [
    item.kind === "shot" ? item.name : "video",
    item.platform,
    item.viewport,
    item.scheme,
    item.locale,
    `scale ${item.scale}`,
    `${item.pointer} pointer`,
    item.scenario && `scenario ${item.scenario}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The pictures still owed a read: one nobody read, and a phone picture read without the scan.
 * `phones` are the ones among them whose read answers the scan.
 */
export async function owedReads(
  afters: Picture[],
): Promise<{ phones: Picture[]; unread: Picture[] }> {
  const scanned = await Promise.all(afters.map(async ({ item, path }) => takesScan(item, path)));
  const phones = new Set(afters.filter((_picture, index) => scanned[index]));

  const unread = afters.filter((picture) => {
    const read = readOf(picture.item);
    return !read || (phones.has(picture) && !read.scan);
  });

  return { phones: unread.filter((picture) => phones.has(picture)), unread };
}
