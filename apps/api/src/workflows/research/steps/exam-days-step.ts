import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type ExamDaysFinding, findExamDays } from "@zoonk/ai/tasks/research/find-exam-days";
import {
  type ExamDaysChange,
  type ExamDaysLookup,
  findExamDaysLookup,
  recordExamDays,
} from "@zoonk/core/library/exams/record-exam-days";
import { PermanentDocumentError } from "@zoonk/core/library/sources/fetch-document";
import { readExamDocument } from "@zoonk/core/library/sources/read-page";
import { storeWebSource } from "@zoonk/core/library/sources/web-sources";
import { safeAsync } from "@zoonk/utils/error";
import { type ResearchAnalytics } from "../_utils/research-analytics";

export async function claimExamDaysLookupStep(
  input: Parameters<typeof findExamDaysLookup>[0],
): Promise<ExamDaysLookup | null> {
  "use step";

  return findExamDaysLookup(input);
}

export async function findExamDaysStep({
  analytics,
  lookup,
  weekly,
}: {
  analytics: ResearchAnalytics;
  lookup: ExamDaysLookup;
  weekly: boolean;
}): Promise<ExamDaysFinding> {
  "use step";

  const { data } = await findExamDays({
    ...lookup,
    analytics,
    readPage: readExamDocument,
    serviceTier: chooseServiceTier({ wait: weekly ? "later" : "soon" }),
    today: new Date().toISOString().slice(0, "YYYY-MM-DD".length),
  });

  return data;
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

export async function recordExamDaysStep(
  input: Parameters<typeof recordExamDays>[0],
): Promise<ExamDaysChange> {
  "use step";

  return recordExamDays(input);
}
