import "server-only";
import { db } from "@zoonk/db";
import { hasUnitCalls } from "../../checkpoints/_utils/call-access";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { getOwnedGoal } from "../../learner/get-owned-goal";
import { measureLessons, readGoalNumber } from "../../plans/_utils/goal-number";
import { groupBySubject, loadStageCards, toStageRows } from "../../plans/_utils/stage-view";
import { loadStartedItems } from "../../plans/path/load-path-inputs";
import { readPathItems } from "../../plans/path/path-items";
import { parsePlanGraph, parsePlanSettings } from "../../plans/path/plan-state";
import { listNumberedStages, listStages } from "../../plans/path/stages";
import { leaveOutCalls } from "../../plans/path/unit-calls";
import { type GoalStages } from "../../plans/stage-contract";

export type GoalStagesResult =
  | { stages: GoalStages; status: "ready" }
  | { status: "notFound" | "planNotReady" | "unauthorized" };

/**
 * Every stage of the signed-in learner's goal, whatever the goal's status, with how much of it and
 * of each subject is done. It only reads.
 */
export async function getGoalStages({ goalId }: { goalId: string }): Promise<GoalStagesResult> {
  "use cache: private";

  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;

  const [plan, saved, calls, started] = await Promise.all([
    readSavedPlan(userId, goalId),
    readPathItems(userId, goalId),
    hasUnitCalls({ goalKind: goal.kind, readSubscription: readActiveSubscription, userId }),
    loadStartedItems(db, goalId),
  ]);

  if (!plan || !saved?.length) {
    return { status: "planNotReady" };
  }

  const graph = parsePlanGraph(plan.graph);
  const startedItemIds = new Set(started.keys());
  const { items } = leaveOutCalls({ calls, items: saved, startedItemIds });
  const stages = listStages(items);

  const [cards, progress] = await Promise.all([
    loadStageCards({
      graph,
      settings: parsePlanSettings(plan.settings),
      shown: listNumberedStages(stages),
      stages,
    }),
    readGoalNumber({ goal, items }),
  ]);

  const areas = goal.kind === "language" ? [] : groupBySubject({ graph, items });
  // An exam names its subjects even when one is all there is; any other plan, its modules.
  const subjects = goal.kind === "exam" || areas.length > 1 ? areas : [];

  return inLearnerScript(
    {
      stages: {
        goalId,
        progress,
        stages: toStageRows({
          cards,
          hasSubjects: subjects.length > 0,
          items,
          stages,
          startedItemIds,
        }),
        subjects: subjects.map(({ items: own, name }) => ({ name, progress: measureLessons(own) })),
      },
      status: "ready" as const,
    },
    { language: getGoalContentLanguage(goal), userId },
  );
}
