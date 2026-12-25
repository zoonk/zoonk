import "server-only";
import { db } from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { type LearnerScope } from "../../learner/_utils/learner-scope";

export function findPracticeMock({
  learner: { organizationId, userId },
  mockId,
}: {
  learner: LearnerScope;
  mockId: string;
}) {
  return isUuid(mockId)
    ? db.query.mockExams.findFirst({
        columns: {},
        where: {
          ...(organizationId && { goal: { organizationId } }),
          id: mockId,
          status: "finished",
          userId,
        },
        with: { goal: true },
      })
    : null;
}

/** A later mock miss may have reused an entry whose source attempt belongs elsewhere. */
export async function mockMistakeWhere({ mockId, userId }: { mockId: string; userId: string }) {
  const attempts = await db.query.attempts.findMany({
    columns: { answer: true },
    where: { isCorrect: false, mockExamId: mockId, userId },
  });

  return {
    AND: [
      {
        OR: [
          { attempt: { mockExamId: mockId } },
          {
            id: { in: attempts.flatMap(({ answer }) => getString(answer, "mockMistakeId") ?? []) },
          },
        ],
      },
    ],
    userId,
  };
}
