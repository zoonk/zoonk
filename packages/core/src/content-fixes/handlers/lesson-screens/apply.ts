import { isDeepStrictEqual } from "node:util";
import { type Lesson, type TransactionClient, and, found } from "@zoonk/db";
import { getContentOwner } from "../../../library/_utils/content-organization";
import {
  findQuestionMatch,
  questionItemData,
  reuseQuestionItem,
} from "../../../library/lessons/_utils/screen-question-item";
import {
  retireUnaskedQuestions,
  startLessonVersion,
} from "../../../library/lessons/lesson-versions";
import { owedClipsData } from "../../../library/lessons/screen-clips";
import { reconcileLessonReviewFlags } from "../../../library/sources/content-review-flags";
import { toCheckQuestion } from "../../../library/steps/_utils/check-question";
import { type FixContext } from "../fix-handler";
import { copyKeptAnswers } from "./kept-answers";
import { linkVocabularyMedia, resolvePublishedScreens } from "./link-media";
import { screenItemIds } from "./references";
import { writeSaidAnswers } from "./said-answers";
import { type ScreenSnapshot, type StoredScreens } from "./schema";

async function updateKeptCheckQuestions(tx: TransactionClient, after: ScreenSnapshot) {
  const checks = after.screens.filter((screen) => screen.kind === "check" && screen.itemId);

  if (checks.length === 0) {
    return;
  }

  const items = await tx.orm.public.Item.where((row) =>
    and(row.format.eq("multipleChoice"), row.id.in(checks.flatMap(({ itemId }) => itemId ?? []))),
  )
    .select("content", "format", "id", "skillId")
    .all();

  await Promise.all(
    items.map(async (item) => {
      const screen = checks.find(({ itemId }) => itemId === item.id);

      if (!screen?.skillId) {
        return;
      }

      const question = toCheckQuestion(screen.content);

      const match =
        question && findQuestionMatch({ items: [item], question, skillId: screen.skillId });

      if (match) {
        await reuseQuestionItem(tx, match);
      }
    }),
  );
}

async function saveNewGuides(
  tx: TransactionClient,
  {
    after,
    before,
    fixId,
    language,
    writer,
  }: {
    after: ScreenSnapshot;
    before: ScreenSnapshot;
    fixId: string;
    language: string;
    writer: FixContext["writer"];
  },
) {
  const guides = after.words.flatMap((row) =>
    row.pronunciation && !before.words.some((old) => old.id === row.id)
      ? [
          {
            model: writer,
            promptVersion: "setScreens",
            pronunciation: row.pronunciation,
            runId: fixId,
            tip: row.pronunciationTip,
            wordId: row.id,
          },
        ]
      : [],
  );

  if (guides.length > 0) {
    await tx.orm.public.WordPronunciation.createAndCount(
      guides.map((guide) => ({ ...guide, userLanguage: language })),
      { onConflict: "skip" },
    );
  }
}

/**
 * A lesson nobody wrote is whole once its screens are here, and waits for a writer again once they
 * go. Our AI claims the same row under the same condition, so whoever is second finds it taken.
 */
async function settleVersion(
  tx: TransactionClient,
  {
    isWritten,
    lesson,
    lessonId,
  }: { isWritten: boolean; lesson: Pick<Lesson, "contentStatus">; lessonId: string },
) {
  await reconcileLessonReviewFlags(tx, lessonId);

  if (isWritten === (lesson.contentStatus === "completed")) {
    return;
  }

  const count = await tx.orm.public.Lesson.where((row) =>
    and(row.contentStatus.neq("running"), row.id.eq(lessonId)),
  ).updateAndCount({
    contentRunId: null,
    contentStatus: isWritten ? "completed" : "pending",
    heldBackDrafts: [],
    setAsideAt: null,
    spec: null,
    specStatus: "pending",
  });

  if (count === 0) {
    throw new Error(`Lesson ${lessonId} started being written while its screens were approved.`);
  }
}

/** A stored change keeps its dates as text. */
const toDate = (text: string | null) => (text === null ? null : new Date(text));

