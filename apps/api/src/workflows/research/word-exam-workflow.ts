import { getWorkflowMetadata } from "workflow";
import { ensureExamWords } from "./steps/exam-words-steps";

export async function wordExamWorkflow(input: {
  examBlueprintId: string;
  language: string;
}): Promise<void> {
  "use workflow";

  await ensureExamWords({
    ...input,
    analytics: { contentScope: "shared", traceId: getWorkflowMetadata().workflowRunId },
    wait: "later",
  });
}
