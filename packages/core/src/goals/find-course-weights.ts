import "server-only";
import { findCourseWeights } from "@zoonk/ai/tasks/research/find-course-weights";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type ResearchAnalytics } from "../library/sources/research-analytics";
import { copyStoredCourseWeights, findCourseWeightsLookup } from "./course-weights-research";

export async function researchCourseWeights({
  analytics,
  goalId,
}: {
  analytics: ResearchAnalytics;
  goalId: string;
}) {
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
    today: toIsoDay(now),
  });

  return { finding: data, goalId, lookup, provenance };
}
