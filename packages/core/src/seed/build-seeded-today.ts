import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { type SeededToday } from "@zoonk/db/prisma/seed";
import { readBlockPayload } from "../sessions/block-payload";
import { findCurrentBlock, listBlockItems } from "../stops/_utils/current-block";
import { loadNewDayMissions } from "../stops/_utils/day-record";
import { type PathFacts, loadPathFacts } from "../stops/_utils/path-facts";
import { planStopBlock } from "../stops/_utils/stop-blocks";
import { findStopTarget } from "../stops/_utils/stop-target";
import { loadRightAnswers } from "./load-right-answers";

async function planToday({ facts, goal, now }: { facts: PathFacts; goal: Goal; now: Date }) {
  const current = findCurrentBlock(facts);

  const todo =
    current.kind === "lessons"
      ? listBlockItems(current.block).filter((item) => item.status === "todo")
      : [];

  const plans = await Promise.all(
    todo.map(async (item) => {
      const target = findStopTarget({ facts, stopKey: item.key });
      return target.kind === "path" ? planStopBlock({ facts, goal, now, target }) : null;
    }),
  );

  const unready = plans.findIndex((plan) => plan?.status !== "ready");

  return plans
    .slice(0, unready === -1 ? plans.length : unready)
    .flatMap((plan) => (plan?.status === "ready" ? [plan.block] : []));
}

/**
 * Seed tooling only. Today's record holds what the persona started of the block at hand: the stops
 * it finished and the one it's in. Nothing it hasn't started is saved, as for a learner.
 */
export async function buildSeededToday({
  goalId,
  today,
}: {
  goalId: string;
  today: SeededToday;
}): Promise<void> {
  const { now } = today;
  const goal = await prisma.orm.public.Goal.where({ id: goalId }).firstOrThrow();
  const facts = await loadPathFacts({ goal, now });
  const blocks = facts ? await planToday({ facts, goal, now }) : [];

  if (!facts || blocks.length === 0) {
    return;
  }

  const missions = await loadNewDayMissions({ facts, goal, now });

  await today.write({
    answers: await loadRightAnswers({ blocks, today }),
    blocks,
    missions: missions ?? {},
  });

  const finished = await prisma.orm.public.StudySessionBlock.where({
    sessionId: today.sessionId,
    status: "completed",
  }).all();

  await Promise.all(
    finished.flatMap((block) => {
      const { planItemId } = readBlockPayload(block);

      return planItemId
        ? [
            prisma.orm.public.PlanItem.where({ id: planItemId, status: "todo" })
              .where((item) => item.plan.some({ goalId }))
              .updateAndCount({ completedAt: block.completedAt, status: "done" }),
          ]
        : [];
    }),
  );
}
