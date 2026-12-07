import "server-only";
import { DbNull, type TransactionClient, prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { goalOpeningSkillSchema } from "../library/curriculum/opening-graph";
import { parsePlanGraph } from "../plans/planner/plan-state";
import { getGoalRepairActor } from "./_utils/goal-repair-actor";

type Repairable = { builtOn: string[]; status: "applied" | "owed" | "preview" | "unchanged" };

export type GoalOpeningRepairResult =
  | { status: "forbidden" | "missingScope" | "notFound" | "unauthorized" }
  | Repairable;

async function findOpeningGoal({ db, goalId }: { db: TransactionClient; goalId: string }) {
  const goal = await db.goal.findFirst({
    select: { openingSkill: true, plan: { select: { graph: true } }, userId: true },
    where: { id: goalId, kind: "learn", status: "active" },
  });

  const opening = goalOpeningSkillSchema.safeParse(goal?.openingSkill).data?.skill.id;
  const graph = goal?.plan ? parsePlanGraph(goal.plan.graph) : null;
  const skillIds = graph?.skills.map((skill) => skill.skillId) ?? [];
  const at = opening ? skillIds.indexOf(opening) : -1;

  if (!goal || !opening || at === -1) {
    return null;
  }

  const [needs, owed] = await Promise.all([
    db.skillPrerequisite.findMany({
      orderBy: { prerequisiteId: "asc" },
      select: { prerequisiteId: true },
      where: { prerequisiteId: { in: skillIds.slice(at + 1) }, skillId: opening },
    }),
    db.followUp.count({
      where: { failedAt: null, key: goalId, kind: "rebuildGoalCurriculum", userId: goal.userId },
    }),
  ]);

  return { builtOn: needs.map((need) => need.prerequisiteId), owed: owed > 0, userId: goal.userId };
}

function toStatus(found: { builtOn: readonly string[]; owed: boolean }): Repairable["status"] {
  if (found.builtOn.length === 0) {
    return "unchanged";
  }

  return found.owed ? "owed" : "preview";
}

/**
 * Owes the rebuild of an active learn goal whose graph was built to open with its first skill
 * ahead of skills that skill builds on, for a release repair by a staff login. Applying clears the
 * saved opening, so the rebuild writes the path without a forced start and teaches those first. The
 * rebuild keeps finished lessons. A preview writes nothing; applying needs the repair scope.
 */
export async function repairGoalOpening({
  apply,
  goalId,
}: {
  apply: boolean;
  goalId: string;
}): Promise<GoalOpeningRepairResult> {
  const { actor, audit } = await getGoalRepairActor({
    apply,
    event: "staff.goal-opening-repair",
    goalId,
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const found = await findOpeningGoal({ db: prisma, goalId });

  if (!found) {
    return { status: "notFound" };
  }

  const { builtOn } = found;
  const status = toStatus(found);

  if (status !== "preview" || !apply) {
    audit({ builtOn, learnerId: found.userId, status });
    return { builtOn, status };
  }

  const result = await writeLearnerChange<Repairable, Repairable | null>(
    { goalIds: [goalId], planInputs: true, userId: found.userId },
    async (tx) => {
      const current = await findOpeningGoal({ db: tx, goalId });

      if (!current || toStatus(current) !== "preview") {
        return unchanged(current && { builtOn: current.builtOn, status: toStatus(current) });
      }

      // A rebuild otherwise starts again from the saved opening, so it would open the same way.
      await tx.goal.update({
        data: { openingLessonId: null, openingSkill: DbNull },
        where: { id: goalId },
      });

      await oweFollowUps({
        db: tx,
        followUps: [{ input: { goalId }, kind: "rebuildGoalCurriculum" }],
        userId: current.userId,
      });

      return { builtOn: current.builtOn, status: "applied" };
    },
  );

  if (!result) {
    return { status: "notFound" };
  }

  audit({ learnerId: found.userId, ...result });

  if (result.status === "applied") {
    revalidateCacheTags([getGoalsCacheTag(found.userId)]);
  }

  return result;
}
