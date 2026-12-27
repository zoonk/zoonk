import { recordGoalResearchOutcome } from "@zoonk/core/library/sources/goal-upload-request";
import { type ResearchResult } from "../research-result";

export async function recordResearchOutcomeStep({
  goalId,
  result,
  runId,
}: {
  goalId: string;
  result: ResearchResult;
  runId: string;
}): Promise<void> {
  "use step";

  if (result.status === "missing") {
    return;
  }

  await recordGoalResearchOutcome({
    goalId,
    runId,
    uploadReason: result.status === "needsUpload" ? result.reason : null,
  });
}
