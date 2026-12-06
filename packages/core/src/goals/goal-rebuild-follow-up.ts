import "server-only";
import { randomUUID } from "node:crypto";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { type GoalAudienceChoice } from "@zoonk/db/enums";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { getEntitlementViewerFor } from "../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../entitlements/claim-usage";
import { getEstimatedCostMicros } from "../entitlements/limits";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";

export type GoalRebuildFollowUp = { id: string; revision: number };

export function getAudienceRebuildTarget(input: unknown): GoalAudienceChoice | undefined {
  const value = isJsonObject(input) ? input.audience : null;
  return value === "general" || value === "practitioner" ? value : undefined;
}

function goalRebuildKey(goal: Pick<Goal, "id" | "userId">) {
  return {
    userKindKey: { key: goal.id, kind: "rebuildGoalCurriculum" as const, userId: goal.userId },
  };
}

function includesOtherChanges(input: unknown): boolean {
  return !getAudienceRebuildTarget(input) || (isJsonObject(input) && input.otherChanges === true);
}

function graphWasSaved(input: unknown): boolean {
  return isJsonObject(input) && input.graphSaved === true;
}

export async function readGoalRebuildRequest({
  db,
  goal,
}: {
  db: TransactionClient;
  goal: Pick<Goal, "id" | "userId">;
}) {
  const owed = await db.followUp.findUnique({
    select: { failedAt: true, input: true },
    where: goalRebuildKey(goal),
  });

  if (!owed || graphWasSaved(owed.input)) {
    return null;
  }

  return {
    audience: getAudienceRebuildTarget(owed.input),
    failed: owed.failedAt !== null,
    otherChanges: includesOtherChanges(owed.input),
  };
}

async function oweRebuild({
  audience,
  otherChanges,
  db,
  goal,
}: {
  audience?: GoalAudienceChoice;
  otherChanges: boolean;
  db: TransactionClient;
  goal: Pick<Goal, "id" | "userId">;
}): Promise<void> {
  await oweFollowUps({
    db,
    followUps: [
      {
        input: {
          ...(audience && { audience, ...(otherChanges && { otherChanges: true as const }) }),
          goalId: goal.id,
        },
        kind: "rebuildGoalCurriculum",
      },
    ],
    userId: goal.userId,
  });
}

export async function oweGoalCurriculumRebuild({
  db,
  goal,
}: {
  db: TransactionClient;
  goal: Pick<Goal, "id" | "userId">;
}): Promise<void> {
  const pending = await readGoalRebuildRequest({ db, goal });
  await oweRebuild({ audience: pending?.audience, db, goal, otherChanges: true });
}

/** Runs under the learner lock. Clearing the audience keeps rebuilds owed for other changes. */
export async function setGoalRebuildAudience({
  audience,
  db,
  goal,
}: {
  audience?: GoalAudienceChoice;
  db: TransactionClient;
  goal: Pick<Goal, "id" | "userId">;
}): Promise<boolean> {
  const pending = await readGoalRebuildRequest({ db, goal });

  if (audience === pending?.audience && !(audience && pending?.failed)) {
    return false;
  }

  if (audience || pending?.otherChanges) {
    await oweRebuild({ audience, db, goal, otherChanges: pending?.otherChanges ?? false });
  } else {
    await db.followUp.delete({ where: goalRebuildKey(goal) });
  }

  return audience !== undefined;
}

type RebuildWork = { audience?: GoalAudienceChoice; graphSaved: boolean };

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
      const work = { audience: getAudienceRebuildTarget(input), graphSaved: graphWasSaved(input) };

      if (work.graphSaved || input.admitted === true) {
        return unchanged({ changed: false, work });
      }

      const viewer = await getEntitlementViewerFor(userId, tx);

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

