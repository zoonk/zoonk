import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { scoreAnswers } from "../../sessions/brain-power";
import { loadStudySessionAnswers } from "../../sessions/score-lesson-answers";
import { type LibraryLessonRun } from "../contract";
import { findFirstOpening } from "./site-study";

type LessonQuestionRow = { id: string; itemId: string | null };

/** Returns null for someone else's session or one without this lesson; stale links still play outside it. */
export async function findLessonStudySessionId({
  lessonId,
  studySessionId,
  userId,
}: {
  lessonId: string;
  studySessionId: string | undefined;
  userId: string;
}): Promise<string | null> {
  if (!studySessionId) {
    return null;
  }

  const session = await db.query.studySessions.findFirst({
    columns: { id: true },
    where: { blocks: { lessonId, status: "active" }, id: studySessionId, userId },
  });

  return session?.id ?? null;
}

async function getKnownStepIds({
  before,
  since,
  steps,
  userId,
}: {
  before: Date;
  since?: Date;
  steps: readonly LessonQuestionRow[];
  userId: string;
}): Promise<string[]> {
  const itemIds = steps.flatMap((step) => (step.itemId ? [step.itemId] : []));

  const rightAnswers = await db
    .selectDistinct({ itemId: tables.attempts.itemId, stepId: tables.attempts.stepId })
    .from(tables.attempts)
    .where(
      matching.attempts({
        OR: [{ stepId: { in: steps.map((step) => step.id) } }, { itemId: { in: itemIds } }],
        answeredAt: { lt: before, ...(since && { gte: since }) },
        isCorrect: true,
        userId,
      }),
    );

  const known = new Set(rightAnswers.flatMap((answer) => [answer.itemId, answer.stepId]));

  return steps
    .filter((step) => known.has(step.id) || (step.itemId !== null && known.has(step.itemId)))
    .map((step) => step.id);
}

/** Uses the streak and known screens from run start, so resumed answers replay against the same baseline. */
export async function getRunHyperdrive({
  learner,
  lessonId,
  run,
  steps,
  studySessionId,
}: {
  learner: LearnerScope;
  lessonId: string;
  run: { startedAt: Date };
  steps: readonly LessonQuestionRow[];
  studySessionId: string | null;
}): Promise<LibraryLessonRun["hyperdrive"]> {
  const { userId } = learner;
  const since = await findFirstOpening({ ...learner, lessonId });

  const [knownStepIds, sessionAnswers] = await Promise.all([
    getKnownStepIds({ before: run.startedAt, since, steps, userId }),
    loadStudySessionAnswers({ studySessionId, userId }),
  ]);

  const earlier = sessionAnswers.filter((answer) => answer.answeredAt < run.startedAt);

  return { knownStepIds, streak: scoreAnswers({ answers: earlier }).streak };
}
