import "server-only";
import {
  type Filter,
  type Goal,
  type TransactionClient,
  db,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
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
  return {
    key: goal.id,
    kind: "rebuildGoalCurriculum",
    userId: goal.userId,
  } satisfies Filter<"followUps">;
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

/** Where that row moves when its rebuild breaks: later ones before the reveal pay for a build. */
export function getBrokenRebuildTarget(goalId: string): string {
  return getHashedUuid(`brokenRebuildGoalCurriculum:${goalId}`);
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
  db: client,
  goal,
}: {
  db: TransactionClient;
  goal: Pick<Goal, "id" | "userId">;
}) {
  const owed = await client.query.followUps.findFirst({
    columns: { failedAt: true, input: true },
    where: goalRebuildKey(goal),
  });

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
  db: client,
  goal,
  unasked,
}: {
  audience?: GoalAudienceChoice;
  otherChanges: boolean;
  db: TransactionClient;
  goal: Pick<Goal, "id" | "userId">;
  unasked?: boolean;
}): Promise<void> {
  await oweFollowUps({
    db: client,
    followUps: [
      {
        input: {
          ...(audience && { audience, ...(otherChanges && { otherChanges: true as const }) }),
          goalId: goal.id,
          ...(unasked && { unasked: true as const }),
        },
        kind: "rebuildGoalCurriculum",
      },
    ],
    userId: goal.userId,
  });
}

export async function oweGoalCurriculumRebuild({
  db: client,
  goal,
  unasked,
}: {
  db: TransactionClient;
  goal: Pick<Goal, "id" | "userId">;
  /** The learner didn't ask for it, such as when staff merge two notices, so it costs them nothing. */
  unasked?: true;
}): Promise<void> {
  const pending = await readGoalRebuildRequest({ db: client, goal });

  await oweRebuild({ audience: pending?.audience, db: client, goal, otherChanges: true, unasked });
}

/** Runs under the learner lock. Clearing the audience keeps rebuilds owed for other changes. */
export async function setGoalRebuildAudience({
  audience,
  db: client,
  goal,
}: {
  audience?: GoalAudienceChoice;
  db: TransactionClient;
  goal: Pick<Goal, "id" | "userId">;
}): Promise<boolean> {
  const pending = await readGoalRebuildRequest({ db: client, goal });

  if (audience === pending?.audience && !(audience && pending?.failed)) {
    return false;
  }

  if (audience || pending?.otherChanges) {
    await oweRebuild({ audience, db: client, goal, otherChanges: pending?.otherChanges ?? false });
  } else {
    foundRow(
      await client
        .delete(tables.followUps)
        .where(matching.followUps(goalRebuildKey(goal)))
        .returning({ id: tables.followUps.id }),
    );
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
      const owed = await tx.query.followUps.findFirst({ where });

      if (!owed || !owed.failedAt) {
        return unchanged(owed ? { id: owed.id, revision: owed.revision } : null);
      }

      await oweRebuild({
        audience: getAudienceRebuildTarget(owed.input),
        db: tx,
        goal,
        otherChanges: includesOtherChanges(owed.input),
        unasked: isJsonObject(owed.input) && owed.input.unasked === true,
      });

      const retried = foundRow(await tx.query.followUps.findFirst({ where }));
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
  db: client = db,
  followUp,
  goalId,
}: {
  db?: TransactionClient;
  followUp: GoalRebuildFollowUp;
  goalId: string;
}): Promise<boolean> {
  return (
    (await client.$count(
      tables.followUps,
      matching.followUps({
        failedAt: { isNull: true },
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
  db: client = db,
  followUp,
  goalId,
}: {
  audience?: GoalAudienceChoice;
  db?: TransactionClient;
  followUp: GoalRebuildFollowUp;
  goalId: string;
}): Promise<void> {
  await client
    .update(tables.followUps)
    .set({ input: { ...(audience && { audience }), goalId, graphSaved: true } })
    .where(
      matching.followUps({
        id: followUp.id,
        key: goalId,
        kind: "rebuildGoalCurriculum",
        revision: followUp.revision,
      }),
    );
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
    db.query.followUps.findFirst({ where: { id: followUp.id } }),
    db.query.plans.findFirst({ columns: { id: true }, where: { goalId } }),
  ]);

  if (!row || row.kind !== "rebuildGoalCurriculum" || row.key !== goalId) {
    return;
  }

  const changed = await writeLearnerChange(
    { lockPlanIds: plan ? [plan.id] : [], userId: row.userId },
    async (tx) => {
      const current = await tx.query.followUps.findFirst({ where: { id: row.id } });

      if (current?.revision !== followUp.revision) {
        return unchanged(false);
      }

      const saved = plan
        ? await tx.query.plans.findFirst({
            columns: {},
            where: { id: plan.id },
            with: { goal: { columns: { generationRunId: true, planRevealedAt: true } } },
          })
        : null;

      const failedAt = new Date();
      const ownFailure = failed && saved?.goal.generationRunId === generationId;

      if (ownFailure && saved.goal.planRevealedAt === null) {
        await tx
          .update(tables.plans)
          .set({ buildFailedAt: failedAt })
          .where(eq(tables.plans.goalId, goalId));
      }

      const graphSaved = goalRebuildGraphWasSaved(current.input);

      if (ownFailure && !graphSaved) {
        foundRow(
          await tx
            .update(tables.followUps)
            .set({ failedAt })
            .where(eq(tables.followUps.id, row.id))
            .returning({ id: tables.followUps.id }),
        );

        await tx
          .update(tables.usageRecords)
          .set({ targetId: getBrokenRebuildTarget(goalId) })
          .where(
            matching.usageRecords({
              kind: "assist",
              targetId: getCoveredRebuildTarget(goalId),
              userId: row.userId,
            }),
          );
      } else {
        await tx
          .delete(tables.followUps)
          .where(matching.followUps({ id: row.id, revision: followUp.revision }));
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
  const goal = await db.query.goals.findFirst({
    columns: { researchRunId: true, userId: true },
    where: { id: goalId },
  });

  if (!goal) {
    return { owed: false, runId: null };
  }

  const owed = await db.$count(
    tables.followUps,
    matching.followUps({
      failedAt: { isNull: true },
      key: goalId,
      kind: "researchGoal",
      userId: goal.userId,
    }),
  );

  return { owed: owed > 0, runId: goal.researchRunId };
}