/** Internal: generation admission checked this goal's owner. Retries share one active ask. */
export async function requestGoalRebuild(goal: Goal): Promise<GoalRebuildFollowUp | null> {
  if (goal.kind === "explain") {
    return null;
  }

  const result = await writeLearnerChange<GoalRebuildFollowUp | null>(
    { userId: goal.userId },
    async (tx) => {
      const where = goalRebuildKey(goal);
      const owed = await tx.followUp.findUnique({ where });

      if (!owed || !owed.failedAt) {
        return unchanged(owed ? { id: owed.id, revision: owed.revision } : null);
      }

      await oweRebuild({
        audience: getAudienceRebuildTarget(owed.input),
        db: tx,
        goal,
        otherChanges: includesOtherChanges(owed.input),
      });

      const retried = await tx.followUp.findUniqueOrThrow({ where });
      return { id: retried.id, revision: retried.revision };
    },
  );

  if (result) {
    revalidateCacheTags([getGoalsCacheTag(goal.userId), getLearnerModelCacheTag(goal.userId)]);
  }

  return result;
}

/** False once the ask was done, failed or replaced by a newer one, so its run has nothing to do. */
export async function isGoalRebuildOwed({
  db = prisma,
  followUp,
  goalId,
}: {
  db?: TransactionClient;
  followUp: GoalRebuildFollowUp;
  goalId: string;
}): Promise<boolean> {
  return (
    (await db.followUp.count({
      where: {
        failedAt: null,
        id: followUp.id,
        key: goalId,
        kind: "rebuildGoalCurriculum",
        revision: followUp.revision,
      },
    })) > 0
  );
}

/** A newer ask replaces the input, so only this revision can claim its own saved graph. */
export async function recordGoalRebuildSaved({
  audience,
  db = prisma,
  followUp,
  goalId,
}: {
  audience?: GoalAudienceChoice;
  db?: TransactionClient;
  followUp: GoalRebuildFollowUp;
  goalId: string;
}): Promise<void> {
  await db.followUp.updateMany({
    data: { input: { ...(audience && { audience }), goalId, graphSaved: true } },
    where: {
      id: followUp.id,
      key: goalId,
      kind: "rebuildGoalCurriculum",
      revision: followUp.revision,
    },
  });
}

/** Internal workflow bridge: terminal cleanup is guarded by the ask's exact revision and run. */
export async function finishGoalRebuild({
  failed,
  followUp,
  generationId,
  goalId,
}: {
  failed: boolean;
  followUp: GoalRebuildFollowUp;
  generationId: string;
  goalId: string;
}): Promise<void> {
  const [row, plan] = await Promise.all([
    prisma.followUp.findUnique({ where: { id: followUp.id } }),
    prisma.plan.findUnique({ select: { id: true }, where: { goalId } }),
  ]);

  if (!row || row.kind !== "rebuildGoalCurriculum" || row.key !== goalId) {
    return;
  }

  const changed = await writeLearnerChange(
    { lockPlanIds: plan ? [plan.id] : [], userId: row.userId },
    async (tx) => {
      const current = await tx.followUp.findUnique({ where: { id: row.id } });

      if (current?.revision !== followUp.revision) {
        return unchanged(false);
      }

      const saved = plan
        ? await tx.plan.findUnique({
            select: { goal: { select: { generationRunId: true, planRevealedAt: true } } },
            where: { id: plan.id },
          })
        : null;

      const failedAt = new Date();
      const ownFailure = failed && saved?.goal.generationRunId === generationId;

      if (ownFailure && saved.goal.planRevealedAt === null) {
        await tx.plan.updateMany({ data: { buildFailedAt: failedAt }, where: { goalId } });
      }

      const graphSaved = graphWasSaved(current.input);

      if (ownFailure && !graphSaved) {
        await tx.followUp.update({ data: { failedAt }, where: { id: row.id } });
      } else {
        await tx.followUp.deleteMany({ where: { id: row.id, revision: followUp.revision } });
      }

      return true;
    },
  );

  if (changed) {
    revalidateCacheTags([getGoalsCacheTag(row.userId), getLearnerModelCacheTag(row.userId)]);
  }
}

/**
 * Internal: the research a rebuild should read first, while its start is still owed or its run is
 * the goal's latest. `runId` is null when only the start is owed.
 */
export async function findGoalResearch(
  goalId: string,
): Promise<{ owed: boolean; runId: string | null }> {
  const goal = await prisma.goal.findUnique({
    select: { researchRunId: true, userId: true },
    where: { id: goalId },
  });

  if (!goal) {
    return { owed: false, runId: null };
  }

  const owed = await prisma.followUp.count({
    where: { failedAt: null, key: goalId, kind: "researchGoal", userId: goal.userId },
  });

  return { owed: owed > 0, runId: goal.researchRunId };
}
