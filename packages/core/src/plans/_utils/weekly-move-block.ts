import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { isWeeklyChallengeItem } from "../../checkpoints/_utils/load-weekly-challenge";
import { canMoveChallengeBlock } from "../../checkpoints/_utils/movable-challenge-block";
import { oweStartedDaySettlements } from "../../sessions/_utils/owe-started-day-settlements";
import { lockSessionQueue } from "../../sessions/_utils/session-queue-lock";
import { type StudySessionRow } from "../../sessions/_utils/study-session-access";
import { isLearnerSkipped, readBlockPayload } from "../../sessions/block-payload";
import { PlanConflictError } from "../plan-conflict";
import { type PlanOperation } from "../plan-contract";
import { toIsoDate } from "../planner/plan-calendar";
import {
  type PlanChangePayload,
  parsePlanChangePayload,
  toPlanChangePayload,
} from "./plan-change-payload";
import { type PlanContext } from "./plan-context";

export function moveWeeklyBlock({
  context,
  operations,
}: {
  context: PlanContext;
  operations: readonly PlanOperation[];
}) {
  const [move] = operations;

  if (
    operations.length !== 1 ||
    move?.kind !== "moveWeeklyEvent" ||
    move.from !== toIsoDate(context.today)
  ) {
    return;
  }

  const item = context.items.find(
    (entry) =>
      isWeeklyChallengeItem(entry) &&
      entry.status === "todo" &&
      entry.scheduledFor?.getTime() === context.today.getTime(),
  );

  if (!item) {
    return;
  }

  const { id: goalId, userId } = context.goal;

  return async (tx: TransactionClient, changeId: string | null) => {
    if (!changeId) {
      return;
    }

    const session = await tx.studySession.findUnique({
      select: { id: true },
      where: { userGoalDate: { goalId, localDate: context.today, userId } },
    });

    const day = session && (await lockSessionQueue({ sessionId: session.id, tx }));

    const block = day?.blocks.find(
      (entry) => entry.kind === "checkpoint" && readBlockPayload(entry).planItemId === item.id,
    );

    if (!block) {
      return;
    }

    if (!canMoveChallengeBlock(block)) {
      throw new PlanConflictError();
    }

    const { skippedAt } = readBlockPayload(block);
    const raw = block.payload;

    await tx.studySessionBlock.update({
      data: {
        payload: skippedAt && isJsonObject(raw) ? { ...raw, skippedAt: undefined } : undefined,
        status: "skipped",
      },
      where: { id: block.id },
    });

    const change = await tx.planChange.findUniqueOrThrow({ where: { id: changeId } });

    await tx.planChange.update({
      data: {
        payload: toPlanChangePayload({
          ...parsePlanChangePayload(change.payload),
<<<<<<< Updated upstream
          movedChallengeBlock: { id: block.id, skippedAt: skippedAt ?? null },
=======
          movedChallengeBlock: { id: block.id, skippedAt },
>>>>>>> Stashed changes
        }),
      },
      where: { id: change.id },
    });

    await oweStartedDaySettlements(tx, [block]);
  };
}

export async function restoreMovedWeeklyBlock({
  block,
  session,
  tx,
}: {
  block: PlanChangePayload["movedChallengeBlock"];
  session: StudySessionRow | null;
  tx: TransactionClient;
}): Promise<void> {
  if (!block || !session) {
    return;
  }

  const row = session.blocks.find((entry) => entry.id === block.id);

  if (!row || row.status !== "skipped" || isLearnerSkipped(row)) {
    return;
  }

  const raw = row.payload;

  await tx.studySessionBlock.update({
    data: {
      payload:
        block.skippedAt && isJsonObject(raw) ? { ...raw, skippedAt: block.skippedAt } : undefined,
      status: block.skippedAt ? "skipped" : "pending",
    },
    where: { id: row.id },
  });
}
