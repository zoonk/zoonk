import { useCompany } from "@/components/app/company-context";
import { runsCompany } from "@/lib/places";
import { useState } from "react";
import { type Draft, type GiveFrom, type NamedThing, type When, getFridays } from "./giving";
import { type LawGroup } from "./pick-law-group";

type What = Pick<NamedThing, "law" | "minutes" | "thing">;

/** Nobody finishes more than this in a week beside their work. */
const LONG_MINUTES = 120;

export function getFirstWhen({
  days = null,
  minutes = 0,
  thing,
  today,
}: Pick<What, "minutes" | "thing"> & { days?: number | null; today: Date }): When {
  if (days !== null) {
    return { days, kind: "daysIn" };
  }

  return thing.kind === "language" || minutes > LONG_MINUTES
    ? { kind: "none" }
    : { day: getFridays(today).next, kind: "day" };
}

/** Only whoever runs training gives to everybody. Somebody picked by name has no days counted from their first one. */
export function useDraft({
  from: { group, people },
  today,
  what: { law, minutes, thing },
}: {
  from: GiveFrom;
  today: Date;
  what: What;
}) {
  const mine = useCompany()?.current;
  const [lawGroup] = law?.groups ?? [];

  return useState<Draft>(() => ({
    everyMonths: lawGroup?.everyMonths ?? null,
    everyone:
      !group && !people && lawGroup?.isEveryone === true && mine !== undefined && runsCompany(mine),
    groupIds: [],
    lawGroup: lawGroup?.id,
    showOne: false,
    when: getFirstWhen({ days: people ? null : lawGroup?.days, minutes, thing, today }),
    whoeverJoins: true,
  }));
}

/** The dates its law gives this group, in place of the ones there. */
export function toGroup({
  draft,
  from,
  group: { days, everyMonths, id, isEveryone },
  ...what
}: Pick<What, "minutes" | "thing"> & {
  draft: Draft;
  from: GiveFrom;
  group: LawGroup;
  today: Date;
}): Partial<Draft> {
  return {
    everyMonths,
    everyone: draft.everyone && isEveryone,
    lawGroup: id,
    when: getFirstWhen({ ...what, days: from.people ? null : days }),
  };
}

export function getLawDays({ draft, law }: Pick<What, "law"> & { draft: Draft }): number | null {
  return law?.groups.find(({ id }) => id === draft.lawGroup)?.days ?? null;
}
