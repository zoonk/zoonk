import { type ContentAudience } from "@zoonk/db/enums";
import { normalizeString } from "@zoonk/utils/string";
import { getContentCountryScope } from "../content-country";
import { type CurriculumScope, getGraphCourseScope } from "./curriculum-scope";
import { type GoalSkillGraph } from "./save-goal-skills";

/** A course the goal's plan teaches in, with the names of the skills it teaches there. */
export type PlanCourse = {
  audience: ContentAudience | null;
  country: string | null;
  id: string;
  ownerId: string | null;
  skills: string[];
  title: string;
};

function findPlanCourse({
  course,
  planCourses,
  scope,
}: {
  course: GoalSkillGraph["courses"][number];
  planCourses: readonly PlanCourse[];
  scope: CurriculumScope;
}): PlanCourse | undefined {
  const own = getGraphCourseScope({ course, scope });
  const title = normalizeString(course.title);

  return planCourses.find(
    (planned) =>
      normalizeString(planned.title) === title &&
      planned.audience === (own.audience ?? null) &&
      planned.ownerId === own.ownerId &&
      (planned.country === null || planned.country === getContentCountryScope(scope)),
  );
}

/**
 * A goal written again keeps its plan's courses: a graph course titled as one of them is that
 * course, even when the graph now judges its country scope otherwise, so the learner's chapters
 * and progress stay where they are instead of moving to a copy. A changed audience is a different
 * course, and a country course stays with its country.
 */
export function keepPlanCourses({
  graph,
  planCourses,
  scope,
}: {
  graph: GoalSkillGraph;
  planCourses: readonly PlanCourse[];
  scope: CurriculumScope;
}): { courseIdsByKey: Record<string, string>; graph: GoalSkillGraph } {
  const kept = graph.courses.flatMap((course) => {
    const planned = findPlanCourse({ course, planCourses, scope });
    return planned ? [{ course, planned }] : [];
  });

  if (kept.length === 0) {
    return { courseIdsByKey: {}, graph };
  }

  const byKey = new Map(kept.map(({ course, planned }) => [course.key, planned]));

  return {
    courseIdsByKey: Object.fromEntries(kept.map(({ course, planned }) => [course.key, planned.id])),
    graph: {
      ...graph,
      courses: graph.courses.map((course) => {
        const planned = byKey.get(course.key);
        return planned ? { ...course, countrySpecific: planned.country !== null } : course;
      }),
    },
  };
}
