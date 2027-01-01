import "server-only";
import { taskServiceTier } from "@zoonk/ai/provider-options";
import { findExamPay } from "@zoonk/ai/tasks/research/find-exam-pay";
import { formatExamName } from "../../exams/exam-name";
import { loadSourceDocuments } from "../sources/load-source-documents";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { getSharedExamNotice } from "./exam-identity";
import { isPayLookedUp, listPayJobs } from "./exam-pay";
import { checkExamPay } from "./exam-pay-check";
import { type LookedUpPay } from "./looked-up-pay";
import { loadLearnerBlueprint, readLearnerExamContent } from "./words/learner-exam";

export type ExamPayLookup = {
  examBlueprintId: string;
  jobs: LookedUpPay["jobs"];
  /** The version of the notice it was read from. */
  sourceHash: string | null;
};

/**
 * Internal workflow bridge. What each of a shared exam's jobs pays, read from the notice as stored;
 * null when it was already looked up in this version of it.
 */
export async function researchExamPay({
  analytics,
  examBlueprintId,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
}): Promise<ExamPayLookup | null> {
  const notice = await getSharedExamNotice(examBlueprintId);

  if (!notice) {
    return null;
  }

  const { language } = notice.identity;
  const reading = await loadLearnerBlueprint({ examBlueprintId, language });

  if (!reading || isPayLookedUp(reading)) {
    return null;
  }

  const jobs = listPayJobs(reading);
  const exam = formatExamName(reading);
  const documents = await loadSourceDocuments(notice.sourceIds, { preferText: true });

  const { data } = await findExamPay({
    analytics,
    documents,
    exam,
    jobs: jobs.map((job) => job ?? reading.role ?? exam),
    serviceTier: taskServiceTier("find-exam-pay"),
  });

  const texts = documents.map(({ id, text }) => ({ sourceId: id, text }));

  return {
    examBlueprintId,
    jobs: jobs.map((job, index) => {
      const finding = data.find((item) => item.job === index + 1);
      return { job, stated: finding ? checkExamPay({ finding, language, texts }) : null };
    }),
    sourceHash: readLearnerExamContent(reading).edition.sourceHash,
  };
}
