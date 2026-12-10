import "server-only";
import { setTimeout as wait } from "node:timers/promises";
import { type Attempt, prisma } from "@zoonk/db";
import { ANSWER_GRADE_CLAIM_TTL_MS } from "../../../learner/_utils/answer-grade-rules";
import { takeWorkClaim } from "../../../learner/_utils/work-claim";
import { writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { getWritingAttemptId } from "./writing-attempt-id";

const CLAIM_POLL_MS = 500;

function getClaimKey(attemptId: string): string {
  return `essay-grade:${attemptId}`;
}

export type EssayGradeClaim =
  | { attemptId: string; status: "claimed" | "notAdmitted" }
  | { attemptId: string; saved: Attempt; status: "saved" };

type ClaimRound = EssayGradeClaim | { attemptId: string; status: "taken" };

function isSettled(claim: ClaimRound): claim is EssayGradeClaim {
  return claim.status !== "taken";
}

/**
 * Holds the learner's lock, which the transaction saving a graded essay takes before it writes the
 * attempt, so a round sees each attempt either saved or still claimed, never neither.
 */
function claimRound({
  admissionId,
  attemptIds,
  userId,
}: {
  admissionId: string;
  attemptIds: readonly string[];
  userId: string;
}): Promise<ClaimRound[]> {
  return writeLearnerChange({ userId }, async (tx) => {
    const receipt = await tx.writingAdmission.findFirst({ where: { id: admissionId, userId } });

    const allowed = new Set(
      receipt?.itemIds.map((itemId) => getWritingAttemptId({ admissionId, itemId })),
    );

    if (!receipt || !attemptIds.every((id) => allowed.has(id))) {
      return attemptIds.map((attemptId) => ({ attemptId, status: "notAdmitted" as const }));
    }

    const saved = await tx.attempt.findMany({ where: { id: { in: [...attemptIds] }, userId } });

    return Promise.all(
      attemptIds.map(async (attemptId): Promise<ClaimRound> => {
        const attempt = saved.find((row) => row.id === attemptId);

        if (attempt) {
          return { attemptId, saved: attempt, status: "saved" };
        }

        const claimedAt = await takeWorkClaim(tx, {
          key: getClaimKey(attemptId),
          ttlMs: ANSWER_GRADE_CLAIM_TTL_MS,
          userId,
        });

        return { attemptId, status: claimedAt ? "claimed" : "taken" };
      }),
    );
  });
}

export async function releaseEssayGradeClaims({
  attemptIds,
  userId,
}: {
  attemptIds: readonly string[];
  userId: string;
}): Promise<void> {
  if (attemptIds.length > 0) {
    await prisma.workClaim.deleteMany({
      where: { key: { in: attemptIds.map((id) => getClaimKey(id)) }, userId },
    });
  }
}

/** The caller must release the claims it gets with `releaseEssayGradeClaims` once their grades are recorded or failed. */
export async function claimEssayGrades(input: {
  admissionId: string;
  attemptIds: readonly string[];
  userId: string;
}): Promise<EssayGradeClaim[]> {
  if (input.attemptIds.length === 0) {
    return [];
  }

  const rounds = await claimRound(input);
  const settled = rounds.filter((round) => isSettled(round));

  if (settled.length === rounds.length) {
    return settled;
  }

  await releaseEssayGradeClaims({
    attemptIds: settled.flatMap((claim) => (claim.status === "claimed" ? [claim.attemptId] : [])),
    userId: input.userId,
  });

  await wait(CLAIM_POLL_MS);
  return claimEssayGrades(input);
}
