import { recordCourseWeights } from "@zoonk/core/goals/course-weights-research";
import { researchCourseWeights } from "@zoonk/core/goals/find-course-weights";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { publishWithExamWords } from "../publish-exam-words";

async function findCourseWeightsStep(input: Parameters<typeof researchCourseWeights>[0]) {
  "use step";
  return researchCourseWeights(input);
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
