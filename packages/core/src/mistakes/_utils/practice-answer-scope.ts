import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { getPracticeTimeZone } from "../mistake-availability";
import { findPracticeMock, mockMistakeWhere } from "./mock-practice";
import { findPracticeBlock } from "./practice-block";
import { canAnswerBlockMistake } from "./practice-claim";
import { visibleMistakeWhere } from "./visible-mistake";

async function getMockAnswerScope({
  learner,
  mistakeId,
  mockId,
  timeZone,
}: {
  learner: LearnerScope;
  mistakeId: string;
  mockId: string;
  timeZone?: string;
}) {
  const { userId } = learner;
  const mock = await findPracticeMock({ learner, mockId });

  if (!mock) {
    return null;
  }

  const member = await db.$count(
    tables.mistakes,
    matching.mistakes({
      ...visibleMistakeWhere,
      ...(await mockMistakeWhere({ mockId, userId })),
      id: mistakeId,
    }),
  );

  return member
    ? {
        goalId: mock.goal?.id,
        timeZone: await getPracticeTimeZone({ goal: mock.goal, timeZone, userId }),
      }
    : null;
}

export async function getPracticeAnswerScope({
  blockId,
  goalId,
  learner,
  mistakeId,
  mockId,
  timeZone,
}: {
  blockId?: string;
  goalId?: string;
  learner: LearnerScope;
  mistakeId: string;
  mockId?: string;
  timeZone?: string;
}) {
  const { userId } = learner;

  if (mockId) {
    return blockId ? null : getMockAnswerScope({ learner, mistakeId, mockId, timeZone });
  }

  const block = blockId ? await findPracticeBlock({ blockId, learner }) : null;

  if (blockId && (!block || !canAnswerBlockMistake({ block: block.block, mistakeId }))) {
    return null;
  }

  const owned = !block && goalId ? await findOwnedGoal(goalId) : null;
  const goal = block?.session.goal ?? (owned?.status === "ready" ? owned.goal : null);

  if (learner.organizationId && !goal) {
    return null;
  }

  return {
    goalId: block ? (goal?.id ?? undefined) : goalId,
    timeZone: await getPracticeTimeZone({ goal, timeZone, userId }),
  };
}
