import { ANSWER_DEADLINE_MS } from "@zoonk/ai/tasks/_utils/answer-stream";
import { type LessonQuestion } from "@zoonk/db";

/** After its deadline, a running answer still gets this long to save or fail. */
const SAVE_MARGIN_MS = 30_000;

function getAbandonedBefore(now: Date): Date {
  return new Date(now.getTime() - ANSWER_DEADLINE_MS - SAVE_MARGIN_MS);
}

/**
 * An answer still running this long after it was claimed was cut off with the function serving it
 * (a crash or the platform's limit), so it reads as failed and can be answered again.
 */
export function isAnswerAbandoned({
  now,
  question,
}: {
  now: Date;
  question: Pick<LessonQuestion, "status" | "updatedAt">;
}): boolean {
  return question.status === "running" && question.updatedAt < getAbandonedBefore(now);
}

export function abandonedAnswerWhere(now: Date) {
  return { status: "running" as const, updatedAt: { lt: getAbandonedBefore(now) } };
}
