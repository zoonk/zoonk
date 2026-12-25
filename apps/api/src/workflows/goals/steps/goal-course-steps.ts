import { type ServiceTier } from "@zoonk/ai/provider-options";
import {
  findOrCreateGoalCourse,
  writeGoalCourseSearchTerms,
} from "@zoonk/core/library/curriculum/find-or-create-goal-course";
import { findGoalProductCourse } from "@zoonk/core/library/products/goal-courses";

type CourseInput = Parameters<typeof findOrCreateGoalCourse>[0];

export async function writeGoalCourseSearchTermsStep(
  input: Pick<CourseInput, "analytics" | "format" | "scope" | "title"> & {
    serviceTier?: ServiceTier;
  },
) {
  "use step";
  return writeGoalCourseSearchTerms(input);
}

export async function findGoalProductCourseStep(
  input: Parameters<typeof findGoalProductCourse>[0],
) {
  "use step";
  const result = await findGoalProductCourse(input);
  return result?.course.id ?? null;
}

export async function findGoalCourseStep(
  input: Omit<CourseInput, "searchTerms"> & { searchTerms: string[] },
) {
  "use step";

  const { course } = await findOrCreateGoalCourse(input);
  return course.id;
}
