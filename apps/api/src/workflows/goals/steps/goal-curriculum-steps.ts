import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type generateSkillGraph } from "@zoonk/ai/tasks/curriculum/skill-graph";
import { beginGoalCurriculum } from "@zoonk/core/library/curriculum/begin-goal-curriculum";
import {
  type RunScope,
  checkGraphCoverage,
  checkGraphMembers,
  classifyGoalScope,
} from "@zoonk/core/library/curriculum/check-goal-graph";
import {
  type CurriculumScope,
  toPrivateScope,
} from "@zoonk/core/library/curriculum/curriculum-scope";
import {
  type GoalCurriculumInputs,
  loadGoalCurriculumInputs,
} from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { toGoalPlanGraph } from "@zoonk/core/library/curriculum/goal-plan-graph";
import { pruneGoalNoticeGraph } from "@zoonk/core/library/curriculum/prune-goal-notice-graph";
import { saveExamSkillGraph } from "@zoonk/core/library/curriculum/reusable-curriculum";
import {
  type GoalSkillGraph,
  linkGoalSkillPrerequisites,
  readSkillLevels,
  saveGoalSkills,
} from "@zoonk/core/library/curriculum/save-goal-skills";
import { toContentAnalytics } from "@zoonk/core/library/generation/content-analytics";
import { type CourseLevel } from "@zoonk/db";

type GraphProvenance = Awaited<ReturnType<typeof generateSkillGraph>>["provenance"];

export async function beginGoalCurriculumStep(input: Parameters<typeof beginGoalCurriculum>[0]) {
  "use step";

  return beginGoalCurriculum(input);
}

export async function loadGoalCurriculumStep(goalId: string): Promise<GoalCurriculumInputs | null> {
  "use step";

  return loadGoalCurriculumInputs(goalId);
}

export function keepMaterialPrivate({
  inputs,
  scope,
}: {
  inputs: Pick<GoalCurriculumInputs, "goal" | "hasMaterial">;
  scope: CurriculumScope;
}): CurriculumScope {
  return inputs.hasMaterial && !scope.ownerId ? toPrivateScope(inputs.goal) : scope;
}

export async function classifyGoalScopeStep(input: RunScope & { inputs: GoalCurriculumInputs }) {
  "use step";

  return classifyGoalScope(input);
}

export async function decideGoalScopeStep({
  classified,
  ...input
}: RunScope & { classified?: CurriculumScope; inputs: GoalCurriculumInputs }) {
  "use step";

  return classified
    ? { ...classified, audience: input.inputs.goal.audience }
    : classifyGoalScope(input);
}

export async function checkGraphCoverageStep(input: Parameters<typeof checkGraphCoverage>[0]) {
  "use step";
  return checkGraphCoverage(input);
}

export async function checkGraphMembersStep(input: Parameters<typeof checkGraphMembers>[0]) {
  "use step";
  return checkGraphMembers(input);
}

export async function pruneNoticeGraphStep(input: Parameters<typeof pruneGoalNoticeGraph>[0]) {
  "use step";

  return pruneGoalNoticeGraph(input);
}

export async function readSkillLevelsStep(
  skillIds: string[],
): Promise<Record<string, CourseLevel>> {
  "use step";

  return readSkillLevels(skillIds);
}

export async function saveGoalSkillsStep({
  analytics,
  courses,
  provenance,
  scope,
  serviceTier,
  skills,
  workflowRunId,
}: RunScope & {
  courses?: GoalSkillGraph["courses"];
  provenance: GraphProvenance;
  scope: CurriculumScope;
  serviceTier?: ServiceTier;
  skills: GoalSkillGraph["skills"];
}): Promise<Record<string, string>> {
  "use step";

  return saveGoalSkills({
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    courses,
    provenance,
    scope,
    serviceTier,
    skills,
  });
}

export async function linkSkillPrerequisitesStep(input: {
  idsByKey: Record<string, string>;
  skills: GoalSkillGraph["skills"];
}): Promise<void> {
  "use step";

  await linkGoalSkillPrerequisites(input);
}

export async function saveExamSkillGraphStep({
  courseIdsByKey,
  graph,
  idsByKey,
  inputs,
  previous,
  provenance,
  scope,
}: {
  courseIdsByKey: Record<string, string>;
  graph: GoalSkillGraph;
  idsByKey: Record<string, string>;
  inputs: GoalCurriculumInputs;
  previous?: {
    courseIdsByKey: Record<string, string>;
    graph: GoalSkillGraph;
    idsByKey: Record<string, string>;
  };
  provenance: GraphProvenance;
  scope: CurriculumScope;
}): Promise<void> {
  "use step";

  await saveExamSkillGraph({
    expectedGraph: previous && toGoalPlanGraph(previous),
    graph: toGoalPlanGraph({ courseIdsByKey, graph, idsByKey }),
    inputs,
    provenance: {
      generatedAt: new Date(provenance.generatedAt),
      model: provenance.model,
      promptVersion: provenance.promptVersion,
      runId: provenance.runId,
    },
    scope,
  });
}
