import { isDeepStrictEqual } from "node:util";
import { DbNull, type Lesson, type TransactionClient, sql } from "@zoonk/db";
import {
  LESSON_ORGANIZATION_SELECT,
  getContentOwner,
} from "../../../library/_utils/content-organization";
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
import { linkVocabularyMedia, resolvePublishedScreens } from "./link-media";
import { screenItemIds } from "./references";
import { type ScreenSnapshot, type StoredScreens } from "./schema";

async function copyKeptAnswers(tx: TransactionClient, { after, proposal }: StoredScreens) {
  const copies = (proposal?.screens ?? []).flatMap((entry, position) => {
    const next = after.screens[position];
    return "id" in entry && next?.provenance ? [{ from: entry.id, to: next.id }] : [];
  });

  if (copies.length === 0) {
    return;
  }

  await tx.$executeRaw(sql`
    WITH screen_copies AS (
      SELECT * FROM unnest(${copies.map(({ from }) => from)}::uuid[], ${copies.map(({ to }) => to)}::uuid[])
        AS copies(source_id, target_id)
    ),
    copied_explanations AS (
      INSERT INTO answer_explanations
        (step_id, language, normalized_answer, explanation, model, prompt_version, run_id, generated_at)
      SELECT target_id, language, normalized_answer, explanation, model, prompt_version, run_id, generated_at
      FROM answer_explanations
      JOIN screen_copies ON step_id = source_id
    )
    INSERT INTO tutor_shared_answers
      (step_id, suggestion, question, answer, model, prompt_version, run_id, generated_at)
    SELECT target_id, suggestion, question, answer, model, prompt_version, run_id, generated_at
    FROM tutor_shared_answers
    JOIN screen_copies ON step_id = source_id
  `);
}

async function updateKeptCheckQuestions(tx: TransactionClient, after: ScreenSnapshot) {
  const checks = after.screens.filter((screen) => screen.kind === "check" && screen.itemId);

  if (checks.length === 0) {
    return;
  }

  const items = await tx.item.findMany({
    select: { content: true, format: true, id: true, skillId: true },
    where: { format: "multipleChoice", id: { in: checks.flatMap(({ itemId }) => itemId ?? []) } },
  });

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
    await tx.wordPronunciation.createMany({
      data: guides.map((guide) => ({ ...guide, userLanguage: language })),
      skipDuplicates: true,
    });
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

  const { count } = await tx.lesson.updateMany({
    data: {
      contentRunId: null,
      contentStatus: isWritten ? "completed" : "pending",
      heldBackDrafts: [],
      setAsideAt: null,
      spec: DbNull,
      specStatus: "pending",
    },
    where: { contentStatus: { not: "running" }, id: lessonId },
  });

  if (count === 0) {
    throw new Error(`Lesson ${lessonId} started being written while its screens were approved.`);
  }
}

export async function applyLessonScreens(
  tx: TransactionClient,
  change: StoredScreens,
  context: FixContext,
) {
  const { id: lessonId, before } = change;
  const after = resolvePublishedScreens(change, context);
  const provenance = { model: context.writer, promptVersion: "setScreens", runId: context.fixId };
  const version = await startLessonVersion(tx, lessonId);

  const lesson = await tx.lesson.findUniqueOrThrow({
    select: {
      ...LESSON_ORGANIZATION_SELECT,
      contentStatus: true,
      language: true,
      ownerId: true,
      visibility: true,
    },
    where: { id: lessonId },
  });

  const { language } = lesson;

  if (change.newItems.length > 0) {
    await tx.item.createMany({
      data: change.newItems.map(({ id, question, skillId }) => ({
        ...questionItemData({ contentOwner: getContentOwner(lesson), language, question, skillId }),
        ...provenance,
        id,
      })),
    });
  }

  await updateKeptCheckQuestions(tx, after);

  const restored = after.screens.flatMap(({ itemId }) =>
    itemId && !before.screens.some((row) => row.itemId === itemId) ? [itemId] : [],
  );

  if (restored.length > 0) {
    await tx.item.updateMany({
      data: { retiredAt: null },
      where: { id: { in: restored }, retiredAt: { not: null } },
    });
  }

  if (!isDeepStrictEqual(before.summary, after.summary)) {
    await tx.lesson.update({ data: { summary: after.summary ?? DbNull }, where: { id: lessonId } });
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

    await tx.lessonWord.deleteMany({
      where: { lessonId, wordId: { notIn: after.words.map(({ id }) => id) } },
    });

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

        return tx.lessonWord.upsert({
          create: { lessonId, wordId: row.id, ...data },
          update: data,
          where: { lessonId_wordId: { lessonId, wordId: row.id } },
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
      await tx.lesson.update({ data: { sentenceOrdersAttempts: 0 }, where: { id: lessonId } });
    }

    await tx.lessonSentence.deleteMany({
      where: { lessonId, sentenceId: { notIn: after.sentences.map(({ id }) => id) } },
    });

    await Promise.all(
      after.sentences.map((row, position) => {
        if (isDeepStrictEqual(row, before.sentences[position])) {
          return Promise.resolve();
        }

        const data = {
          distractors: row.distractors,
          explanation: row.explanation,
          ordersOwedAt: row.ordersOwedAt,
          otherSentenceOrders: row.otherSentenceOrders,
          otherTranslationOrders: row.otherTranslationOrders,
          position,
          translation: row.translation,
          translationDistractors: row.translationDistractors,
          ...provenance,
        };

        return tx.lessonSentence.upsert({
          create: { lessonId, sentenceId: row.id, ...data },
          update: data,
          where: { lessonId_sentenceId: { lessonId, sentenceId: row.id } },
        });
      }),
    );
  }

  await tx.step.createMany({
    data: after.screens.map(
      ({ sources: _sources, optionPictures: _pictures, marks, provenance: origin, ...screen }) => ({
        ...screen,
        ...origin,
        ...owedClipsData(screen.content),
        lessonId,
        marks: marks ?? DbNull,
        version,
      }),
    ),
  });

  await Promise.all([
    tx.stepOptionPicture.createMany({
      data: after.screens.flatMap(({ id, optionPictures }) =>
        optionPictures.map((row) => ({ ...row, stepId: id })),
      ),
    }),
    tx.stepSource.createMany({
      data: after.screens.flatMap(({ id, sources }) =>
        sources.map((row) => ({ ...row, stepId: id })),
      ),
    }),
    copyKeptAnswers(tx, change),
  ]);

  await settleVersion(tx, { isWritten: after.screens.length > 0, lesson, lessonId });

  const removed = screenItemIds(before).filter((id) => !screenItemIds(after).includes(id));

  if (removed.length > 0) {
    await retireUnaskedQuestions(tx, { itemId: { in: removed }, lessonId });
  }
}
