import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { owedClipsData } from "../../../library/lessons/screen-clips";
import { type resolvePublishedScreens } from "./link-media";
import { type ScreenSnapshot } from "./schema";

function toDate(value: string | null): Date | null {
  return value ? new Date(value) : null;
}

type Saving = {
  after: ReturnType<typeof resolvePublishedScreens>;
  before: ScreenSnapshot;
  lessonId: string;
  provenance: { model: string; promptVersion: string; runId: string };
};

export async function saveWords(
  tx: TransactionClient,
  { after, before, lessonId, provenance }: Saving,
): Promise<void> {
  await tx
    .delete(tables.lessonWords)
    .where(matching.lessonWords({ lessonId, wordId: { notIn: after.words.map(({ id }) => id) } }));

  await Promise.all(
    after.words.map((row, position) => {
      if (isDeepStrictEqual(row, before.words[position])) {
        return Promise.resolve();
      }

      const data = {
        distractors: row.distractors,
        note: row.note,
        position,
        pronunciation: row.pronunciation,
        pronunciationTip: row.pronunciationTip,
        translation: row.translation,
        ...provenance,
      };

      return tx
        .insert(tables.lessonWords)
        .values({ lessonId, wordId: row.id, ...data })
        .onConflictDoUpdate({
          set: data,
          target: [tables.lessonWords.lessonId, tables.lessonWords.wordId],
        })
        .returning()
        .then(foundRow);
    }),
  );
}

export async function saveSentences(
  tx: TransactionClient,
  { after, before, lessonId, provenance }: Saving,
): Promise<void> {
  if (
    after.sentences.some(
      (row) =>
        row.ordersOwedAt &&
        !before.sentences.some((old) => old.id === row.id && old.ordersOwedAt === row.ordersOwedAt),
    )
  ) {
    foundRow(
      await tx
        .update(tables.lessons)
        .set({ sentenceOrdersAttempts: 0 })
        .where(eq(tables.lessons.id, lessonId))
        .returning({ id: tables.lessons.id }),
    );
  }

  await tx
    .delete(tables.lessonSentences)
    .where(
      matching.lessonSentences({
        lessonId,
        sentenceId: { notIn: after.sentences.map(({ id }) => id) },
      }),
    );

  await Promise.all(
    after.sentences.map((row, position) => {
      if (isDeepStrictEqual(row, before.sentences[position])) {
        return Promise.resolve();
      }

      const data = {
        distractors: row.distractors,
        explanation: row.explanation,
        ordersOwedAt: toDate(row.ordersOwedAt),
        otherSentenceOrders: row.otherSentenceOrders,
        otherTranslationOrders: row.otherTranslationOrders,
        position,
        translation: row.translation,
        translationDistractors: row.translationDistractors,
        ...provenance,
      };

      return tx
        .insert(tables.lessonSentences)
        .values({ lessonId, sentenceId: row.id, ...data })
        .onConflictDoUpdate({
          set: data,
          target: [tables.lessonSentences.lessonId, tables.lessonSentences.sentenceId],
        })
        .returning()
        .then(foundRow);
    }),
  );
}

function repliesAsking({ screens }: ScreenSnapshot, sentenceId: string) {
  return screens
    .filter((screen) => screen.kind === "reply" && screen.sentenceId === sentenceId)
    .map((screen) => screen.content);
}

/** A sentence's accepted answers were reviewed for the replies that asked for it, so other replies need them reviewed again. */
export async function oweReplyOrders(
  tx: TransactionClient,
  { after, before, lessonId, now }: Saving & { now: Date },
): Promise<void> {
  const sentenceIds = after.sentences
    .map(({ id }) => id)
    .filter((id) => !isDeepStrictEqual(repliesAsking(before, id), repliesAsking(after, id)));

  if (sentenceIds.length === 0) {
    return;
  }

  await tx
    .update(tables.lessonSentences)
    .set({ ordersOwedAt: now })
    .where(matching.lessonSentences({ lessonId, sentenceId: { in: sentenceIds } }));

  await tx
    .update(tables.lessons)
    .set({ sentenceOrdersAttempts: 0 })
    .where(eq(tables.lessons.id, lessonId));
}

export async function saveScreens(
  tx: TransactionClient,
  { after, lessonId, version }: Saving & { version: number },
): Promise<void> {
  const rows = after.screens.map(
    ({ sources: _sources, optionPictures: _pictures, marks, provenance: origin, ...screen }) => ({
      ...screen,
      ...origin,
      generatedAt: new Date(origin.generatedAt),
      ...owedClipsData(screen.content),
      lessonId,
      marks: marks ?? null,
      pictureAvailableAt: toDate(screen.pictureAvailableAt),
      pictureRemovedAt: toDate(screen.pictureRemovedAt),
      version,
    }),
  );

  if (rows.length > 0) {
    await tx.insert(tables.steps).values(rows);
  }

  const pictures = after.screens.flatMap(({ id, optionPictures }) =>
    optionPictures.map((row) => ({ ...row, stepId: id })),
  );

  const sources = after.screens.flatMap((screen) =>
    screen.sources.map((row) => ({ ...row, stepId: screen.id })),
  );

  if (pictures.length > 0) {
    await tx.insert(tables.stepOptionPictures).values(pictures);
  }

  if (sources.length > 0) {
    await tx.insert(tables.stepSources).values(sources);
  }
}
