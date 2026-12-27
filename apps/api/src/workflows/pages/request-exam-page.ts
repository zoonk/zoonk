import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { type PageRequest } from "@zoonk/db";
import { settle } from "../_shared/workflow-report";
import { scheduleFreshnessChecksStep } from "../freshness/steps/schedule-freshness-checks-step";
import { prepareExamAhead } from "../goals/exam-graph";
import { readRequestedExam } from "../research/read-requested-exam";
import { lookUpSharedExamFacts } from "../research/shared-exam";
import { ensureExamWords } from "../research/steps/exam-words-steps";
import { type PageRunContext, writePageDetails } from "./page-details";
import { findOrCreateExamPageStep, publishExamPageStep } from "./steps/page-request-steps";

export async function makeExamPage({
  context: { workflowRunId },
  request,
}: {
  context: PageRunContext;
  request: PageRequest & { country: string };
}): Promise<string | null> {
  const { language } = request;
  const analytics: ResearchAnalytics = { contentScope: "shared", traceId: workflowRunId };
  const examBlueprintId = await readRequestedExam({ analytics, request });

  if (!examBlueprintId) {
    return null;
  }

  await settle("requestedExamFacts", lookUpSharedExamFacts({ analytics, examBlueprintId }));
  await ensureExamWords({ analytics, examBlueprintId, language, wait: "learner" });

  const courseId = await findOrCreateExamPageStep({ examBlueprintId, language });

  await Promise.all([
    writePageDetails(courseId),
    prepareExamAhead({ context: { analytics: {}, workflowRunId }, examBlueprintId, language }),
  ]);

  await publishExamPageStep(courseId);
  await scheduleFreshnessChecksStep([{ examBlueprintId, kind: "exam" }]);

  return courseId;
}
