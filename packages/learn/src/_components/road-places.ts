type RoadState = "ahead" | "done" | "now";

type RoadCloser = { kind: "call" | "trickster"; state: RoadState };

export type RoadStage = {
  /** What closes the stage's group, when it comes right after this stage. */
  closer: RoadCloser | null;
  id: number | string;
  number: number;
  state: RoadState;
  title: string;
};

export type RoadPlace = { offset: number; stage: RoadStage } & (
  | { closer: RoadCloser; kind: "closer" }
  | { closer: null; kind: "stage" }
);

export type RoadPlaces = {
  /** Where the learner's buddy stands: on its stage, or on the road in front of a closer or the flag. */
  buddy: { offset: number; on: "road" | "stage" } | null;
  /** The flag's place, once the plan's last stage is among the ones sent. */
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
  | { kind: "flag" }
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

  // A fight that was put off is still there to win, and holds nobody back from the flag.
  const isFinished = stages.every(
    ({ closer, state }) => state === "done" && closer?.state !== "now",
  );

  return isFinished ? [{ kind: "gap" }, { kind: "flag" }] : [{ kind: "flag" }];
}

function isBehind(step: Step): boolean {
  return (
    (step.kind === "stage" && step.stage.state === "done") ||
    (step.kind === "closer" && step.closer.state === "done")
  );
}

function getReached({ buddy, steps }: { buddy: number; steps: readonly Step[] }): number | null {
  if (buddy !== -1) {
    return buddy;
  }

  return steps.some((step) => isBehind(step)) ? Infinity : null;
}

/**
 * The stages sent, as evenly spaced places counted from the one the road is centered on: the stage
 * looked at (`seen`), or where the learner is. In front of a closer whose turn it is, and of the flag
 * of a finished plan, the buddy takes a place of its own.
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

  const gap = steps.findIndex(({ kind }) => kind === "gap");
  const own = steps.findIndex((step) => step.kind === "stage" && step.stage.state === "now");
  const buddy = gap === -1 ? own : gap;
  const looked = steps.findIndex((step) => step.kind === "stage" && step.stage.id === seen);
  const center = Math.max(0, looked === -1 ? buddy : looked);
  const flag = steps.findIndex(({ kind }) => kind === "flag");
  const reached = getReached({ buddy, steps });

  return {
    buddy: buddy === -1 ? null : { offset: buddy - center, on: gap === -1 ? "stage" : "road" },
    flag: flag === -1 ? null : flag - center,
    places: steps.flatMap((step, index): RoadPlace[] =>
      step.kind === "stage" || step.kind === "closer" ? [{ ...step, offset: index - center }] : [],
    ),
    reached: reached === null ? null : reached - center,
    starts: stages[0]?.number === 1,
  };
}
