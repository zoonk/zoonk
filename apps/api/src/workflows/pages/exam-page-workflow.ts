import { type ExamInLanguage } from "@zoonk/core/page-requests/exams-without-page";
import { getWorkflowMetadata } from "workflow";
import { scheduleFreshnessChecksStep } from "../freshness/steps/schedule-freshness-checks-step";
import { wordExamReadings } from "../research/word-exam-readings";
import { writePageDetails } from "./page-details";
import { findOrCreateExamPageStep, publishPageStep } from "./steps/page-request-steps";

/** One run at a time makes an exam's page in a language, whoever it's for. */
export function getExamPageToken({ examId, language }: ExamInLanguage): string {
  return `exam-page:${examId}:${language}`;
}

/** An exam's copy and picture: a learner's plan already has its subjects and their lessons. */
export async function examPageWorkflow(exam: ExamInLanguage): Promise<{ courseId: string }> {
  "use workflow";

  const { workflowRunId: traceId } = getWorkflowMetadata();

  const readingIds = await wordExamReadings({
    ...exam,
    analytics: { contentScope: "shared", traceId },
    wait: "soon",
  });

  const courseId = await findOrCreateExamPageStep(exam);

  await writePageDetails(courseId);
  await publishPageStep(courseId);

  await scheduleFreshnessChecksStep(
    readingIds.map((examBlueprintId) => ({ examBlueprintId, kind: "exam" })),
  );

  return { courseId };
}
