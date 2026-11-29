import "server-only";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { DbNull, type TransactionClient, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { logInfo } from "@zoonk/utils/logger";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { type GoalBreadth, readBreadth } from "../goals/goal-breadth";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getStaffActor } from "./get-staff-actor";

export type GoalBreadthRepairResult =
  | { status: "forbidden" | "missingScope" | "notFound" | "unauthorized" }
  | { after: GoalBreadth; before: GoalBreadth; status: "applied" | "preview" | "unchanged" };

/** A goal started from a course follows that course, whatever its breadth. */
async function findLearnGoal({ db, goalId }: { db: TransactionClient; goalId: string }) {
  const goal = await db.goal.findFirst({
    select: { details: true, id: true, sourceCourseId: true, userId: true },
    where: { id: goalId, kind: "learn", status: "active" },
  });

  const details = isJsonObject(goal?.details) ? goal.details : {};

  if (!goal || goal.sourceCourseId || details.courseStart) {
    return null;
  }

  return { breadth: readBreadth(details.breadth) ?? "field", details, userId: goal.userId };
}

/**
 * Sets how much an active learn goal asks for, for a release repair by a staff login, and owes the
 * rebuild that follows, so a goal read as bounded gets a plan that starts on what it asks. The
 * rebuild keeps finished lessons. A preview writes nothing; applying needs the repair scope.
 */
export async function repairGoalBreadth({
  apply,
  breadth,
  goalId,
}: {
  apply: boolean;
  breadth: GoalBreadth;
  goalId: string;
}): Promise<GoalBreadthRepairResult> {
  const actor = await getStaffActor(apply ? STAFF_REPAIR_SCOPE : undefined);
  const identified = "userId" in actor ? actor : null;

  const audit = (fields: object) =>
    logInfo(
      JSON.stringify({
        actorUserId: identified?.userId ?? null,
        clientId: identified?.clientId ?? null,
        event: "staff.goal-breadth-repair",
        goalId,
        ...fields,
      }),
    );

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const found = await findLearnGoal({ db: prisma, goalId });

  if (!found) {
    return { status: "notFound" };
  }

  if (found.breadth === breadth) {
    return { after: breadth, before: breadth, status: "unchanged" };
  }

  if (!apply) {
    audit({ after: breadth, before: found.breadth, learnerId: found.userId, status: "preview" });
    return { after: breadth, before: found.breadth, status: "preview" };
  }

  const before = await writeLearnerChange<GoalBreadth, GoalBreadth | null>(
    { goalIds: [goalId], planInputs: true, userId: found.userId },
    async (tx) => {
      const current = await findLearnGoal({ db: tx, goalId });

      if (!current || current.breadth === breadth) {
        return unchanged(current?.breadth ?? null);
      }

      // The opening was written for the other breadth, so the rebuild writes the plan's start anew.
      await tx.goal.update({
        data: {
          details: { ...current.details, breadth },
          openingLessonId: null,
          openingSkill: DbNull,
        },
        where: { id: goalId },
      });

      await oweFollowUps({
        db: tx,
        followUps: [{ input: { goalId }, kind: "rebuildGoalCurriculum" }],
        userId: current.userId,
      });

      return current.breadth;
    },
  );

  if (before === null) {
    return { status: "notFound" };
  }

  const status = before === breadth ? "unchanged" : "applied";
  audit({ after: breadth, before, learnerId: found.userId, status });

  if (status === "applied") {
    revalidateCacheTags([getGoalsCacheTag(found.userId)]);
  }

  return { after: breadth, before, status };
}
