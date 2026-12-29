import "server-only";
import { type Goal, db } from "@zoonk/db";
import { ALPHABET_IDENTITY_PREFIX } from "../../library/language/alphabet/alphabet-identity";
import { getReadingLessonKey } from "../../library/language/reading-lesson-identity";
import { type ReadingScripts } from "../reading-script/_utils/reader-script";
import { meetsNewScript } from "./knows-script";

export type ReadingLink = {
  canDo: string | null;
  lessonId: string;
  /** Whether the plan still has reading lessons to do. */
  pending: boolean;
  title: string;
};

const LESSON_COLUMNS = { canDo: true, id: true, title: true } as const;

/** Someone who reads the script keeps the first reading lesson at hand, once it's written. */
async function findFirstReadingLesson(goal: Pick<Goal, "language"> & { targetLanguage: string }) {
  return db.query.lessons.findFirst({
    columns: LESSON_COLUMNS,
    where: {
      contentStatus: "completed",
      identityKey: getReadingLessonKey({ number: 1, targetLanguage: goal.targetLanguage }),
      language: goal.language,
    },
  });
}

/**
 * The reading lesson a language goal is at: the next one its path holds, or the last one studied.
 * Null for a language whose script the learner knows from their own.
 */
export async function loadReadingLink({
  goal,
  scripts,
}: {
  goal: Pick<Goal, "details" | "id" | "kind" | "language" | "targetLanguage">;
  scripts: ReadingScripts;
}): Promise<ReadingLink | null> {
  const { targetLanguage } = goal;

  if (goal.kind !== "language" || !targetLanguage || !meetsNewScript({ goal, scripts })) {
    return null;
  }

  const items = await db.query.planItems.findMany({
    columns: { status: true },
    orderBy: { position: "asc" },
    where: {
      lesson: { identityKey: { like: `${ALPHABET_IDENTITY_PREFIX}%` } },
      plan: { goalId: goal.id },
    },
    with: { lesson: { columns: LESSON_COLUMNS } },
  });

  const next = items.find((item) => item.status === "todo");

  const lesson =
    (next ?? items.findLast((item) => item.status === "done"))?.lesson ??
    (await findFirstReadingLesson({ ...goal, targetLanguage }));

  return lesson
    ? { canDo: lesson.canDo, lessonId: lesson.id, pending: next !== undefined, title: lesson.title }
    : null;
}
