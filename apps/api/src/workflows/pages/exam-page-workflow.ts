import { type ExamInLanguage } from "@zoonk/core/page-requests/exams-without-page";
import { startOnce } from "../_shared/run-token";
import { scheduleFreshnessChecksStep } from "../freshness/steps/schedule-freshness-checks-step";
import { writePageDetails } from "./page-details";
import {
  findOrCreateExamPageStep,
  listExamsWithoutPageStep,
  publishPageStep,
} from "./steps/page-request-steps";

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

/**
 * As a learner's goal publishes the courses it needs, the first plan for an exam publishes the
 * exam's own page. The daily sweep asks for every exam's, so a start that failed is made up for.
 */
export async function startExamPages(only?: { examBlueprintId: string }): Promise<number> {
  const exams = await listExamsWithoutPageStep(only);

  await Promise.all(
    exams.map((exam) => startOnce(examPageWorkflow, [exam], getExamPageToken(exam))),
  );

  return exams.length;
}
