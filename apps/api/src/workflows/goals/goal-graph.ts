import { needsMemberCheck } from "@zoonk/core/library/curriculum/add-member-skills";
import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { needsCoverageCheck } from "@zoonk/core/library/curriculum/needs-coverage-check";
import {
  type GoalOpeningSkill,
  keepOpeningFirst,
} from "@zoonk/core/library/curriculum/opening-graph";
import { keepPlanCourses } from "@zoonk/core/library/curriculum/plan-courses";
import { settleGraph } from "@zoonk/core/library/curriculum/settle-exam-graph";
import { toContentAnalytics } from "@zoonk/core/library/generation/content-analytics";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { loadGoalReferences } from "./goal-content-inputs";
import { type GoalRunContext } from "./goal-run-context";
import { buildGoalSkillGraph } from "./goal-skill-graph";
import {
  checkGraphCoverageStep,
  checkGraphMembersStep,
  pruneNoticeGraphStep,
} from "./steps/goal-curriculum-steps";
import { mergeSkillTwinsStep } from "./steps/skill-twins-step";
import { nameTopicSkills } from "./topic-skill-names";

export async function buildGraph({
  context,
  inputs,
  opening,
  researchId,
  scope,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  /** The learner's first skill, which the graph reads and starts with. */
  opening: Promise<GoalOpeningSkill | null>;
  researchId?: string | null;
  scope: CurriculumScope;
}) {
  const [built, references, first] = await Promise.all([
    opening.then((firstSkill) => buildGoalSkillGraph({ ...context, firstSkill, inputs, scope })),
    loadGoalReferences({ inputs, researchId }),
    opening,
  ]);

  const outline = inputs.graphPrompt.examBlueprint;

  const checked = needsCoverageCheck({ graph: built.graph, outline, references })
    ? await checkGraphCoverageStep({ ...context, graph: built.graph, inputs, references, scope })
    : built;

  const covered = await nameTopicSkills({
    analytics: toContentAnalytics({ ...context, scope }),
    graph: checked.graph,
    language: scope.language,
  });

  // A failed check keeps the graph as built: the plan the learner sees is the one that holds.
  const listed = needsMemberCheck(inputs)
    ? await checkGraphMembersStep({ ...context, graph: covered, inputs, scope }).catch(
        async (error: unknown) => {
          await reportFromWorkflow("Member check failed", { error });
          return covered;
        },
      )
    : covered;

  const { graph } = outline
    ? await pruneNoticeGraphStep({ graph: listed, outline })
    : { graph: listed };

  const merged = await mergeSkillTwinsStep({ ...context, graph, scope });
  const opened = keepOpeningFirst({ graph: merged, opening: first });

  const kept = keepPlanCourses({
    graph: opened.graph,
    planCourses: inputs.planCourses,
    productCourseTitle: inputs.product?.courseTitle,
    scope,
  });

  const courseIdsByKey = {
    ...built.courseIdsByKey,
    ...kept.courseIdsByKey,
    ...opened.courseIdsByKey,
  };

  return {
    ...built,
    courseIdsByKey,
    graph: outline ? settleGraph({ before: built.graph, graph: kept.graph, outline }) : kept.graph,
    savedSkillIds: opened.idsByKey,
  };
}

export type BuiltGraph = Omit<Awaited<ReturnType<typeof buildGraph>>, "savedSkillIds"> & {
  /** Skills the opening already saved. */
  savedSkillIds?: Record<string, string>;
};
