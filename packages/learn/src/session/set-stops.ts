import { type GoalNext, type GoalStop, type StopKind } from "@zoonk/core/stops/goal-next-contract";
import { type LearnKind } from "../_components/kind-tile";
import { type LineStop } from "../_components/stops-line";

/** What's next in a goal while it has a block to study. */
export type GoalNextStudy = Extract<GoalNext, { status: "study" }>;

const KIND_BY_STOP: Readonly<Record<StopKind, LearnKind>> = {
  call: "conversation",
  essay: "essay",
  lesson: "lesson",
  mistakes: "mistakes",
  mock: "mock",
  practice: "practice",
  review: "review",
  test: "test",
  trickster: "challenge",
};

export function getStopKind({ kind }: Pick<GoalStop, "kind">): LearnKind {
  return KIND_BY_STOP[kind];
}

export type StartStop = (input: { fightId: string | null; stopKey: string }) => Promise<boolean>;

export function getFightId({ kind, planItemId }: GoalStop): string | null {
  return kind === "trickster" ? planItemId : null;
}

export function getStopStarts({ start, stop }: { start: StartStop; stop: GoalStop }) {
  const { key, kind, practiceKey } = stop;

  return {
    practice:
      kind === "call" && practiceKey
        ? () => start({ fightId: null, stopKey: practiceKey })
        : undefined,
    start: () => start({ fightId: getFightId(stop), stopKey: key }),
  };
}

type StopStatus = Pick<GoalStop, "status">;

function isCounted({ status }: StopStatus): boolean {
  return status !== "skipped";
}

function isDone({ status }: StopStatus): boolean {
  return status === "done" || status === "known";
}

/** A skipped stop is owed nothing, so it leaves the count as it leaves the meter. */
export function countSetStops(stops: readonly StopStatus[]): { done: number; total: number } {
  const counted = stops.filter((stop) => isCounted(stop));
  return { done: counted.filter((stop) => isDone(stop)).length, total: counted.length };
}

type SetRows = Pick<GoalNextStudy, "block" | "returning" | "review">;

/** The block's stops with the day's review where it comes. A lesson that came back is offered beside them. */
export function getSetRows({ block, review }: Pick<SetRows, "block" | "review">): GoalStop[] {
  const after = block.stops.findIndex((stop) => stop.key === review?.afterKey);
  return review ? block.stops.toSpliced(after + 1, 0, review) : block.stops;
}

/** A stop the goal offers beside its block: a mock the learner dated, then the stage's mistakes. */
function listOwnStops(next: Pick<GoalNextStudy, "datedMock" | "mistakes">): GoalStop[] {
  return [next.datedMock, next.mistakes].filter((stop) => stop !== null);
}

/** What the goal offers beside its block comes before the rest. */
function listSetStops(next: SetRows & Pick<GoalNextStudy, "datedMock" | "mistakes">): GoalStop[] {
  return [...listOwnStops(next), ...(next.returning ? [next.returning] : []), ...getSetRows(next)];
}

/** Every stop the learner can take now: a finished goal keeps a lesson to redo and fights to win. */
export function getNextStops(next: GoalNext): GoalStop[] {
  const dated = next.datedMock ? [next.datedMock] : [];

  switch (next.status) {
    case "study":
      return listSetStops(next);
    case "finished":
      return [...dated, ...(next.returning ? [next.returning] : []), ...next.fights];
    case "preparing":
      return listOwnStops(next);
    default:
      return next satisfies never;
  }
}

/**
 * One of the stops the goal shows now: a dated mock, the stage's mistakes, the block's, the day's
 * review or a lesson that came back.
 */
export function findSetStop(next: GoalNext, matches: (stop: GoalStop) => boolean): GoalStop | null {
  return getNextStops(next).find((stop) => matches(stop)) ?? null;
}

/** The stop that comes next: without a block to study, a dated mock, then the stage's mistakes. */
export function getUpNext(next: GoalNext): GoalStop | null {
  switch (next.status) {
    case "study":
      return findSetStop(next, ({ key }) => key === next.nextKey);
    case "preparing":
      return listOwnStops(next)[0] ?? null;
    case "finished":
      return next.datedMock;
    default:
      return next satisfies never;
  }
}

function isOpen({ status }: GoalStop): boolean {
  return status === "active" || status === "todo";
}

/** A skipped stop is still the learner's to take. */
export function canStartStop(stop: GoalStop): boolean {
  return isOpen(stop) || stop.status === "skipped";
}

function getLineState(stop: GoalStop): Exclude<LineStop["state"], "next"> {
  return stop.status === "done" || stop.status === "known" || stop.status === "skipped"
    ? stop.status
    : "later";
}

/**
 * The block as a line, the stop at `stopKey` large. One from outside the block (the day's review, a
 * dated mock, the stage's mistakes, a lesson that came back) joins only as that stop.
 */
export function getSetLine({
  next,
  stopKey = next.nextKey,
}: {
  next: GoalNextStudy;
  stopKey?: string | null;
}): LineStop[] {
  const inBlock = new Set(next.block.stops.map((stop) => stop.key));

  return listSetStops(next)
    .filter((stop) => stop.key === stopKey || inBlock.has(stop.key))
    .map((stop) => ({
      kind: getStopKind(stop),
      state: stop.key === stopKey ? "next" : getLineState(stop),
    }));
}
