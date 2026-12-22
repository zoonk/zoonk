import { type ContentAudience } from "@zoonk/db/enums";
import { normalizeString } from "@zoonk/utils/string";
import { getContentCountryScope } from "../content-country";
import { type PrivateTo, getPrivateReaderId } from "../private-to";
import { type CurriculumScope, getGraphCourseScope } from "./curriculum-scope";
import { type GoalSkillGraph } from "./save-goal-skills";

/** A course the goal's plan teaches in, with the names of the skills it teaches there. */
export type PlanCourse = PrivateTo & {
  audience: ContentAudience | null;
  country: string | null;
  id: string;
  skills: string[];
  title: string;
};

/** The plan's courses this graph may name: its own scope's, so a private plan stays private. */
export function listScopePlanCourses({
  planCourses,
  scope,
}: {
  planCourses: readonly PlanCourse[];
  scope: PrivateTo;
}): PlanCourse[] {
  return planCourses.filter((planned) => getPrivateReaderId(planned) === getPrivateReaderId(scope));
}

/**
 * A country course the graph now judges the same everywhere stays the goal's; a course the graph
 * judges a country's is kept only in that country, since a neutral course is the language's own.
 */
function sharesCountry({ own, planned }: { own: string | null; planned: string | null }) {
  return planned === own || own === null;
}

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
  const goalCountry = getContentCountryScope(scope);

  return listScopePlanCourses({ planCourses, scope }).find(
    (planned) =>
      normalizeString(planned.title) === title &&
      planned.audience === (own.audience ?? null) &&
      (planned.country === null || planned.country === goalCountry) &&
      sharesCountry({ own: own.country ?? null, planned: planned.country }),
  );
}

/**
 * A goal written again keeps its plan's courses: a graph course titled as one of them is that
 * course, even when the graph now judges it the same everywhere, so the learner's chapters and
 * progress stay where they are instead of moving to a copy. A changed audience or owner is a
 * different course, and the goal's product course is left to the product.
 */
export function keepPlanCourses({
  graph,
  planCourses,
  productCourseTitle,
  scope,
}: {
  graph: GoalSkillGraph;
  planCourses: readonly PlanCourse[];
  productCourseTitle?: string;
  scope: CurriculumScope;
}): { courseIdsByKey: Record<string, string>; graph: GoalSkillGraph } {
  const product = productCourseTitle && normalizeString(productCourseTitle);

  const kept = graph.courses.flatMap((course) => {
    const planned =
      normalizeString(course.title) === product
        ? undefined
        : findPlanCourse({ course, planCourses, scope });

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
