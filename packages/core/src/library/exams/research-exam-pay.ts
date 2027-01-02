import "server-only";
import { taskServiceTier } from "@zoonk/ai/provider-options";
import { EXAM_PAY_READERS } from "@zoonk/ai/tasks/research/exam-pay-readers";
import { findExamPay } from "@zoonk/ai/tasks/research/find-exam-pay";
import { formatExamName } from "../../exams/exam-name";
import { readDocumentHashes } from "../sources/document-hashes";
import { loadSourceDocuments } from "../sources/load-source-documents";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { getSharedExamNotice } from "./exam-identity";
import { isPayLookedUp, listPayJobs } from "./exam-pay";
import { checkExamPay } from "./exam-pay-check";
import { type LookedUpPay } from "./looked-up-pay";
import { type LearnerExamBlueprint, loadLearnerBlueprint } from "./words/learner-exam";

const [firstReader, secondReader] = EXAM_PAY_READERS;

const PAY_FACTS = ["amount", "currency", "per"] as const;

export type ExamPayLookup = Omit<LookedUpPay, "checkedAt"> & { examBlueprintId: string };

type PayNotice = { language: string; reading: LearnerExamBlueprint; sourceIds: string[] };

async function loadPayNotice(examBlueprintId: string): Promise<PayNotice | null> {
  const notice = await getSharedExamNotice(examBlueprintId);

  if (!notice) {
    return null;
  }

  const { language } = notice.identity;
  const reading = await loadLearnerBlueprint({ examBlueprintId, language });
  return reading && { language, reading, sourceIds: notice.sourceIds };
}

async function readPay({
  analytics,
  model,
  notice: { language, reading, sourceIds },
}: {
  analytics: ResearchAnalytics;
  model: string;
  notice: PayNotice;
}): Promise<ExamPayLookup> {
  const jobs = listPayJobs(reading);
  const exam = formatExamName(reading);
  const documents = await loadSourceDocuments(sourceIds, { preferText: true });

  const { data } = await findExamPay({
    analytics,
    documents,
    exam,
    jobs: jobs.map((job) => job ?? reading.role ?? exam),
    model,
    serviceTier: taskServiceTier("find-exam-pay"),
  });

  const texts = documents.map(({ id, text }) => ({ sourceId: id, text }));

  return {
    documents: Object.fromEntries(documents.map(({ contentHash, id }) => [id, contentHash])),
    examBlueprintId: reading.id,
    jobs: jobs.map((job, index) => {
      const finding = data.find((item) => item.job === index + 1);
      return { job, stated: finding ? checkExamPay({ finding, language, texts }) : null };
    }),
  };
}

/**
 * Internal workflow bridge. What each of a shared exam's jobs pays, read from its notice and annexes
 * as stored; null when it was already looked up in these versions of them.
 */
export async function researchExamPay({
  analytics,
  examBlueprintId,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
}): Promise<ExamPayLookup | null> {
  const notice = await loadPayNotice(examBlueprintId);

  if (
    !notice ||
    isPayLookedUp({
      documents: await readDocumentHashes(notice.sourceIds),
      reading: notice.reading,
    })
  ) {
    return null;
  }

  return readPay({ analytics, model: firstReader, notice });
}

/** Internal workflow bridge. The lookup of a notice a reader can't answer for: no job's pay is known. */
export async function findUnreadablePay(examBlueprintId: string): Promise<ExamPayLookup | null> {
  const notice = await loadPayNotice(examBlueprintId);

  return (
    notice && {
      documents: await readDocumentHashes(notice.sourceIds),
      examBlueprintId,
      jobs: listPayJobs(notice.reading).map((job) => ({ job, stated: null })),
    }
  );
}

/** Internal workflow bridge. Keeps only what a second model, never told the first's answer, reads too. */
export async function confirmExamPay({
  analytics,
  lookup,
}: {
  analytics: ResearchAnalytics;
  lookup: ExamPayLookup;
}): Promise<ExamPayLookup | null> {
  if (lookup.jobs.every(({ stated }) => stated === null)) {
    return lookup;
  }

  const notice = await loadPayNotice(lookup.examBlueprintId);

  if (!notice) {
    return null;
  }

  const second = await readPay({ analytics, model: secondReader, notice });

  return {
    ...lookup,
    jobs: lookup.jobs.map(({ job, stated }) => {
      const other = second.jobs.find((item) => item.job === job)?.stated;
      const isConfirmed = PAY_FACTS.every((fact) => stated?.[fact] === other?.[fact]);
      return { job, stated: isConfirmed ? stated : null };
    }),
  };
}
