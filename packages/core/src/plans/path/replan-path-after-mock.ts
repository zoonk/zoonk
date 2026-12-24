import "server-only";
import { and, or, prisma } from "@zoonk/db";
import { findMockToFollow, getMockMissesSince } from "../_utils/mock-misses";
import { refreshGoalPath } from "../refresh-goal-path";
import { selectPathRelearning } from "./relearn-path";

/**
 * Skills missed in this mock and in every one finished since the last mock the plan followed: a
 * replan owed for an earlier mock may run only after a later one finished, and follows the latest.
 */
async function loadMissedSkillIds({
  followedId,
  goalId,
  mockId,
  now,
}: {
  followedId: string | null;
  goalId: string;
  mockId: string;
  now: Date;
}): Promise<string[]> {
  const followed = followedId
    ? await prisma.orm.public.MockExam.where({ id: followedId }).select("finishedAt").first()
    : null;

  const since = followed?.finishedAt ?? getMockMissesSince(now);

  const attempts = await prisma.orm.public.Attempt.where((row) =>
    and(
      or(
        row.mockExamId.eq(mockId),
        row.mockExam.some((mock) =>
          and(mock.finishedAt.gt(since), mock.goalId.eq(goalId), mock.status.eq("finished")),
        ),
      ),
      row.isCorrect.eq(false),
      row.skillId.isNotNull(),
    ),
  )
    .select("skillId")
    .distinct("skillId")
    .all();

  return attempts.flatMap(({ skillId }) => skillId ?? []);
}

export async function replanPathAfterMock({
  goalId,
  mockId,
  now = new Date(),
}: {
  goalId: string;
  mockId: string;
  now?: Date;
}) {
  return refreshGoalPath({
    goalId,
    now,
    selectUpdate: async (context) => {
      const latest = await findMockToFollow({ goalId, now });

      if (
        context.goal.kind !== "exam" ||
        latest?.id !== mockId ||
        context.state.settings.mockReplan?.mockId === mockId
      ) {
        return null;
      }

      const state = {
        ...context.state,
        settings: { ...context.state.settings, mockReplan: { applied: true, mockId } },
      };

      const skillIds = await loadMissedSkillIds({
        followedId: context.state.settings.mockReplan?.mockId ?? null,
        goalId,
        mockId,
        now,
      });

      const restored = await selectPathRelearning({ context, skillIds, state });

      return restored ?? { state };
    },
  });
}
