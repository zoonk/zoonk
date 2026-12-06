import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../cache/tags";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../../entitlements/claim-usage";
import { type UsageDecision } from "../../entitlements/contract";
import { ANSWER_GRADE_CLAIM_TTL_MS } from "../../learner/_utils/answer-grade-rules";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { readBlockPayload } from "../block-payload";
import { lockSessionAnswerBlock } from "./record-session-attempt";
import { type FoundSayIt } from "./say-it-answer";

type Claimed = { charged: boolean; createdAt: Date; key: string; status: "claimed" };

type Refused =
  | Exclude<UsageDecision, { status: "allowed" }>
  | { status: "answered" }
  | { status: "notFound" };

export async function claimSayItGrade({
  attemptId,
  found,
}: {
  attemptId: string;
  found: FoundSayIt;
}) {
  const { userId } = found;
  const key = `say-it:${found.block.id}`;
  const createdAt = new Date();
  const viewer = await getEntitlementViewerFor(userId);

  if (!viewer) {
    return { status: "unauthorized" as const };
  }

  const claim = await writeLearnerChange<Claimed, Refused>({ userId }, async (tx) => {
    await lockSessionAnswerBlock({
      blockId: found.block.id,
      sessionId: found.session.id,
      tx,
      userId,
    });

    const block = await tx.studySessionBlock.findUnique({ where: { id: found.block.id } });
    const sayIt = block && readBlockPayload(block).sayIt;

    if (!block || !sayIt || block.status !== "active") {
      return unchanged({ status: "notFound" as const });
    }

    if (
      sayIt.attemptId ||
      (await tx.attempt.findFirst({
        where: {
          fromLesson: false,
          itemId: { in: sayIt.replacesItemIds },
          studySessionId: found.session.id,
          userId,
        },
      }))
    ) {
      return unchanged({ status: "answered" as const });
    }

    const existing = await tx.testSubmissionClaim.findUnique({ where: { key } });

    if (
      existing &&
      existing.createdAt.getTime() > createdAt.getTime() - ANSWER_GRADE_CLAIM_TTL_MS
    ) {
      return unchanged({ retryAfterSeconds: 1, status: "slowDown" as const });
    }

    const usage = await claimUsageInWrite({
      kind: "assist",
      targetId: attemptId,
      transaction: tx,
      viewer,
    });

    if (usage.decision.status !== "allowed") {
      return unchanged(usage.decision);
    }

    await tx.testSubmissionClaim.upsert({
      create: { createdAt, key, userId },
      update: { createdAt },
      where: { key },
    });

    return { charged: usage.recorded, createdAt, key, status: "claimed" as const };
  });

  if (claim.status === "claimed") {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return claim;
}

export async function releaseSayItGrade({
  createdAt,
  key,
  userId,
}: {
  createdAt: Date;
  key: string;
  userId: string;
}) {
  await prisma.testSubmissionClaim.deleteMany({ where: { createdAt, key, userId } });
}
