import { type Allowance, getReachedCap } from "@zoonk/core/entitlements/contract";
import { type HeldStart } from "@zoonk/core/sessions/completion-queue-contract";
import { type GoalStop } from "@zoonk/core/sets/set-contract";
import { findShownAllowance } from "../_components/allowance-item";

/**
 * The free lessons left, from three left, and the refusal once they're used up. Null for a learner
 * whose lessons have no cap to plan around.
 */
export function getLessonAllowance({ allowance }: { allowance: Allowance | null }) {
  return findShownAllowance({ allowance, kind: "lessonStart" });
}

/** A new lesson needs an allowance to start; one already started or finished doesn't. */
function needsAdmission({ kind, status }: Pick<GoalStop, "kind" | "status">): boolean {
  return kind === "lesson" && status === "todo";
}

/** The limit that holds a stop, known before any tap; null when it can start. */
export function getLessonHold({
  allowance,
  stop,
}: {
  allowance: Allowance | null;
  stop: Pick<GoalStop, "kind" | "status">;
}): HeldStart | null {
  const reached =
    allowance && needsAdmission(stop) ? getReachedCap({ allowance, kind: "lessonStart" }) : null;

  if (!allowance || !reached) {
    return null;
  }

  const item = allowance.items.find(({ kind }) => kind === "lessonStart");

  const limits = {
    day: item?.dailyLimit,
    rolling30Days: item?.rollingLimit,
    total: item?.totalLimit,
  };

  const availableAt = reached.period === "day" ? allowance.resets.day : reached.availableAt;

  return {
    limit: {
      availableAt: availableAt?.toISOString() ?? null,
      limit: limits[reached.period] ?? 0,
      period: reached.period,
      resource: "lessonStart",
      tier: reached.tier,
    },
    status: "limitReached",
  };
}
