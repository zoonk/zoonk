import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getFollowUps, isClassTest } from "../view-models/onboarding/onboarding-steps";
import { getRepairActor } from "./_utils/repair-actor";

export type SharedGoalPlansRepair =
  | { status: "forbidden" | "missingScope" | "unauthorized" }
  | {
      status: "ready";
      /** Each goal whose plan only a class test or follow-up answers made private. */
      goals: { goalId: string; privateSkills: number }[];
      rebuilt: number;
    };

/**
 * Class tests and goals with follow-up answers used to make every skill, lesson and course of
 * their plan private. This lists those goals with no material of the learner's own, or the one of
 * `goalId`. Applying needs the repair scope and rebuilds each plan under the release's scope rule,
 * as admitted work: it takes nothing from the learner's allowance. A rebuilt plan teaches in shared
 * courses, so running it again finds nothing left. The old private rows stay the learner's, with
 * the answers they hold.
 */
export async function repairSharedGoalPlans({
  apply,
  goalId,
}: {
  apply: boolean;
  goalId?: string;
}): Promise<SharedGoalPlansRepair> {
  const { actor, audit } = await getRepairActor({
    apply,
    event: "staff.shared-goal-plans-repair",
    target: { goalId: goalId ?? null },
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const candidates = await prisma.goal.findMany({
    orderBy: { id: "asc" },
    select: { details: true, id: true, userId: true },
    where: {
      goalSources: { none: { origin: "upload" } },
      id: goalId,
      kind: { in: ["exam", "learn"] },
      primaryCourse: { visibility: "private" },
    },
  });

  const owed = candidates.filter(({ details }) => {
    const said = isJsonObject(details) ? details : {};
    return isClassTest(said) || getFollowUps(said).length > 0;
  });

  const goals = await Promise.all(
    owed.map(async (goal) => ({
      goalId: goal.id,
      privateSkills: await prisma.skill.count({ where: { ownerId: goal.userId } }),
    })),
  );

  if (apply) {
    await Promise.all(
      owed.map(({ id, userId }) =>
        writeLearnerChange({ userId }, (tx) =>
          oweFollowUps({
            db: tx,
            followUps: [{ input: { admitted: true, goalId: id }, kind: "rebuildGoalCurriculum" }],
            userId,
          }),
        ),
      ),
    );
  }

  const rebuilt = apply ? owed.length : 0;
  audit({ apply, goals: goals.length, rebuilt, status: "ready" });

  return { goals, rebuilt, status: "ready" };
}
