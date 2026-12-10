import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import {
  checkStandaloneMindMapStep,
  claimStandaloneMindMapRedrawStep,
  drawStandaloneMindMapStep,
  failStandaloneMindMapStep,
  finishStandaloneMindMapStep,
  removeStandaloneMindMapImageStep,
  writeStandaloneMindMapStructureStep,
} from "./steps/standalone-mind-map-steps";

export type StandaloneMindMapInput = {
  analytics?: ContentAnalytics;
  mindMapId: string;
  /** Draws a staff-fixed outline's picture again instead of writing the map. */
  redraw?: boolean;
};

/** Every request for one map joins this run, so a map is drawn once however many ask at once. */
export function getStandaloneMindMapToken(mindMapId: string): string {
  return `standalone-mind-map:${mindMapId}`;
}

type DrawRun = Parameters<typeof checkStandaloneMindMapStep>[0];

/** One corrective redraw, then the outline alone: a picture is shown only once its words passed. */
async function checkDrawnMap(run: DrawRun): Promise<void> {
  const first = await checkStandaloneMindMapStep(run);

  if (first.passed) {
    return;
  }

  await drawStandaloneMindMapStep({ ...run, corrections: first.problems });
  const second = await checkStandaloneMindMapStep(run);

  if (!second.passed && second.imageUrl) {
    await removeStandaloneMindMapImageStep({
      imageUrl: second.imageUrl,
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
