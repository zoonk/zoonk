import "server-only";
import { type CoverageCheckParams, checkCoverage } from "@zoonk/ai/tasks/curriculum/coverage-check";
import { type SkillGraphParams } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";

export function readGraphCoverage({
  graph,
  params,
  references,
}: {
  graph: Pick<CoverageCheckParams, "courses" | "skills">;
  params: Pick<
    SkillGraphParams,
    | "analytics"
    | "country"
    | "courseLevel"
    | "examBlueprint"
    | "goal"
    | "goalKind"
    | "language"
    | "serviceTier"
  >;
  references: CoverageCheckParams["references"];
}) {
  return checkCoverage({
    analytics: params.analytics,
    country: params.country,
    courseLevel: params.courseLevel,
    courses: graph.courses.map(({ countrySpecific, key, title }) => ({
      countrySpecific,
      key,
      title,
    })),
    examOutline: params.goalKind === "exam" ? params.examBlueprint : undefined,
    goal: params.goal,
    goalKind: params.goalKind,
    language: params.language,
    references,
    serviceTier: params.serviceTier,
    skills: graph.skills.map(
      ({ area, description, estimatedLessons, examWeight, key, name, topics }) => ({
        area,
        description,
        estimatedLessons,
        examWeight,
        key,
        name,
        topics,
      }),
    ),
  });
}
