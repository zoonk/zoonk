import { resolve } from "node:path";
import { findManifests } from "./locate.mts";
import { type PictureItem, isRecorded, isSketch, pathWithin, readManifest } from "./media.mts";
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

  const sketches = new Map(loaded.flatMap(({ folder, items }) => sketchesIn(folder, items)));

  // A folder that holds only sketches has no side to measure.
  const folders = [...new Set(pictures.map(({ folder }) => folder))];
  return { folders, pictures, sketches };
}

export function sketchOf({ item }: Picture, sketches: ScreenSketches): string | undefined {
  return isRecorded(item) && item.kind === "shot" ? sketches.get(item.name) : undefined;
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
