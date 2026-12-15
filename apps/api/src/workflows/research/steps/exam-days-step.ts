import {
  type ExamDaysLookup,
  findExamDaysLookup,
  recordExamDays,
} from "@zoonk/core/library/exams/record-exam-days";
import {
  researchExamDays,
  storeExamDaysSource,
} from "@zoonk/core/library/exams/research-exam-days";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { readPublicPages } from "../read-upload-workflow";

export async function claimExamDaysLookupStep(
  input: Parameters<typeof findExamDaysLookup>[0],
): Promise<ExamDaysLookup | null> {
  "use step";

  return findExamDaysLookup(input);
}

export async function findExamDaysStep(
  input: Omit<Parameters<typeof researchExamDays>[0], "readScan">,
) {
  "use step";
  return researchExamDays({ ...input, readScan: readPublicPages });
}

export async function storeExamDaysSourceStep(
  input: Omit<Parameters<typeof storeExamDaysSource>[0], "readScan">,
) {
  "use step";

  return storeExamDaysSource({ ...input, readScan: readPublicPages });
}

export async function recordExamDaysStep(input: Parameters<typeof recordExamDays>[0]) {
  "use step";

  return checkedExamPublication(() => recordExamDays(input));
}
