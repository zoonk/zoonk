import "server-only";
import { type Goal, db, foundRow, matching, tables } from "@zoonk/db";
import { type SeededToday } from "@zoonk/db/seed";
import { listStageRows } from "../plans/path/stages";
import { readBlockPayload } from "../sessions/block-payload";
import { findCurrentBlock } from "../stops/_utils/current-block";
import { loadNewDayMissions } from "../stops/_utils/day-record";
import { type PathFacts, loadPathFacts } from "../stops/_utils/path-facts";
import { planStopBlock } from "../stops/_utils/stop-blocks";
import { findStopTarget } from "../stops/_utils/stop-target";
import { loadRightAnswers } from "./load-right-answers";

async function planToday({ facts, goal, now }: { facts: PathFacts; goal: Goal; now: Date }) {
  const current = findCurrentBlock(facts);

  const todo =
    current.kind === "lessons"
      ? listStageRows(current.stage).filter((item) => item.status === "todo")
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
 * Seed tooling only. Today's record holds what the persona started of the stage at hand: the stops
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
  const goal = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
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

  const finished = await db.query.studySessionBlocks.findMany({
    where: { sessionId: today.sessionId, status: "completed" },
  });

  await Promise.all(
    finished.map((block) =>
      db
        .update(tables.planItems)
        .set({ completedAt: block.completedAt, status: "done" })
        .where(
          matching.planItems({
            id: readBlockPayload(block).planItemId ?? "",
            plan: { goalId },
            status: "todo",
          }),
        ),
    ),
  );
}