export async function applyLessonScreens(
  tx: TransactionClient,
  change: StoredScreens,
  context: FixContext,
) {
  const { id: lessonId, before } = change;
  const after = resolvePublishedScreens(change, context);
  const provenance = { model: context.writer, promptVersion: "setScreens", runId: context.fixId };
  const version = await startLessonVersion(tx, lessonId);

  const lesson = await tx.orm.public.Lesson.where({ id: lessonId })
    .select("contentStatus", "language", "organizationId", "ownerId", "visibility")
    .firstOrThrow();

  const { language } = lesson;

  if (change.newItems.length > 0) {
    await tx.orm.public.Item.createAndCount(
      change.newItems.map(({ id, question, skillId }) => ({
        ...questionItemData({ contentOwner: getContentOwner(lesson), language, question, skillId }),
        ...provenance,
        id,
      })),
    );
  }

  await updateKeptCheckQuestions(tx, after);

  const restored = after.screens.flatMap(({ itemId }) =>
    itemId && !before.screens.some((row) => row.itemId === itemId) ? [itemId] : [],
  );

  if (restored.length > 0) {
    await tx.orm.public.Item.where((row) =>
      and(row.id.in(restored), row.retiredAt.isNotNull()),
    ).updateAndCount({ retiredAt: null });
  }

  if (!isDeepStrictEqual(before.summary, after.summary)) {
    await found(tx.orm.public.Lesson.where({ id: lessonId }).updateAll({ summary: after.summary }));
  }

  await linkVocabularyMedia(tx, change, context);

  if (!isDeepStrictEqual(before.words, after.words)) {
    await saveNewGuides(tx, {
      after,
      before,
      fixId: context.fixId,
      language,
      writer: context.writer,
    });

    await tx.orm.public.LessonWord.where((row) =>
      and(row.lessonId.eq(lessonId), row.wordId.notIn(after.words.map(({ id }) => id))),
    ).deleteAndCount();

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

        return tx.orm.public.LessonWord.upsert({
          conflictOn: ["lessonId", "wordId"],
          create: { lessonId, wordId: row.id, ...data },
          update: data,
        });
      }),
    );
  }

  if (!isDeepStrictEqual(before.sentences, after.sentences)) {
    if (
      after.sentences.some(
        (row) =>
          row.ordersOwedAt &&
          !before.sentences.some(
            (old) => old.id === row.id && old.ordersOwedAt === row.ordersOwedAt,
          ),
      )
    ) {
      await found(
        tx.orm.public.Lesson.where({ id: lessonId }).updateAll({ sentenceOrdersAttempts: 0 }),
      );
    }

    await tx.orm.public.LessonSentence.where((row) =>
      and(row.lessonId.eq(lessonId), row.sentenceId.notIn(after.sentences.map(({ id }) => id))),
    ).deleteAndCount();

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

        return tx.orm.public.LessonSentence.upsert({
          conflictOn: ["lessonId", "sentenceId"],
          create: { lessonId, sentenceId: row.id, ...data },
          update: data,
        });
      }),
    );
  }

  await tx.orm.public.Step.createAndCount(
    after.screens.map(
      ({ sources: _sources, optionPictures: _pictures, marks, provenance: origin, ...screen }) => ({
        ...screen,
        ...origin,
        ...owedClipsData(screen.content),
        generatedAt: toDate(origin.generatedAt) ?? context.now,
        lessonId,
        marks,
        pictureAvailableAt: toDate(screen.pictureAvailableAt),
        pictureRemovedAt: toDate(screen.pictureRemovedAt),
        version,
      }),
    ),
  );

  await Promise.all([
    tx.orm.public.StepOptionPicture.createAndCount(
      after.screens.flatMap(({ id, optionPictures }) =>
        optionPictures.map((row) => ({ ...row, stepId: id })),
      ),
    ),
    tx.orm.public.StepSource.createAndCount(
      after.screens.flatMap(({ id, sources }) => sources.map((row) => ({ ...row, stepId: id }))),
    ),
    copyKeptAnswers(tx, change).then(() => writeSaidAnswers(tx, { change, context, lesson })),
  ]);

  await settleVersion(tx, { isWritten: after.screens.length > 0, lesson, lessonId });

  const removed = screenItemIds(before).filter((id) => !screenItemIds(after).includes(id));

  if (removed.length > 0) {
    await retireUnaskedQuestions(tx, (step) =>
      and(step.itemId.in(removed), step.lessonId.eq(lessonId)),
    );
  }
}
