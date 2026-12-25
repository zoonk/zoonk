import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { checkDrawnMap } from "./check-drawn-map";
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

    await checkDrawnMap({
      check: (candidate) => checkStandaloneMindMapStep({ ...run, candidate }),
      redraw: (corrections) => redrawStandaloneMindMapStep({ ...run, corrections }),
      remove: (imageUrl) =>
        removeStandaloneMindMapImageStep({ imageUrl, mindMapId, runId: workflowRunId }),
      show: (candidate) =>
        showStandaloneMindMapCandidateStep({ candidate, mindMapId, runId: workflowRunId }),
    });

    await finishStandaloneMindMapStep({ mindMapId, runId: workflowRunId });
  } catch (error) {
    await failStandaloneMindMapStep({ mindMapId, runId: workflowRunId });
    throw error;
  }
}
