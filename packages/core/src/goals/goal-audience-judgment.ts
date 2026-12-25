import "server-only";
import { randomUUID } from "node:crypto";
import {
  type PractitionerAudienceParams,
  judgePractitionerAudience,
} from "@zoonk/ai/tasks/profile/practitioner-audience";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { getEntitlementViewerFor } from "../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../entitlements/claim-usage";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getBuiltAudience } from "../plans/_utils/audience-change";
import { parsePlanGraph } from "../plans/path/plan-state";
import {
  type AudienceEvidence,
  findAudienceGoal,
  readAudienceInputs,
} from "./_utils/goal-audience-evidence";
import { setGoalRebuildAudience } from "./goal-rebuild-follow-up";

// A claim from a stopped workflow expires after one maximum-length step.
const AUDIENCE_CLAIM_MINUTES = 15;

type AudienceClaim = {
  evidence: AudienceEvidence;
  hash: string;
  holdId?: string;
  id: string;
  userId: string;
};

type ClaimResult = { claim: AudienceClaim | null; retired: boolean };

function getAttemptId({
  claimId,
  hash,
  now,
  runId,
}: {
  claimId: string | null;
  hash: string;
  now: number;
  runId: string;
}): string | null {
  const [claimedHash, expiresAt, owner, attemptId] = claimId?.split("|") ?? [];

  if (!attemptId || claimedHash !== hash) {
    return randomUUID();
  }

  return owner === runId || Number(expiresAt) <= now ? attemptId : null;
}

function refreshAudience(userId: string) {
  revalidateCacheTags([getGoalsCacheTag(userId), getLearnerModelCacheTag(userId)]);
}

async function claimGoalAudience({
  goalId,
  runId,
}: {
  goalId: string;
  runId: string;
}): Promise<AudienceClaim | null> {
  const owner = await db.query.goals.findFirst({
    columns: { userId: true },
    where: { id: goalId },
    with: { plan: { columns: { id: true } } },
  });

  if (!owner) {
    return null;
  }

  const { claim, retired } = await writeLearnerChange<ClaimResult>(
    { lockPlanIds: owner.plan ? [owner.plan.id] : [], userId: owner.userId },
    async (tx) => {
      const unchangedClaim = unchanged({ claim: null, retired: false as const });
      const goal = await findAudienceGoal(tx, goalId);

      if (!goal || goal.userId !== owner.userId || goal.audienceChoice) {
        return unchangedClaim;
      }

      const { evidence, hash } = await readAudienceInputs({ goal, tx });

      if (!evidence || !hash) {
        if (!goal.audienceEvidenceHash && !goal.audienceClaimId) {
          return unchangedClaim;
        }

        foundRow(
          await tx
            .update(tables.goals)
            .set({
              audienceClaimId: null,
              audienceEvidenceHash: null,
              audienceJudgedPractitioner: null,
            })
            .where(eq(tables.goals.id, goalId))
            .returning({ id: tables.goals.id }),
        );

        if (!goal.planRevealedAt) {
          await setGoalRebuildAudience({ db: tx, goal });
        }

        return { claim: null, retired: true };
      }

      if (goal.audienceEvidenceHash === hash) {
        return unchangedClaim;
      }

      const now = Date.now();
      const targetId = getAttemptId({ claimId: goal.audienceClaimId, hash, now, runId });

      if (!targetId) {
        return unchangedClaim;
      }

      const viewer = await getEntitlementViewerFor(goal.userId, tx);

      const usage = viewer
        ? await claimUsageInWrite({
            kind: "assist",
            subject: { goalId },
            targetId,
            transaction: tx,
            viewer,
          })
        : null;

      if (usage?.decision.status !== "allowed") {
        return unchangedClaim;
      }

      const id = `${hash}|${now + AUDIENCE_CLAIM_MINUTES * MS_PER_MINUTE}|${runId}|${targetId}`;

      foundRow(
        await tx
          .update(tables.goals)
          .set({ audienceClaimId: id })
          .where(eq(tables.goals.id, goalId))
          .returning({ id: tables.goals.id }),
      );

      const { holdId } = usage.decision;
      return { claim: { evidence, hash, holdId, id, userId: goal.userId }, retired: false };
    },
  );

  if (retired) {
    refreshAudience(owner.userId);
  }

  return claim;
}

export async function judgeGoalAudience({
  analytics,
  goalId,
  runId = randomUUID(),
}: {
  analytics?: PractitionerAudienceParams["analytics"];
  goalId: string;
  runId?: string;
}) {
  const claim = await claimGoalAudience({ goalId, runId });

  if (!claim) {
    return null;
  }

  revalidateCacheTags([getAllowanceCacheTag(claim.userId)]);

  const { data } = await judgePractitionerAudience({
    ...claim.evidence,
    analytics: {
      ...analytics,
      contentScope: "personal",
      distinctId: claim.userId,
      goalId,
      holdId: claim.holdId,
    },
  });

  return { hash: claim.hash, id: claim.id, practitioner: data.practitioner, userId: claim.userId };
}

export async function saveGoalAudienceVerdict({
  goalId,
  verdict,
}: {
  goalId: string;
  verdict: NonNullable<Awaited<ReturnType<typeof judgeGoalAudience>>>;
}): Promise<void> {
  const { hash, id, practitioner, userId } = verdict;
  const plan = await db.query.plans.findFirst({ columns: { id: true }, where: { goalId } });

  const saved = await writeLearnerChange(
    { lockPlanIds: plan ? [plan.id] : [], userId },
    async (tx) => {
      const goal = await findAudienceGoal(tx, goalId);

      if (!goal || goal.userId !== userId || goal.audienceChoice || goal.audienceClaimId !== id) {
        return unchanged(false);
      }

      const current = await readAudienceInputs({ goal, tx });

      if (current.hash !== hash) {
        foundRow(
          await tx
            .update(tables.goals)
            .set({ audienceClaimId: null })
            .where(eq(tables.goals.id, goalId))
            .returning({ id: tables.goals.id }),
        );

        return false;
      }

      foundRow(
        await tx
          .update(tables.goals)
          .set({
            audienceClaimId: null,
            audienceEvidenceHash: hash,
            audienceJudgedPractitioner: practitioner,
          })
          .where(eq(tables.goals.id, goalId))
          .returning({ id: tables.goals.id }),
      );

      const built =
        goal.audienceBuildStartedAt || parsePlanGraph(goal.plan?.graph).skills.length > 0;

      const audience = practitioner ? "practitioner" : "general";

      // A plan the learner has seen keeps its lessons: the verdict only leans the tutor's answers.
      if (built && !goal.planRevealedAt) {
        await setGoalRebuildAudience({
          audience: getBuiltAudience(goal) === audience ? undefined : audience,
          db: tx,
          goal,
        });
      }

      return true;
    },
  );

  if (saved) {
    refreshAudience(userId);
  }
}
