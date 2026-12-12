import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { checkMemberCoverage } from "@zoonk/ai/tasks/curriculum/member-coverage";
import { classifyGoalSpecificity } from "@zoonk/ai/tasks/identity/goal-specificity";
import { type ContentAnalytics, toContentAnalytics } from "../generation/content-analytics";
import { applyGraphCoverage } from "./add-coverage-skills";
import { addMemberSkills } from "./add-member-skills";
import { readGraphCoverage } from "./check-graph-coverage";
import { getStartedCourseScope } from "./course-start-graph";
import { type CurriculumScope, toPrivateScope } from "./curriculum-scope";
import { type GoalCurriculumInputs } from "./goal-curriculum-inputs";
import { type GoalSkillGraph } from "./save-goal-skills";
import { toLanguageGoal, toScopedGraphPrompt } from "./shared-graph-prompt";

export type RunScope = { analytics?: ContentAnalytics; workflowRunId: string };

export async function classifyGoalScope({
  analytics,
  inputs,
  workflowRunId,
}: RunScope & { inputs: GoalCurriculumInputs }): Promise<CurriculumScope> {
  const { goal } = inputs;
  const startedCourse = inputs.startedCourse ?? inputs.sourceCourse;

  const shared = {
    audience: goal.audience ?? null,
    country: goal.contentCountry,
    language: goal.language,
    ownerId: null,
    targetLanguage: goal.targetLanguage,
  };

  if (startedCourse) {
    const scope = getStartedCourseScope({ course: startedCourse, goal });
    return inputs.exams.length > 0 ? { ...scope, exams: inputs.exams } : scope;
  }

  if (goal.kind === "language" && goal.targetLanguage) {
    return {
      ...shared,
      generalGoal: toLanguageGoal({ language: goal.language, targetLanguage: goal.targetLanguage }),
    };
  }

  // Lessons from the learner's own material cite it, a shared graph never reads the learner's
  // answers to follow-up questions, and only a class decides what its own test covers, so none of
  // them is shared.
  if (inputs.hasMaterial || inputs.classTest || inputs.asksFollowUps) {
    return toPrivateScope(goal);
  }

  const { data } = await classifyGoalSpecificity({
    analytics: toContentAnalytics({ analytics, scope: shared, workflowRunId }),
    goal: goal.prompt,
    language: goal.language,
  });

  // A model's general form of the learner's words can still carry their target ("750 points for
  // medicine"), so an exam's shared content is written for the exam.
  const generalGoal = inputs.examIdentity ?? data.generalGoal;

  if (data.privateCourse || !generalGoal) {
    return toPrivateScope(goal);
  }

  return { ...shared, exams: inputs.exams, generalGoal };
}

type MemberCheckInputs = RunScope & {
  inputs: Pick<
    GoalCurriculumInputs,
    "examIdentity" | "goal" | "graphPrompt" | "hasMaterial" | "sharedContext" | "startedCourse"
  >;
  scope: CurriculumScope;
};

/**
 * Adds a skill for each member of the complete list the goal names that the graph leaves out. It
 * reads the goal the way its graph was written, so a shared one never sees the learner's words.
 */
export async function checkGraphMembers({
  analytics,
  graph,
  inputs,
  scope,
  workflowRunId,
}: MemberCheckInputs & { graph: GoalSkillGraph }): Promise<GoalSkillGraph> {
  const prompt = toScopedGraphPrompt({ inputs, scope });

  const { data } = await checkMemberCoverage({
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    goal: prompt.goal,
    language: prompt.language,
    serviceTier: chooseServiceTier({ wait: "learner" }),
    skills: graph.skills.map(({ key, name }) => ({ key, name })),
  });

  return addMemberSkills({ coverage: data, graph });
}

export async function checkGraphCoverage({
  analytics,
  graph,
  inputs,
  references,
  scope,
  workflowRunId,
}: RunScope & {
  graph: GoalSkillGraph;
  inputs: Pick<
    GoalCurriculumInputs,
    "examIdentity" | "goal" | "graphPrompt" | "hasMaterial" | "sharedContext" | "startedCourse"
  >;
  references: GoalCurriculumInputs["references"];
  scope: CurriculumScope;
}): Promise<{ changed: boolean; graph: GoalSkillGraph }> {
  const prompt = toScopedGraphPrompt({ inputs, scope });

  const { data } = await readGraphCoverage({
    graph,
    params: {
      ...prompt,
      analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
      serviceTier: chooseServiceTier({ wait: "learner" }),
    },
    references,
  });

  return applyGraphCoverage({
    coverage: data,
    graph,
    outline: prompt.goalKind === "exam" ? prompt.examBlueprint : undefined,
  });
}
