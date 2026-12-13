import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { countFinishedMocksBefore } from "../exams/mocks/_utils/mock-number";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { loadGoalNext } from "./_utils/load-goal-next";
import { canDeferMock, deferredDay, loadMockPaper } from "./_utils/long-task-size";
import { ensureOpenSet } from "./_utils/open-set";
import { type SetFacts, loadSetFacts } from "./_utils/set-facts";
import { owePath } from "./_utils/start-in-set";
import { findStopTarget } from "./_utils/stop-target";
import { type GoalNext } from "./set-contract";
import { type DeferMockInput } from "./stop-action-contract";

type Result =
  | { status: "ready"; next: GoalNext }
  | { status: "goalNotActive" | "notFound" | "unauthorized" };

function movableSet(facts: SetFacts, { goalId, setId }: DeferMockInput) {
  const current = findStopTarget({ facts, goalId, setId, stopKey: "mock" });

  if (
    current.kind !== "stop" ||
    current.stop.kind !== "mock" ||
    current.stop.saved?.blockId ||
    current.set.stops.length !== 1 ||
    !canDeferMock(facts)
  ) {
    return null;
  }

  return current.set;
}

async function movePaper(
  tx: TransactionClient,
  {
    goal,
    input,
    number,
    read,
  }: { goal: Goal; input: DeferMockInput; number: number; read: SetFacts },
) {
  const { day, goalId, setId, timeZone } = input;
  const now = new Date();

  const fresh = await tx.goal.findFirst({
    where: { id: goalId, status: "active", userId: goal.userId },
  });

  if (!fresh || fresh.examBlueprintId !== goal.examBlueprintId) {
    return unchanged(false);
  }

  const facts = await loadSetFacts({
    client: tx,
    goal: fresh,
    now,
    projected: read.oldLayout ? read.items : null,
    timeZone,
  });

  if (!facts || facts.planId !== read.planId || !movableSet(facts, input)) {
    return unchanged(false);
  }

  if (number !== 1 + (await countFinishedMocksBefore({ client: tx, goalId }))) {
    return unchanged(false);
  }

  if (facts.openSet) {
    await tx.goalSet.delete({ where: { id: setId } });
  }

  const lessons = await ensureOpenSet(tx, {
    facts: { ...facts, longTask: null, openSet: null },
    goal: fresh,
    now,
  });

  if (typeof lessons === "string" || lessons.kind !== "lessons") {
    throw new Error("Missing lessons for the moved paper");
  }

  await tx.plan.update({
    data: { settings: { ...facts.settings, deferredMock: { afterSet: lessons.number, day } } },
    where: { id: facts.planId },
  });

  await owePath(tx, { facts, goal: fresh });
  return true;
}

export async function deferMock(input: DeferMockInput): Promise<Result> {
  const { day, goalId, timeZone } = input;
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;

  if (goal.status !== "active") {
    return { status: "goalNotActive" };
  }

  const read = await loadSetFacts({ goal, now: new Date(), timeZone });

  if (!read || goal.kind !== "exam") {
    return { status: "notFound" };
  }

  const set = movableSet(read, input);

  if (set) {
    const paper = await loadMockPaper({
      day: deferredDay({ facts: read, number: set.number }),
      goal,
    });

    if (paper.identity.day === day) {
      await writeLearnerChange({ lockPlanIds: [read.planId], userId }, (tx) =>
        movePaper(tx, { goal, input, number: paper.number, read }),
      );

      revalidateCacheTags([getGoalsCacheTag(userId)]);
    }
  }

  const next = await loadGoalNext({ goal, now: new Date(), timeZone });
  return next ? { next, status: "ready" } : { status: "notFound" };
}
