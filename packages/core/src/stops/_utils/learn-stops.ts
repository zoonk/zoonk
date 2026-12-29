import "server-only";
import { type z } from "zod";
import { getNextLevelOffer } from "../../goals/next-level-offer";
import { type nextLevelOfferSchema } from "../../goals/next-level-offer-contract";
import { findCurrentStage } from "../../plans/_utils/stage-view";
import { type PathItem } from "../../plans/path/path-item";
import { findNextItem } from "../../plans/path/path-stages";
import { type Stage, listNumberedStages, listStages } from "../../plans/path/stages";
import { type GoalStop } from "../goal-next-contract";
import { findBlockPlace } from "./current-block";
import {
  type NextContext,
  type PathAgenda,
  isBeingOutlined,
  loadExamLine,
  loadFightsLeft,
  loadReturningStop,
} from "./goal-agenda";
import { toPathStops } from "./stop-views";

export type LearnStops = {
  countdown: Awaited<ReturnType<typeof loadExamLine>>;
  /** Set once nothing on the path is left to do. */
  finished: { fights: GoalStop[]; offer: z.infer<typeof nextLevelOfferSchema> | null } | null;
  mistakes: GoalStop | null;
  next: GoalStop | null;
  returning: GoalStop | null;
  /** The current stage's rows; null once nothing on the path is left. */
  stage: { place: Stage<PathItem>; stops: GoalStop[] } | null;
};

/** A stage's own rows: its lessons, then an instrument's set to play. What follows it isn't one. */
export async function loadStageStops({
  stage,
  ...context
}: NextContext & { stage: Stage<PathItem> }): Promise<GoalStop[]> {
  const [first] = stage.lessons;
  const place = first && findBlockPlace(context.facts.items, first.key);

  return place
    ? toPathStops({
        ...context,
        block: { closer: stage.practice, lessons: stage.lessons },
        stage: place.stage,
      })
    : [];
}

/** The current stage: with its closer next and no lesson left in it to show, the one before. */
function findStage(items: readonly PathItem[]): Stage<PathItem> | null {
  const stages = listStages(items);
  const next = findNextItem(items);

  return (
    findCurrentStage({ next, stages: listNumberedStages(stages) }) ??
    // A quick explanation's lessons, which are in no stage.
    stages.find(({ state }) => state === "current") ??
    null
  );
}

/** The agenda's block already holds the stage's stops, unless a long task is in its place. */
async function loadCurrentStops({
  agenda,
  stage,
  ...context
}: NextContext & {
  agenda: Exclude<PathAgenda, { status: "finished" }>;
  stage: Stage<PathItem>;
}): Promise<GoalStop[]> {
  if (
    agenda.status !== "study" ||
    agenda.current.kind !== "lessons" ||
    agenda.current.block.lessons[0]?.key !== stage.lessons[0]?.key
  ) {
    return loadStageStops({ ...context, stage });
  }

  return agenda.block.stops.filter(({ kind }) => kind !== "trickster" && kind !== "call");
}

function findNext(agenda: Extract<PathAgenda, { status: "study" }>): GoalStop | null {
  const { block, datedMock, nextKey, review } = agenda;
  return [datedMock, ...block.stops, review].find((stop) => stop?.key === nextKey) ?? null;
}

async function loadOpenPath(
  context: NextContext,
  agenda: Exclude<PathAgenda, { status: "finished" }>,
): Promise<Pick<LearnStops, "next" | "stage">> {
  const stage = findStage(context.facts.items);

  const [stops, writing] = await Promise.all([
    stage ? loadCurrentStops({ ...context, agenda, stage }) : [],
    agenda.status === "preparing" && isBeingOutlined({ ...context, next: agenda.current.next }),
  ]);

  if (agenda.status === "study") {
    return { next: findNext(agenda), stage: stage && { place: stage, stops } };
  }

  const { key } = agenda.current.next;

  const shown = stops.map((stop) =>
    writing && stop.key === key ? { ...stop, wait: "writing" as const } : stop,
  );

  return {
    next: agenda.datedMock ?? shown.find((stop) => stop.key === key) ?? null,
    stage: stage && { place: stage, stops: shown },
  };
}

async function loadFinished(context: NextContext): Promise<LearnStops["finished"]> {
  const { facts, goal } = context;

  const [fights, offer] = await Promise.all([
    loadFightsLeft(context),
    getNextLevelOffer({ goal, graph: facts.graph, items: facts.items }),
  ]);

  return { fights, offer };
}

/** What Learn shows of the path: the same agenda Today, the missions and the reminders read. */
export async function loadLearnStops(
  context: NextContext,
  agenda: PathAgenda,
): Promise<LearnStops> {
  const over = agenda.status === "finished";

  const [countdown, returning, finished, open] = await Promise.all([
    loadExamLine(context),
    loadReturningStop(context),
    over ? loadFinished(context) : null,
    over ? { next: agenda.datedMock, stage: null } : loadOpenPath(context, agenda),
  ]);

  return { countdown, finished, mistakes: agenda.mistakes, returning, ...open };
}
