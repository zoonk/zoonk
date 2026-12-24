import { ANSWER_DEADLINE_MS } from "@zoonk/ai/tasks/_utils/answer-deadline";
import { type Filter, type LessonQuestion, and, not, or } from "@zoonk/db";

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

export function abandonedAnswerWhere(now: Date): Filter<"LessonQuestion"> {
  return (question) =>
    and(question.status.eq("running"), question.updatedAt.lt(getAbandonedBefore(now)));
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
}): Filter<"LessonQuestion"> {
  const cutoff = getAbandonedBefore(now);
  const pending = question && readAnswerStatus({ now, question }) === "pending";

  return (row) =>
    or(
      and(row.status.eq("running"), row.updatedAt.gte(cutoff)),
      and(
        row.status.eq("pending"),
        not(and(row.contextKind.eq("plan"), row.updatedAt.lt(cutoff))),
        ...(pending
          ? [
              or(
                row.createdAt.lt(question.createdAt),
                and(row.createdAt.eq(question.createdAt), row.id.lt(question.id)),
              ),
            ]
          : []),
      ),
    );
}
