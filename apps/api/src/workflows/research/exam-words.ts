import { type CallWait } from "@zoonk/ai/provider-options";
import { type ExamText } from "@zoonk/core/library/exams/words/exam-text";
import { type ResearchAnalytics } from "./_utils/research-analytics";
import { ensureExamWords, listExamWordLanguagesStep } from "./steps/exam-words-steps";

export { ensureExamWords } from "./steps/exam-words-steps";
type ExamWordsRun = {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
  incoming?: ExamText;
  wait: CallWait;
};

/** After a reading or a lookup adds text, in every language the exam already has words in. */
export async function keepExamWordsWhole(run: ExamWordsRun): Promise<void> {
  const languages = await listExamWordLanguagesStep(run.examBlueprintId);
  // oxlint-disable-next-line zoonk/no-silent-catch -- A language whose wording fails stays owed, and the daily sweep words it again.
  await Promise.allSettled(languages.map((language) => ensureExamWords({ ...run, language })));
}
