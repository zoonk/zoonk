import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type generateSkillGraph } from "@zoonk/ai/tasks/curriculum/skill-graph";
import { startsInsideBand } from "@zoonk/core/goals/goal-opening";
import { toProvenanceData } from "@zoonk/core/library/_utils/library-rows";
import { beginGoalCurriculum } from "@zoonk/core/library/curriculum/begin-goal-curriculum";
import {
  type RunScope,
  checkGraphCoverage,
  checkGraphMembers,
  classifyGoalScope,
} from "@zoonk/core/library/curriculum/check-goal-graph";
import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { loadExamCurriculumInputs } from "@zoonk/core/library/curriculum/exam-curriculum-inputs";
import {
  type GoalCurriculumInputs,
  loadGoalCurriculumInputs,
} from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { toGoalPlanGraph } from "@zoonk/core/library/curriculum/goal-plan-graph";
import { nameUncoveredTopicSkills } from "@zoonk/core/library/curriculum/name-topic-skills";
import { pruneGoalNoticeGraph } from "@zoonk/core/library/curriculum/prune-goal-notice-graph";
import { saveExamSkillGraph } from "@zoonk/core/library/curriculum/reusable-curriculum";
import {
  type GoalSkillGraph,
  linkGoalSkillPrerequisites,
  planGoalSkills,
  readSkillLevels,
  storeGoalSkills,
} from "@zoonk/core/library/curriculum/save-goal-skills";
import { type TopicNamedSkill } from "@zoonk/core/library/curriculum/uncovered-topic-skill";
import { toContentAnalytics } from "@zoonk/core/library/generation/content-analytics";
import { type CourseLevel } from "@zoonk/db";
import { resolveIdentities } from "../../_shared/library-identity";

type GraphProvenance = Awaited<ReturnType<typeof generateSkillGraph>>["provenance"];

export async function beginGoalCurriculumStep(input: Parameters<typeof beginGoalCurriculum>[0]) {
  "use step";

  return beginGoalCurriculum(input);
}

export async function loadGoalCurriculumStep(goalId: string): Promise<GoalCurriculumInputs | null> {
  "use step";

  return loadGoalCurriculumInputs(goalId);
}

export async function loadExamCurriculumStep(
  input: Parameters<typeof loadExamCurriculumInputs>[0],
) {
  "use step";

  return loadExamCurriculumInputs(input);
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

export async function nameTopicSkillsStep<Graph extends { skills: TopicNamedSkill[] }>(input: {
  analytics?: AiGenerationContext;
  graph: Graph;
  language: string;
}): Promise<Graph> {
  "use step";
  return nameUncoveredTopicSkills(input);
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

export async function startsInsideBandStep(goalId: string): Promise<boolean> {
  "use step";

  return startsInsideBand(goalId);
}

async function planGoalSkillsStep({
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
}) {
  "use step";

  return planGoalSkills({
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    courses,
    provenance,
    scope,
    serviceTier,
    skills,
  });
}

async function storeGoalSkillsStep(input: Parameters<typeof storeGoalSkills>[0]) {
  "use step";
  return storeGoalSkills(input);
}

export async function saveGoalSkillsStep(
  input: Parameters<typeof planGoalSkillsStep>[0],
): Promise<Record<string, string>> {
  const groups = await planGoalSkillsStep(input);

  const saved = await Promise.all(
    groups.map(async (group) =>
      storeGoalSkillsStep({ group, resolutions: await resolveIdentities(group.plan.batch) }),
    ),
  );

  return Object.fromEntries(saved.flatMap((ids) => Object.entries(ids)));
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
    provenance: toProvenanceData(provenance),
    scope,
  });
}
