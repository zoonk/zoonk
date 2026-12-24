import { and } from "@zoonk/db";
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

    const block = await tx.orm.public.StudySessionBlock.where({ id: found.block.id }).first();
    const sayIt = block && readBlockPayload(block).sayIt;

    if (!block || !sayIt || block.status !== "active") {
      return unchanged({ status: "notFound" as const });
    }

    if (
      sayIt.attemptId ||
      (await tx.orm.public.Attempt.where((row) =>
        and(
          row.fromLesson.eq(false),
          row.itemId.in(sayIt.replacesItemIds),
          row.studySessionId.eq(found.session.id),
          row.userId.eq(userId),
        ),
      ).first())
    ) {
      return unchanged({ status: "answered" as const });
    }

    const createdAt = await takeWorkClaim(tx, { key, ttlMs: ANSWER_GRADE_CLAIM_TTL_MS, userId });

    return createdAt
      ? { createdAt, key, status: "claimed" as const }
      : unchanged({ retryAfterSeconds: 1, status: "slowDown" as const });
  });
}
