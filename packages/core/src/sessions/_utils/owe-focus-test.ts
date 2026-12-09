import "server-only";
import { type StudySession, type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { hasSavedPath } from "../../plans/path/compute-path";
import { type BlockPayload } from "../block-payload";
import { oweDaySettlement } from "../settle-owed-session-day";

/**
 * A finished block that asked an exam goal's Focus test questions owes the test's settlement, which
 * saves where the test stands and proposes a focus when one is due. On a plan saved as a path no
 * day ends to owe it, so the block's own finish does, with no calendar rebalance. A plan still laid
 * out on dates owes it when its day ends, as it always did.
 */
async function oweFocusTestSettlement(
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

/**
 * What a finished question block owes: its day's settlement, which also settles the stop it serves,
 * and the Focus test's when it asked the test's questions. Call once its plan item is checked, so a
 * set the block finishes opens the next one from the path as it is now.
 */
export async function oweBlockSettlements(
  tx: TransactionClient,
  {
    payload,
    session,
    timeZone,
    ...day
  }: Parameters<typeof oweDaySettlement>[1] & {
    payload: Pick<BlockPayload, "placementItemIds">;
    session: Pick<StudySession, "goalId" | "id" | "userId">;
  },
): Promise<void> {
  await oweDaySettlement(tx, { ...day, timeZone });
  await oweFocusTestSettlement(tx, { payload, session, timeZone });
}
