import "server-only";
import { type StudySession, type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { hasSavedPath } from "../../plans/path/compute-path";
import { type BlockPayload } from "../block-payload";

/**
 * A finished block that asked an exam goal's Focus test questions owes the test's settlement, which
 * saves where the test stands and proposes a focus when one is due. On a plan saved as a path no
 * day ends to owe it, so the block's own finish does, with no calendar rebalance. A plan still laid
 * out on dates owes it when its day ends, as it always did.
 */
export async function oweFocusTestSettlement(
  tx: TransactionClient,
  {
    payload,
    session,
    timeZone,
  }: {
    payload: Pick<BlockPayload, "placementItemIds">;
    session: Pick<StudySession, "goalId" | "id" | "userId">;
    timeZone: string;
  },
): Promise<void> {
  const { goalId } = session;

  if (!goalId || payload.placementItemIds.length === 0) {
    return;
  }

  const plan = await tx.plan.findUnique({ select: { inputsKey: true }, where: { goalId } });

  if (!hasSavedPath(plan?.inputsKey ?? null)) {
    return;
  }

  await oweFollowUps({
    db: tx,
    followUps: [
      {
        input: { goalId, rebalance: false, sessionId: session.id, timeZone },
        kind: "settleSessionPlan",
      },
    ],
    userId: session.userId,
  });
}
