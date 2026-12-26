import { MONTHS_PER_YEAR, addMonths, daysBetween } from "@zoonk/utils/calendar-day";
import { type RequirementFacts, decideGroup } from "./applies-to";
import { type ClaimKind, getClaimKind, listSaidAnswers } from "./claims";
import { type LawCard, type LawGroup, type Said } from "./requirement-contract";

type Limit = Said<LawGroup["first"]>["limits"][number];

/** A full week, so a limit in hours of work never comes later than somebody's own. */
const HOURS_A_WEEK = 40;

const DAYS_A_WEEK = 7;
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

function toDays(limit: Limit): number {
  if ("days" in limit) {
    return limit.days;
  }

  return "months" in limit
    ? countShortestDays(limit.months)
    : Math.floor((limit.hoursWorked / HOURS_A_WEEK) * DAYS_A_WEEK);
}

export type Clock = {
  /** Whichever limit comes first, in days from the start. Null where the text gives no number. */
  dueInDays: number | null;
  /** Null for a single time, and where we can't say: `often` tells them apart. */
  everyMonths: number | null;
  groupId: string;
  /** Until the second time, where a text sets another number for it. */
  monthsAtFirst: number | null;
  often: ClaimKind | "companysChoice";
};

function least(numbers: readonly number[]): number | null {
  return numbers.length > 0 ? Math.min(...numbers) : null;
}

/** With an answer still open, the soonest day and the shortest time are the ones that can't be missed. */
function getGroupClock(group: LawGroup, facts: RequirementFacts): Clock {
  const again = listSaidAnswers(group.again, facts);
  const holds = listSaidAnswers(group.holds, facts);
  const often = getClaimKind(group.again, facts);

  const months = [...again, ...holds].flatMap(({ months: some, monthsAtFirst }) =>
    typeof some === "string" ? [] : [{ atFirst: monthsAtFirst ?? some, later: some }],
  );

  const everyMonths = least(months.map(({ later }) => later));
  const atFirst = least(months.map((one) => one.atFirst));

  const days = listSaidAnswers(group.first, facts).flatMap(({ limits }) =>
    limits.map((limit) => toDays(limit)),
  );

  return {
    dueInDays: least(days),
    everyMonths,
    groupId: group.id,
    monthsAtFirst: atFirst === everyMonths ? null : atFirst,
    often:
      everyMonths === null && again.some((clause) => clause.months === "companySets")
        ? "companysChoice"
        : often,
  };
}

/** Those a company may have anybody in. */
export function listGroups({ groups }: LawCard, facts: RequirementFacts): LawGroup[] {
  const { groups: only, ...company } = facts;

  return groups.filter(
    (group) => (!only || only.includes(group.id)) && decideGroup(group, company).reaches !== "no",
  );
}

/** For each group its own. A company the law doesn't reach is told the first one's. */
export function listClocks(card: LawCard, facts: RequirementFacts): Clock[] {
  const groups = listGroups(card, facts);

  return (groups.length > 0 ? groups : card.groups.slice(0, 1)).map((group) =>
    getGroupClock(group, facts),
  );
}

function joinClocks(clocks: readonly Clock[]): Clock {
  const [first] = clocks;

  const pick = (find: (clock: Clock) => number | null) =>
    least(clocks.flatMap((clock) => find(clock) ?? []));

  const soonest = clocks.toSorted(
    (a, b) => (a.everyMonths ?? Infinity) - (b.everyMonths ?? Infinity),
  )[0];

  return {
    dueInDays: pick(({ dueInDays }) => dueInDays),
    everyMonths: pick(({ everyMonths }) => everyMonths),
    groupId: first?.groupId ?? "",
    monthsAtFirst: pick(({ monthsAtFirst }) => monthsAtFirst),
    often: soonest?.often ?? "notRead",
  };
}

/**
 * Of somebody in `facts.groups`, the soonest of all they're in: whoever leads people is also one of everybody.
 * Of the company, its first group's.
 */
export function getClock(card: LawCard, facts: RequirementFacts): Clock {
  const clocks = listClocks(card, facts);
  return joinClocks(facts.groups ? clocks : clocks.slice(0, 1));
}

/** For somebody whose group nobody said, so nothing they may owe comes late. */
export function getSoonestClock(card: LawCard, facts: RequirementFacts): Clock {
  return joinClocks(listClocks(card, facts));
}
