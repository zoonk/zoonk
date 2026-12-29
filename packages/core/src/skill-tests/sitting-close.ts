import { type LiveCallConnection, type SkillTest, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";

/**
 * A call reserved in time is heard out, and one that reconnects after that adds no time of its own.
 * Never while its clock is stopped. A call that dropped ends as one they hung up does, so its time
 * stays open for them to call back, until they ask for their result (`isFinishing`) with no call on.
 */
export function getClosingTime(
  { dueAt, pausedAt }: Pick<SkillTest, "dueAt" | "pausedAt">,
  calls: readonly Pick<LiveCallConnection, "createdAt" | "deadlineAt" | "endedAt">[],
  { isFinishing = false }: { isFinishing?: boolean } = {},
) {
  if (pausedAt) {
    return Infinity;
  }

  if (isFinishing && calls.every((call) => call.endedAt)) {
    return dueAt.getTime();
  }

  const inTime = calls.filter((call) => call.createdAt < dueAt);
  return Math.max(dueAt.getTime(), ...inTime.map((call) => call.deadlineAt.getTime()));
}

export function isHandedIn(answer: unknown) {
  return isJsonObject(answer) && answer.kind === "writing" && answer.isDone === true;
}

/** Whether a test's own call can start or go on: its text is in, its talk isn't, and it's still open. */
export async function canTalk(
  tx: TransactionClient,
  {
    conversationId,
    now,
    sitting,
    userId,
  }: {
    conversationId: string;
    now: Date;
    sitting: Pick<SkillTest, "dueAt" | "finishedAt" | "id" | "pausedAt">;
    userId: string;
  },
) {
  const [answers, calls] = await Promise.all([
    tx.query.attempts.findMany({
      columns: { answer: true },
      where: { focusTestId: sitting.id, itemId: { isNull: true }, userId },
    }),
    tx.query.liveCallConnections.findMany({
      columns: { createdAt: true, deadlineAt: true, endedAt: true },
      where: { conversationId, userId },
    }),
  ]);

  const [text, ...others] = answers;

  return (
    !sitting.finishedAt &&
    getClosingTime(sitting, calls) > now.getTime() &&
    others.length === 0 &&
    isHandedIn(text?.answer)
  );
}
