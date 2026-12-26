import { MONTHS_PER_YEAR, addDays, addMonths, daysBetween } from "@zoonk/utils/calendar-day";
import { type ClaimKind, listAnswers } from "./claims";
import { type LawCard, type LawGroup, type Said } from "./requirement-contract";
import { type LawReader, holdsIn } from "./where";

type Limit = Said<LawGroup["first"]>["limits"][number];

/** A year whose February has 28 days, and the next one's too. */
const NO_LEAP_DAY = 2025;

/** The shortest that many months in a row can be. */
function countShortestDays(months: number): number {
  const spans = Array.from({ length: MONTHS_PER_YEAR }, (_, month) => {
    const start = new Date(Date.UTC(NO_LEAP_DAY, month));
    return daysBetween(start, addMonths(start, months));
  });

  return Math.min(...spans);
}

/** What a law gives somebody new, as it says it: three months are the calendar's, and never 89 days. */
export type DueIn = { count: number; unit: "days" | "months" };

function least(numbers: readonly number[]): number | null {
  return numbers.length > 0 ? Math.min(...numbers) : null;
}

/** Null for hours of work, which only the company can count. */
function toDueIn(limit: Limit): DueIn | null {
  if ("hoursWorked" in limit) {
    return null;
  }

  return "days" in limit
    ? { count: limit.days, unit: "days" }
    : { count: limit.months, unit: "months" };
}

/** The one that can't come later than another. */
function toSooner(limits: readonly DueIn[]): DueIn | null {
  const toDays = ({ count, unit }: DueIn) => (unit === "days" ? count : countShortestDays(count));

  return limits.toSorted((one, other) => toDays(one) - toDays(other))[0] ?? null;
}

/**
 * How long somebody new has. Only what counts from the day they started is a date here: from any other day, when hours
 * of work may come first, or with two answers left, the law's words stand alone.
 */
function findDueIn(first: LawGroup["first"], reader: LawReader): DueIn | null {
  const [only, ...others] = listAnswers(first, reader);

  if (!only || others.length > 0 || only.kind !== "says" || only.countedFrom !== "firstDay") {
    return null;
  }

  const limits = only.limits.map((limit) => toDueIn(limit));
  const known = limits.filter((limit) => limit !== null);
  return known.length === limits.length ? toSooner(known) : null;
}

export type Clock = {
  /** Whichever limit comes first, from the day they started. Null where only the text's words can say. */
  dueIn: DueIn | null;
  /** Null for a single time, and where we can't say: `often` tells them apart. */
  everyMonths: number | null;
  groupId: string;
  /** Until the second time, where a text sets another number for it. */
  monthsAtFirst: number | null;
  /** `undecided`: it turns on something nobody said, such as which of the law's schedules is the company's. */
  often: ClaimKind | "companysChoice" | "undecided";
  /** The month and day the law's own year opens for everybody, where it has one. */
  season: string | null;
};

type Round = Pick<Clock, "everyMonths" | "monthsAtFirst" | "often" | "season">;

const NO_ROUND = { everyMonths: null, monthsAtFirst: null, season: null };

/** One answer, or none: two that say the same are one. */
function readRound(claim: LawGroup["again"] | LawGroup["holds"], reader: LawReader): Round {
  const answers = listAnswers<(typeof claim)[number]>(claim, reader).map((clause): Round => {
    if (clause.kind !== "says") {
      return { ...NO_ROUND, often: clause.kind };
    }

    const { months, monthsAtFirst = null } = clause;
    const season = "windowOpens" in clause ? (clause.windowOpens ?? null) : null;

    return typeof months === "number"
      ? { everyMonths: months, monthsAtFirst, often: "says", season }
      : { ...NO_ROUND, often: months === "companySets" ? "companysChoice" : "says" };
  });

  const [first, ...others] = answers;
  const isOne = others.every((other) => JSON.stringify(other) === JSON.stringify(first));
  return first && isOne ? first : { ...NO_ROUND, often: "undecided" };
}

function toSoonest<One extends Round>(rounds: readonly One[]): One | undefined {
  return rounds.toSorted(
    (one, other) => (one.everyMonths ?? Infinity) - (other.everyMonths ?? Infinity),
  )[0];
}

function getGroupClock(group: LawGroup, company: LawReader): Clock {
  const reader = { ...company, groups: [group.id] };
  const again = readRound(group.again, reader);
  const holds = readRound(group.holds, reader);
  const isOpen = [again, holds].some(({ often }) => often === "undecided");
  const round = toSoonest([again, holds]) ?? again;

  return {
    dueIn: findDueIn(group.first, reader),
    groupId: group.id,
    ...(isOpen
      ? { ...NO_ROUND, often: "undecided" as const }
      : { ...round, often: round.everyMonths === null ? again.often : round.often }),
  };
}

/** Those a law names in this place. */
export function listGroups({ groups }: LawCard, { groups: only, place }: LawReader): LawGroup[] {
  return groups.filter(
    ({ id, places }) =>
      (!only || only.includes(id)) && (!places || holdsIn(places, place) !== "no"),
  );
}

/** For each group its own. */
export function listClocks(card: LawCard, reader: LawReader): Clock[] {
  return listGroups(card, reader).map((group) => getGroupClock(group, reader));
}

function joinClocks(clocks: readonly Clock[]): Clock {
  const soonest = toSoonest(clocks);

  return {
    dueIn: toSooner(clocks.flatMap(({ dueIn }) => dueIn ?? [])),
    everyMonths: soonest?.everyMonths ?? null,
    groupId: clocks[0]?.groupId ?? "",
    monthsAtFirst: least(clocks.flatMap(({ monthsAtFirst }) => monthsAtFirst ?? [])),
    often: soonest?.often ?? "notRead",
    season: soonest?.season ?? null,
  };
}

/**
 * Of somebody in `reader.groups`, the soonest of all they're in: whoever leads people is also one of everybody.
 * Of the company, its first group's.
 */
export function getClock(card: LawCard, reader: LawReader): Clock {
  const clocks = listClocks(card, reader);
  return joinClocks(reader.groups ? clocks : clocks.slice(0, 1));
}

/** For somebody whose group nobody said, so nothing they may owe comes late. */
export function getSoonestClock(card: LawCard, reader: LawReader): Clock {
  return joinClocks(listClocks(card, reader));
}

/**
 * The last day something taken on `doneOn` is good. A law with a year of its own asks for it once in each, so it's
 * good until the next one ends, and never for twelve months from the day.
 */
export function findRoundEnd(
  doneOn: Date,
  { months, season }: { months: number; season: string | null },
): Date {
  if (!season) {
    return addMonths(doneOn, months);
  }

  const opensIn = (year: number) => new Date(`${year}-${season}`);
  const year = doneOn.getUTCFullYear();
  const opened = opensIn(year) <= doneOn ? year : year - 1;
  return addDays(opensIn(opened + 2), -1);
}
