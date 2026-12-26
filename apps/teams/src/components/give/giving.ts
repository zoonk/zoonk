import { type AskedParts } from "@/components/required/use-ask-parts";
import { type DueIn } from "@zoonk/core/requirements/clocks";
import { type give } from "@zoonk/core/teams/giving/give";
import { type listGiveable } from "@zoonk/core/teams/giving/list-giveable";
import { addDays, daysBetween, toIsoDay } from "@zoonk/utils/calendar-day";
import { type z } from "zod";
import { type Ticked, toTicked } from "./asked-groups";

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
  /** `firstDay` is only of somebody who hasn't started. */
  people?: readonly { firstDay?: Date | null; id: string; name: string }[];
  what?: NamedThing;
};

export type When =
  | { day: string; kind: "day" }
  | { days: number; kind: "daysIn" }
  | { kind: "monthsIn"; months: number }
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
  /** Whom the law asks about, such as who is under 18, where somebody said it here. */
  ticked: Ticked;
  /** Null: the day we propose, which nobody changed. */
  when: When | null;
  whoeverJoins: boolean;
};

const FRIDAY = 5;
const WEEK = 7;

export type What = Pick<NamedThing, "law" | "minutes" | "thing">;

/** Null once this week has none left for somebody who's told on that day. */
export function getThisFriday({ today, toldOn }: { today: Date; toldOn: Date }): string | null {
  const friday = addDays(today, (FRIDAY - today.getUTCDay() + WEEK) % WEEK);
  const isWeekend = daysBetween(today, friday) > FRIDAY - 1;
  return isWeekend || friday < toldOn ? null : toIsoDay(friday);
}

/** A week from the day they're told. */
export function getProposedDay(toldOn: Date): string {
  return toIsoDay(addDays(toldOn, WEEK));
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

  return when.kind === "week" ? { day: when.day, kind: "day" } : when;
}

export function toGiving(
  draft: Draft,
  { from, thing, when }: { from: GiveFrom; thing: Thing; when: When },
): Giving {
  return {
    by: toBy(when),
    everyMonths: draft.everyMonths,
    lawGroup: draft.lawGroup,
    showOne: draft.showOne,
    ticked: toTicked(draft.ticked),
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

/** Days or months from somebody's first one. Null for one day for all, and for none. */
export function getDueIn(when: When | null): DueIn | null {
  if (when?.kind === "daysIn") {
    return { count: when.days, unit: "days" };
  }

  return when?.kind === "monthsIn" ? { count: when.months, unit: "months" } : null;
}

export function toDueWhen({ count, unit }: DueIn): When {
  return unit === "days" ? { days: count, kind: "daysIn" } : { kind: "monthsIn", months: count };
}
