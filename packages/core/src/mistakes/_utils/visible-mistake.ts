import "server-only";
import { type Filter } from "@zoonk/db";

export const visibleMistakeWhere = {
  OR: [
    { attemptId: { isNull: true } },
    { attempt: { mockExamId: { isNull: true } } },
    { attempt: { mockExam: { status: "finished" } } },
  ],
} satisfies Filter<"mistakes">;

export const openVisibleMistakeWhere = {
  ...visibleMistakeWhere,
  status: "open",
} satisfies Filter<"mistakes">;

/**
 * A learner's mistakes, or one goal's owner's. A company's goal and its site ask only what was
 * missed in the company's own lessons and questions, never Zoonk's or another company's.
 */
export function mistakesOf({
  organizationId,
  userId,
}: {
  organizationId?: string | null;
  userId: string;
}) {
  return {
    ...(organizationId && {
      AND: [{ OR: [{ item: { organizationId } }, { step: { lesson: { organizationId } } }] }],
    }),
    userId,
  } satisfies Filter<"mistakes">;
}
