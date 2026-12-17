import { type GraphBandsFill } from "@zoonk/core/language/aims/fill-graph-bands";
import { getWorkflowMetadata } from "workflow";
import { startOnce } from "../_shared/run-token";
import { prepareCurriculum } from "../goals/prepared-curriculum";
import {
  decideGoalScopeStep,
  keepMaterialPrivate,
  loadGoalCurriculumStep,
} from "../goals/steps/goal-curriculum-steps";
import { getSkillLevelsToken, skillLevelsWorkflow } from "./skill-levels-workflow";
import { fillLanguageGraphBandsStep } from "./steps/fill-language-bands-steps";

export function getLanguageBandsToken(goalId: string): string {
  return `language-bands:${goalId}`;
}

/**
 * Gives a language plan made before every graph had to reach the highest aim the bands it lacks:
 * a whole graph for the same goal, shared by a goal with the same answers or written now, and
 * its situations in those bands after the plan's own.
 */
export async function fillLanguageBandsWorkflow({
  goalId,
}: {
  goalId: string;
}): Promise<GraphBandsFill> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const initial = await loadGoalCurriculumStep(goalId);

  if (!initial || initial.goal.kind !== "language") {
    return "notFound";
  }

  const context = { analytics: { distinctId: initial.goal.userId, goalId }, workflowRunId };
  const decided = await decideGoalScopeStep({ ...context, inputs: initial });
  const scope = keepMaterialPrivate({ inputs: initial, scope: decided });

  const { built, reused, saved } = await prepareCurriculum({
    context,
    inputs: initial,
    opening: Promise.resolve(null),
    rebuild: false,
    scope,
  });

  const { courseIdsByKey, idsByKey } = await saved;

  if (!reused) {
    await startOnce(
      skillLevelsWorkflow,
      [{ analytics: context.analytics, skillIds: Object.values(idsByKey), wait: "soon" }],
      getSkillLevelsToken(workflowRunId),
    );
  }

  return fillLanguageGraphBandsStep({ courseIdsByKey, goalId, graph: built.graph, idsByKey });
}
