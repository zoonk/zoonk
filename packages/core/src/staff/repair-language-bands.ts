import "server-only";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type CourseLevel, type TransactionClient, prisma } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { loadMissingGraphBands } from "../language/aims/stored-graph-bands";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { parsePlanGraph } from "../plans/planner/plan-state";
import { getStaffActor } from "./get-staff-actor";

export type LanguageBandsRepairResult =
  | { status: "forbidden" | "missingScope" | "notFound" | "unauthorized" }
  | { missing: CourseLevel[]; status: "applied" | "owed" | "preview" | "unchanged" };

async function findLanguageGoal({ db, goalId }: { db: TransactionClient; goalId: string }) {
  const goal = await db.goal.findFirst({
    select: { plan: { select: { graph: true } }, userId: true },
    where: { id: goalId, kind: "language", status: "active" },
  });

  // A plan with no skills yet is still waiting for its first build, which writes every band.
  if (!goal?.plan || parsePlanGraph(goal.plan.graph).skills.length === 0) {
    return null;
  }

  const [missing, owed] = await Promise.all([
    loadMissingGraphBands({ db, graph: goal.plan.graph }),
    db.followUp.count({
      where: { failedAt: null, key: goalId, kind: "rebuildGoalCurriculum", userId: goal.userId },
    }),
  ]);

  return { missing, owed: owed > 0, userId: goal.userId };
}

/**
 * Owes the rebuild of an active language goal whose graph was written before every band had
 * situations, for a release repair by a staff login, so the rebuild writes the bands it lacks.
 * The rebuild keeps finished lessons. A preview writes nothing; applying needs the repair scope.
 */
export async function repairLanguageBands({
  apply,
  goalId,
}: {
  apply: boolean;
  goalId: string;
}): Promise<LanguageBandsRepairResult> {
  const actor = await getStaffActor(apply ? STAFF_REPAIR_SCOPE : undefined);
  const identified = "userId" in actor ? actor : null;

  const audit = (fields: object) =>
    logInfo(
      JSON.stringify({
        actorUserId: identified?.userId ?? null,
        clientId: identified?.clientId ?? null,
        event: "staff.language-bands-repair",
        goalId,
        ...fields,
      }),
    );

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const found = await findLanguageGoal({ db: prisma, goalId });

  if (!found) {
    return { status: "notFound" };
  }

  const { missing } = found;

  if (missing.length === 0 || found.owed) {
    return { missing, status: missing.length === 0 ? "unchanged" : "owed" };
  }

  if (!apply) {
    audit({ learnerId: found.userId, missing, status: "preview" });
    return { missing, status: "preview" };
  }

  const result = await writeLearnerChange<
    { missing: CourseLevel[]; status: "applied" },
    { missing: CourseLevel[]; status: "owed" | "unchanged" } | null
  >({ goalIds: [goalId], planInputs: true, userId: found.userId }, async (tx) => {
    const current = await findLanguageGoal({ db: tx, goalId });

    if (!current) {
      return unchanged(null);
    }

    if (current.missing.length === 0 || current.owed) {
      return unchanged({
        missing: current.missing,
        status: current.missing.length === 0 ? "unchanged" : "owed",
      });
    }

    await oweFollowUps({
      db: tx,
      followUps: [{ input: { goalId }, kind: "rebuildGoalCurriculum" }],
      userId: current.userId,
    });

    return { missing: current.missing, status: "applied" };
  });

  if (!result) {
    return { status: "notFound" };
  }

  audit({ learnerId: found.userId, ...result });

  if (result.status === "applied") {
    revalidateCacheTags([getGoalsCacheTag(found.userId)]);
  }

  return result;
}
