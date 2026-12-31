import "server-only";
import { type IconNeed, normalizeIconName, toIconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { type TransactionClient, db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { MAIN_URL } from "@zoonk/utils/url";
import { screenPicturesSchema } from "./drawn-contract";
import { type LoadPicture } from "./page/sheet";
import { type RecordedDrawing } from "./program/record-drawing";

const FETCH_TIMEOUT_MS = 10_000;

/** One name for a picture however a program wrote it. */
function pictureName(name: string): string {
  return normalizeIconName(name) ?? name;
}

/** What to draw for each picture: the drawing's own say what they look like, the library's only their name. */
export function toPictureNeeds({
  names,
  wanted = {},
}: {
  names: readonly string[];
  wanted?: RecordedDrawing["wanted"];
}): IconNeed[] {
  const looks = new Map(
    Object.entries(wanted).map(([name, look]) => [pictureName(name), look.split(",")]),
  );

  const needs = names.flatMap(
    (name) => toIconNeed({ name, searchWords: looks.get(pictureName(name)) ?? [] }) ?? [],
  );

  return [...new Map(needs.map((need) => [need.name, need])).values()];
}

export function namedIcons(step: object): string[] {
  const content = "content" in step ? step.content : null;
  const drawn = isJsonObject(content) && screenPicturesSchema.safeParse(content.drawn).data;

  if (!drawn) {
    return [];
  }

  return (drawn.kind === "pictures" ? drawn.pictures : drawn.rows).map(({ icon }) => icon);
}

export type FoundPictures = {
  /** `lesson_icons.id` by the name the drawing uses. */
  ids: Record<string, string>;
  load: LoadPicture;
};

async function readPicture(url: string): Promise<Buffer> {
  // The seed's are files in Main, by an address that only names the file.
  const response = await fetch(new URL(url, MAIN_URL), {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`The icon library answered ${String(response.status)} for a picture`);
  }

  return Buffer.from(await response.arrayBuffer());
}

async function findPictureRows(names: readonly string[], client: TransactionClient = db) {
  const wanted = [...new Set(names.map((name) => pictureName(name)))];

  return client.query.lessonIcons.findMany({
    columns: { id: true, name: true, url: true },
    where: { name: { in: wanted }, status: { ne: "failed" } },
  });
}

function toIds(names: readonly string[], rows: readonly { id: string; name: string }[]) {
  const byName = new Map(rows.map(({ id, name }) => [name, id]));

  return Object.fromEntries(
    names.flatMap((name) => {
      const id = byName.get(pictureName(name));
      return id ? [[name, id]] : [];
    }),
  );
}

/** `lesson_icons.id` by the name a screen uses, for pictures nobody has to look at yet. */
export async function findPictureIds(
  names: readonly string[],
  client?: TransactionClient,
): Promise<Record<string, string>> {
  return names.length === 0 ? {} : toIds(names, await findPictureRows(names, client));
}

/**
 * The library's pictures these names stand for. One that another lesson is drawing now has its id and
 * nothing to load yet, and one that couldn't be drawn is left out.
 */
export async function findPictures(names: readonly string[]): Promise<FoundPictures> {
  const rows = await findPictureRows(names);
  const drawn = rows.flatMap(({ id, name, url }) => (url ? [{ id, name, url }] : []));

  // Read before any page asks, so one that doesn't answer stops the step instead of going missing.
  const read = new Map(
    await Promise.all(drawn.map(async ({ name, url }) => [name, await readPicture(url)] as const)),
  );

  return {
    ids: toIds(names, rows),
    load: (name) => Promise.resolve(read.get(pictureName(name)) ?? null),
  };
}
