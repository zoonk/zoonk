import { type CallWait } from "@zoonk/ai/provider-options";
import { type ExamText } from "@zoonk/core/library/exams/words/exam-text";
import { type ResearchAnalytics } from "./_utils/research-analytics";
import { ensureExamWords } from "./steps/exam-words-steps";

/** A registration may land while a previous language is being worded. Check under the write lock again. */
export async function publishWithExamWords<T>(
  publish: () => Promise<
    | { published: T }
    | { pending: { examBlueprintId: string; incoming: ExamText; languages: string[] } }
  >,
  analytics: ResearchAnalytics,
  wait: CallWait,
) {
  let result = await publish();

  while ("pending" in result) {
    const { examBlueprintId, incoming, languages } = result.pending;
    // oxlint-disable-next-line no-await-in-loop -- Each pass prepares the languages missing from this publication.
    await Promise.all(
      languages.map((language) =>
        ensureExamWords({ analytics, examBlueprintId, incoming, language, wait }),
      ),
    );
    // oxlint-disable-next-line no-await-in-loop -- Newly registered languages must see this revision too.
    result = await publish();
  }

  return result.published;
}
