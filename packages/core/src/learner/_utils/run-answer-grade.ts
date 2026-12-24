import "server-only";
import { db, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { ANSWER_GRADE_CLAIM_TTL_MS } from "./answer-grade-rules";
import { releaseWorkClaim, takeWorkClaim } from "./work-claim";
import { unchanged, writeLearnerChange } from "./write-learner-change";

export async function runAnswerGrade<Refusal = never>({
  attemptId,
  cacheWithoutModelClaim = false,
  grade,
  acceptsSaved = () => true,
  questionId,
  userId,
}: {
  attemptId: string;
  cacheWithoutModelClaim?: boolean;
  grade: () => Promise<{ result: JsonObject } | { refusal: Refusal }>;
  acceptsSaved?: (saved: JsonObject) => boolean;
  questionId: string;
  userId: string;
}): Promise<
  { replayed: boolean; result: JsonObject; status: "ready" } | { status: "retryable" } | Refusal
> {
  const key = `mistake-grade:${attemptId}`;

  const claim = await writeLearnerChange<
    { claimedAt: Date; status: "claimed" },
    { status: "saved"; result: JsonObject } | { status: "taken" }
  >({ userId }, async (tx) => {
    const saved = await tx.query.modelGrades.findFirst({ where: { id: attemptId } });

    if (saved && isJsonObject(saved.result) && acceptsSaved(saved.result)) {
      return unchanged({ result: saved.result, status: "saved" as const });
    }

    const claimedAt = await takeWorkClaim(tx, { key, ttlMs: ANSWER_GRADE_CLAIM_TTL_MS, userId });

    return claimedAt
      ? { claimedAt, status: "claimed" as const }
      : unchanged({ status: "taken" as const });
  });

  if (claim.status === "saved") {
    return { replayed: true, result: claim.result, status: "ready" };
  }

  if (claim.status === "taken") {
    return { status: "retryable" };
  }

  const { claimedAt } = claim;
  const { data, error } = await safeAsync(grade);

  if (error) {
    await releaseWorkClaim(db, { claimedAt, key });
    throw error;
  }

  if ("refusal" in data) {
    await releaseWorkClaim(db, { claimedAt, key });
    return data.refusal;
  }

  const { result } = data;

  return writeLearnerChange({ userId }, async (tx) => {
    if (!(await releaseWorkClaim(tx, { claimedAt, key }))) {
      return unchanged({ status: "retryable" as const });
    }

    const admitted = await tx.query.modelGrades.findFirst({ where: { id: attemptId } });

    if (admitted && isJsonObject(admitted.result) && acceptsSaved(admitted.result)) {
      return { replayed: false, result: admitted.result, status: "ready" as const };
    }

    if (!admitted && !cacheWithoutModelClaim) {
      return { replayed: false, result, status: "ready" as const };
    }

    await tx
      .insert(tables.modelGrades)
      .values({ id: attemptId, questionId, result, userId })
      .onConflictDoUpdate({ set: { result }, target: tables.modelGrades.id });

    return { replayed: false, result, status: "ready" as const };
  });
}
