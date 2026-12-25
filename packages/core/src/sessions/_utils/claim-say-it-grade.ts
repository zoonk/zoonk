import "server-only";
import { ANSWER_GRADE_CLAIM_TTL_MS } from "../../learner/_utils/answer-grade-rules";
import { takeWorkClaim } from "../../learner/_utils/work-claim";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { readBlockPayload } from "../block-payload";
import { lockSessionAnswerBlock } from "./record-session-attempt";
import { type FoundSayIt } from "./say-it-answer";

type Claimed = { createdAt: Date; key: string; status: "claimed" };

type Refused =
  | { retryAfterSeconds: number; status: "slowDown" }
  | { status: "answered" }
  | { status: "notFound" };

export async function claimSayItGrade(found: FoundSayIt) {
  const { userId } = found;
  const key = `say-it:${found.block.id}`;

  return writeLearnerChange<Claimed, Refused>({ userId }, async (tx) => {
    await lockSessionAnswerBlock({
      blockId: found.block.id,
      sessionId: found.session.id,
      tx,
      userId,
    });

    const block = await tx.query.studySessionBlocks.findFirst({ where: { id: found.block.id } });
    const sayIt = block && readBlockPayload(block).sayIt;

    if (!block || !sayIt || block.status !== "active") {
      return unchanged({ status: "notFound" as const });
    }

    if (
      sayIt.attemptId ||
      (await tx.query.attempts.findFirst({
        where: {
          fromLesson: false,
          itemId: { in: [...sayIt.replacesItemIds] },
          studySessionId: found.session.id,
          userId,
        },
      }))
    ) {
      return unchanged({ status: "answered" as const });
    }

    const createdAt = await takeWorkClaim(tx, { key, ttlMs: ANSWER_GRADE_CLAIM_TTL_MS, userId });

    return createdAt
      ? { createdAt, key, status: "claimed" as const }
      : unchanged({ retryAfterSeconds: 1, status: "slowDown" as const });
  });
}
