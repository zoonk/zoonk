import { type QueueUnit } from "./plan-units";
import { listBuiltOnSkills } from "./skill-order";

type OutcomeRoom = { kept: QueueUnit[]; leftOut: QueueUnit[] };

function keepUnits({
  leftOut,
  units,
}: {
  leftOut: ReadonlySet<QueueUnit>;
  units: readonly QueueUnit[];
}): OutcomeRoom {
  const lessons = units.filter((unit) => !leftOut.has(unit));

  const phases = new Set(
    lessons.filter((unit) => unit.kind === "lesson").map((unit) => unit.phase),
  );

  const kept = lessons.filter((unit) => unit.kind !== "boss" || phases.has(unit.phase));
  const keptUnits = new Set(kept);

  return { kept, leftOut: units.filter((unit) => !keptUnits.has(unit)) };
}

/**
 * The largest count in [low, high] that `works`, or null; `works` must only shrink as `count`
 * grows.
 */
export function findLargestCount({
  high,
  low,
  works,
}: {
  high: number;
  low: number;
  works: (count: number) => boolean;
}): number | null {
  if (low > high) {
    return null;
  }

  const middle = Math.ceil((low + high) / 2);

  return works(middle)
    ? (findLargestCount({ high, low: middle + 1, works }) ?? middle)
    : findLargestCount({ high: middle - 1, low, works });
}

function isKeptOutcome(unit: QueueUnit): boolean {
  return unit.outcome === true && !unit.depth;
}

function getSkill(unit: QueueUnit): string {
  return unit.skillId ?? unit.key;
}

function listOutcomeSkills(units: readonly QueueUnit[]): string[] {
  return [...new Set(units.filter((unit) => isKeptOutcome(unit)).map((unit) => getSkill(unit)))];
}

function keepFirstOutcomes({
  count,
  dropsOutcome,
  prerequisites,
  units,
}: {
  count: number;
  dropsOutcome: (units: readonly QueueUnit[]) => boolean;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  units: readonly QueueUnit[];
}): OutcomeRoom | null {
  const first = listOutcomeSkills(units).slice(0, count);
  const bases = listBuiltOnSkills({ prerequisites, skillIds: first });
  const keeps = (unit: QueueUnit) => first.includes(getSkill(unit)) || bases.has(getSkill(unit));
  const outcomes = units.filter((unit) => isKeptOutcome(unit) && !keeps(unit));
  const givenWay = new Set(outcomes.map((unit) => getSkill(unit)));

  // A lesson built on an outcome that gave way would be taught without it, so it gives way too.
  const needsGivenWay = (unit: QueueUnit) =>
    [...listBuiltOnSkills({ prerequisites, skillIds: [getSkill(unit)] })].some((id) =>
      givenWay.has(id),
    );

  const lessons = units.filter((unit) => unit.kind === "lesson" && !isKeptOutcome(unit));
  const stranded = lessons.filter((unit) => needsGivenWay(unit));

  const others = lessons.filter((unit) => !stranded.includes(unit) && (unit.depth || !keeps(unit)));

  const leaveOut = (fitted: number) =>
    keepUnits({ leftOut: new Set([...outcomes, ...stranded, ...others.slice(fitted)]), units });

  const fitted = findLargestCount({
    high: others.length,
    low: 0,
    works: (tried) => !dropsOutcome(leaveOut(tried).kept),
  });

  return fitted === null ? null : leaveOut(fitted);
}

/**
 * Outcomes stay whole when a plan runs short, each with the bases it builds on: what gives way is
 * the other lessons, from the end of the queue. When the outcomes and their bases can't all fit, the
 * last outcomes give way first, so no outcome is ever kept without what it needs.
 */
export function makeRoomForOutcomes({
  dropsOutcome,
  prerequisites = new Map(),
  units,
}: {
  dropsOutcome: (units: readonly QueueUnit[]) => boolean;
  prerequisites?: ReadonlyMap<string, readonly string[]>;
  units: readonly QueueUnit[];
}): OutcomeRoom {
  const unchanged = { kept: [...units], leftOut: [] };

  if (!units.some((unit) => isKeptOutcome(unit)) || !dropsOutcome(units)) {
    return unchanged;
  }

  const tryKeeping = (count: number) =>
    keepFirstOutcomes({ count, dropsOutcome, prerequisites, units });

  const count = findLargestCount({
    high: listOutcomeSkills(units).length,
    low: 1,
    works: (tried) => tryKeeping(tried) !== null,
  });

  return (count === null ? null : tryKeeping(count)) ?? unchanged;
}

export function closeWhatFits({
  fits,
  placed,
  units,
}: {
  fits: (units: readonly QueueUnit[]) => boolean;
  placed: readonly { dayIndex: number }[];
  units: readonly QueueUnit[];
}): OutcomeRoom {
  const closing = units.at(-1);
  const before = units.slice(0, -1);
  const unchanged = { kept: [...units], leftOut: [] };

  if (closing?.kind !== "boss" || placed.every(({ dayIndex }) => dayIndex >= 0)) {
    return unchanged;
  }

  const fitting = placed.slice(0, -1).filter(({ dayIndex }) => dayIndex >= 0);

  const count = findLargestCount({
    high: fitting.length,
    low: 0,
    works: (fitted) => fits([...before.slice(0, fitted), closing]),
  });

  if (count === null) {
    return unchanged;
  }

  const kept = before.slice(0, count);
  const reachesPhase = kept.some((unit) => unit.kind === "lesson" && unit.phase === closing.phase);
  const takesOnlyDepth = before.slice(count, fitting.length).every((unit) => unit.depth);

  return reachesPhase && takesOnlyDepth
    ? { kept: [...kept, closing], leftOut: before.slice(count) }
    : unchanged;
}
