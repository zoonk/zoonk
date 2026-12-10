import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { extractQuestionFormats } from "@zoonk/ai/tasks/research/extract-question-formats";
import { recordGoalNoticeFormats } from "@zoonk/core/library/exams/notice-formats";
import { loadSourceDocuments } from "@zoonk/core/library/sources/load-source-documents";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type ResearchAnalytics } from "../_utils/research-analytics";

/**
 * Reads only the question formats, in seconds, so placement's first questions follow the exam
 * instead of waiting minutes for the whole notice.
 */
export async function recordNoticeFormatsStep({
  analytics,
  exam,
  goalId,
  sourceIds,
}: {
  analytics: ResearchAnalytics;
  exam: string;
  goalId: string;
  sourceIds: string[];
}): Promise<void> {
  "use step";

  const serviceTier = chooseServiceTier({ wait: "learner" });

  // Not retried: the reading beside it reads the formats too, and retries would only hold
  // research's end.
  const { data, error } = await safeAsync(async () => {
    const documents = await loadSourceDocuments(sourceIds);

    const { data: formats } = await extractQuestionFormats({
      analytics,
      documents,
      exam,
      serviceTier,
    });

    return { documents, formats };
  });

  if (error) {
    logWarning(
      `The first pass over the notice of "${exam}" failed; its reading has the formats:`,
      error,
    );

    return;
  }

  await recordGoalNoticeFormats({
    documents: data.documents.map((document) => ({ sourceId: document.id, text: document.text })),
    formats: data.formats,
    goalId,
  });
}
