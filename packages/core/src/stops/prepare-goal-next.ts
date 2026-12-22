import "server-only";
import { prisma } from "@zoonk/db";
import { studyGoalAt } from "../learner/_utils/goal-time-zone";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { reuseLessonsAsk } from "../lookahead/_utils/lessons-asked";
import { getLearnerSession } from "../users/get-session";
import { loadGoalNext } from "./_utils/goal-agenda";
import { type PrepareGoalNextInput, type PrepareGoalNextResult } from "./stop-action-contract";

/**
 * Asks for what's next in the signed-in learner's goal to be prepared, when its next lessons aren't
 * outlined. `needed` carries the ask the caller starts the goal's preparation with: the same ask
 * for every request while one is being worked on, so they start one preparation. A goal that
 * already has something next answers with it and asks for nothing.
 */
export async function prepareGoalNext(input: PrepareGoalNextInput): Promise<PrepareGoalNextResult> {
  const owned = await findOwnedGoal(input.goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;

  if (goal.status !== "active") {
    return { status: "goalNotActive" };
  }

  const now = new Date();
  const preview = await studyGoalAt({ goal, now, timeZone: input.timeZone });
  const next = await loadGoalNext({ goal: preview, now });

  if (!next) {
    return { status: "planNotReady" };
  }

  if (next.status !== "preparing" || next.writing) {
    return { next, status: "ready" };
  }

  const [lessonsAskedAt, session] = await Promise.all([
    reuseLessonsAsk(prisma, { goalId: goal.id, now: new Date() }),
    getLearnerSession(),
  ]);

  return lessonsAskedAt === null
    ? { status: "planNotReady" }
    : { guest: session?.user.isAnonymous === true, lessonsAskedAt, status: "needed", userId };
}
