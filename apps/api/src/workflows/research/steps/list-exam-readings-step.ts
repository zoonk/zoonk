import { listExamReadings } from "@zoonk/core/library/exams/find-exam-job";
import { type ExamInLanguage } from "@zoonk/core/page-requests/exams-without-page";

export async function listExamReadingIdsStep({
  examId,
  language,
}: ExamInLanguage): Promise<string[]> {
  "use step";

  const readings = await listExamReadings({ examId, languages: [language] });
  return readings.map(({ id }) => id);
}
