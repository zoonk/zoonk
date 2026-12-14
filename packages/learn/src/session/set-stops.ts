import {
  type GoalNext,
  type GoalSetView,
  type GoalStop,
  type StopKind,
} from "@zoonk/core/sets/set-contract";
import { type LearnKind } from "../_components/kind-tile";
import { type LineStop } from "../_components/stops-line";
import { type DayMeterPart } from "../today/day-segments";

/** What's next in a goal while it has a set to study. */
export type GoalNextSet = Extract<GoalNext, { status: "set" }>;

const KIND_BY_STOP: Readonly<Record<StopKind, LearnKind>> = {
  call: "conversation",
  essay: "essay",
  lesson: "lesson",
  mock: "mock",
  practice: "practice",
  review: "review",
  test: "test",
  trickster: "challenge",
};

export function getStopKind({ kind }: Pick<GoalStop, "kind">): LearnKind {
  return KIND_BY_STOP[kind];
}

type SetPlace = Pick<GoalNextSet, "nextKey" | "set">;

function isOpen({ status }: GoalStop): boolean {
  return status === "active" || status === "todo";
}

/** The set's own place: while the day's review comes next, the stop that follows it. */
function getPlaceKey({ nextKey, set }: SetPlace): string | null {
  const next = set.stops.find((stop) => stop.key === nextKey);
  const open = set.stops.filter(isOpen);
  const lesson = open.find((stop) => stop.kind === "lesson" && !stop.hold);
  return (next ?? lesson ?? open[0])?.key ?? null;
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

export function getSetMeterParts(next: SetPlace): DayMeterPart[] {
  const placeKey = getPlaceKey(next);

  return next.set.stops
    .filter((stop) => isCounted(stop))
    .map((stop): DayMeterPart => {
      if (isDone(stop)) {
        return { id: stop.key, state: "done" };
      }

      return stop.key === placeKey
        ? { id: stop.key, share: stop.answeredShare, state: "current" }
        : { id: stop.key, state: "ahead" };
    });
}

/** The set's stops with the day's review where it comes. */
export function getSetRows({ review, set }: Pick<GoalNextSet, "review" | "set">): GoalStop[] {
  if (!review) {
    return set.stops;
  }

  const after = set.stops.findIndex((stop) => stop.key === review.afterKey);
  return set.stops.toSpliced(after + 1, 0, review);
}

/** One of the set's stops, or the day's review. */
export function findSetStop(
  next: Pick<GoalNextSet, "review" | "set">,
  matches: (stop: GoalStop) => boolean,
): GoalStop | null {
  return getSetRows(next).find((stop) => matches(stop)) ?? null;
}

const CLOSING_KINDS: ReadonlySet<StopKind> = new Set(["call", "practice", "trickster"]);

/** A set's closing stop asks about its lessons, so it opens once they're over. */
export function canStartStop({
  set,
  stop,
}: {
  set: Pick<GoalSetView, "stops">;
  stop: GoalStop;
}): boolean {
  return (
    isOpen(stop) &&
    (!CLOSING_KINDS.has(stop.kind) ||
      stop.status === "active" ||
      set.stops.every((other) => other.kind !== "lesson" || !isOpen(other)))
  );
}

function getLineState(stop: GoalStop): Exclude<LineStop["state"], "next"> {
  return stop.status === "done" || stop.status === "known" || stop.status === "skipped"
    ? stop.status
    : "later";
}

/** The set as a line with the stop at `stopKey` large. The day's review joins it only as that stop. */
export function getSetLine({
  next,
  stopKey = next.nextKey,
}: {
  next: GoalNextSet;
  stopKey?: string | null;
}): LineStop[] {
  const stops = next.review?.key === stopKey ? getSetRows(next) : next.set.stops;

  return stops.map((stop) => ({
    kind: getStopKind(stop),
    state: stop.key === stopKey ? "next" : getLineState(stop),
  }));
}
