import { type PlanPathFields } from "@zoonk/core/plans/plan-path-view-contract";

export type PathStageView = PlanPathFields["stages"][number];
export type PathChapterView = PathStageView["chapters"][number];

type ListedStage = Pick<PathStageView, "number" | "state"> &
  Partial<Pick<PathStageView, "lessonsKnown" | "lessonsTotal">>;

/** How a stage is over: every lesson studied or known, or every lesson known before it was studied. */
type Over = "done" | "known";

/**
 * One row of the Plan's path: a run of two or more stages over the same way folded into one row, a
 * stage of its own, or the far stages folded behind their count.
 */
export type PathStageRow<Stage extends ListedStage> =
  | { kind: "finished"; over: Over; stages: readonly Stage[] }
  | { kind: "stage"; stage: Stage }
  | { kind: "far"; stages: readonly Stage[] };

/** Stages after the open one that keep a row of their own; a longer plan folds the rest. */
const NEAR_STAGES = 2;

/** Folding fewer than this many stages behind one row would save no room. */
const SMALLEST_FAR_FOLD = 3;

export function getStageOver({
  lessonsKnown,
  lessonsTotal,
  state,
}: Omit<ListedStage, "number">): Over | null {
  if (state !== "done") {
    return null;
  }

  return lessonsKnown !== undefined && lessonsKnown === lessonsTotal ? "known" : "done";
}

function addStage<Stage extends ListedStage>(
  rows: readonly PathStageRow<Stage>[],
  stage: Stage,
): PathStageRow<Stage>[] {
  const last = rows.at(-1);
  const earlier = rows.slice(0, -1);
  const over = getStageOver(stage);

  if (over && last?.kind === "finished" && last.over === over) {
    return [...earlier, { kind: "finished", over, stages: [...last.stages, stage] }];
  }

  if (over && last?.kind === "stage" && getStageOver(last.stage) === over) {
    return [...earlier, { kind: "finished", over, stages: [last.stage, stage] }];
  }

  return [...rows, { kind: "stage", stage }];
}

/**
 * Each run of stages over the same way (studied, or known before they were studied) becomes one row
 * where it sits; a lone one, and every other stage, keeps its own, since a fold around one stage
 * would only repeat its name.
 */
export function foldFinishedStages<Stage extends ListedStage>(
  stages: readonly Stage[],
): PathStageRow<Stage>[] {
  return stages.reduce<PathStageRow<Stage>[]>((rows, stage) => addStage(rows, stage), []);
}

function findNearEnd(stages: readonly ListedStage[]): number {
  const open = stages.findIndex((stage) => stage.state !== "done");

  if (open === -1) {
    return stages.length;
  }

  const ahead = stages
    .map((stage, index) => ({ index, stage }))
    .filter(({ index, stage }) => index > open && stage.state !== "done")
    .slice(NEAR_STAGES, NEAR_STAGES + 1)
    .map(({ index }) => index);

  const [farStart = stages.length] = ahead;
  return stages.length - farStart < SMALLEST_FAR_FOLD ? stages.length : farStart;
}

/**
 * The Plan's path: finished stages folded where they sit, the stage that holds the learner's place,
 * the next few, then the rest behind one row, since a long plan has more than a hundred stages.
 */
export function listPathStageRows<Stage extends ListedStage>(
  stages: readonly Stage[],
): PathStageRow<Stage>[] {
  const nearEnd = findNearEnd(stages);
  const far = stages.slice(nearEnd);
  const near = foldFinishedStages(stages.slice(0, nearEnd));

  return far.length > 0 ? [...near, { kind: "far", stages: far }] : near;
}
