import "server-only";
import { setTimeout as wait } from "node:timers/promises";
import { type Attempt, and, listOf, prisma } from "@zoonk/db";
import { ANSWER_GRADE_CLAIM_TTL_MS } from "../../../learner/_utils/answer-grade-rules";
import { releaseWorkClaim, takeWorkClaim } from "../../../learner/_utils/work-claim";
import { writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { getWritingAttemptId } from "./writing-attempt-id";

const CLAIM_POLL_MS = 500;

function getClaimKey(attemptId: string): string {
  return `essay-grade:${attemptId}`;
}

export type EssayGradeClaim =
  | { attemptId: string; claimedAt: Date; status: "claimed" }
  | { attemptId: string; status: "notAdmitted" }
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
    const receipt = await tx.orm.public.WritingAdmission.where({ id: admissionId, userId }).first();

    const allowed = new Set(
      listOf(receipt?.itemIds ?? null).map((itemId) =>
        getWritingAttemptId({ admissionId, itemId }),
      ),
    );

    if (!receipt || !attemptIds.every((id) => allowed.has(id))) {
      return attemptIds.map((attemptId) => ({ attemptId, status: "notAdmitted" as const }));
    }

    const saved = await tx.orm.public.Attempt.where((row) =>
      and(row.id.in([...attemptIds]), row.userId.eq(userId)),
    ).all();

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

        return claimedAt
          ? { attemptId, claimedAt, status: "claimed" }
          : { attemptId, status: "taken" };
      }),
    );
  });
}

export async function releaseEssayGradeClaims(claims: readonly EssayGradeClaim[]): Promise<void> {
  await Promise.all(
    claims.flatMap((claim) =>
      claim.status === "claimed"
        ? releaseWorkClaim(prisma, {
            claimedAt: claim.claimedAt,
            key: getClaimKey(claim.attemptId),
          })
        : [],
    ),
  );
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

  await releaseEssayGradeClaims(settled);

  await wait(CLAIM_POLL_MS);
  return claimEssayGrades(input);
}
