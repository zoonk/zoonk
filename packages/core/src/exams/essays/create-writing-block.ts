import { prisma } from "@zoonk/db";
import "server-only";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearnerModelCacheTag } from "../../cache/tags";
import { findOwnedGoal, getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { parsePlanGraph } from "../../plans/planner/plan-state";
import { appendBlock, ensureDayRecord, loadNewDayMissions } from "../../sets/_utils/day-record";
import { loadSetFacts } from "../../sets/_utils/set-facts";
import { unfinishedExtraWritingWhere } from "./_utils/extra-writing-blocks";
import { loadSessionProduce } from "./_utils/load-produce";
import { toProduceBlock } from "./produce-block";

export async function createWritingBlock({
  goalId,
  taskKey,
}: {
  goalId: string;
  taskKey?: string;
}) {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;
  const timeZone = getAnswerTimeZone({ goal });
  const now = new Date();
  const today = getDateInTimeZone({ date: now, timeZone });

  const plan = await prisma.plan.findUnique({
    select: { graph: true, settings: true },
    where: { goalId },
  });

  const produce = await loadSessionProduce({
    goal,
    onDemand: true,
    planGraph: parsePlanGraph(plan?.graph),
    planSettings: plan?.settings,
    taskKey,
    today,
    userId,
  });

  if (!produce) {
    return { status: "notFound" as const };
  }

  const facts = await loadSetFacts({ goal, now, timeZone });

  if (!facts) {
    return { status: "blockNotActive" as const };
  }

  const missions = await loadNewDayMissions({ facts, goal, now });

  const result = await writeLearnerChange({ userId }, async (tx) => {
    const unfinished = await tx.studySessionBlock.findFirst({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      where: {
        ...unfinishedExtraWritingWhere({ goalId, userId }),
        payload: { equals: produce.taskKey, path: ["writing", "taskKey"] },
      },
    });

    if (unfinished) {
      return { blockId: unfinished.id, created: false };
    }

    const record = await ensureDayRecord(tx, { goal, missions, today });
    const block = toProduceBlock(produce);

    const appended = await appendBlock(tx, {
      block: { ...block, payload: { ...block.payload, extra: true } },
      record,
    });

    const created = appended.blocks.at(-1);

    if (!created) {
      throw new Error("Expected the appended writing block");
    }

    return { blockId: created.id, created: true };
  });

  if (result.created) {
    revalidateCacheTags([getLearnerModelCacheTag(userId)]);
  }

  return { blockId: result.blockId, status: "ready" as const };
}
