import { isDeepStrictEqual } from "node:util";
import { type Filter, type TransactionClient, and, or } from "@zoonk/db";
import { type FixScope } from "../../_utils/fix-scope";
import { type ScreenSnapshot, type StoredScreens } from "./schema";

type MaterialRow = Pick<
  Parameters<Filter<"MediaAsset" | "Source">>[0],
  "organizationId" | "visibility"
>;

/** What a lesson may show: public material, and a company's private material in its team's lessons. */
function readableByItsLearners({ scope, teamOnly }: { scope: FixScope; teamOnly: boolean }) {
  return (row: MaterialRow) =>
    scope.kind === "company" && teamOnly
      ? or(row.visibility.eq("public"), row.organizationId.eq(scope.organizationId))
      : row.visibility.eq("public");
}

export async function checkScreenReferences(
  db: TransactionClient,
  {
    before,
    after,
    mediaLinks = [],
    newItems,
    problems,
    scope,
    teamOnly,
  }: Pick<StoredScreens, "before" | "after" | "newItems"> & {
    mediaLinks?: StoredScreens["mediaLinks"];
    problems: string[];
    scope: FixScope;
    teamOnly: boolean;
  },
) {
  const readable = readableByItsLearners({ scope, teamOnly });

  const mediaIds = after.screens.flatMap((screen) => [
    ...(screen.mediaAssetId ? [screen.mediaAssetId] : []),
    ...screen.optionPictures.map(({ mediaAssetId }) => mediaAssetId),
  ]);

  const sourceIds = after.screens.flatMap((screen) => [
    ...(screen.sourceId ? [screen.sourceId] : []),
    ...screen.sources.map(({ sourceId }) => sourceId),
  ]);

  const itemIds = after.screens.flatMap(({ itemId }) =>
    itemId && !newItems.some(({ id }) => id === itemId) ? [itemId] : [],
  );

  const [media, sources, items, words, sentences] = await Promise.all([
    mediaIds.length > 0
      ? db.orm.public.MediaAsset.where((row) =>
          and(row.id.in(mediaIds), row.kind.eq("image"), row.ownerId.isNull(), readable(row)),
        )
          .select("checkOwedAt", "id")
          .all()
      : [],
    sourceIds.length > 0
      ? db.orm.public.Source.where((row) =>
          and(row.id.in(sourceIds), row.ownerId.isNull(), readable(row)),
        )
          .select("id")
          .all()
      : [],
    itemIds.length > 0
      ? db.orm.public.Item.where((row) => row.id.in(itemIds))
          .select("id")
          .all()
      : [],
    after.words.length > 0
      ? db.orm.public.Word.where((row) => row.id.in(after.words.map(({ id }) => id))).all()
      : [],
    after.sentences.length > 0
      ? db.orm.public.Sentence.where((row) => row.id.in(after.sentences.map(({ id }) => id))).all()
      : [],
  ]);

  const keptMedia = new Set(
    before.screens.flatMap((screen) => [
      screen.mediaAssetId,
      ...screen.optionPictures.map(({ mediaAssetId }) => mediaAssetId),
    ]),
  );

  for (const [index, screen] of after.screens.entries()) {
    const path = `screens[${String(index)}]`;

    if (
      [screen.mediaAssetId, ...screen.optionPictures.map((row) => row.mediaAssetId)].some(
        (id) =>
          id &&
          !media.some((row) => row.id === id && (keptMedia.has(id) || row.checkOwedAt === null)),
      )
    ) {
      problems.push(
        `${path}.mediaAssetId: choose an existing public picture that has passed its check.`,
      );
    }

    if (
      [screen.sourceId, ...screen.sources.map((row) => row.sourceId)].some(
        (id) => id && !sources.some((row) => row.id === id),
      )
    ) {
      problems.push(`${path}.citation: choose an existing public source.`);
    }

    if (
      screen.itemId &&
      !items.some((row) => row.id === screen.itemId) &&
      !newItems.some((row) => row.id === screen.itemId)
    ) {
      problems.push(`${path}.itemId: the linked practice item is missing. Replace this check.`);
    }
  }

  const created = new Set(
    mediaLinks.flatMap((link) => ("create" in link && link.create ? [link.id] : [])),
  );

  for (const [index, word] of after.words.entries()) {
    if (
      !created.has(word.id) &&
      !words.some(
        (row) =>
          row.id === word.id &&
          row.word === word.word &&
          row.audioUrl === word.audioUrl &&
          row.romanization === word.romanization,
      )
    ) {
      problems.push(
        `words[${String(index)}]: the word or recording changed. Review the current shared word.`,
      );
    }
  }

  for (const [index, sentence] of after.sentences.entries()) {
    if (
      !created.has(sentence.id) &&
      !sentences.some(
        (row) =>
          row.id === sentence.id &&
          row.sentence === sentence.sentence &&
          row.audioUrl === sentence.audioUrl &&
          row.romanization === sentence.romanization,
      )
    ) {
      problems.push(
        `sentences[${String(index)}]: the sentence or recording changed. Review the current shared sentence.`,
      );
    }
  }
}

export function changedRows(
  before: ScreenSnapshot["words"] | ScreenSnapshot["sentences"],
  after: ScreenSnapshot["words"] | ScreenSnapshot["sentences"],
) {
  return before
    .filter((row) => !after.some((next) => next.id === row.id && isDeepStrictEqual(next, row)))
    .map(({ id }) => id);
}

export function screenItemIds(snapshot: ScreenSnapshot): string[] {
  return snapshot.screens.flatMap(({ itemId }) => itemId ?? []);
}
