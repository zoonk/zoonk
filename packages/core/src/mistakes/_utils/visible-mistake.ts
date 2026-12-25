import "server-only";
import { type Goal, type LanguageConversationWhereInput } from "@zoonk/db";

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
            { item: { organizationId } },
            { step: { lesson: { organizationId } } },
            { conversation: { goal: { organizationId } } },
          ],
        },
      ],
    }),
    userId,
  };
}

export type MistakeGoal = Pick<Goal, "id" | "organizationId" | "userId">;

function mistakesIn({
  calls,
  goal,
  skillIds,
}: {
  calls: LanguageConversationWhereInput[];
  goal: MistakeGoal;
  skillIds: readonly string[];
}) {
  const { AND = [], userId } = mistakesOf(goal);
  const places = [{ skillId: { in: [...skillIds] } }, { conversation: { OR: calls } }];
  return { AND: [...AND, { OR: places }], userId };
}

/** A goal's own mistakes: on these skills, and in its calls, whose mistakes are on no skill. */
export function goalMistakesOf(goal: MistakeGoal, skillIds: readonly string[]) {
  return mistakesIn({ calls: [{ goalId: goal.id }], goal, skillIds });
}

/**
 * A goal's notebook: its own mistakes, on the skills `loadNotebookSkillIds` gives, and the ones in
 * calls on no goal the learner can open, which have no other notebook to show in.
 */
export function notebookOf(goal: MistakeGoal, skillIds: readonly string[]) {
  const outside: LanguageConversationWhereInput[] = goal.organizationId
    ? []
    : [{ goalId: null }, { goal: { status: "archived" } }];

  return mistakesIn({ calls: [{ goalId: goal.id }, ...outside], goal, skillIds });
}
