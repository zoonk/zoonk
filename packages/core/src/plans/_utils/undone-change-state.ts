import "server-only";
import { type PlanChange, type TransactionClient } from "@zoonk/db";
import { FOCUS_TEST_SOURCE } from "../../learner/placement/focus-test-contract";
import { getChangeLevers, replacesProposal } from "./change-levers";
import { parsePlanChangePayload, toPlanChangePayload } from "./plan-change-payload";

async function isAskedAgain({
  change,
  tx,
}: {
  change: PlanChange;
  tx: TransactionClient;
}): Promise<boolean> {
  const payload = parsePlanChangePayload(change.payload);
  const levers = getChangeLevers({ operations: payload.operations, source: payload.source });

  const waiting = await tx.planChange.findMany({
    select: { payload: true },
    where: { id: { not: change.id }, planId: change.planId, status: "proposed" },
  });

  return waiting.some((other) => {
    const newer = parsePlanChangePayload(other.payload);

    return replacesProposal({
      newer: getChangeLevers({ operations: newer.operations, source: newer.source }),
      waiting: levers,
    });
  });
}

export async function toUndone({ change, tx }: { change: PlanChange; tx: TransactionClient }) {
  const payload = parsePlanChangePayload(change.payload);

  if (!payload.fromProposal || payload.source === FOCUS_TEST_SOURCE) {
    return { status: "undone" as const };
  }

  if (await isAskedAgain({ change, tx })) {
    return { status: "replaced" as const };
  }

  const { replannedSince: _replannedSince, ...asked } = payload;

  return {
    payload: toPlanChangePayload({
      ...asked,
      fromProposal: false,
      seenAt: null,
      todaySession: null,
      versionAfter: null,
    }),
    status: "proposed" as const,
  };
}
