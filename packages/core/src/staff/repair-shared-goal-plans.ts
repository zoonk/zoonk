import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { readClarifications } from "../goals/goal-clarifications";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { parsePlanGraph } from "../plans/path/plan-state";
import { isClassTest } from "../view-models/onboarding/onboarding-steps";
import { getRepairActor } from "./_utils/repair-actor";

export type SharedGoalPlansRepair =
  | { status: "forbidden" | "missingScope" | "unauthorized" }
  | {
      status: "ready";
      /** Each goal whose plan only a class test or onboarding's answered questions made private. */
      goals: { goalId: string; privateSkills: number }[];
      /** Rebuilds this call asked for; a goal already waiting on one isn't asked again. */
      queued: number;
    };

/**
 * Class tests and goals with answered onboarding questions used to make every skill, lesson and course of
 * their plan private. This lists those goals with no material of the learner's own, or the one of
 * `goalId`. Applying needs the repair scope and rebuilds each plan under the release's scope rule,
 * as staff work: no run or retry of it takes from the learner's allowance. A rebuilt plan whose
 * subject is general teaches in shared courses and isn't listed again; one the classifier still
 * finds private stays listed. The old private rows stay the learner's, with the answers they hold.
 */
function askRebuild({ id, userId }: { id: string; userId: string }): Promise<boolean> {
  return writeLearnerChange({ userId }, async (tx) => {
    const pending = await tx.followUp.count({
      where: { failedAt: null, key: id, kind: "rebuildGoalCurriculum", userId },
    });

    if (pending > 0) {
      return unchanged(false);
    }

    await oweFollowUps({
      db: tx,
      followUps: [{ input: { goalId: id, staffRepair: true }, kind: "rebuildGoalCurriculum" }],
      userId,
    });

    return true;
  });
}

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
    select: {
      details: true,
      id: true,
      onboardingDraft: { select: { clarifications: true } },
      plan: { select: { graph: true } },
      userId: true,
    },
    where: {
      goalSources: { none: { origin: "upload" } },
      id: goalId,
      kind: { in: ["exam", "learn"] },
      primaryCourse: { visibility: "private" },
    },
  });

  const owed = candidates.filter(({ details, onboardingDraft }) => {
    const said = isJsonObject(details) ? details : {};
    return isClassTest(said) || readClarifications(onboardingDraft?.clarifications).length > 0;
  });

  const goals = await Promise.all(
    owed.map(async (goal) => ({
      goalId: goal.id,
      privateSkills: await prisma.skill.count({
        where: {
          id: { in: parsePlanGraph(goal.plan?.graph).skills.map(({ skillId }) => skillId) },
          visibility: "private",
        },
      }),
    })),
  );

  const asked = apply ? await Promise.all(owed.map((goal) => askRebuild(goal))) : [];
  const queued = asked.filter(Boolean).length;

  audit({ apply, goals: goals.length, queued, status: "ready" });

  return { goals, queued, status: "ready" };
}
