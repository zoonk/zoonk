import "server-only";
import { type Goal, type TransactionClient, countRows, found, prisma } from "@zoonk/db";
import { type GoalAudienceChoice } from "@zoonk/db/enums";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";

export type GoalRebuildFollowUp = { id: string; revision: number };

export function getAudienceRebuildTarget(input: unknown): GoalAudienceChoice | undefined {
  const value = isJsonObject(input) ? input.audience : null;
  return value === "general" || value === "practitioner" ? value : undefined;
}

function goalRebuildKey(goal: Pick<Goal, "id" | "userId">) {
  return { key: goal.id, kind: "rebuildGoalCurriculum" as const, userId: goal.userId };
}

function includesOtherChanges(input: unknown): boolean {
  return !getAudienceRebuildTarget(input) || (isJsonObject(input) && input.otherChanges === true);
}

export function goalRebuildGraphWasSaved(input: unknown): boolean {
  return isJsonObject(input) && input.graphSaved === true;
}

/** The usage row that marks a goal's one rebuild its own admission covered. */
export function getCoveredRebuildTarget(goalId: string): string {
  return getHashedUuid(`rebuildGoalCurriculum:${goalId}`);
}

type RebuildRefusal = "limitReached" | "signUpRequired";

/** What admission's refusal asks of the learner: a guest makes an account, an account waits for a new day. */
export function toRebuildRefusal(viewer: { isGuest: boolean }): RebuildRefusal {
  return viewer.isGuest ? "signUpRequired" : "limitReached";
}

/** Null for a rebuild admission didn't refuse, such as one whose run broke. */
export function getGoalRebuildRefusal(input: unknown): RebuildRefusal | null {
  const refused = isJsonObject(input) ? input.refused : null;
  return refused === "limitReached" || refused === "signUpRequired" ? refused : null;
}

export async function readGoalRebuildRequest({
  db,
  goal,
}: {
  db: TransactionClient;
  goal: Pick<Goal, "id" | "userId">;
}) {
  const owed = await db.orm.public.FollowUp.where(goalRebuildKey(goal))
    .select("failedAt", "input")
    .first();

  if (!owed || goalRebuildGraphWasSaved(owed.input)) {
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
    await found(db.orm.public.FollowUp.where(goalRebuildKey(goal)).deleteAll());
  }

  return audience !== undefined;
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
      const owed = await tx.orm.public.FollowUp.where(where).first();

      if (!owed || !owed.failedAt) {
        return unchanged(owed ? { id: owed.id, revision: owed.revision } : null);
      }

      await oweRebuild({
        audience: getAudienceRebuildTarget(owed.input),
        db: tx,
        goal,
        otherChanges: includesOtherChanges(owed.input),
      });

      const retried = await tx.orm.public.FollowUp.where(where).firstOrThrow();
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
    (await countRows(
      db.orm.public.FollowUp.where({
        failedAt: null,
        id: followUp.id,
        key: goalId,
        kind: "rebuildGoalCurriculum",
        revision: followUp.revision,
      }),
    )) > 0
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
  await db.orm.public.FollowUp.where({
    id: followUp.id,
    key: goalId,
    kind: "rebuildGoalCurriculum",
    revision: followUp.revision,
  }).updateAndCount({ input: { ...(audience && { audience }), goalId, graphSaved: true } });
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
    prisma.orm.public.FollowUp.where({ id: followUp.id }).first(),
    prisma.orm.public.Plan.where({ goalId }).select("id").first(),
  ]);

  if (!row || row.kind !== "rebuildGoalCurriculum" || row.key !== goalId) {
    return;
  }

  const changed = await writeLearnerChange(
    { lockPlanIds: plan ? [plan.id] : [], userId: row.userId },
    async (tx) => {
      const current = await tx.orm.public.FollowUp.where({ id: row.id }).first();

      if (current?.revision !== followUp.revision) {
        return unchanged(false);
      }

      const saved = plan
        ? await tx.orm.public.Plan.where({ id: plan.id })
            .select("id")
            .include("goal", (goal) => goal.select("generationRunId", "planRevealedAt"))
            .first()
        : null;

      const failedAt = new Date();
      const ownFailure = failed && saved?.goal?.generationRunId === generationId;

      if (ownFailure && saved?.goal?.planRevealedAt === null) {
        await tx.orm.public.Plan.where({ goalId }).updateAndCount({ buildFailedAt: failedAt });
      }

      const graphSaved = goalRebuildGraphWasSaved(current.input);

      if (ownFailure && !graphSaved) {
        await found(tx.orm.public.FollowUp.where({ id: row.id }).updateAll({ failedAt }));

        // A run that broke before its graph gave the learner nothing, so its retry is covered again.
        await tx.orm.public.UsageRecord.where({
          kind: "assist",
          targetId: getCoveredRebuildTarget(goalId),
          userId: row.userId,
        }).deleteAndCount();
      } else {
        await tx.orm.public.FollowUp.where({
          id: row.id,
          revision: followUp.revision,
        }).deleteAndCount();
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
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .select("researchRunId", "userId")
    .first();

  if (!goal) {
    return { owed: false, runId: null };
  }

  const owed = await countRows(
    prisma.orm.public.FollowUp.where({
      failedAt: null,
      key: goalId,
      kind: "researchGoal",
      userId: goal.userId,
    }),
  );

  return { owed: owed > 0, runId: goal.researchRunId };
}
