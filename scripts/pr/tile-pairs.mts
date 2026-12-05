import { basename, dirname } from "node:path";
import { type PictureItem, fileName, isRecorded } from "./media.mts";
import { sha256Text } from "./provenance.mts";

export type Picture = { folder: string; id: string; item: PictureItem; path: string };

const SHEET_NAME_HASH = 8;

/** A file name of its own for each picture's tiles and squint copy: two ids can share `fileName`. */
export function sheetName({ id }: Picture): string {
  return `${fileName(id)}-${sha256Text(id).slice(0, SHEET_NAME_HASH)}`;
}

function captureGroup({ folder, item }: Picture): string {
  return basename(folder) === item.side ? dirname(folder) : folder;
}

function pairKey(picture: Picture): string | undefined {
  const { item } = picture;

  return isRecorded(item) && item.kind === "shot"
    ? JSON.stringify([
        captureGroup(picture),
        item.platform,
        item.name,
        item.scenario,
        item.viewport,
        item.scheme,
        item.locale,
        item.scale,
        item.pointer,
      ])
    : undefined;
}

type Scenes = Map<string | undefined, Picture[]>;

function beforeScenes(pictures: Picture[]): Scenes {
  return Map.groupBy(
    pictures.filter(({ item }) => item.side === "before"),
    pairKey,
  );
}

function beforeOf(picture: Picture, scenes: Scenes): Picture | undefined {
  const key = pairKey(picture);
  const matches = scenes.get(key) ?? [];
  return key !== undefined && matches.length === 1 ? matches[0] : undefined;
}

/** No before was captured the same way: a screen the change may have drawn new. */
export function unpaired(afters: Picture[], pictures: Picture[]): Picture[] {
  const scenes = beforeScenes(pictures);
  return afters.filter((picture) => !beforeOf(picture, scenes));
}

export function sortPictures({
  blind,
  link,
  pictures,
}: {
  blind: Picture[];
  link: (path: string) => string;
  pictures: Picture[];
}): string[] {
  const befores = pictures.filter(({ item }) => item.side === "before");
  const byScene = beforeScenes(pictures);

  const afterScenes = new Set(
    pictures.filter(({ item }) => item.side === "after").map((picture) => pairKey(picture)),
  );

  return blind.map((picture) => {
    const key = pairKey(picture);
    const pair = beforeOf(picture, byScene);

    if (pair) {
      return `- ${picture.id}: [${pair.id}](${link(pair.path)})`;
    }

    const sameGroup = befores.filter((before) => {
      const beforeKey = pairKey(before);

      return (
        captureGroup(before) === captureGroup(picture) &&
        before.item.platform === picture.item.platform &&
        (beforeKey === undefined || beforeKey === key || !afterScenes.has(beforeKey))
      );
    });

    if (sameGroup.length === 0) {
      return `- ${picture.id}: no before, so everything on it is this change's`;
    }

    const candidates = sameGroup.map(({ id, path }) => `[${id}](${link(path)})`).join(", ");
    return `- ${picture.id}: compare with the one that shows this screen, if present: ${candidates}`;
  });
}
