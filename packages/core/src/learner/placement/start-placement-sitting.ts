import "server-only";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { loadPlacementPlan } from "../_utils/goal-skill-graph";
import { findOwnedGoal, getAnswerTimeZone } from "../_utils/owned-goal";
import { completePlacement } from "./_utils/complete-placement";
import { type PlacementState, loadPlacementWithSummary } from "./_utils/load-placement-state";
import { openPlacementAttempt } from "./_utils/placement-attempt";
import { openTestSitting, saveTestSummary } from "./_utils/test-sitting";
import { type PlacementSittingInput } from "./focus-test-contract";

export type PlacementSittingResult =
  | { placement: PlacementState; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" }
  | { status: "unavailable" };

/**
 * Opens an exam goal's next sitting, the first or a further one, and marks its Focus test started.
 * Asking again while a sitting is open returns that sitting; one with nothing left to ask is
 * finished first. With nothing to ask at all, the state comes back with no sitting.
 * `unavailable`: the goal does not use course placement or Focus.
 */
export async function startPlacementSitting({
  goalId,
  input,
}: {
  goalId: string;
  input: PlacementSittingInput;
}): Promise<PlacementSittingResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;

  if (goal.kind !== "learn" && goal.kind !== "exam") {
    return { status: "unavailable" };
  }

  const now = new Date();
  const timeZone = getAnswerTimeZone({ goal, timeZone: input.timeZone });
  const today = getDateInTimeZone({ date: now, timeZone });

  if (goal.kind === "learn") {
    await openPlacementAttempt({ goalId, userId });

    const { state: placement } = await loadPlacementWithSummary({ goalId, userId });

    return { placement, status: "ready" };
  }

  const plan = await loadPlacementPlan(goalId);
  const open = await loadPlacementWithSummary({ goalId, plan, today, userId });
  const test = open.focusTest;

  if (!test || (test.sittingId && !test.sittingOver)) {
    return { placement: open.state, status: "ready" };
  }

  const finished = test.sittingId
    ? await completePlacement({ goal, plan, sittingId: test.sittingId, timeZone })
    : { offer: test.offer, state: open.state };

  if (!finished) {
    const { state } = await loadPlacementWithSummary({ goalId, userId });
    return { placement: state, status: "ready" };
  }

  const { offer, state } = finished;

  if (!state.focusTest || !offer) {
    return { placement: state, status: "ready" };
  }

  await openTestSitting({
    focusChoiceAtStart: test.focusChoiceId,
    goal,
    now,
    offer,
    planId: test.planId,
  });

  const opened = await saveTestSummary({ goalId, timeZone, today, userId });

  return { placement: opened.state, status: "ready" };
}
