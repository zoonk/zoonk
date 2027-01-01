import { type CallWait } from "@zoonk/ai/provider-options";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { type ExamInLanguage } from "@zoonk/core/page-requests/exams-without-page";
import { ensureExamWords } from "../research/steps/exam-words-steps";
import { listExamReadingIdsStep } from "./steps/page-request-steps";

/**
 * A page says what each job, phase or paper of its exam asks, so all of them have words in its
 * language before it's made.
 */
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
