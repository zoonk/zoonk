import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { type GoalAudienceChoice } from "@zoonk/db/enums";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { getEntitlementViewerFor } from "../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../entitlements/claim-usage";
import { getEstimatedCostMicros } from "../entitlements/limits";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import {
  type GoalRebuildFollowUp,
  getAudienceRebuildTarget,
  goalRebuildGraphWasSaved,
} from "./goal-rebuild-follow-up";

type RebuildWork = { audience?: GoalAudienceChoice; graphSaved: boolean } | "missing";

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
          select: { id: true },
          where: { id: goalId, kind: { not: "explain" }, userId },
        }),
        getEntitlementViewerFor(userId, tx),
      ]);

      if (!goal) {
        return unchanged({ changed: false, work: "missing" });
      }

      const usage = viewer
        ? await claimUsageInWrite({
            costMicros: getEstimatedCostMicros({ generated: true, kind: "goal" }),
            kind: "assist",
            targetId: randomUUID(),
            transaction: tx,
            viewer,
          })
        : null;

      if (usage?.decision.status !== "allowed") {
        await tx.followUp.update({ data: { failedAt: new Date() }, where });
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
