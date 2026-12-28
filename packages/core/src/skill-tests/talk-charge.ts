import {
  type LanguageConversation,
  type LiveCallConnection,
  type SkillTest,
  type TransactionClient,
  matching,
  tables,
} from "@zoonk/db";
import { sumOf } from "@zoonk/utils/number";
import { lockUsageForViewer } from "../entitlements/_utils/usage-lock";
import { getLiveCallReservationMicros } from "../entitlements/limits";
import {
  connectedTalkSeconds,
  getCallExposureMicros,
} from "../language/conversations/_utils/live-call-money";

const SECONDS_PER_MINUTE = 60;

type Talk = { conversationId: string; userId: string };

function recordOf({ conversationId, userId }: Talk) {
  return matching.usageRecords({ kind: "conversation", targetId: conversationId, userId });
}

/** Each call of a test that starts holds all its minutes again, since one that failed gave them back. */
export async function holdTalk(
  tx: TransactionClient,
  { id, minutes, userId }: Pick<LanguageConversation, "id" | "minutes"> & { userId: string },
) {
  const seconds = minutes * SECONDS_PER_MINUTE;

  await tx
    .update(tables.usageRecords)
    .set({ costMicros: getLiveCallReservationMicros(seconds), seconds })
    .where(recordOf({ conversationId: id, userId }));
}

/** One still going costs all it holds, so ending the test first saves nobody a minute. */
function secondsOf(calls: LiveCallConnection[], now: Date) {
  const running = calls.filter(({ state }) => state === "starting" || state === "live");
  const ended = calls.filter(({ state }) => state === "ended");
  return connectedTalkSeconds(ended, now) + sumOf(running.map(({ heldSeconds }) => heldSeconds));
}

/** A test's call costs the time they talked, and the rest of its minutes go back to them. */
export async function chargeTalk(
  tx: TransactionClient,
  { conversationId, userId }: Pick<SkillTest, "conversationId" | "userId">,
) {
  if (!conversationId) {
    return;
  }

  await lockUsageForViewer({ transaction: tx, userId });
  const now = new Date();
  const calls = await tx.query.liveCallConnections.findMany({ where: { conversationId, userId } });

  await tx
    .update(tables.usageRecords)
    .set({
      costMicros: sumOf(calls.map((connection) => getCallExposureMicros({ connection, now }))),
      seconds: secondsOf(calls, now),
    })
    .where(recordOf({ conversationId, userId }));
}
