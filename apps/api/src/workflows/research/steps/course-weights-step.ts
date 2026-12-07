import { findCourseWeights } from "@zoonk/ai/tasks/research/find-course-weights";
import {
  copyStoredCourseWeights,
  findCourseWeightsLookup,
  recordCourseWeights,
} from "@zoonk/core/goals/course-weights-research";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { type ResearchAnalytics } from "../_utils/research-analytics";
import { publishWithExamWords } from "../publish-exam-words";

async function findCourseWeightsStep({
  analytics,
  goalId,
}: {
  analytics: ResearchAnalytics;
  goalId: string;
}) {
  "use step";

  const now = new Date();
  const lookup = await findCourseWeightsLookup({ goalId, year: now.getUTCFullYear() });

  if (!lookup || (await copyStoredCourseWeights({ goalId, lookup }))) {
    return;
  }

  const { data, provenance } = await findCourseWeights({
    analytics,
    course: lookup.course,
    exam: lookup.exam,
    institution: lookup.institution,
    subjects: lookup.subjects,
    today: now.toISOString().slice(0, "YYYY-MM-DD".length),
  });

  return { finding: data, goalId, lookup, provenance };
}

async function saveCourseWeightsStep(input: Parameters<typeof recordCourseWeights>[0]) {
  "use step";
  return checkedExamPublication(() => recordCourseWeights(input));
}

export async function lookUpCourseWeightsStep(
  request: Parameters<typeof findCourseWeightsStep>[0],
) {
  const finding = await findCourseWeightsStep(request);

  if (finding) {
    await publishWithExamWords(
      (deferred) => saveCourseWeightsStep({ ...finding, deferred }),
      request.analytics,
      "later",
    );
  }
}
