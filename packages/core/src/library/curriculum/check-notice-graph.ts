import "server-only";
import { type SkillGraphParams } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { applyGraphCoverage } from "./add-coverage-skills";
import { readGraphCoverage } from "./check-graph-coverage";
import { type GoalCurriculumInputs } from "./goal-curriculum-inputs";
import { placeNoticeSkills } from "./notice-graph-sections";
import { type GoalSkillGraph } from "./save-goal-skills";

export type NoticeGraphParams = Omit<
  SkillGraphParams,
  "examBlueprint" | "findLibrarySkills" | "onSkillNamed"
> & { examBlueprint: NonNullable<SkillGraphParams["examBlueprint"]> };

export type NoticeGraphCheck = {
  graph: GoalSkillGraph;
  params: NoticeGraphParams;
  references: GoalCurriculumInputs["references"];
};

export async function checkNoticeSkills(input: NoticeGraphCheck) {
  const { data, provenance } = await readGraphCoverage(input);

  return {
    ...placeNoticeSkills({
      coverage: data,
      graph: input.graph,
      outline: input.params.examBlueprint,
    }),
    provenance,
  };
}

export async function coverNoticeRemainder(input: NoticeGraphCheck) {
  const { data, provenance } = await readGraphCoverage(input);

  return {
    ...applyGraphCoverage({
      coverage: data,
      graph: input.graph,
      outline: input.params.examBlueprint,
    }),
    provenance,
  };
}
