import "server-only";
import { prisma } from "@zoonk/db";
import { findMockToFollow } from "../_utils/mock-misses";
import { type OnPathLessonStates, refreshGoalPath } from "../refresh-goal-path";
import { selectPathRelearning } from "./relearn-path";

async function loadMissedSkillIds(mockId: string): Promise<string[]> {
  const attempts = await prisma.attempt.findMany({
    distinct: ["skillId"],
    select: { skillId: true },
    where: { isCorrect: false, mockExamId: mockId, skillId: { not: null } },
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

      const skillIds = await loadMissedSkillIds(mockId);
      const restored = await selectPathRelearning({ context, skillIds, state });

      return restored ?? { state };
    },
  });
}
