import "server-only";
import { type LearningEvent, type TransactionClient, prisma } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../../cache/tags";
import { findSavedAttempt, getAnswerAttemptId } from "../../learner/_utils/answer-once";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";
import { lessonPlaceSchema } from "../lesson-place-contract";
import { loadProgressRuns, lockOpenRun } from "./lesson-runs";
import { type PracticeAnswer, practiceAnswers } from "./practice-answers";

/** Misses on the first answer, a self-correction and the end-of-lesson retry; a right answer after them still counts. */
const MAX_MISSES_PER_STEP_IN_PROGRESS_WINDOW = 3;

/** Leave out `isCorrect` before grading: only a right answer closes the screen then. */
export async function findClosingAnswer({
  attemptId,
  client = prisma,
  isCorrect,
  lessonId,
  stepId,
  until,
  userId,
}: {
  attemptId?: string;
  client?: TransactionClient;
  isCorrect?: boolean;
  lessonId: string;
  stepId: string;
  until: Date;
  userId: string;
}): Promise<string | null> {
  const runs = await loadProgressRuns({ client, lessonId, until, userId });
  const completion = practiceAnswers(runs).find((item) => item.stepId === stepId);

  if (completion) {
    return completion.id;
  }

  const since = runs[0]?.startedAt ?? until;

  const answers = await client.attempt.findMany({
    orderBy: [{ isCorrect: "desc" }, { answeredAt: "desc" }, { id: "desc" }],
    select: { id: true, isCorrect: true },
    take: MAX_MISSES_PER_STEP_IN_PROGRESS_WINDOW,
    where: {
      ...NOT_MISTAKE_PRACTICE,
      answeredAt: { gte: since },
      stepId,
      userId,
      ...(attemptId && { id: { not: attemptId } }),
    },
  });

  const right = answers.find((answer) => answer.isCorrect);

  if (right) {
    return right.id;
  }

  const missedEnough =
    isCorrect === false && answers.length >= MAX_MISSES_PER_STEP_IN_PROGRESS_WINDOW;

  return missedEnough ? (answers[0]?.id ?? null) : null;
}

/** A guest's answers keep their ids once they sign up; an answer sent without a key is a new attempt. */
export async function findRunAttempt({
  key,
  run,
  stepId,
  userId,
}: {
  key?: string;
  run: Pick<LearningEvent, "contentIds">;
  stepId: string;
  userId: string;
}) {
  const attemptId = getAnswerAttemptId({
    key: key ?? crypto.randomUUID(),
    questionId: stepId,
    userId: getString(run.contentIds, "guestId") ?? userId,
  });

  return { attemptId, saved: key ? await findSavedAttempt({ attemptId, userId }) : null };
}

export async function finishPractice(
  client: TransactionClient,
  {
    lessonId,
    run,
    stepId,
    userId,
  }: { lessonId: string; run: Pick<LearningEvent, "startedAt">; stepId: string; userId: string },
) {
  const runs = await loadProgressRuns({ client, lessonId, until: run.startedAt, userId });

  await Promise.all(
    runs.map(async (sitting) => {
      const place = lessonPlaceSchema.safeParse(sitting.place).data;

      if (place?.stepId !== stepId || place.view !== "exercise") {
        return;
      }

      const { draft: _, ...rest } = place;

      await client.learningEvent.update({
        data: { place: { ...rest, view: "debrief" } },
        where: { id: sitting.id },
      });
    }),
  );
}

export async function savePracticeAnswer({
  lessonId,
  run,
  submission,
  userId,
}: {
  lessonId: string;
  run: Pick<LearningEvent, "id" | "startedAt">;
  submission: PracticeAnswer;
  userId: string;
}) {
  const status = await writeLearnerChange({ userId }, async (tx) => {
    if (!(await lockOpenRun(tx, run.id))) {
      return unchanged("runEnded");
    }

    const closing = await findClosingAnswer({
      client: tx,
      lessonId,
      stepId: submission.stepId,
      until: run.startedAt,
      userId,
    });

    if (closing) {
      return unchanged("closed");
    }

    await finishPractice(tx, { lessonId, run, stepId: submission.stepId, userId });

    const current = await tx.learningEvent.findUniqueOrThrow({
      select: { contentIds: true },
      where: { id: run.id },
    });

    const ids = isJsonObject(current.contentIds) ? current.contentIds : {};

    await tx.learningEvent.update({
      data: {
        contentIds: { ...ids, practiceAnswers: [...practiceAnswers([current]), submission] },
      },
      where: { id: run.id },
    });

    return "saved" as const;
  });

  if (status === "saved") {
    revalidateCacheTags([getUserProgressCacheTag(userId)]);
  }

  return status;
}
