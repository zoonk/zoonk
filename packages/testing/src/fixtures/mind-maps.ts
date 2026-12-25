import { randomUUID } from "node:crypto";
import { type MindMap, db, foundRow, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { type FixtureAttrs } from "./_utils/fixture-attrs";

export const PHOTOSYNTHESIS_MAP = {
  branches: ["Light", "Chlorophyll", "Sugar"].map((title) => ({
    drawing: "a leaf",
    explanation: `${title} in one sentence.`,
    points: [`A point on ${title}`],
    title,
  })),
  centralIdea: "Plants turn light into food.",
  comparison: null,
  summary: "Leaves make sugar from light, water and air.",
  title: "Photosynthesis",
};

const TAG_LENGTH = 8;

function uniqueTag() {
  return randomUUID().slice(0, TAG_LENGTH);
}

/** A finished map with its picture checked: `ownerId`'s own, or public without one. */
export function drawnMindMapFixture({
  ownerId = null,
  title = `Photosynthesis ${uniqueTag()}`,
  ...attrs
}: FixtureAttrs<MindMap, "structure"> = {}) {
  const key = normalizeString(title);

  return db
    .insert(tables.mindMaps)
    .values({
      generatedAt: new Date(),
      identityKey: ownerId ? `${ownerId}:${key}` : key,
      imageCheckedAt: new Date(),
      imageHeight: 900,
      imageUrl: `https://blob.test/${randomUUID()}.webp`,
      imageWidth: 1600,
      language: "en",
      normalizedTitle: key,
      ownerId,
      scope: `${title}, for school`,
      slug: ownerId ? null : `${key.replaceAll(" ", "-")}-${uniqueTag()}`,
      status: "completed",
      structure: PHOTOSYNTHESIS_MAP,
      thumbnailUrl: `https://blob.test/${randomUUID()}-thumb.webp`,
      title,
      visibility: ownerId ? "private" : "public",
      ...attrs,
    })
    .returning()
    .then(foundRow);
}
