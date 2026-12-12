import { describe, expect, it } from "vitest";
import { type CurriculumScope } from "./curriculum-scope";
import { type PlanCourse, keepPlanCourses } from "./plan-courses";
import { type GoalSkillGraph } from "./save-goal-skills";

type GraphCourse = GoalSkillGraph["courses"][number];

const scope: CurriculumScope = {
  audience: null,
  country: "PT",
  generalGoal: "Reproductive medicine",
  language: "pt",
  ownerId: null,
  targetLanguage: null,
};

function graphWith(courses: GraphCourse[]): GoalSkillGraph {
  return { courses, estimatedHours: 10, phases: [], skills: [] };
}

function planCourse(attrs: Partial<PlanCourse>): PlanCourse {
  return {
    audience: null,
    country: null,
    id: "planned-course",
    ownerId: null,
    skills: ["Explicar o ciclo menstrual"],
    title: "Medicina reprodutiva",
    ...attrs,
  };
}

const rewritten: GraphCourse = {
  countrySpecific: false,
  key: "reproductive",
  levels: ["beginner"],
  title: "Medicina Reprodutiva",
};

describe(keepPlanCourses, () => {
  it("keeps the plan's course when the rewritten graph judges its country scope otherwise", () => {
    const kept = keepPlanCourses({
      graph: graphWith([rewritten]),
      planCourses: [planCourse({ country: "PT" })],
      scope,
    });

    expect(kept.courseIdsByKey).toStrictEqual({ reproductive: "planned-course" });
    expect(kept.graph.courses).toStrictEqual([{ ...rewritten, countrySpecific: true }]);
  });

  it("leaves a course to the Library when the plan's is another audience's or another country's", () => {
    const graph = graphWith([{ ...rewritten, practitioner: true }]);

    const practitioner = keepPlanCourses({
      graph,
      planCourses: [planCourse({})],
      scope: { ...scope, audience: "practitioner" },
    });

    const otherCountry = keepPlanCourses({
      graph: graphWith([rewritten]),
      planCourses: [planCourse({ country: "BR" })],
      scope,
    });

    expect(practitioner).toStrictEqual({ courseIdsByKey: {}, graph });
    expect(otherCountry.courseIdsByKey).toStrictEqual({});
  });
});
