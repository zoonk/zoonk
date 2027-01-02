import "server-only";
import {
  loadGoalPathContext,
  readGoalPathContext,
  readGoalStops,
  tagGoalDay,
  toAgendaContext,
} from "../../../learner/facts/goal-next";
import { readGoalNumber } from "../../../plans/_utils/goal-number";
import {
  findCurrentStage,
  listRoadStages,
  loadStageCards,
  toRoad,
  toStageView,
} from "../../../plans/_utils/stage-view";
import { type PathItem } from "../../../plans/path/path-item";
import { findNextItem } from "../../../plans/path/path-stages";
import { type Stage, listNumberedStages, listStages } from "../../../plans/path/stages";
import { loadLearnStops, loadStageStops } from "../../../stops/_utils/learn-stops";
import { type PathFacts } from "../../../stops/_utils/path-facts";
import { type GoalStop } from "../../../stops/goal-next-contract";
import { type PickedStage, type StageWithStops } from "../learn-contract";

type ShownStage = { place: Stage<PathItem>; stops: GoalStop[] };

/** The road around a stage, or around the learner, and the stage itself with its stops. */
async function toStageAndRoad({
  center,
  facts,
  isExam,
  stage,
}: {
  center: number | null;
  facts: Pick<PathFacts, "graph" | "items" | "settings">;
  isExam: boolean;
  stage: ShownStage | null;
}) {
  const { graph, items, settings } = facts;
  const all = listStages(items);
  const stages = listNumberedStages(all);
  const next = findNextItem(items);

  const shown = listRoadStages({
    center: stages.find(({ id }) => id === center) ?? findCurrentStage({ next, stages }),
    stages,
  });

  const cards = await loadStageCards({
    graph,
    settings,
    shown: stage ? [...shown, stage.place] : shown,
    stages: all,
  });

  const view: StageWithStops | null = stage && {
    ...toStageView({ cards, isExam, next, stage: stage.place }),
    stops: stage.stops,
  };

  return { road: toRoad({ cards, items, shown, stages }), stage: view };
}

/** The path as Learn shows it, after ownership is authorized. Null without a built plan. */
export async function readLearnPath(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  tagGoalDay(userId);

  const [context, agenda] = await Promise.all([
    readGoalPathContext(userId, goalId, timeZone),
    readGoalStops(userId, goalId, timeZone),
  ]);

  if (!context || !agenda) {
    return null;
  }

  const { facts, goal } = context;

  const [{ stage: current, ...stops }, progress] = await Promise.all([
    loadLearnStops(toAgendaContext(userId, goalId, context), agenda),
    goal.kind === "explain" ? null : readGoalNumber({ goal, items: facts.items }),
  ]);

  const shown = await toStageAndRoad({
    center: null,
    facts,
    isExam: goal.kind === "exam",
    stage: current,
  });

  return { ...stops, ...shown, progress };
}

export type PickedStageRead =
  | { picked: Omit<PickedStage, "lessonStatus">; status: "ready" }
  | { status: "planNotReady" | "stageNotFound" };

export async function readPickedStage({
  goalId,
  stageId,
  timeZone,
  userId,
}: {
  goalId: string;
  stageId: number;
  timeZone: string;
  userId: string;
}): Promise<PickedStageRead> {
  const context = await loadGoalPathContext(userId, goalId, timeZone);

  if (!context) {
    return { status: "planNotReady" };
  }

  const { facts, goal } = context;
  const place = listNumberedStages(listStages(facts.items)).find(({ id }) => id === stageId);

  if (!place) {
    return { status: "stageNotFound" };
  }

  const stops = await loadStageStops({ ...toAgendaContext(userId, goalId, context), stage: place });

  const { road, stage } = await toStageAndRoad({
    center: stageId,
    facts,
    isExam: goal.kind === "exam",
    stage: { place, stops },
  });

  return road && stage ? { picked: { road, stage }, status: "ready" } : { status: "stageNotFound" };
}
