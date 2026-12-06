import "server-only";
import { createHash, randomUUID } from "node:crypto";
import {
  type PractitionerAudienceParams,
  judgePractitionerAudience,
} from "@zoonk/ai/tasks/profile/practitioner-audience";
import { prisma } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { getEntitlementViewerFor } from "../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../entitlements/claim-usage";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getBuiltAudience } from "../plans/_utils/audience-change";
import { parsePlanGraph } from "../plans/planner/plan-state";
import {
  type AudienceEvidence,
  findAudienceGoal,
  readAudienceInputs,
} from "./_utils/goal-audience-evidence";
import {
  retireInferredAudienceProposals,
  writeRevealedAudienceProposal,
} from "./_utils/goal-audience-proposal";
import { setGoalRebuildAudience } from "./goal-rebuild-follow-up";

// A claim from a stopped workflow expires after one maximum-length step.
const AUDIENCE_CLAIM_MINUTES = 15;

type AudienceClaim = { evidence: AudienceEvidence; hash: string; id: string; userId: string };

type ClaimResult = { claim: AudienceClaim | null; retired: boolean };

function hasOtherClaim({
  claimId,
  hash,
  runId,
}: {
  claimId: string | null;
  hash: string;
  runId: string;
}): boolean {
  const [claimedHash, expiresAt, owner] = claimId?.split("|") ?? [];
  return claimedHash === hash && owner !== runId && Number(expiresAt) > Date.now();
}

function audienceUsageTarget({ goalId, hash }: { goalId: string; hash: string }): string {
  const digest = createHash("sha256").update(`goal-audience:${goalId}:${hash}`).digest("hex");

  return digest.replace(
    /^(?<timeLow>.{8})(?<timeMid>.{4}).(?<versionBits>.{3}).(?<variantBits>.{3})(?<node>.{12}).*$/u,
    "$<timeLow>-$<timeMid>-8$<versionBits>-8$<variantBits>-$<node>",
  );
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
  const owner = await prisma.goal.findUnique({
    select: { plan: { select: { id: true } }, userId: true },
    where: { id: goalId },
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

        await tx.goal.update({
          data: {
            audienceClaimId: null,
            audienceEvidenceHash: null,
            audienceJudgedPractitioner: null,
          },
          where: { id: goalId },
        });

        if (goal.plan) {
          await retireInferredAudienceProposals({ planId: goal.plan.id, tx });
        }

        if (!goal.planRevealedAt) {
          await setGoalRebuildAudience({ db: tx, goal });
        }

        return { claim: null, retired: true };
      }

      if (
        goal.audienceEvidenceHash === hash ||
        hasOtherClaim({ claimId: goal.audienceClaimId, hash, runId })
      ) {
        return unchangedClaim;
      }

      const viewer = await getEntitlementViewerFor(goal.userId, tx);

      const usage = viewer
        ? await claimUsageInWrite({
            kind: "assist",
            targetId: audienceUsageTarget({ goalId, hash }),
            transaction: tx,
            viewer,
          })
        : null;

      if (usage?.decision.status !== "allowed") {
        return unchangedClaim;
      }

      const id = `${hash}|${Date.now() + AUDIENCE_CLAIM_MINUTES * MS_PER_MINUTE}|${runId}`;
      await tx.goal.update({ data: { audienceClaimId: id }, where: { id: goalId } });

      return { claim: { evidence, hash, id, userId: goal.userId }, retired: false };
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
    analytics: { ...analytics, contentScope: "personal", distinctId: claim.userId, goalId },
  }).catch(async (error: unknown) => {
    await prisma.goal.updateMany({
      data: { audienceClaimId: null },
      where: { audienceClaimId: claim.id, id: goalId },
    });

    throw error;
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
  const plan = await prisma.plan.findUnique({ select: { id: true }, where: { goalId } });

  const saved = await writeLearnerChange(
    { lockPlanIds: plan ? [plan.id] : [], userId },
    async (tx) => {
      const goal = await findAudienceGoal(tx, goalId);

      if (!goal || goal.userId !== userId || goal.audienceChoice || goal.audienceClaimId !== id) {
        return unchanged(false);
      }

      const current = await readAudienceInputs({ goal, tx });

      if (current.hash !== hash) {
        await tx.goal.update({ data: { audienceClaimId: null }, where: { id: goalId } });
        return false;
      }

      await tx.goal.update({
        data: {
          audienceClaimId: null,
          audienceEvidenceHash: hash,
          audienceJudgedPractitioner: practitioner,
        },
        where: { id: goalId },
      });

      const built =
        goal.audienceBuildStartedAt || parsePlanGraph(goal.plan?.graph).skills.length > 0;

      const audience = practitioner ? "practitioner" : "general";

      if (goal.planRevealedAt && goal.plan && built) {
        await writeRevealedAudienceProposal({ audience, goal, hash, planId: goal.plan.id, tx });
      } else if (built) {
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

export async function offerSavedGoalAudience(goalId: string) {
  const plan = await prisma.plan.findUnique({
    select: { goal: { select: { userId: true } }, id: true },
    where: { goalId },
  });

  if (!plan) {
    return;
  }

  const { userId } = plan.goal;

  const changed = await writeLearnerChange({ lockPlanIds: [plan.id], userId }, async (tx) => {
    const goal = await findAudienceGoal(tx, goalId);

    if (
      !goal?.planRevealedAt ||
      goal.userId !== userId ||
      goal.audienceChoice ||
      !goal.audienceEvidenceHash ||
      goal.audienceJudgedPractitioner === null
    ) {
      return unchanged(false);
    }

    const { hash } = await readAudienceInputs({ goal, tx });

    if (hash !== goal.audienceEvidenceHash) {
      return unchanged(false);
    }

    const result = await writeRevealedAudienceProposal({
      audience: goal.audienceJudgedPractitioner ? "practitioner" : "general",
      goal,
      hash: goal.audienceEvidenceHash,
      planId: plan.id,
      tx,
    });

    return result !== null;
  });

  if (changed) {
    refreshAudience(userId);
  }
}
