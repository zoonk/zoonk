import { WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { progressStep } from "../_shared/stream-status";
import { StreamedRunFailureError } from "../_shared/streamed-run-failure";

export type QuestionWritingResult = { status: "written" };

/** Fails the run only when `write` could write nothing. */
export async function runQuestionWriting<TStep extends string>({
  steps,
  write,
}: {
  steps: { ready: TStep; write: TStep };
  write: () => Promise<"failed" | "written">;
}): Promise<QuestionWritingResult> {
  const progress = progressStep<TStep | typeof WORKFLOW_ERROR_STEP>;

  const failed = {
    reason: "aiGenerationFailed",
    status: "error",
    step: WORKFLOW_ERROR_STEP,
  } as const;

  await progress({ status: "started", step: steps.write });

  const outcome = await write().catch(async (error: unknown) => {
    await progress(failed, { last: true });
    throw error;
  });

  if (outcome === "failed") {
    await progress(failed, { last: true });
    throw new StreamedRunFailureError("No question could be written");
  }

  await progress({ status: "completed", step: steps.ready }, { last: true });

  return { status: outcome };
}
