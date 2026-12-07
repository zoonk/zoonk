import { keepFocusPaths, keepsReserved } from "./focus-paths";
import { PLAN_EPSILON } from "./plan-precision";
import { type PlanGraphSkill } from "./plan-state";
import { type QueueUnit } from "./plan-units";
import { type Worth, isCutCore, rankDomainLessons, rankShortAreas } from "./rank-cores";
import { orderOwnPrerequisites } from "./study-cycle-lanes";

function sumMissingCores(dropped: readonly QueueUnit[]): Map<string, number> {
  return dropped
    .filter((unit) => isCutCore(unit))
    .reduce(
      (areas, unit) => areas.set(unit.area, (areas.get(unit.area) ?? 0) + unit.minutes),
      new Map<string, number>(),
    );
}

function putLeastWorthCoresLast({
  missing,
  units,
  worth,
}: {
  missing: ReadonlyMap<string, number>;
  units: readonly QueueUnit[];
  worth: Worth;
}): QueueUnit[] | null {
  if (missing.size === 0) {
    return null;
  }

  const ranked = rankShortAreas({ missing, units, worth });

  // A skill one area keeps as another's base stays kept, whatever its own area ranked.
  const kept = new Set(ranked.flatMap((area) => [...area.kept]));

  const places = new Map(
    ranked.flatMap(({ order }) =>
      [
        ...order.filter((skillId) => kept.has(skillId)),
        ...order.filter((skillId) => !kept.has(skillId)),
      ].map((skillId, index) => [skillId, index] as const),
    ),
  );

  const rankedOut = new Set(
    ranked.flatMap(({ order }) => order.filter((skillId) => !kept.has(skillId))),
  );

  const isRanked = (unit: QueueUnit) => isCutCore(unit) && places.has(unit.skillId);
  const placeOf = (unit: QueueUnit) => places.get(unit.skillId ?? "") ?? 0;
  const depthStart = units.findIndex((unit) => unit.depth);
  const coreEnd = depthStart === -1 ? units.length : depthStart;
  const cores = units.slice(0, coreEnd);

  // Worth sets the order, but a lesson never goes ahead of a base it builds on, so spare minutes
  // go to bases first.
  const ordered = orderOwnPrerequisites({
    prerequisites: worth.prerequisites,
    units: cores.filter((unit) => isRanked(unit)).toSorted((a, b) => placeOf(a) - placeOf(b)),
  }).map((unit) => (rankedOut.has(unit.skillId ?? "") ? { ...unit, rankedOut: true } : unit));

  return [...cores.filter((unit) => !isRanked(unit)), ...ordered, ...units.slice(coreEnd)];
}

type ScheduleOf = {
  dropped: readonly QueueUnit[];
  units: readonly (QueueUnit & { studyMinutes?: number })[];
};

function sumStudied(schedule: ScheduleOf): number {
  return schedule.units.reduce((total, unit) => total + (unit.studyMinutes ?? unit.minutes), 0);
}

// A stand-in's parts share its key, so a part is its key and whether it's depth.
function getPart(unit: QueueUnit): string {
  return `${unit.key}|${Boolean(unit.depth)}`;
}

function jumpsPhases({ cut, units }: { cut: ScheduleOf; units: readonly QueueUnit[] }): boolean {
  const phaseOf = new Map(units.map((unit) => [getPart(unit), unit.phase]));

  const phases = cut.units
    .filter((unit) => unit.kind === "lesson" && !unit.depth)
    .map((unit) => phaseOf.get(getPart(unit)) ?? 0);

  return phases.some((phase, index) => index > 0 && phase < (phases[index - 1] ?? 0));
}

/**
 * Worth decides what a short plan keeps. When the cut's own layout puts a lesson before an earlier
 * phase's, what it keeps is laid out again in teaching order, so no lesson comes before the basics
 * it builds on, unless that order can't hold all of it or leaves part of it unstudied.
 */
function layOutInTeachingOrder<TSchedule extends ScheduleOf>({
  arranged,
  schedulePending,
  units,
}: {
  arranged: readonly QueueUnit[];
  schedulePending: (units: readonly QueueUnit[]) => TSchedule;
  units: readonly QueueUnit[];
}): TSchedule {
  const cut = schedulePending(arranged);

  if (!jumpsPhases({ cut, units })) {
    return cut;
  }

  const left = Map.groupBy(cut.units, getPart);
  const kept = units.filter((unit) => left.get(getPart(unit))?.pop());

  if (kept.length !== cut.units.length) {
    return cut;
  }

  const again = schedulePending(kept);
  const holds = again.dropped.length === 0 && sumStudied(again) >= sumStudied(cut) - PLAN_EPSILON;

  return holds ? { ...again, dropped: cut.dropped } : cut;
}

function listYieldingCarried({
  carried,
  missing,
  units,
  worth,
}: {
  carried: readonly QueueUnit[];
  missing: ReadonlyMap<string, number>;
  units: readonly QueueUnit[];
  worth: Worth;
}): string[] {
  if (carried.length === 0 || missing.size === 0) {
    return [];
  }

  const kept = new Set(
    rankShortAreas({ missing, units: [...carried, ...units], worth }).flatMap((ranked) => [
      ...ranked.kept,
    ]),
  );

  const yields = (unit: QueueUnit) =>
    unit.depth
      ? unit.kind === "lesson" && !unit.outcome && !unit.inProgress
      : isCutCore(unit) && !kept.has(unit.skillId);

  return carried.filter((unit) => missing.has(unit.area) && yields(unit)).map((unit) => unit.key);
}

export function scheduleCoresFirst<TSchedule extends ScheduleOf>({
  carried = [],
  domains,
  paths,
  schedulePending,
  units,
  worth,
}: {
  carried?: readonly QueueUnit[];
  domains?: ReadonlyMap<string, NonNullable<PlanGraphSkill["domain"]>>;
  /** Without exam worth, what a focus needs is all that ranks the cut. */
  paths?: Parameters<typeof keepFocusPaths>[0]["paths"];
  schedulePending: (units: readonly QueueUnit[]) => TSchedule;
  units: readonly QueueUnit[];
  worth: Worth | null;
}): TSchedule & { yielded: string[] } {
  const first = schedulePending(units);

  if (!worth) {
    const focus = paths && keepFocusPaths({ dropped: first.dropped, paths, units });

    if (!focus) {
      return { ...first, yielded: [] };
    }

    const [widest = [], ...narrower] = focus.tries;
    const planned = schedulePending(widest);

    const reaches = (schedule: TSchedule) =>
      keepsReserved({ dropped: schedule.dropped, reserved: focus.reserved });

    const reached = reaches(planned)
      ? planned
      : narrower
          .values()
          .map((order) => schedulePending(order))
          .find((schedule) => reaches(schedule));

    return { ...(reached ?? planned), yielded: [] };
  }

  const missing = sumMissingCores(first.dropped);
  const reordered = putLeastWorthCoresLast({ missing, units, worth });

  const shortAreas = new Set(
    domains?.size
      ? first.dropped.filter((unit) => domains.has(unit.skillId ?? "")).map((unit) => unit.area)
      : [],
  );

  const balanced =
    domains && shortAreas.size > 0
      ? rankDomainLessons({ areas: shortAreas, domains, units: reordered ?? units })
      : reordered;

  const cut = balanced
    ? layOutInTeachingOrder({ arranged: balanced, schedulePending, units })
    : first;

  return { ...cut, yielded: listYieldingCarried({ carried, missing, units, worth }) };
}
