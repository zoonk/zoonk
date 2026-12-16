import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { countFinishedMocksBefore } from "../exams/mocks/_utils/mock-number";
import { studyGoalAt } from "../learner/_utils/goal-time-zone";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { addDays, toIsoDate } from "../plans/path/plan-date";
import { getMockTurnId } from "../plans/path/study-operations";
import { canDeferTurn, withTurn } from "./_utils/dated-mocks";
import { loadGoalNext } from "./_utils/load-goal-next";
import { canDeferMock, deferredDay, loadMockPaper } from "./_utils/long-task-size";
import { ensureOpenSet } from "./_utils/open-set";
import { type SetFacts, loadSetFacts } from "./_utils/set-facts";
import { owePath } from "./_utils/start-in-set";
import { unstartedPaper, writeMockStop } from "./_utils/write-mock-stop";
import { changedStop, writeStop } from "./_utils/write-stop";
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
      inputVersion: { increment: 1 },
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

/** "Later" on a mock the learner dated moves it to their next day, nothing else. */
async function deferTurn({
  facts,
  goal,
  input,
}: {
  facts: SetFacts;
  goal: Goal;
  input: DeferMockInput;
}) {
  const result = await writeStop({ facts, goal, timeZone: input.timeZone }, async (tx, locked) => {
    const current = await loadSetFacts({
      client: tx,
      goal: locked,
      now: new Date(),
      timeZone: input.timeZone,
    });

    const turn = current?.turns.find((candidate) => candidate.id === input.setId);

    if (
      !current ||
      turn?.status !== "due" ||
      !canDeferTurn({ goal: locked, today: current.today })
    ) {
      return null;
    }

    const from = toIsoDate(addDays(current.today, 1));

    await tx.plan.update({
      data: {
        inputVersion: { increment: 1 },
        // It takes the id of its new day, and gives way to a mock the learner already dated then.
        settings: withTurn({
          change: (saved) =>
            current.settings.mocks.turns.some((other) => other.from === from)
              ? null
              : { ...saved, from, id: getMockTurnId({ day: saved.day, from }) },
          settings: current.settings,
          turnId: turn.id,
        }),
      },
      where: { id: current.planId },
    });

    return { status: "moved" as const };
  });

  if (result.status === "moved") {
    revalidateCacheTags([getGoalsCacheTag(goal.userId)]);
  }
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

  if (read.turns.some((turn) => turn.id === input.setId)) {
    await deferTurn({ facts: read, goal, input });
  } else if (set && canDeferMock(read)) {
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
