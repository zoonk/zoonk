import { getWorkflowMetadata } from "workflow";
import { ensureExamWords } from "./exam-words";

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
