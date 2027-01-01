import { type CallWait } from "@zoonk/ai/provider-options";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { type ExamInLanguage } from "@zoonk/core/page-requests/exams-without-page";
import { ensureExamWords } from "./steps/exam-words-steps";
import { listExamReadingIdsStep } from "./steps/list-exam-readings-step";

/** What each job, phase or paper of an exam asks, worded before a page or a question lists them. */
export async function wordExamReadings({
  analytics,
  wait,
  ...exam
}: ExamInLanguage & { analytics: ResearchAnalytics; wait: CallWait }): Promise<string[]> {
  const ids = await listExamReadingIdsStep(exam);

  await Promise.all(
    ids.map((examBlueprintId) =>
      ensureExamWords({ analytics, examBlueprintId, language: exam.language, wait }),
    ),
  );

  return ids;
}
