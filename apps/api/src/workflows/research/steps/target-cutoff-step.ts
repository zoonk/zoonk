import { findTargetCutoff } from "@zoonk/ai/tasks/research/find-target-cutoff";
import {
  findTargetCutoffLookup,
  recordTargetCutoff,
} from "@zoonk/core/exams/cutoffs/target-cutoff-research";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { type ResearchAnalytics } from "../_utils/research-analytics";
import { publishWithExamWords } from "../publish-exam-words";

async function findTargetCutoffStep({
  analytics,
  goalId,
}: {
  analytics: ResearchAnalytics;
  goalId: string;
}) {
  "use step";

  const now = new Date();
  const today = now.toISOString().slice(0, "YYYY-MM-DD".length);
  const lookup = await findTargetCutoffLookup({ goalId, year: now.getUTCFullYear() });

  if (!lookup) {
    return;
  }

  const { data, provenance } = await findTargetCutoff({
    analytics,
    course: lookup.course,
    exam: lookup.exam,
    institution: lookup.institution,
    position: lookup.position,
    today,
  });

  return { finding: data, lookup, provenance };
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
