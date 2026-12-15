import "server-only";
import { prisma } from "@zoonk/db";
import { findMockToFollow, getMockMissesSince } from "../_utils/mock-misses";
import { type OnPathLessonStates, refreshGoalPath } from "../refresh-goal-path";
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
    ? await prisma.mockExam.findUnique({ select: { finishedAt: true }, where: { id: followedId } })
    : null;

  const since = followed?.finishedAt ?? getMockMissesSince(now);

  const attempts = await prisma.attempt.findMany({
    distinct: ["skillId"],
    select: { skillId: true },
    where: {
      OR: [
        { mockExamId: mockId },
        {
          mockExam: {
            NOT: { conditions: { equals: "placement", path: ["purpose"] } },
            finishedAt: { gt: since },
            goalId,
            status: "finished",
          },
        },
      ],
      isCorrect: false,
      skillId: { not: null },
    },
  });

  return attempts.flatMap(({ skillId }) => skillId ?? []);
}

export async function replanPathAfterMock({
  goalId,
  mockId,
  now = new Date(),
  onLessonStates,
}: {
  goalId: string;
  mockId: string;
  now?: Date;
  onLessonStates?: OnPathLessonStates;
}) {
  return refreshGoalPath({
    goalId,
    now,
    onLessonStates,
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
