import { type CallWait } from "@zoonk/ai/provider-options";
import { type ExamText } from "@zoonk/core/library/exams/words/exam-text";
import { type ResearchAnalytics } from "./_utils/research-analytics";
import {
  listExamWordLanguagesStep,
  planExamWordsStep,
  translateExamWordsStep,
} from "./steps/exam-words-steps";

type ExamWordsRun = {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
  incoming?: ExamText;
  wait: CallWait;
};

/**
 * Writes the exam's text in `language` before anything shows it or saves a name from it. A batch
 * whose wording can't be kept throws after its step's retries, and nothing later runs. Returns
 * false for an exam whose documents are in that language.
 */
export async function ensureExamWords({
  language,
  ...run
}: ExamWordsRun & { language: string }): Promise<boolean> {
  const { examBlueprintId, incoming } = run;
  const plan = await planExamWordsStep({ examBlueprintId, incoming, language });

  for (const lines of plan.names) {
    // oxlint-disable-next-line no-await-in-loop -- Each batch of names reads the ones before it.
    await translateExamWordsStep({ ...run, language, lines });
  }

  await Promise.all(plan.rest.map((lines) => translateExamWordsStep({ ...run, language, lines })));

  return plan.needed;
}

/** After a reading or a lookup adds text, in every language the exam already has words in. */
export async function keepExamWordsWhole(run: ExamWordsRun): Promise<void> {
  const languages = await listExamWordLanguagesStep(run.examBlueprintId);
  await Promise.all(languages.map((language) => ensureExamWords({ ...run, language })));
}
