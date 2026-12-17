import { type MindMapImageCheck } from "@zoonk/core/mind-maps/standalone-map-generation";
import { safeAsync } from "@zoonk/utils/error";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import {
  checkStandaloneMindMapStep,
  claimStandaloneMindMapRedrawStep,
  drawStandaloneMindMapStep,
  failStandaloneMindMapStep,
  finishStandaloneMindMapStep,
  redrawStandaloneMindMapStep,
  removeStandaloneMindMapImageStep,
  showStandaloneMindMapCandidateStep,
  writeStandaloneMindMapStructureStep,
} from "./steps/standalone-mind-map-steps";

export type StandaloneMindMapInput = {
  analytics?: ContentAnalytics;
  mindMapId: string;
  /** Draws a staff-fixed outline's picture again instead of writing the map. */
  redraw?: boolean;
};

type DrawRun = Parameters<typeof checkStandaloneMindMapStep>[0];

/** The map keeps its picture unless the redraw passes its check with fewer mistakes. */
async function redrawMap({
  first,
  run,
}: {
  first: MindMapImageCheck;
  run: DrawRun;
}): Promise<boolean> {
  const candidate = await redrawStandaloneMindMapStep({ ...run, corrections: first.problems });

  if (!candidate) {
    return false;
  }

  const second = await checkStandaloneMindMapStep({ ...run, candidate });

  if (!second.passed || (first.passed && second.mistakes >= first.mistakes)) {
    return false;
  }

  await showStandaloneMindMapCandidateStep({
    candidate,
    mindMapId: run.mindMapId,
    runId: run.analytics.runId,
  });

  return true;
}

/**
 * One corrective redraw for any wrong or missing word. A picture that passed is never lost to it:
 * a redraw that fails, or can't be drawn or checked, leaves it in place. Only a picture with a
 * serious problem is dropped for the outline alone.
 */
async function checkDrawnMap(run: DrawRun): Promise<void> {
  const first = await checkStandaloneMindMapStep(run);

  if (first.problems.length === 0 || !first.imageUrl) {
    return;
  }

  if (first.passed) {
    await safeAsync(() => redrawMap({ first, run }));
    return;
  }

  if (!(await redrawMap({ first, run }))) {
    await removeStandaloneMindMapImageStep({
      imageUrl: first.imageUrl,
      mindMapId: run.mindMapId,
      runId: run.analytics.runId,
    });
  }
}

export async function standaloneMindMapWorkflow({
  analytics,
  mindMapId,
  redraw,
}: StandaloneMindMapInput): Promise<void> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();

  const run = { analytics: { distinctId: analytics?.distinctId, runId: workflowRunId }, mindMapId };

  try {
    const claimed = redraw
      ? await claimStandaloneMindMapRedrawStep({ mindMapId, runId: workflowRunId })
      : await writeStandaloneMindMapStructureStep(run);

    if (!claimed) {
      return;
    }

    await drawStandaloneMindMapStep(run);
    await checkDrawnMap(run);
    await finishStandaloneMindMapStep({ mindMapId, runId: workflowRunId });
  } catch (error) {
    await failStandaloneMindMapStep({ mindMapId, runId: workflowRunId });
    throw error;
  }
}
