import {
  type ExamDaysLookup,
  findExamDaysLookup,
  recordExamDays,
} from "@zoonk/core/library/exams/record-exam-days";
import { researchExamDays } from "@zoonk/core/library/exams/research-exam-days";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { PermanentDocumentError } from "@zoonk/core/library/sources/fetch-document";
import { storeWebSource } from "@zoonk/core/library/sources/web-sources";
import { safeAsync } from "@zoonk/utils/error";

export async function claimExamDaysLookupStep(
  input: Parameters<typeof findExamDaysLookup>[0],
): Promise<ExamDaysLookup | null> {
  "use step";

  return findExamDaysLookup(input);
}

export async function findExamDaysStep(input: Parameters<typeof researchExamDays>[0]) {
  "use step";
  return researchExamDays(input);
}

/** A document that can't be downloaded can't vouch for the days, so the finding records nothing. */
export async function storeExamDaysSourceStep({
  language,
  source,
}: {
  language: string;
  source: { title: string | null; url: string };
}): Promise<string | null> {
  "use step";

  const { data, error } = await safeAsync(() =>
    storeWebSource({
      kind: "official",
      language,
      publisher: null,
      title: source.title ?? source.url,
      topic: "exam",
      url: source.url,
    }),
  );

  if (error instanceof PermanentDocumentError) {
    return null;
  }

  if (error) {
    throw error;
  }

  return data.id;
}

export async function recordExamDaysStep(input: Parameters<typeof recordExamDays>[0]) {
  "use step";

  return checkedExamPublication(() => recordExamDays(input));
}
