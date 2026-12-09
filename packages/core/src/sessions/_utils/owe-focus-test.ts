import "server-only";
import { type StudySession, type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { type BlockPayload } from "../block-payload";
import { oweBlockCompletion } from "../settle-owed-session-day";

/**
 * A finished block that asked an exam goal's Focus test questions owes the test's settlement, which
 * saves where the test stands and proposes a focus when one is due.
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

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { goalId, sessionId: session.id, timeZone }, kind: "settleSessionPlan" }],
    userId: session.userId,
  });
}

/**
 * What a finished question block owes: its stop's completion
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
  }: Parameters<typeof oweBlockCompletion>[1] & {
    payload: Pick<BlockPayload, "placementItemIds">;
    session: Pick<StudySession, "goalId" | "id" | "userId">;
  },
): Promise<void> {
  await oweBlockCompletion(tx, { ...day, timeZone });
  await oweFocusTestSettlement(tx, { payload, session, timeZone });
}
