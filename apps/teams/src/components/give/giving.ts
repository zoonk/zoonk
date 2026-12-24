import { toIsoDay } from "@/lib/days";
import { type give } from "@zoonk/core/teams/giving/give";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type z } from "zod";

export type Giving = z.input<typeof give.input>;
export type Thing = Giving["what"];

/** What's given, with the name the sheet shows. */
export type NamedThing = { thing: Thing; title: string };

/** The button, the row or the page the sheet was opened from decides one of the two. */
export type GiveFrom = {
  /** What a law says of the thing given: for everybody, how often, and by when somebody new has it. */
  law?: { days: number | null; everyMonths: number | null; everyone: boolean };
  group?: { id: string; name: string };
  /** Makes what's given, such as a course of ours that isn't the company's yet, before the sheet opens on it. */
  take?: (onReady: (what: NamedThing) => void) => void;
  /** Whoever was picked, one or many. */
  people?: readonly { id: string; name: string }[];
  what?: NamedThing;
};

export type When =
  | { day: string; kind: "day" }
  | { days: number; kind: "daysIn" }
  | { kind: "none" }
  | { day: string; kind: "week" };

export type Draft = {
  everyMonths: number | null;
  /** Teams somebody picked. `everyone` wins over them. */
  everyone: boolean;
  groupIds: readonly string[];
  showOne: boolean;
  when: When;
  whoeverJoins: boolean;
};

const FRIDAY = 5;
const WEEK = 7;

/** The Friday of this week, and the one after. On a weekend this week has none left. */
export function getFridays(today: Date): { next: string; this: string | null } {
  const until = (FRIDAY - today.getUTCDay() + WEEK) % WEEK;
  const isWeekend = until > FRIDAY - 1;
  const first = new Date(today.getTime() + until * MS_PER_DAY);

  return isWeekend
    ? { next: toIsoDay(first), this: null }
    : { next: toIsoDay(new Date(first.getTime() + WEEK * MS_PER_DAY)), this: toIsoDay(first) };
}

export function toTargets(draft: Draft, { group, people }: GiveFrom): Giving["to"] {
  if (people) {
    return { groupIds: [], kind: "some", personIds: people.map(({ id }) => id) };
  }

  return draft.everyone
    ? { kind: "everyone" }
    : { groupIds: group ? [group.id] : [...draft.groupIds], kind: "some", personIds: [] };
}

export function toBy(when: When): Giving["by"] {
  if (when.kind === "none") {
    return null;
  }

  return when.kind === "daysIn"
    ? { days: when.days, kind: "daysIn" }
    : { day: when.day, kind: "day" };
}

export function toGiving(draft: Draft, { from, thing }: { from: GiveFrom; thing: Thing }): Giving {
  return {
    by: toBy(draft.when),
    everyMonths: draft.everyMonths,
    showOne: draft.showOne,
    to: toTargets(draft, from),
    what: thing,
    // Somebody picked by name isn't a place other people join.
    whoeverJoins: !from.people && draft.whoeverJoins,
  };
}

export function hasTargets(draft: Draft, from: GiveFrom): boolean {
  const to = toTargets(draft, from);
  return to.kind === "everyone" || Boolean(to.groupIds?.length) || Boolean(to.personIds?.length);
}
