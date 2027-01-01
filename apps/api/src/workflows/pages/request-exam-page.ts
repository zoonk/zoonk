import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { type StartedPageRequest } from "@zoonk/core/page-requests/page-request-runs";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { claimRunToken, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { scheduleFreshnessChecksStep } from "../freshness/steps/schedule-freshness-checks-step";
import { prepareExamAhead } from "../goals/exam-graph";
import { orderExamPageTopics } from "../plans/topic-lessons";
import { readRequestedExam } from "../research/read-requested-exam";
import { lookUpSharedExamFacts } from "../research/shared-exam";
import { wordExamReadings } from "../research/word-exam-readings";
import { getExamPageToken } from "./exam-page-workflow";
import { type PageRunContext, writePageDetails } from "./page-details";
import {
  expireExamPageStep,
  findOrCreateExamPageStep,
  publishPageStep,
} from "./steps/page-request-steps";

export async function makeExamPage({
  context: { workflowRunId },
  request,
}: {
  context: PageRunContext;
  request: StartedPageRequest & { country: string };
}): Promise<string | null> {
  const { language } = request;
  const analytics: ResearchAnalytics = { contentScope: "shared", traceId: workflowRunId };

  const read = request.examId ? null : await readRequestedExam({ analytics, request });
  const examId = request.examId ?? read?.examId;

  if (!examId) {
    return null;
  }

  const exam = { examId, language };

  // Staff can ask for one exam by two names at once, or while a learner's plan makes its page: the
  // second finds everything the first wrote.
  using claim = await claimRunToken(getExamPageToken(exam));

  if (claim.conflict) {
    await waitForRun(claim.conflict.runId);
  }

  if (read) {
    const { examBlueprintId } = read;
    await settle("requestedExamFacts", lookUpSharedExamFacts({ analytics, examBlueprintId }));
  }

  const readingIds = await wordExamReadings({ ...exam, analytics, wait: "learner" });
  const courseId = await findOrCreateExamPageStep(exam);

  await Promise.all([
    writePageDetails(courseId),
    ...readingIds.map((examBlueprintId) =>
      prepareExamAhead({
        context: { analytics: {}, workflowRunId },
        courseId,
        examBlueprintId,
        language,
      }),
    ),
  ]);

  await orderExamPageTopics(courseId);
  await publishPageStep(courseId);
  await deliverCourseContent(expireExamPageStep(examId));

  await scheduleFreshnessChecksStep(
    readingIds.map((examBlueprintId) => ({ examBlueprintId, kind: "exam" })),
  );

  return courseId;
}
