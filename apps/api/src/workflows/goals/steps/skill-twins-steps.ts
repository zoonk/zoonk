import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import {
  type SkillTwin,
  type TwinQuestion,
  findSkillTwin,
  listTwinQuestions,
  mergeGraphSkillTwins,
} from "@zoonk/core/library/curriculum/merge-skill-twins";
import { type GoalSkillGraph } from "@zoonk/core/library/curriculum/save-goal-skills";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "@zoonk/core/library/generation/content-analytics";

export async function listTwinQuestionsStep(
  input: Parameters<typeof listTwinQuestions>[0],
): Promise<TwinQuestion[]> {
  "use step";

  return listTwinQuestions(input);
}

export async function findSkillTwinStep({
  analytics,
  question,
  scope,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  question: TwinQuestion;
  scope: CurriculumScope;
  workflowRunId: string;
}): Promise<SkillTwin | null> {
  "use step";

  return findSkillTwin({
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    question,
    scope,
  });
}

export async function mergeSkillTwinsStep(
  input: Parameters<typeof mergeGraphSkillTwins>[0],
): Promise<GoalSkillGraph> {
  "use step";

  return mergeGraphSkillTwins(input);
}
