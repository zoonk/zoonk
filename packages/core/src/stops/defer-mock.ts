import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { countFinishedMocksBefore } from "../exams/mocks/_utils/mock-number";
import { studyGoalAt } from "../learner/_utils/goal-time-zone";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { findCurrentBlock, listBlockItems } from "./_utils/current-block";
import { owePreparation } from "./_utils/finish-facts";
import { loadGoalNext } from "./_utils/goal-agenda";
import { canDeferMock, loadMockPaper } from "./_utils/long-task-size";
import { type PathFacts, loadPathFacts } from "./_utils/path-facts";
import { savePathFor } from "./_utils/save-path";
import { unstartedPaper, writeMockStop } from "./_utils/write-mock-stop";
import { changedStop } from "./_utils/write-stop";
import { type GoalNext } from "./goal-next-contract";
import { type DeferMockInput } from "./stop-action-contract";

type Result =
  | { status: "ready"; next: GoalNext }
  | { status: "goalNotActive" | "notFound" | "unauthorized" };

function findStopBefore(facts: PathFacts): string | null {
  const current = findCurrentBlock(facts);
  return current.kind === "longTask" ? (listBlockItems(current.block).at(-1)?.key ?? null) : null;
}

async function movePaper(
  tx: TransactionClient,
  {
    facts,
    goal,
    now,
    input,
    number,
  }: { facts: PathFacts; goal: Goal; now: Date; input: DeferMockInput; number: number },
) {
  const { goalId } = input;
  const afterKey = findStopBefore(facts);

  if (
    !afterKey ||
    !canDeferMock(facts) ||
    number !== 1 + (await countFinishedMocksBefore({ client: tx, goalId }))
  ) {
    return null;
  }

  const settings = { ...facts.settings, movedMock: { afterKey, day: input.day ?? null } };

  await tx.plan.update({ data: { settings }, where: { id: facts.planId } });
  await owePreparation(tx, { facts: { ...facts, settings }, goal, now });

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
  const load = () => loadPathFacts({ goal, now, timeZone });
  const read = await load();
  const facts = read && (await savePathFor({ facts: read, goalId })) ? await load() : read;

  if (!facts || goal.kind !== "exam") {
    return { status: "notFound" };
  }

  const mock = unstartedPaper(facts, input);

  if (mock && canDeferMock(facts)) {
    const paper = await loadMockPaper({ day: mock.movedDay, goal });

    if (paper.identity.day === day) {
      const result = await writeMockStop({ facts, goal, input }, (tx, current) =>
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
