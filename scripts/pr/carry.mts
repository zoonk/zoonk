/* oxlint-disable no-await-in-loop -- One pair at a time: a full-page shot decodes to tens of megabytes. */
import { existsSync } from "node:fs";
import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { compareShots } from "./compare.mts";
import { type CaptureItem, type Retake } from "./media.mts";
import { sha256File } from "./provenance.mts";
import { type SameCode } from "./redraw.mts";

/** A read holds only for the same state, drawn at the same size, scale, language and scheme. */
function configuration(item: CaptureItem): string {
  return [
    item.platform,
    item.kind === "shot" ? item.name : "video",
    item.scenario ?? "",
    item.viewport,
    item.scale,
    item.locale,
    item.scheme,
  ].join("\n");
}

async function samePixels(earlier: string, now: string): Promise<boolean> {
  const { box } = await compareShots(earlier, now);
  return box === undefined;
}

async function findPicture(folder: string, file: string | undefined, sha256: string | undefined) {
  const path = file === undefined ? undefined : resolve(folder, file);
  const actual = path && existsSync(path) ? await sha256File(path) : undefined;
  return path && actual && (!sha256 || sha256 === actual) ? { path, sha256: actual } : undefined;
}

/** A read carried across redraw noise keeps the picture it saw in `earlier/`, so noise can't add up. */
type ReadPicture = Omit<Retake, "file"> & { file?: string; path?: string };

async function readPicture(earlier: CaptureItem, folder: string): Promise<ReadPicture | undefined> {
  if (earlier.read) {
    const { carriedFrom } = earlier.read;
    const file = `earlier/${earlier.file}`;

    const found =
      (carriedFrom ? await findPicture(folder, file, carriedFrom) : undefined) ??
      (await findPicture(folder, earlier.file, earlier.sha256));

    const build = earlier.build;
    return { build, file, read: earlier.read, ...(found ?? { sha256: earlier.sha256 }) };
  }

  if (!earlier.retakes) {
    return;
  }

  const { build, file, read, sha256 } = earlier.retakes;
  const found = await findPicture(folder, file, sha256);
  return found ? { build, file, read, ...found } : { build, read, sha256 };
}

async function keepPicture(path: string, to: string) {
  if (path !== to) {
    await mkdir(dirname(to), { recursive: true });
    await copyFile(path, to);
  }
}

/**
 * A clean read of a picture redrawn from the same code by the same steps still holds, whatever a
 * shuffled order, the date or redraw timing moved; a read with an open finding is checked again.
 */
async function redrawn({
  earlier,
  item,
  sameCode,
}: {
  earlier: CaptureItem;
  item: CaptureItem;
  sameCode?: SameCode;
}): Promise<boolean> {
  const { read } = earlier;
  const clean = read && !read.findings.some((finding) => finding.state === "open");
  const sameSteps = earlier.steps === item.steps;
  return Boolean(clean && sameSteps && sameCode && (await sameCode(earlier, item)));
}

async function carryRead({
  earlier,
  item,
  keep,
  picture,
  previousFolder,
  sameCode,
}: {
  earlier: CaptureItem;
  item: CaptureItem;
  keep: string;
  picture: string;
  previousFolder: string;
  sameCode?: SameCode;
}): Promise<CaptureItem> {
  const kept = await readPicture(earlier, previousFolder);

  if (!kept) {
    return item;
  }

  const { build, file, path, read, sha256 } = kept;

  if (
    sha256 &&
    (sha256 === item.sha256 ||
      (await redrawn({ earlier, item, sameCode })) ||
      (item.kind === "shot" && path && (await samePixels(path, picture))))
  ) {
    if (file && path && sha256 !== item.sha256) {
      await keepPicture(path, resolve(keep, file));
    }

    return { ...item, read: { ...read, carriedFrom: read.carriedFrom ?? sha256 } };
  }

  if (!file || !path) {
    return { ...item, retakes: { ...(build && { build }), read } };
  }

  await keepPicture(path, resolve(keep, file));
  const retakes: Retake = { ...(build && { build }), file, read, sha256 };
  return { ...item, retakes };
}

/**
 * A picture captured again with the same pixels shows what was read, so its read and its
 * findings' states carry over, as does a clean read when `sameCode` says nothing that draws the
 * picture changed. One whose pixels changed otherwise keeps the read it retakes, with that picture
 * copied into `keep` (`folder` unless given), so its new read checks only the fixes. Each new
 * picture is its file in `folder`, or where `now` says.
 */
export async function carryReads({
  folder,
  items,
  keep = folder,
  now = (item) => join(folder, item.file),
  previous,
  previousFolder,
  sameCode,
}: {
  folder: string;
  items: CaptureItem[];
  keep?: string;
  now?: (item: CaptureItem) => string;
  previous: CaptureItem[];
  previousFolder: string;
  sameCode?: SameCode;
}): Promise<CaptureItem[]> {
  const earlierOf = new Map(
    previous.flatMap((item) => (item.read || item.retakes ? [[configuration(item), item]] : [])),
  );

  const carried: CaptureItem[] = [];

  for (const item of items) {
    const earlier = earlierOf.get(configuration(item));

    carried.push(
      earlier
        ? await carryRead({ earlier, item, keep, picture: now(item), previousFolder, sameCode })
        : item,
    );
  }

  return carried;
}
