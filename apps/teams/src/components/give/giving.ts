import { type AskedParts } from "@/components/required/use-ask-parts";
import { type give } from "@zoonk/core/teams/giving/give";
import { type listGiveable } from "@zoonk/core/teams/giving/list-giveable";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type z } from "zod";

export type Giving = z.input<typeof give.input>;
export type Thing = Giving["what"];

type Giveable = z.output<typeof listGiveable.output>["trainings"][number];

/** `law` is what one says of giving it, which the sheet opens with, and `minutes` how long it is, when that's known. */
export type NamedThing = {
  law?: Giveable["lawGiving"];
  minutes?: number;
  thing: Thing;
  title: string;
};

export type GiveFrom = {
  /** What the company still says of its own, asked once somebody picked who gets it and before it's given. */
  first?: AskedParts;
  group?: { id: string; name: string };
  /** Makes what's given, such as a course of ours that isn't the company's yet, before the sheet opens on it. */
  take?: (onReady: (what: NamedThing) => void) => void;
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
  /** Which of the people a law names they are. */
  lawGroup?: string;
  showOne: boolean;
  when: When;
  whoeverJoins: boolean;
};

const FRIDAY = 5;
const WEEK = 7;

/** On a weekend this week has none left. */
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
    lawGroup: draft.lawGroup,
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
