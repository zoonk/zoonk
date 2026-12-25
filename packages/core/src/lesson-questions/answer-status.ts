import { ANSWER_DEADLINE_MS } from "@zoonk/ai/tasks/_utils/answer-deadline";
import { type Filter, type LessonQuestion } from "@zoonk/db";

/** After its deadline, a running answer still gets this long to save or fail. */
const SAVE_MARGIN_MS = 30_000;

/**
 * An answer still running this long after it was claimed was cut off with the function serving it
 * (a crash or the platform's limit), so it reads as failed and can be answered again.
 */
export const ABANDONED_ANSWER_MS = ANSWER_DEADLINE_MS + SAVE_MARGIN_MS;

type AnswerState = Pick<LessonQuestion, "status" | "updatedAt">;

function getAbandonedBefore(now: Date): Date {
  return new Date(now.getTime() - ABANDONED_ANSWER_MS);
}

export function isAnswerAbandoned({
  now,
  question,
}: {
  now: Date;
  question: AnswerState;
}): boolean {
  return question.status === "running" && question.updatedAt < getAbandonedBefore(now);
}

export function abandonedAnswerWhere(now: Date) {
  return { status: "running" as const, updatedAt: { lt: getAbandonedBefore(now) } };
}

/** The state learners and staff see: an abandoned answer failed. */
export function readAnswerStatus({
  now,
  question,
}: {
  now: Date;
  question: AnswerState & Pick<LessonQuestion, "contextKind">;
}) {
  if (
    question.contextKind === "plan" &&
    question.status === "pending" &&
    question.updatedAt < getAbandonedBefore(now)
  ) {
    return "failed";
  }

  return isAnswerAbandoned({ now, question }) ? "failed" : question.status;
}

export function blockingQuestionWhere({
  now,
  question,
}: {
  now: Date;
  question?: Pick<LessonQuestion, "contextKind" | "createdAt" | "id" | "status" | "updatedAt">;
}) {
  const cutoff = getAbandonedBefore(now);
  const pending = question && readAnswerStatus({ now, question }) === "pending";

  return {
    OR: [
      { status: "running", updatedAt: { gte: cutoff } },
      {
        status: "pending",
        ...(pending && {
          OR: [
            { createdAt: { lt: question.createdAt } },
            { createdAt: { eq: question.createdAt }, id: { lt: question.id } },
          ],
        }),
        NOT: { contextKind: "plan", updatedAt: { lt: cutoff } },
      },
    ],
  } satisfies Filter<"lessonQuestions">;
}
