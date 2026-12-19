import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task } from "@/lib/types";
import { generateSkillGraph } from "@zoonk/ai/tasks/curriculum/skill-graph";
import { SKILL_GRAPH_CRITERIA } from "./criteria";
import { type SkillGraphCase, toLibraryLookup } from "./library-cases";
import { repairNotice } from "./notice-cases";
import { type SkillGraphOutput, checkSkillGraphOutput, scoreSkillGraph } from "./scorer";
import { TEST_CASES } from "./test-cases";

/**
 * As in production, a shared exam graph lists every course other exams use, its library's too, and
 * one with a notice writes its frame first even when that list is empty.
 */
async function generate({ library, libraryCourses, repairFrom, ...params }: SkillGraphCase) {
  const listed = [
    ...(libraryCourses ?? []),
    ...(library ?? []).map((course) => ({
      skills: course.skills.map((skill) => skill.name),
      title: course.courseTitle,
    })),
  ];

  const shared = library !== undefined || libraryCourses !== undefined;
  const framed = shared && params.examBlueprint !== undefined;
  const findLibrarySkills = framed ? toLibraryLookup(library ?? []) : undefined;

  const result =
    repairFrom && params.examBlueprint
      ? await repairNotice({ graph: repairFrom, outline: params.examBlueprint, params })
      : await generateSkillGraph({ ...params, findLibrarySkills, libraryCourses: listed });

  const { phases: _phases, ...data } = result.data;

  return {
    ...result,
    data: { ...data, ...("repaired" in result && { repaired: result.repaired }) },
  };
}

export const skillGraphTask: Task<SkillGraphCase, SkillGraphOutput> = {
  codeChecks: checkSkillGraphOutput,
  criteria: SKILL_GRAPH_CRITERIA,
  description:
    "Map a goal to courses and skills ordered by round and prerequisite, with lesson estimates",
  generate,
  id: "skill-graph",
  name: "Skill graph",
  priorities: {
    comparison: {
      criteria: {
        aiEraSkills: "counts",
        coverage: "counts",
        goalFit: "counts",
        granularity: "counts",
        noFiller: "counts",
        orderAndPrerequisites: "counts",
      },
      preference: "canBlock",
      trade: COMPARISON_TRADES.core,
    },
    distribution: "shared",
    first: "quality",
    reads: "A learner sees their plan's skills as they're named",
    reason:
      "Skills are reused across goals; the pricier model kept foundations the cheaper one dropped",
    waits: "A learner waits: skills stream as they're named",
  },
  score: scoreSkillGraph,
  testCases: TEST_CASES,
};
