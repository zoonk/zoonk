import { getWorkflowMetadata } from "workflow";
import { ensureExamWords } from "../research/exam-words";

export async function repairExamWordsWorkflow(input: {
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
