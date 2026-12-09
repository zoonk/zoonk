import "server-only";
import { isPlanReady } from "./_utils/apply-plan-change";
import { getCourseFinish, getFinishDisplay } from "./_utils/course-finish";
import { computeCheckedChange } from "./_utils/extra-offer";
import { foldChangeAreas } from "./_utils/fold-part-areas";
import { findOwnedPlan } from "./_utils/owned-plan";
import { applyChangeOperations, loadGraphPartAreas } from "./_utils/part-areas";
import { assertPlanTargetDates } from "./_utils/plan-target-dates";
import { withPlanRetry } from "./plan-conflict";
import { type PlanChangeInput } from "./plan-contract";
import { type PlanChangePreview } from "./plan-preview-contract";
import { type PlanOperationError } from "./planner/plan-operations";

export type PlanChangePreviewResult =
  | { preview: PlanChangePreview; status: "ready" }
  | { error: PlanOperationError; status: "invalid" }
  | { status: "notFound" | "unauthorized" };

const BUILDING: PlanChangePreview = {
  effect: null,
  feasibility: null,
  finishDate: null,
  ...getFinishDisplay(null),
  ready: false,
  unchanged: false,
};

/** Saves nothing: it plans from today as applying the change would. */
export async function previewPlanChange({
  goalId,
  input,
}: {
  goalId: string;
  input: PlanChangeInput;
}): Promise<PlanChangePreviewResult> {
  return withPlanRetry(async () => {
    const owned = await findOwnedPlan({ goalId, timeZone: input.timeZone });

    if (owned.status !== "ready") {
      return owned;
    }

    const { context } = owned;
    assertPlanTargetDates({ context, operations: input.operations });

    const [result, partAreas] = await Promise.all([
      applyChangeOperations({ context, operations: input.operations }),
      loadGraphPartAreas({ goal: context.goal, graph: context.state.graph }),
    ]);

    if ("error" in result) {
      return { error: result.error, status: "invalid" };
    }

    if (!isPlanReady(context)) {
      return { preview: BUILDING, status: "ready" };
    }

    const checked = await computeCheckedChange({
      context,
      operations: result.operations,
      state: result.state,
    });

    if ("error" in checked) {
      return { ...checked, status: "invalid" };
    }

    const { computed, effect, unchanged } = checked;

    const { coreFits, coveredShare, fits, measure } = computed.feasibility;
    const finish = getCourseFinish(computed);

    return {
      preview: {
        effect: foldChangeAreas({ change: { effect, operations: [] }, partAreas }).effect,
        feasibility: {
          coreFits,
          coveredShare: Math.round(coveredShare * 100) / 100,
          fits,
          measure,
        },
        finishDate: finish?.date ?? null,
        ...getFinishDisplay(finish),
        ready: true,
        unchanged,
      },
      status: "ready",
    };
  });
}

export { previewPathChange } from "./path/edit-path";
