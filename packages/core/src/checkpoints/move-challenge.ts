import "server-only";
import { decidePlanChange } from "../plans/decide-plan-change";
import { type PlanChangeRefusal } from "../plans/planner/plan-operations";
import { type StudySessionTimeZoneInput } from "../sessions/contract";
import {
  type ChallengeMove,
  applyChallengeMove,
  findChallengeOn,
  findMovedFrom,
  getMovableDay,
  loadChallengeMoveRules,
} from "./_utils/challenge-move";
import { canMoveChallengeBlock } from "./_utils/movable-challenge-block";
import { findChallengeBlock, findOwnedChallenge, getTodayBlock } from "./_utils/owned-challenge";

export type MoveChallengeResult =
  | { move: ChallengeMove; status: "moved" }
  | PlanChangeRefusal
  | { status: "conflict" | "notFound" | "notMovable" | "unauthorized" };

export type UndoChallengeMoveResult =
  | { planItemId: string | null; status: "undone" }
  | { status: "conflict" | "notFound" | "unauthorized" };

/** Moves create a new dated plan item; use the returned id for subsequent requests. */
export async function moveChallenge({
  input,
  planItemId,
}: {
  input: StudySessionTimeZoneInput;
  planItemId: string;
}): Promise<MoveChallengeResult> {
  const owned = await findOwnedChallenge({ planItemId, timeZone: input.timeZone });

  if (owned.status !== "ready") {
    return owned;
  }

  const { challenge } = owned;

  const [block, rules] = await Promise.all([
    findChallengeBlock({ challenge }),
    loadChallengeMoveRules(challenge.goal.id),
  ]);

  const todayBlock = getTodayBlock({ block, today: challenge.today });
  const from = getMovableDay({ item: challenge.item, rules, today: challenge.today });

  if (!from || (todayBlock && !canMoveChallengeBlock(todayBlock))) {
    return { status: "notMovable" };
  }

  return applyChallengeMove({
    from,
    goalId: challenge.goal.id,
    input,
    planId: challenge.item.planId,
  });
}

/** Requires the moved challenge's new plan item and an unchanged plan; returns its restored item. */
export async function undoChallengeMove({
  changeId,
  input,
  planItemId,
}: {
  changeId: string;
  input: StudySessionTimeZoneInput;
  /** The challenge on the day it moved to. */
  planItemId: string;
}): Promise<UndoChallengeMoveResult> {
  const owned = await findOwnedChallenge({ planItemId, timeZone: input.timeZone });

  if (owned.status !== "ready") {
    return owned;
  }

  const { challenge } = owned;

  const result = await decidePlanChange({
    changeId,
    goalId: challenge.goal.id,
    input: { status: "undone", timeZone: input.timeZone },
    trackAnalytics: false,
  });

  if (result.status !== "updated") {
    return { status: result.status === "invalid" ? "conflict" : result.status };
  }

  const from = await findMovedFrom(changeId);

  const restored = from
    ? await findChallengeOn({ date: from, planId: challenge.item.planId })
    : null;

  return { planItemId: restored?.id ?? null, status: "undone" };
}
