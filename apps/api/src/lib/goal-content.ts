import "server-only";
import { startResearch } from "@/lib/research";
import { startOnce } from "@/workflows/_shared/run-token";
import {
  explainQuestionWorkflow,
  getExplainQuestionToken,
} from "@/workflows/explain/explain-question-workflow";
import { getGoalContentToken, goalContentWorkflow } from "@/workflows/goals/goal-content-workflow";
import { getGoalRebuildAsk } from "@/workflows/goals/goal-rebuild-ask";
import { rebuildGoalCurriculumWorkflow } from "@/workflows/goals/rebuild-goal-curriculum-workflow";
import { getRequestPlatform } from "@zoonk/core/analytics/request-platform";
import { type SavedRuns } from "@zoonk/core/goals/create-goals";
import { getGoalGenerationId } from "@zoonk/core/goals/get-goal-generation-id";
import { type GoalRebuildFollowUp } from "@zoonk/core/goals/goal-rebuild-follow-up";
import { isResearchedGoalKind } from "@zoonk/core/goals/goal-research";
import { recordGoalGeneration } from "@zoonk/core/goals/record-goal-generation";
import { type GoalKind } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { type z } from "zod";
import { type goalGenerationSchema } from "./openapi/schemas/content-generation";

type GoalRef = { followUp?: GoalRebuildFollowUp; id: string; kind: GoalKind };

type GoalGeneration = z.infer<typeof goalGenerationSchema>;

async function startGoalRun({
  goal,
  researchId,
}: {
  goal: GoalRef;
  researchId: string | null;
}): Promise<GoalGeneration> {
  const platform = await getRequestPlatform();

  if (goal.kind === "explain") {
    const generationId = await startOnce(
      explainQuestionWorkflow,
      [{ goalId: goal.id, platform }],
      getExplainQuestionToken(goal.id),
    );

    return { generationId, goalId: goal.id, kind: "explanation" };
  }

  if (goal.followUp) {
    const { followUp } = goal;

    const generationId = await startOnce(
      rebuildGoalCurriculumWorkflow,
      [{ followUp, goalId: goal.id, platform, researchId }],
      getGoalRebuildAsk({ followUp, goalId: goal.id }),
    );

    return { generationId, goalId: goal.id, kind: "curriculum" };
  }

  const generationId = await startOnce(
    goalContentWorkflow,
    [{ goalId: goal.id, platform, researchId }],
    getGoalContentToken({ goalId: goal.id }),
  );

  return { generationId, goalId: goal.id, kind: "curriculum" };
}

/** The run is saved on the goal before this answers, so the goal's screens follow it at once. */
export async function startGoalGeneration({
  goal,
  researchId = null,
}: {
  goal: GoalRef;
  researchId?: string | null;
}): Promise<GoalGeneration> {
  const previous = await getGoalGenerationId({ goalId: goal.id });

  if (previous.status !== "ready") {
    throw new Error("The goal is no longer available to start.");
  }

  const generation = await startGoalRun({ goal, researchId });

  await recordGoalGeneration({
    clearFailure: false,
    expectedGenerationId: previous.generationId,
    followUp: goal.followUp,
    generationId: generation.generationId,
    goalId: goal.id,
  });

  return generation;
}

/** A start that fails never undoes the goal; asking again starts it. */
export async function startGoalGenerationOrReport(input: {
  goal: GoalRef;
  researchId?: string | null;
}): Promise<GoalGeneration | null> {
  const { data, error } = await safeAsync(() => startGoalGeneration(input));

  if (error) {
    reportFailure("A goal's run didn't start", { error, tags: { "goal.id": input.goal.id } });
    return null;
  }

  return data;
}

type GoalResearch = { goalId: string; researchId: string };

async function startGoalResearchOrReport(goal: GoalRef): Promise<GoalResearch | null> {
  const { data: researchId, error } = await safeAsync(() => startResearch({ goalId: goal.id }));

  if (error) {
    reportFailure("A goal's research didn't start", { error, tags: { "goal.id": goal.id } });
    return null;
  }

  return { goalId: goal.id, researchId };
}

async function startGoalResearch(goals: readonly GoalRef[]): Promise<GoalResearch[]> {
  const runs = await Promise.all(
    goals
      .filter((goal) => isResearchedGoalKind(goal.kind))
      .map((goal) => startGoalResearchOrReport(goal)),
  );

  return runs.filter((run) => run !== null);
}

async function startGoalContent({
  goals,
  research,
}: {
  goals: readonly GoalRef[];
  research: readonly GoalResearch[];
}): Promise<GoalGeneration[]> {
  const started = await Promise.all(
    goals.map((goal) =>
      startGoalGenerationOrReport({
        goal,
        researchId: research.find((entry) => entry.goalId === goal.id)?.researchId,
      }),
    ),
  );

  return started.filter((generation) => generation !== null);
}

function toGenerationKind(kind: GoalKind): GoalGeneration["kind"] {
  return kind === "explain" ? "explanation" : "curriculum";
}

/**
 * A start that fails is reported and never undoes the goal. A run a goal already saved (a card
 * confirmed again) is followed instead of paid for twice, and only missing work starts.
 */
export async function startGoalWork(goals: readonly GoalRef[], saved: readonly SavedRuns[] = []) {
  const savedFor = (goal: GoalRef) => saved.find((run) => run.goalId === goal.id);

  const research = [
    ...saved.flatMap((run) =>
      run.researchId ? [{ goalId: run.goalId, researchId: run.researchId }] : [],
    ),
    ...(await startGoalResearch(goals.filter((goal) => !savedFor(goal)?.researchId))),
  ];

  const followed = goals.flatMap((goal) => {
    const generationId = savedFor(goal)?.generationId;

    return generationId
      ? [{ generationId, goalId: goal.id, kind: toGenerationKind(goal.kind) }]
      : [];
  });

  const started = await startGoalContent({
    goals: goals.filter((goal) => !savedFor(goal)?.generationId),
    research,
  });

  return { generations: [...followed, ...started], research };
}

/**
 * For a goal an earlier request made: follows the run it saved, and starts its work when that
 * request ended before any run was saved, so asking again recovers it.
 */
export async function resumeGoalWork(goal: GoalRef) {
  const saved = await getGoalGenerationId({ goalId: goal.id });
  const generationId = saved.status === "ready" ? saved.generationId : null;

  if (!generationId) {
    return startGoalWork([goal]);
  }

  return {
    generations: [{ generationId, goalId: goal.id, kind: toGenerationKind(goal.kind) }],
    research: [],
  };
}
