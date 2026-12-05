import { existsSync } from "node:fs";
import { copyFile, mkdir, rm } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import { manifestsAbove } from "./locate.mts";
import {
  type ManifestItem,
  displayPath,
  isRecorded,
  isSketch,
  readManifest,
  writeManifest,
} from "./media.mts";
import { sha256File } from "./provenance.mts";

export type DrawnSketch = { path: string; screen: string; sha256: string };

/** Each screen's shot name with its sketch's path and bytes. */
export function sketchesIn(folder: string, items: ManifestItem[]): DrawnSketch[] {
  return items.flatMap((item) =>
    isSketch(item)
      ? item.screens.map((screen) => ({
          path: resolve(folder, item.file),
          screen,
          sha256: item.sha256,
        }))
      : [],
  );
}

async function screensOf(pictures: string[]): Promise<string[]> {
  const paths = pictures.map((picture) => resolve(picture));

  const manifests = await Promise.all(
    manifestsAbove(paths).map(async (folder) => ({
      folder,
      items: (await readManifest(folder)) ?? [],
    })),
  );

  const names = paths.map((path) =>
    manifests
      .flatMap(({ folder, items }) =>
        items.filter((item) => item.side === "after" && resolve(folder, item.file) === path),
      )
      .flatMap((item) => (isRecorded(item) && item.kind === "shot" ? [item.name] : []))
      .at(0),
  );

  const unknown = paths.filter((_path, index) => names[index] === undefined);

  if (unknown.length > 0) {
    throw new Error(
      `No capture records these as after pictures of a screen: ${unknown.map((path) => displayPath(path)).join(", ")}. Capture or adopt the built screen first, then name its picture.`,
    );
  }

  return [...new Set(names.flatMap((name) => name ?? []))];
}

/**
 * A sketch named again, for the screen's pictures on another platform, keeps the screens it had. A
 * new sketch of a screen replaces the one recorded for it.
 */
export async function recordSketch({
  pictures,
  sketch,
  to,
}: {
  pictures: string[];
  sketch: string;
  to: string;
}): Promise<{ path: string; screens: string[] }> {
  if (extname(sketch).toLowerCase() !== ".png" || pictures.length === 0) {
    throw new Error(
      "Name the sketch's picture, the .png pnpm design:sketch wrote, then the after pictures of the screen it draws.",
    );
  }

  if (!existsSync(sketch)) {
    throw new Error(`${sketch} isn't there: draw it with pnpm design:sketch <screen.html>.`);
  }

  const named = await screensOf(pictures);

  const [sha256, built, recorded = []] = await Promise.all([
    sha256File(sketch),
    Promise.all(pictures.map(async (picture) => sha256File(picture))),
    readManifest(to),
  ]);

  if (built.includes(sha256)) {
    throw new Error(
      `${sketch} is the built screen's own picture. Its sketch is the one pnpm design:sketch drew before it was built.`,
    );
  }

  if (recorded.some((item) => !isSketch(item))) {
    throw new Error(
      `${displayPath(to)} holds captures. Sketches go in a folder of their own: leave out --to.`,
    );
  }

  const file = basename(sketch);
  const earlier = recorded.flatMap((item) => (isSketch(item) && item.file === file ? [item] : []));
  const redrawn = earlier.every((item) => item.screens.some((screen) => named.includes(screen)));

  if (earlier.some((item) => item.sha256 !== sha256) && !redrawn) {
    throw new Error(
      `Another screen's sketch is already recorded as ${file}: give this one its own file name.`,
    );
  }

  const path = join(to, file);
  await mkdir(to, { recursive: true });

  if (resolve(sketch) !== path) {
    await copyFile(sketch, path);
  }

  const screens = [...new Set([...earlier.flatMap((item) => item.screens), ...named])];

  // The screens it draws now are no other sketch's, and a sketch left drawing none goes.
  const others = recorded.flatMap((item) => {
    if (!isSketch(item) || item.file === file) {
      return [];
    }

    const kept = item.screens.filter((screen) => !named.includes(screen));
    return [{ ...item, screens: kept }];
  });

  const dropped = others.filter((item) => item.screens.length === 0);
  await Promise.all(dropped.map(async (item) => rm(join(to, item.file), { force: true })));

  await writeManifest(to, [
    ...others.filter((item) => item.screens.length > 0),
    { file, kind: "shot", screens, sha256, side: "sketch" },
  ]);

  return { path, screens };
}
