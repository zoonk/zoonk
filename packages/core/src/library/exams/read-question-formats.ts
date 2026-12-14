import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { listExamParts } from "@zoonk/ai/tasks/research/exam-parts";
import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { extractQuestionFormats } from "@zoonk/ai/tasks/research/extract-question-formats";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { loadSourceDocuments } from "../sources/load-source-documents";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { recordGoalNoticeFormats } from "./notice-formats";

async function readFormats({
  sourceIds,
  ...input
}: Omit<Parameters<typeof extractQuestionFormats>[0], "documents"> & { sourceIds: string[] }) {
  const documents = await loadSourceDocuments(sourceIds);
  const { data: formats } = await extractQuestionFormats({ ...input, documents });
  return { documents, formats };
}

/**
 * Reads only the question formats, in seconds, so placement's first questions follow the exam
 * instead of waiting minutes for the whole notice.
 */
export async function recordNoticeFormats({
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
  const serviceTier = chooseServiceTier({ wait: "learner" });

  // Not retried: the reading beside it reads the formats too, and retries would only hold
  // research's end.
  const { data, error } = await safeAsync(() =>
    readFormats({ analytics, exam, serviceTier, sourceIds }),
  );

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

export async function readBlueprintFormats({
  extraction,
  sourceIds,
  ...input
}: Omit<Parameters<typeof extractQuestionFormats>[0], "documents" | "parts"> & {
  sourceIds: string[];
  extraction: BlueprintExtraction;
}) {
  const { formats } = await readFormats({ ...input, parts: listExamParts(extraction), sourceIds });

  return { ...extraction, formats };
}
