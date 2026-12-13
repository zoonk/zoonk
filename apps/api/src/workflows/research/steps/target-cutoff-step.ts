import { researchTargetCutoff } from "@zoonk/core/exams/cutoffs/find-target-cutoff";
import { recordTargetCutoff } from "@zoonk/core/exams/cutoffs/target-cutoff-research";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { publishWithExamWords } from "../publish-exam-words";

async function findTargetCutoffStep(input: Parameters<typeof researchTargetCutoff>[0]) {
  "use step";
  return researchTargetCutoff(input);
}

async function saveTargetCutoffStep(input: Parameters<typeof recordTargetCutoff>[0]) {
  "use step";
  return checkedExamPublication(() => recordTargetCutoff(input));
}

export async function lookUpTargetCutoffStep(request: Parameters<typeof findTargetCutoffStep>[0]) {
  const finding = await findTargetCutoffStep(request);

  if (finding) {
    await publishWithExamWords(
      (deferred) => saveTargetCutoffStep({ ...finding, deferred }),
      request.analytics,
      "later",
    );
  }
}
