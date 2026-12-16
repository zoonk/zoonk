import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { countFinishedMocksBefore } from "../exams/mocks/_utils/mock-number";
import { studyGoalAt } from "../learner/_utils/goal-time-zone";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { loadGoalNext } from "./_utils/load-goal-next";
import { canDeferMock, deferredDay, loadMockPaper } from "./_utils/long-task-size";
import { ensureOpenSet } from "./_utils/open-set";
import { type SetFacts, loadSetFacts } from "./_utils/set-facts";
import { owePath } from "./_utils/start-in-set";
import { unstartedPaper, writeMockStop } from "./_utils/write-mock-stop";
import { changedStop } from "./_utils/write-stop";
import { type GoalNext } from "./set-contract";
import { type DeferMockInput } from "./stop-action-contract";

type Result =
  | { status: "ready"; next: GoalNext }
  | { status: "goalNotActive" | "notFound" | "unauthorized" };

async function movePaper(
  tx: TransactionClient,
  {
    facts,
    goal,
    now,
    input,
    number,
  }: { facts: SetFacts; goal: Goal; now: Date; input: DeferMockInput; number: number },
) {
  const { goalId, setId } = input;

  if (
    !canDeferMock(facts) ||
    number !== 1 + (await countFinishedMocksBefore({ client: tx, goalId }))
  ) {
    return null;
  }

  if (facts.openSet) {
    await tx.goalSet.delete({ where: { id: setId } });
  }

  const lessons = await ensureOpenSet(tx, {
    facts: { ...facts, longTask: null, openSet: null },
    goal,
    now,
  });

  if (typeof lessons === "string" || lessons.kind !== "lessons") {
    throw new Error("Missing lessons for the moved paper");
  }

  await tx.plan.update({
    data: {
      settings: {
        ...facts.settings,
        deferredMock: { afterSet: lessons.number, day: input.day ?? null },
      },
    },
    where: { id: facts.planId },
  });

  await owePath(tx, { facts, goal });
  return { status: "moved" as const };
}

export async function deferMock(input: DeferMockInput): Promise<Result> {
  const { day = null, goalId, timeZone } = input;
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal: saved, userId } = owned;

  if (saved.status !== "active") {
    return { status: "goalNotActive" };
  }

  const now = new Date();
  const goal = await studyGoalAt({ goal: saved, now, timeZone });
  const read = await loadSetFacts({ goal, now, timeZone });

  if (!read || goal.kind !== "exam") {
    return { status: "notFound" };
  }

  const set = unstartedPaper(read, input);

  if (set && canDeferMock(read)) {
    const paper = await loadMockPaper({
      day: deferredDay({ facts: read, number: set.number }),
      goal,
    });

    if (paper.identity.day === day) {
      const result = await writeMockStop({ facts: read, goal, input }, (tx, current) =>
        movePaper(tx, { ...current, input, number: paper.number }),
      );

      if (result.status === "stale") {
        const answer = await changedStop(input);
        return answer.status === "changed" ? { next: answer.next, status: "ready" } : answer;
      }

      revalidateCacheTags([getGoalsCacheTag(userId)]);
    }
  }

  const next = await loadGoalNext({ goal, now: new Date(), timeZone });
  return next ? { next, status: "ready" } : { status: "notFound" };
}
