import "server-only";
import { db } from "@zoonk/db";
import { loadPlanChangeView } from "../../../plans/_utils/owned-plan";
import { proposePathChange } from "../../../plans/path/edit-path";
import { FOCUS_TEST_SOURCE } from "../../../plans/plan-change-sources";
import { loadPlacementPlan } from "../../_utils/goal-skill-graph";
import { toFocus } from "../focus-test-view";
import { type PlacementLoad, loadPlacementState } from "./load-placement-state";
import { saveTestSummary } from "./test-sitting";

/**
 * A new plan's first summary, so the plan's row, its reveal and Learn can offer the test before
 * the learner touches it. Workflow bridge: the goal comes from the run that built its plan.
 */
export async function startFocusTestSummary(goalId: string): Promise<void> {
  const goal = await db.query.goals.findFirst({
    columns: { kind: true, userId: true },
    where: { id: goalId },
  });

  if (goal?.kind !== "exam") {
    return;
  }

  await saveTestSummary({ goalId, onlyFirst: true, userId: goal.userId });
}

/**
 * Where an exam goal's test stands once its answers were applied or a session with its questions
 * ended: saves what the cheap reads show and proposes a focus when one is due, never while a
 * sitting or a session is still asking. Returns the state after both, with the sittings a start
 * can open next; other goals only read it.
 */
export async function settleFocusTest({
  goalId,
  today,
  timeZone,
  userId,
}: {
  goalId: string;
  today: Date;
  timeZone: string;
  userId: string;
}): Promise<PlacementLoad> {
  const settled = await saveTestSummary({ goalId, timeZone, today, userId });
  const { focusTest, state } = settled;
  const checkpoint = state.focusTest?.checkpoint;

  if (!focusTest?.dueFocus || !checkpoint || !state.focusTest) {
    return settled;
  }

  const areas = focusTest.dueFocus;

  const proposed = await proposePathChange({
    goalId,
    operations: [{ areas, kind: "focusAreas" }],
    reason: "",
    source: FOCUS_TEST_SOURCE,
    timeZone,
  });

  if (proposed.status === "notDue") {
    const reread = await loadPlacementState({
      goalId,
      plan: await loadPlacementPlan(goalId),
      userId,
    });

    return { focusTest, state: reread };
  }

  if (proposed.status !== "proposed") {
    return settled;
  }

  const proposal = await loadPlanChangeView(proposed.changeId);
  const { colorFor, plan, rows, subjects } = focusTest;

  return {
    focusTest,
    state: {
      ...state,
      focusTest: {
        ...state.focusTest,
        checkpoint: {
          ...checkpoint,
          focus: toFocus({ colorFor, plan: { ...plan, proposal }, rows, subjects }),
        },
      },
    },
  };
}
