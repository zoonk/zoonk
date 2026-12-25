import { changeGoalPath } from "../../plans/change-goal-plan";
import { decidePathChange } from "../../plans/path/decide-path-change";

/** Applies a change to the plan and undoes it, so nothing it reads is different. */
export async function applyAndUndo(goalId: string) {
  const edited = await changeGoalPath({
    goalId,
    input: { operations: [{ bias: "harder", kind: "setDifficultyBias" }] },
  });

  if (edited?.status !== "applied" || !edited.change) {
    throw new Error(`Expected an applied change, received ${edited?.status}`);
  }

  const undone = await decidePathChange({
    changeId: edited.change.id,
    decision: { status: "undone" },
    goalId,
  });

  if (undone?.status !== "updated") {
    throw new Error(`Expected the change undone, received ${undone?.status}`);
  }
}
