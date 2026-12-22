import "server-only";
import { itemsOwnedBy, lessonsOwnedBy } from "../../library/_utils/content-organization";

export const visibleMistakeWhere = {
  OR: [
    { attemptId: null },
    { attempt: { mockExamId: null } },
    { attempt: { mockExam: { status: "finished" as const } } },
  ],
};

export const openVisibleMistakeWhere = { ...visibleMistakeWhere, status: "open" as const };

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
      AND: [
        {
          OR: [
            { item: itemsOwnedBy(organizationId) },
            { step: { lesson: lessonsOwnedBy(organizationId) } },
          ],
        },
      ],
    }),
    userId,
  };
}
