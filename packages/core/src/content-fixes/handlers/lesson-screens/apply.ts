import { isDeepStrictEqual } from "node:util";
import { type Lesson, type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { saveAttached } from "../../../brands/attachments/_utils/attached-copies";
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
import { reconcileLessonReviewFlags } from "../../../library/sources/content-review-flags";
import { toCheckQuestion } from "../../../library/steps/_utils/check-question";
import { type FixContext } from "../fix-handler";
import { copyKeptAnswers } from "./kept-answers";
import { linkVocabularyMedia, resolvePublishedScreens } from "./link-media";
import { screenItemIds } from "./references";
import { writeSaidAnswers } from "./said-answers";
import { saveScreens, saveSentences, saveWords } from "./save-screens";
import { type ScreenSnapshot, type StoredScreens } from "./schema";

async function updateKeptCheckQuestions(tx: TransactionClient, after: ScreenSnapshot) {
  const checks = after.screens.filter((screen) => screen.kind === "check" && screen.itemId);

  if (checks.length === 0) {
    return;
  }

  const items = await tx.query.items.findMany({
    columns: { content: true, format: true, id: true, skillId: true },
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
    await tx
      .insert(tables.wordPronunciations)
      .values(guides.map((guide) => ({ ...guide, userLanguage: language })))
      .onConflictDoNothing();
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

  const count =
    (
      await tx
        .update(tables.lessons)
        .set({
          contentRunId: null,
          contentStatus: isWritten ? "completed" : "pending",
          heldBackDrafts: [],
          setAsideAt: null,
          spec: null,
          specStatus: "pending",
        })
        .where(matching.lessons({ contentStatus: { ne: "running" }, id: lessonId }))
    ).rowCount ?? 0;

  if (count === 0) {
    throw new Error(`Lesson ${lessonId} started being written while its screens were approved.`);
  }
}

function toQuestionHome(
  lesson: Parameters<typeof getContentOwner>[0] & Pick<Lesson, "language" | "stage">,
) {
  return { contentOwner: getContentOwner(lesson), language: lesson.language, stage: lesson.stage };
}

export async function applyLessonScreens(
  tx: TransactionClient,
  change: StoredScreens,
  context: FixContext,
) {
  const { id: lessonId, before } = change;
  const after = resolvePublishedScreens(change, context);
  const provenance = { model: context.writer, promptVersion: "setScreens", runId: context.fixId };
  const saving = { after, before, lessonId, provenance };
  const version = await startLessonVersion(tx, lessonId);

  const lesson = foundRow(
    await tx.query.lessons.findFirst({
      columns: {
        contentStatus: true,
        language: true,
        organizationId: true,
        ownerId: true,
        stage: true,
        visibility: true,
      },
      where: { id: lessonId },
    }),
  );

  const { language } = lesson;

  if (change.newItems.length > 0) {
    const rows = change.newItems.map(({ id, question, skillId }) => ({
      ...questionItemData({ ...toQuestionHome(lesson), question, skillId }),
      ...provenance,
      id,
    }));

    await tx.insert(tables.items).values(rows);
  }

  await updateKeptCheckQuestions(tx, after);

  const restored = after.screens.flatMap(({ itemId }) =>
    itemId && !before.screens.some((row) => row.itemId === itemId) ? [itemId] : [],
  );

  if (restored.length > 0) {
    await tx
      .update(tables.items)
      .set({ retiredAt: null })
      .where(matching.items({ id: { in: [...restored] }, retiredAt: { isNotNull: true } }));
  }

  if (!isDeepStrictEqual(before.summary, after.summary)) {
    foundRow(
      await tx
        .update(tables.lessons)
        .set({ summary: after.summary ?? null })
        .where(eq(tables.lessons.id, lessonId))
        .returning({ id: tables.lessons.id }),
    );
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

    await saveWords(tx, saving);
  }

  if (!isDeepStrictEqual(before.sentences, after.sentences)) {
    await saveSentences(tx, saving);
  }

  await saveAttached(tx, { attached: change.attached ?? [], copies: context.copies });
  await saveScreens(tx, { ...saving, version });
  await copyKeptAnswers(tx, change);
  await writeSaidAnswers(tx, { change, context, lesson });

  await settleVersion(tx, { isWritten: after.screens.length > 0, lesson, lessonId });

  const removed = screenItemIds(before).filter((id) => !screenItemIds(after).includes(id));

  if (removed.length > 0) {
    await retireUnaskedQuestions(tx, { itemId: { in: removed }, lessonId });
  }
}
