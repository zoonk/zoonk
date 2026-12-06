import "server-only";
import { randomUUID } from "node:crypto";
import {
  type PractitionerAudienceParams,
  judgePractitionerAudience,
} from "@zoonk/ai/tasks/profile/practitioner-audience";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { getEntitlementViewerFor } from "../entitlements/_utils/entitlement-viewer";
import { claimAssistInWrite } from "../entitlements/claim-usage";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getBuiltAudience, readOwedAudience } from "../plans/_utils/audience-change";
import { parsePlanGraph } from "../plans/planner/plan-state";
import {
  type AudienceEvidence,
  findAudienceGoal,
  readAudienceInputs,
} from "./_utils/goal-audience-evidence";
import { writeRevealedAudienceProposal } from "./_utils/goal-audience-proposal";

type AudienceClaim = { evidence: AudienceEvidence; hash: string; id: string; userId: string };

async function claimGoalAudience(goalId: string): Promise<AudienceClaim | null> {
  const owner = await prisma.goal.findUnique({ select: { userId: true }, where: { id: goalId } });

  if (!owner) {
    return null;
  }

  return writeLearnerChange<AudienceClaim | null>({ userId: owner.userId }, async (tx) => {
    const goal = await findAudienceGoal(tx, goalId);

    if (!goal || goal.userId !== owner.userId || goal.audienceChoice) {
      return unchanged(null);
    }

    const { evidence, hash } = await readAudienceInputs({ goal, tx });

    if (!evidence || !hash || goal.audienceEvidenceHash === hash) {
      return unchanged(null);
    }

    const viewer = await getEntitlementViewerFor(goal.userId, tx);
    const usage = viewer ? await claimAssistInWrite({ transaction: tx, viewer }) : null;

    if (usage?.status !== "allowed") {
      return unchanged(null);
    }

    const id = randomUUID();

    await tx.goal.update({
      data: {
        audienceClaimId: id,
        audienceEvidenceHash: hash,
        audienceJudgedAt: null,
        audienceJudgedPractitioner: null,
      },
      where: { id: goalId },
    });

    return { evidence, hash, id, userId: goal.userId };
  });
}

export async function judgeGoalAudience({
  analytics,
  goalId,
}: {
  analytics?: PractitionerAudienceParams["analytics"];
  goalId: string;
}) {
  const claim = await claimGoalAudience(goalId);

  if (!claim) {
    return null;
  }

  revalidateCacheTags([getAllowanceCacheTag(claim.userId)]);

  const { data } = await judgePractitionerAudience({
    ...claim.evidence,
    analytics: { ...analytics, contentScope: "personal", distinctId: claim.userId, goalId },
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

      if (
        !goal ||
        goal.userId !== userId ||
        goal.audienceChoice ||
        goal.audienceClaimId !== id ||
        goal.audienceEvidenceHash !== hash
      ) {
        return unchanged(false);
      }

      const current = await readAudienceInputs({ goal, tx });

      if (current.hash !== hash) {
        return unchanged(false);
      }

      await tx.goal.update({
        data: {
          audienceClaimId: null,
          audienceJudgedAt: new Date(),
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
        const owed = await readOwedAudience({ db: tx, goal });

        if (getBuiltAudience(goal) === audience) {
          if (owed && owed !== audience) {
            await tx.followUp.deleteMany({
              where: { key: goalId, kind: "rebuildGoalCurriculum", userId },
            });
          }
        } else if (owed !== audience) {
          await oweFollowUps({
            db: tx,
            followUps: [{ input: { audience, goalId }, kind: "rebuildGoalCurriculum" }],
            userId,
          });
        }
      }

      return true;
    },
  );

  if (saved) {
    revalidateCacheTags([getGoalsCacheTag(userId), getLearnerModelCacheTag(userId)]);
  }
}
