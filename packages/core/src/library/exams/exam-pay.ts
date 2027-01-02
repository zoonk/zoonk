import { isDeepStrictEqual } from "node:util";
import { type ExamEntry, listPickedEntries } from "./exam-entries";
import { type ExamPay } from "./exam-pay-contract";
import { type LookedUpPay } from "./looked-up-pay";
import { type LearnerExamBlueprint, readLearnerExamContent } from "./words/learner-exam";

/** The option that is the job, in a notice read for several; null when the whole reading is for it. */
function getPayJob(pick: ExamEntry["pick"]): string | null {
  return pick?.subjects[0] ?? null;
}

/** The jobs a reading's pay is looked up for, one for each entry the exam's page can list from it. */
export function listPayJobs(reading: LearnerExamBlueprint): (string | null)[] {
  const offered = reading.role ? [] : listPickedEntries(reading);
  return offered.length > 0 ? offered.map(({ pick }) => getPayJob(pick)) : [null];
}

/**
 * A correction can pay something else, even one whose reading was set aside. A re-read can also name
 * the notice's jobs another way, and what was found for the old names says nothing of them.
 */
export function isPayLookedUp({
  documents,
  reading,
}: Pick<LookedUpPay, "documents"> & { reading: LearnerExamBlueprint }): boolean {
  const { pay } = readLearnerExamContent(reading).edition;
  const known = new Set(pay?.jobs.map(({ job }) => job));

  return (
    isDeepStrictEqual(pay?.documents, documents) &&
    listPayJobs(reading).every((job) => known.has(job))
  );
}

export function getEntryPay({
  pick,
  reading,
}: Pick<ExamEntry, "pick" | "reading">): ExamPay | null {
  const { pay } = readLearnerExamContent(reading).edition;
  const stated = pay?.jobs.find(({ job }) => job === getPayJob(pick))?.stated;
  return stated ? { amount: stated.amount, currency: stated.currency, per: stated.per } : null;
}
