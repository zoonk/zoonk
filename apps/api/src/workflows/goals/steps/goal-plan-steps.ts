import { type generateSkillGraph } from "@zoonk/ai/tasks/curriculum/skill-graph";
import { type AnalyticsPlatform } from "@zoonk/core/analytics/shared-properties";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import {
  type GoalRebuildFollowUp,
  recordGoalRebuildSaved,
} from "@zoonk/core/goals/goal-rebuild-follow-up";
import { prepareCourseGoalPlan } from "@zoonk/core/goals/prepare-course-goal-plan";
import { orderGoalCourses } from "@zoonk/core/library/curriculum/goal-course-bands";
import { toGoalPlanGraph } from "@zoonk/core/library/curriculum/goal-plan-graph";
import { linkResolvedCourseEdition } from "@zoonk/core/library/curriculum/link-resolved-course-edition";
import { type AudienceOpening } from "@zoonk/core/library/curriculum/opening-graph";
import { type GoalSkillGraph } from "@zoonk/core/library/curriculum/save-goal-skills";
import { createGoalPlan } from "@zoonk/core/plans/create-goal-plan";
import { isNoticeLandingExpiredError } from "@zoonk/core/plans/notice-wait";
import {
  type PlanSetupTask,
  fitPlanToRoutine,
  listPlanSetupTasks,
  runPlanSetupTask,
  selectRoutineMemory,
} from "@zoonk/core/plans/plan-setup";
import { catchPlanConflict } from "../../_shared/plan-conflict-outcome";
import { type PlanStepOutcome } from "../../_shared/plan-conflict-retry";

type GraphProvenance = Awaited<ReturnType<typeof generateSkillGraph>>["provenance"];

export async function prepareCourseGoalPlanStep(input: {
  goalId: string;
  platform: AnalyticsPlatform | null;
}): Promise<void> {
  "use step";

  await prepareCourseGoalPlan(input);
}

type GraphPlanInput = {
  courseIdsByKey: Record<string, string>;
  goalId: string;
  graph: GoalSkillGraph;
  idsByKey: Record<string, string>;
  platform: AnalyticsPlatform | null;
  provenance: GraphProvenance;
};

function toGraphPlan({
  courseIdsByKey,
  goalId,
  graph,
  idsByKey,
  platform,
  provenance,
}: GraphPlanInput) {
  const [primary] = orderGoalCourses(graph);

  return {
    goalId,
    graph: toGoalPlanGraph({ courseIdsByKey, graph, idsByKey }),
    platform,
    primaryCourseId: primary ? courseIdsByKey[primary.key] : undefined,
    provenance: {
      generatedAt: new Date(provenance.generatedAt),
      model: provenance.model,
      promptVersion: provenance.promptVersion,
      runId: provenance.runId,
    },
  };
}

export async function createGoalPlanStep({
  followUp,
  initialCourseStart,
  membersChecked,
  replacementOpening,
  waitsForNotice,
  ...input
}: GraphPlanInput & {
  followUp?: GoalRebuildFollowUp;
  initialCourseStart?: boolean;
  membersChecked: boolean;
  replacementOpening?: AudienceOpening;
  waitsForNotice: boolean;
}): Promise<PlanStepOutcome<PlanSetupTask[]>> {
  "use step";

  return catchPlanConflict(async () => {
    const plan = toGraphPlan(input);

    const { setupTasks, status } = await createGoalPlan({
      ...plan,
      followUp,
      graph: initialCourseStart ? { ...plan.graph, editionCandidate: true } : plan.graph,
      membersCheckedAt: membersChecked ? new Date() : null,
      replacementOpening,
      waitsForNotice,
    });

    if (followUp && !replacementOpening && status !== "notFound") {
      await recordGoalRebuildSaved({ followUp, goalId: input.goalId });
    }

    return setupTasks;
  });
}

export async function followNoticeStep({
  droppedNoticeSkillIds,
  ...input
}: GraphPlanInput & { droppedNoticeSkillIds: string[] }): Promise<PlanStepOutcome<boolean>> {
  "use step";

  return catchPlanConflict(async () => {
    const [built] = await Promise.allSettled([
      createGoalPlan({ ...toGraphPlan(input), droppedNoticeSkillIds, followNotice: true }),
    ]);

    if (built.status === "fulfilled") {
      return true;
    }

    const reason: unknown = built.reason;

    if (isNoticeLandingExpiredError(reason)) {
      return false;
    }

    throw reason;
  });
}

export async function linkGoalCourseEditionStep(courseId: string) {
  "use step";

  return collectCourseContentTags(() => linkResolvedCourseEdition({ courseId }));
}

export async function runPlanSetupTaskStep(
  input: Parameters<typeof runPlanSetupTask>[0],
): Promise<void> {
  "use step";

  await runPlanSetupTask(input);
}

export async function selectRoutineMemoryStep(goalId: string): Promise<string[] | null> {
  "use step";

  return selectRoutineMemory(goalId);
}

export async function fitPlanToRoutineStep(input: {
  goalId: string;
  memory: string[];
}): Promise<void> {
  "use step";

  await fitPlanToRoutine(input);
}

export async function listPlanSetupTasksStep(goalId: string): Promise<PlanSetupTask[]> {
  "use step";

  return listPlanSetupTasks(goalId);
}
