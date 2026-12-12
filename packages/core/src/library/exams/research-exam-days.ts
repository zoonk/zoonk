import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type ExamDaysFinding, findExamDays } from "@zoonk/ai/tasks/research/find-exam-days";
import { readExamDocument } from "../sources/read-page";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { type ExamDaysLookup } from "./record-exam-days";

export async function researchExamDays({
  analytics,
  lookup,
  weekly,
}: {
  analytics: ResearchAnalytics;
  lookup: ExamDaysLookup;
  weekly: boolean;
}): Promise<ExamDaysFinding> {
  const { data } = await findExamDays({
    ...lookup,
    analytics,
    readPage: readExamDocument,
    serviceTier: chooseServiceTier({ wait: weekly ? "later" : "soon" }),
    today: new Date().toISOString().slice(0, "YYYY-MM-DD".length),
  });

  return data;
}
