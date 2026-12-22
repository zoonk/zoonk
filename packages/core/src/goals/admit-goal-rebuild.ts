import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, prisma } from "@zoonk/db";
import { type GoalAudienceChoice } from "@zoonk/db/enums";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import {
  type EntitlementViewer,
  getEntitlementViewerFor,
} from "../entitlements/_utils/entitlement-viewer";
import { claimGuestSpend } from "../entitlements/_utils/guest-spend-budget";
import { lockUsageForViewer } from "../entitlements/_utils/usage-lock";
import { claimUsageInWrite } from "../entitlements/claim-usage";
import { type UsageDecision, isRefusedUsage } from "../entitlements/contract";
import { getEstimatedCostMicros } from "../entitlements/limits";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import {
  type GoalRebuildFollowUp,
  getAudienceRebuildTarget,
  getCoveredRebuildTarget,
  goalRebuildGraphWasSaved,
  isRepairRebuild,
  toRebuildRefusal,
} from "./goal-rebuild-follow-up";

type RebuildWork = { audience?: GoalAudienceChoice; graphSaved: boolean } | "missing";

/**
 * A rebuild owed before the plan is revealed answers a question onboarding asked while the first
 * build ran ahead, so the goal's own admission covers the first one: its marker row is released, so
 * it takes nothing from the learner's allowance, and a guest's still comes out of the day all
 * guests share. Any later rebuild of
 * the goal, such as an answer changed back and forth, is paid for like one asked from the plan.
 * A rebuild staff owed to repair a plan takes nothing from anyone.
 */
async function claimRebuild({
  covered,
  goalId,
  organizationId,
  repair,
  transaction,
  viewer,
}: {
  covered: boolean;
  goalId: string;
  /** The company the goal started with, whose day a guest spends from. */
  organizationId: string | null;
  repair: boolean;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<UsageDecision> {
  if (repair) {
    return { status: "allowed" };
  }

  const costMicros = getEstimatedCostMicros({ generated: true, kind: "goal" });
  const coveredTarget = getCoveredRebuildTarget(goalId);
  const { userId } = viewer;

  await lockUsageForViewer({ transaction, userId });

  const coveredUsed =
    (await transaction.usageRecord.count({
      where: { kind: "assist", targetId: coveredTarget, userId },
    })) > 0;

  if (!covered || coveredUsed) {
    const { decision } = await claimUsageInWrite({
      costMicros,
      kind: "assist",
      subject: { goalId },
      targetId: randomUUID(),
      transaction,
      viewer,
    });

    return decision;
  }

  const now = new Date();

  if (
    viewer.isGuest &&
    !(await claimGuestSpend({ costMicros, now, organizationId, transaction }))
  ) {
    return { status: "signUpRequired" };
  }

  await transaction.usageRecord.create({
    data: {
      createdAt: now,
      guestSpendMicros: viewer.isGuest ? costMicros : 0,
      kind: "assist",
      releasedAt: now,
      targetId: coveredTarget,
      userId,
    },
  });

  return { status: "allowed" };
}

/** The rebuild run holds the goal's rebuild token. Its exact owed revision owns the admission. */
export async function admitGoalRebuild({
  followUp,
  goalId,
}: {
  followUp: GoalRebuildFollowUp;
  goalId: string;
}) {
  const where = {
    failedAt: null,
    id: followUp.id,
    key: goalId,
    kind: "rebuildGoalCurriculum" as const,
    revision: followUp.revision,
  };

  const row = await prisma.followUp.findUnique({ select: { userId: true }, where });

  if (!row) {
    return null;
  }

  const { userId } = row;

  const outcome = await writeLearnerChange<{ changed: boolean; work: RebuildWork | null }>(
    { userId },
    async (tx) => {
      const current = await tx.followUp.findUnique({ select: { input: true }, where });

      if (!current || !isJsonObject(current.input)) {
        return unchanged({ changed: false, work: null });
      }

      const { input } = current;

      const work = {
        audience: getAudienceRebuildTarget(input),
        graphSaved: goalRebuildGraphWasSaved(input),
      };

      if (work.graphSaved || input.admitted === true) {
        return unchanged({ changed: false, work });
      }

      const [goal, viewer] = await Promise.all([
        tx.goal.findUnique({
          select: { organizationId: true, planRevealedAt: true },
          where: { id: goalId, kind: { not: "explain" }, userId },
        }),
        getEntitlementViewerFor(userId, tx),
      ]);

      if (!goal) {
        return unchanged({ changed: false, work: "missing" });
      }

      const decision = viewer
        ? await claimRebuild({
            covered: goal.planRevealedAt === null,
            goalId,
            organizationId: goal.organizationId,
            repair: isRepairRebuild(input),
            transaction: tx,
            viewer,
          })
        : null;

      if (decision?.status !== "allowed") {
        const refused =
          viewer && decision && isRefusedUsage(decision) ? toRebuildRefusal(viewer) : null;

        await tx.followUp.update({
          data: { failedAt: new Date(), input: { ...input, ...(refused && { refused }) } },
          where,
        });

        return { changed: true, work: null };
      }

      await tx.followUp.update({ data: { input: { ...input, admitted: true } }, where });
      return { changed: true, work };
    },
  );

  if (outcome.changed) {
    revalidateCacheTags([
      getAllowanceCacheTag(userId),
      getGoalsCacheTag(userId),
      getLearnerModelCacheTag(userId),
    ]);
  }

  return outcome.work;
}
