import { startFollowUps } from "@zoonk/core/follow-ups/follow-up-starter";
import { CV_READY_STEP, type CvImportStepName } from "@zoonk/core/people/import/contract";
import {
  type CvImport,
  type CvImportOutcome,
  endCvReading,
  holdCvReading,
  importCv,
} from "@zoonk/core/people/import/import-cv";
import { WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { getWorkflowMetadata } from "workflow";
import { startOnce } from "../_shared/run-token";
import { createStepStream, progressStep } from "../_shared/stream-status";

async function holdCvReadingStep(input: { runId: string; userId: string }): Promise<void> {
  "use step";

  await holdCvReading(input);
}

async function endCvReadingStep(input: { cv: CvImport; runId: string }): Promise<void> {
  "use step";

  await endCvReading(input);
}

/**
 * One step from the file to the page, a scan's pages included: what a step returns is kept with its
 * run, and a CV's words never are.
 */
async function importCvStep(cv: CvImport): Promise<CvImportOutcome> {
  "use step";

  await using stream = createStepStream<CvImportStepName>();

  const result = await importCv({
    cv,
    onStep: (step) => stream.status({ status: "started", step }),
  });

  if (result.status === "filled" && result.added.roles > 0) {
    await startFollowUps(cv.userId);
  }

  return result;
}

async function readCvWorkflow(cv: CvImport): Promise<void> {
  "use workflow";

  const { workflowRunId: runId } = getWorkflowMetadata();

  try {
    await holdCvReadingStep({ runId, userId: cv.userId });
    const { status } = await importCvStep(cv);

    await endCvReadingStep({ cv, runId });

    await progressStep(
      status === "filled"
        ? { status: "completed", step: CV_READY_STEP }
        : {
            reason: status === "nothing" ? "contentValidationFailed" : "notFound",
            status: "error",
            step: WORKFLOW_ERROR_STEP,
          },
      { last: true },
    );
  } catch (error) {
    await endCvReadingStep({ cv, runId });

    await progressStep(
      { reason: "aiGenerationFailed", status: "error", step: WORKFLOW_ERROR_STEP },
      { last: true },
    );

    throw error;
  }
}

/** One at a time for each person: a second file sent meanwhile answers with the run that's going. */
export function startCvReading(cv: CvImport): Promise<string> {
  return startOnce(readCvWorkflow, [cv], `read-cv:${cv.userId}`);
}
