import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { ANSWER_GRADE_CLAIM_TTL_MS } from "./answer-grade-rules";
import { releaseWorkClaim, takeWorkClaim } from "./work-claim";
import { unchanged, writeLearnerChange } from "./write-learner-change";

export async function runAnswerGrade({
  attemptId,
  cacheWithoutModelClaim = false,
  grade,
  acceptsSaved = () => true,
  questionId,
  userId,
}: {
  attemptId: string;
  cacheWithoutModelClaim?: boolean;
  grade: () => Promise<JsonObject>;
  acceptsSaved?: (saved: JsonObject) => boolean;
  questionId: string;
  userId: string;
}): Promise<{ result: JsonObject; status: "ready" } | { status: "retryable" }> {
  const key = `mistake-grade:${attemptId}`;

  const claim = await writeLearnerChange<
    { claimedAt: Date; status: "claimed" },
    { status: "saved"; result: JsonObject } | { status: "taken" }
  >({ userId }, async (tx) => {
    const saved = await tx.modelGrade.findUnique({ where: { id: attemptId } });

    if (saved && isJsonObject(saved.result) && acceptsSaved(saved.result)) {
      return unchanged({ result: saved.result, status: "saved" as const });
    }

    const claimedAt = await takeWorkClaim(tx, { key, ttlMs: ANSWER_GRADE_CLAIM_TTL_MS, userId });

    return claimedAt
      ? { claimedAt, status: "claimed" as const }
      : unchanged({ status: "taken" as const });
  });

  if (claim.status === "saved") {
    return { result: claim.result, status: "ready" };
  }

  if (claim.status === "taken") {
    return { status: "retryable" };
  }

  const { claimedAt } = claim;
  const { data, error } = await safeAsync(grade);

  if (error) {
    await releaseWorkClaim(prisma, { claimedAt, key });
    throw error;
  }

  if (!data) {
    throw new Error("An answer grade returned no result");
  }

  return writeLearnerChange({ userId }, async (tx) => {
    if (!(await releaseWorkClaim(tx, { claimedAt, key }))) {
      return unchanged({ status: "retryable" as const });
    }

    const admitted = await tx.modelGrade.findUnique({ where: { id: attemptId } });

    if (admitted && isJsonObject(admitted.result) && acceptsSaved(admitted.result)) {
      return { result: admitted.result, status: "ready" as const };
    }

    if (!admitted && !cacheWithoutModelClaim) {
      return { result: data, status: "ready" as const };
    }

    await tx.modelGrade.upsert({
      create: { id: attemptId, questionId, result: data, userId },
      update: { result: data },
      where: { id: attemptId },
    });

    return { result: data, status: "ready" as const };
  });
}
