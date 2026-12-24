import "server-only";
import { type Filter, and, or, prisma } from "@zoonk/db";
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
    ? prisma.orm.public.MockExam.where({ id: mockId, status: "finished", userId })
        .with(
          (query) => organizationId && query.where((mock) => mock.goal.some({ organizationId })),
        )
        .select("id")
        .include("goal")
        .first()
    : null;
}

/** A later mock miss may have reused an entry whose source attempt belongs elsewhere. */
export async function mockMistakeWhere({
  mockId,
  userId,
}: {
  mockId: string;
  userId: string;
}): Promise<Filter<"Mistake">> {
  const attempts = await prisma.orm.public.Attempt.where({
    isCorrect: false,
    mockExamId: mockId,
    userId,
  })
    .select("answer")
    .all();

  const reused = attempts.flatMap(({ answer }) => getString(answer, "mockMistakeId") ?? []);

  return (mistake) =>
    and(
      mistake.userId.eq(userId),
      or(mistake.attempt.some({ mockExamId: mockId }), mistake.id.in(reused)),
    );
}
