import { type CallWait } from "@zoonk/ai/provider-options";
import { type ExamText } from "@zoonk/core/library/exams/words/exam-text";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { ensureExamWords } from "./steps/exam-words-steps";

/** A registration may land while a previous language is being worded. Check under the write lock again. */
export async function publishWithExamWords<T>(
  publish: (
    deferred: string[],
  ) => Promise<
    | { published: T }
    | { pending: { examBlueprintId: string; incoming: ExamText; languages: string[] } }
  >,
  analytics: ResearchAnalytics,
  wait: CallWait,
) {
  const deferred: string[] = [];
  let result = await publish(deferred);

  while ("pending" in result) {
    const { examBlueprintId, incoming, languages } = result.pending;
    // oxlint-disable-next-line no-await-in-loop, zoonk/no-silent-catch -- Each pass prepares the languages missing from this publication; a language whose wording fails is deferred and stays owed for the daily sweep.
    const attempts = await Promise.allSettled(
      languages.map((language) =>
        ensureExamWords({ analytics, examBlueprintId, incoming, language, wait }),
      ),
    );

    deferred.push(...languages.filter((_, index) => attempts[index]?.status === "rejected"));
    // oxlint-disable-next-line no-await-in-loop -- Newly registered languages must see this revision too.
    result = await publish(deferred);
  }

  return result.published;
}
