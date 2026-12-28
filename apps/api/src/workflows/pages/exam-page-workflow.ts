import { type ExamInLanguage } from "@zoonk/core/page-requests/exams-without-page";
import { scheduleFreshnessChecksStep } from "../freshness/steps/schedule-freshness-checks-step";
import { writePageDetails } from "./page-details";
import { findOrCreateExamPageStep, publishPageStep } from "./steps/page-request-steps";

/** One run at a time makes an exam's page in a language, whoever it's for. */
export function getExamPageToken({ examBlueprintId, language }: ExamInLanguage): string {
  return `exam-page:${examBlueprintId}:${language}`;
}

/** An exam's copy and picture: a learner's plan already has its subjects and their lessons. */
export async function examPageWorkflow(exam: ExamInLanguage): Promise<{ courseId: string }> {
  "use workflow";

  const courseId = await findOrCreateExamPageStep(exam);

  await writePageDetails(courseId);
  await publishPageStep(courseId);
  await scheduleFreshnessChecksStep([{ examBlueprintId: exam.examBlueprintId, kind: "exam" }]);

  return { courseId };
}
