import "server-only";
import { type Filter, type IdValue, and, or } from "@zoonk/db";

export const visibleMistakeWhere: Filter<"Mistake"> = (mistake) =>
  or(
    mistake.attemptId.isNull(),
    mistake.attempt.some({ mockExamId: null }),
    mistake.attempt.some((attempt) => attempt.mockExam.some({ status: "finished" })),
  );

export const openVisibleMistakeWhere: Filter<"Mistake"> = (mistake, tools) =>
  and(visibleMistakeWhere(mistake, tools), mistake.status.eq("open"));

/**
 * A learner's mistakes, or one goal's owner's. A company's goal and its site ask only what was
 * missed in the company's own lessons and questions, never Zoonk's or another company's.
 */
export function mistakesOf({
  organizationId,
  userId,
}: {
  organizationId?: IdValue | null;
  userId: IdValue;
}): Filter<"Mistake"> {
  return (mistake) =>
    organizationId
      ? and(
          mistake.userId.eq(userId),
          or(
            mistake.item.some({ organizationId }),
            mistake.step.some((step) => step.lesson.some({ organizationId })),
          ),
        )
      : mistake.userId.eq(userId);
}
