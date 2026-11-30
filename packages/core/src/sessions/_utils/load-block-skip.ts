import "server-only";
import { type StudySessionBlock, type TransactionClient, prisma } from "@zoonk/db";
import { getBlockSkip, getProtectedBlockAnswer } from "./block-skip";

export async function loadBlockSkip({
  block,
  db = prisma,
  userId,
  ...input
}: Omit<Parameters<typeof getBlockSkip>[0], "block" | "hasProtectedAnswer"> & {
  block: Pick<StudySessionBlock, "kind" | "sessionId" | "status">;
  db?: TransactionClient;
  userId: string;
}): Promise<ReturnType<typeof getBlockSkip>> {
  const skip = getBlockSkip({ ...input, block });

  if (skip !== "offer") {
    return skip;
  }

  const target = getProtectedBlockAnswer({ kind: block.kind, payload: input.payload });

  if (!target) {
    return skip;
  }

  const answer = await db.attempt.findFirst({
    select: { id: true },
    where: {
      userId,
      ...("attemptId" in target
        ? { id: target.attemptId }
        : { fromLesson: false, itemId: { in: target.itemIds }, studySessionId: block.sessionId }),
    },
  });

  return getBlockSkip({ ...input, block, hasProtectedAnswer: Boolean(answer) });
}
