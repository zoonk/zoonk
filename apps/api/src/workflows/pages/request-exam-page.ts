import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { type StartedPageRequest } from "@zoonk/core/page-requests/page-request-runs";
import { claimRunToken, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { scheduleFreshnessChecksStep } from "../freshness/steps/schedule-freshness-checks-step";
import { prepareExamAhead } from "../goals/exam-graph";
import { readRequestedExam } from "../research/read-requested-exam";
import { lookUpSharedExamFacts } from "../research/shared-exam";
import { ensureExamWords } from "../research/steps/exam-words-steps";
import { getExamPageToken } from "./exam-page-workflow";
import { type PageRunContext, writePageDetails } from "./page-details";
import { findOrCreateExamPageStep, publishPageStep } from "./steps/page-request-steps";

export async function makeExamPage({
  context: { workflowRunId },
  request,
}: {
  context: PageRunContext;
  request: StartedPageRequest & { country: string };
}): Promise<string | null> {
  const { language } = request;
  const analytics: ResearchAnalytics = { contentScope: "shared", traceId: workflowRunId };

  const examBlueprintId =
    request.examBlueprintId ?? (await readRequestedExam({ analytics, request }));

  if (!examBlueprintId) {
    return null;
  }

  // Staff can ask for one exam by two names at once, or while a learner's plan makes its page: the
  // second finds everything the first wrote.
  using claim = await claimRunToken(getExamPageToken({ examBlueprintId, language }));

  if (claim.conflict) {
    await waitForRun(claim.conflict.runId);
  }

  if (!request.examBlueprintId) {
    await settle("requestedExamFacts", lookUpSharedExamFacts({ analytics, examBlueprintId }));
  }

  await ensureExamWords({ analytics, examBlueprintId, language, wait: "learner" });

  const courseId = await findOrCreateExamPageStep({ examBlueprintId, language });

  await Promise.all([
    writePageDetails(courseId),
    prepareExamAhead({
      context: { analytics: {}, workflowRunId },
      courseId,
      examBlueprintId,
      language,
    }),
  ]);

  await publishPageStep(courseId);
  await scheduleFreshnessChecksStep([{ examBlueprintId, kind: "exam" }]);

  return courseId;
}
