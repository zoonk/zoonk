import { FatalError, getStepMetadata } from "workflow";
import { getRun } from "workflow/api";
import { WorkflowRunCancelledError, WorkflowRunFailedError } from "workflow/errors";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { startOnce } from "../../_shared/run-token";
import { saveChapter } from "./save-chapter";

type Chapter = Parameters<typeof saveChapter>[0];

export async function earlyChapterWorkflow(input: Chapter) {
  "use workflow";
  return deliverCourseContent(saveChapter(input));
}

/** The outline stream is itself a step. A nested step there would replay the paid stream. */
export async function saveEarlyChapter(input: Chapter) {
  const id = await startOnce(
    earlyChapterWorkflow,
    [input],
    `early-chapter:${input.workflowRunId}:${getStepMetadata().stepId}`,
  );

  try {
    return await getRun<Awaited<ReturnType<typeof earlyChapterWorkflow>>>(id).returnValue;
  } catch (error) {
    if (WorkflowRunFailedError.is(error) || WorkflowRunCancelledError.is(error)) {
      throw new FatalError(`The early chapter could not be saved by run ${id}.`);
    }

    throw error;
  }
}
