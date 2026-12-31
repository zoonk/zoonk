import { type StageCloser } from "@zoonk/core/plans/stage-contract";

type RoadState = "ahead" | "done" | "now";

type RoadCloser = Pick<StageCloser, "kind" | "planItemId"> & { state: RoadState };

export type RoadStage = {
  /** What closes the stage's group, when it comes right after this stage. */
  closer: RoadCloser | null;
  id: number | string;
  /** Done without a lesson studied, since the learner already knew it. */
  known?: boolean;
  number: number;
  state: RoadState;
  title: string;
};

export type RoadPlace = { offset: number; stage: RoadStage } & (
  | { closer: RoadCloser; kind: "closer" }
  | { closer: null; kind: "stage" }
);

export type RoadPlaces = {
  /** Where the learner's buddy stands: on its stage, on the road in front of a closer, or arrived, beside the flag. */
  buddy: { offset: number; on: "flag" | "road" | "stage" } | null;
  /** The flag's place, once the plan's last stage is among the ones sent. The buddy shares it once it arrives. */
  flag: number | null;
  places: RoadPlace[];
  /** How far the blue goes: `Infinity` when the learner is past every place here, null when they're before them all. */
  reached: number | null;
  /** The plan's first stage is among the ones sent, so the road begins there. */
  starts: boolean;
};

type Step =
  | { closer: RoadCloser; kind: "closer"; stage: RoadStage }
  | { closer: null; kind: "stage"; stage: RoadStage }
  | { isReached: boolean; kind: "flag" }
  | { kind: "gap" };

function getStageSteps(stage: RoadStage): Step[] {
  const { closer } = stage;
  const own: Step = { closer: null, kind: "stage", stage };

  if (!closer) {
    return [own];
  }

  const closing: Step = { closer, kind: "closer", stage };
  return closer.state === "now" ? [own, { kind: "gap" }, closing] : [own, closing];
}

function getEndSteps({ stages, total }: { stages: readonly RoadStage[]; total: number }): Step[] {
  const isEnd = stages.at(-1)?.number === total;

  if (!isEnd) {
    return [];
  }

  // A fight put off is still there to win, and doesn't hold the learner back from the flag.
  const isFinished = isPassed(stages) && stages.every(({ closer }) => closer?.state !== "now");

  return [{ isReached: isFinished, kind: "flag" }];
}

function isPassed(stages: readonly RoadStage[]): boolean {
  return stages.every(({ state }) => state === "done");
}

const STANDS_ON = { flag: "flag", gap: "road", stage: "stage" } as const;

function isBuddyPlace(step: Step): step is Exclude<Step, { kind: "closer" }> {
  switch (step.kind) {
    case "closer":
      return false;
    case "flag":
      return step.isReached;
    case "gap":
      return true;
    case "stage":
      return step.stage.state === "now";
    default:
      return step satisfies never;
  }
}

function findBuddy(steps: readonly Step[]) {
  const index = steps.findIndex((step) => isBuddyPlace(step));
  const step = steps[index];
  return step && isBuddyPlace(step) ? { index, on: STANDS_ON[step.kind] } : null;
}

/**
 * The stages sent, as evenly spaced places counted from the one the road is centered on: the stage
 * looked at (`seen`), or where the learner is. In front of a closer whose turn it is the buddy takes a
 * place of its own, and once the plan is finished it stands beside the flag, with the blue all the way.
 */
export function getRoadPlaces({
  seen,
  stages,
  total,
}: {
  seen?: RoadStage["id"];
  stages: readonly RoadStage[];
  total: number;
}): RoadPlaces {
  const steps = [
    ...stages.flatMap((stage) => getStageSteps(stage)),
    ...getEndSteps({ stages, total }),
  ];

  const stands = findBuddy(steps);
  const buddy = stands?.index ?? -1;
  const looked = steps.findIndex((step) => step.kind === "stage" && step.stage.id === seen);
  const center = Math.max(0, looked === -1 ? buddy : looked);
  const flag = steps.findIndex(({ kind }) => kind === "flag");
  // Everything before the learner is done, so a place still ahead means they haven't come this far.
  const past = isPassed(stages) ? Infinity : null;
  const reached = stands && stands.on !== "flag" ? stands.index : past;

  return {
    buddy: stands && { offset: stands.index - center, on: stands.on },
    flag: flag === -1 ? null : flag - center,
    places: steps.flatMap((step, index): RoadPlace[] =>
      step.kind === "stage" || step.kind === "closer" ? [{ ...step, offset: index - center }] : [],
    ),
    reached: reached === null ? null : reached - center,
    starts: stages[0]?.number === 1,
  };
}
