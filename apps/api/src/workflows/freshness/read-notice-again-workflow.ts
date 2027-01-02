import { getWorkflowMetadata } from "workflow";
import { toResearchAnalytics } from "../research/_utils/research-analytics";
import { readExamBlueprint } from "../research/read-exam-blueprint";
import { keepNoticeSourcesStep } from "../research/steps/keep-notice-sources-step";
import { loadBlueprintNoticeStep } from "./steps/load-blueprint-notice-step";
import { refreshOlderExamPdfsStep } from "./steps/refresh-older-exam-pdfs-step";

/** The only way a reading is redone: a prompt or code change never reads one again on its own. */
export async function readNoticeAgainWorkflow({
  examBlueprintId,
}: {
  examBlueprintId: string;
}): Promise<{ status: "notFound" | "read" }> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const notice = await loadBlueprintNoticeStep(examBlueprintId);

  if (!notice) {
    return { status: "notFound" };
  }

  const { identity } = notice;
  const analytics = toResearchAnalytics({ goal: null, runId: workflowRunId });
  await refreshOlderExamPdfsStep(notice.sourceIds);

  await readExamBlueprint({
    analytics,
    background: true,
    force: true,
    identity,
    isNew: false,
    sourceIds: await keepNoticeSourcesStep({
      analytics,
      background: true,
      identity,
      sourceIds: notice.sourceIds,
    }),
  });

  return { status: "read" };
}
