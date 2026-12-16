import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { writeLearnerChange } from "../learner/_utils/write-learner-change";
import { fillOpenSet, planSetExtension } from "./_utils/fill-open-set";
import { ensureOpenSet } from "./_utils/open-set";
import { loadSetFacts } from "./_utils/set-facts";
import { owePath } from "./_utils/start-in-set";

export type EnsureOpenSetResult =
  /** The goal has a set open: the one it had, or the one opened now. */
  | { setId: string; status: "open" }
  /** Lessons are left and the next ones aren't outlined yet. */
  | { status: "preparing" }
  /** Nothing is left to study. */
  | { status: "finished" }
  | { status: "notFound" };

/**
 * Opens or fills the goal's set for work that runs after the learner's request: the
 * preparation that just outlined a goal's next lessons opens the set they belong to, so the learner
 * finds it waiting. `userId` is the learner the request that started the work was authorized as;
 * another learner's goal, or one that isn't active, is `notFound`.
 */
export async function ensureOpenSetFor({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<EnsureOpenSetResult> {
  const goal = isUuid(goalId)
    ? await prisma.goal.findFirst({ where: { id: goalId, status: "active", userId } })
    : null;

  const now = new Date();
  const read = goal && (await loadSetFacts({ goal, now }));

  if (!goal || !read) {
    return { status: "notFound" };
  }

  if (read.openSet && !planSetExtension(read)) {
    return { setId: read.openSet.id, status: "open" };
  }

  const opened = await writeLearnerChange({ lockPlanIds: [read.planId], userId }, async (tx) => {
    const current = await tx.goal.findFirst({ where: { id: goalId, status: "active", userId } });

    if (!current) {
      return null;
    }

    const facts = await loadSetFacts({
      client: tx,
      goal: current,
      now,
      projected: read.oldLayout ? read.items : null,
    });

    if (facts?.openSet) {
      await fillOpenSet(tx, facts);
      return facts.openSet;
    }

    const set = facts && (await ensureOpenSet(tx, { facts, goal: current, now }));

    if (facts && typeof set === "object" && set) {
      await owePath(tx, { facts, goal: current });
    }

    return set;
  });

  if (!opened) {
    return { status: "notFound" };
  }

  if (typeof opened === "string") {
    return { status: opened };
  }

  revalidateCacheTags([getGoalsCacheTag(userId)]);
  return { setId: opened.id, status: "open" };
}
