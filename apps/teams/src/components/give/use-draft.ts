import { useCompany } from "@/components/app/company-context";
import { runsCompany } from "@/lib/places";
import { type DueIn } from "@zoonk/core/requirements/clocks";
import { useState } from "react";
import {
  type Draft,
  type GiveFrom,
  type PickedPerson,
  type What,
  type When,
  toDueWhen,
} from "./giving";
import { type LawGroup } from "./pick-law-group";

/** Nobody finishes more than this in a week beside their work. */
const LONG_MINUTES = 120;

/** Null for the day we propose, which follows when they hear of it. */
export function getFirstWhen({
  dueIn = null,
  minutes = 0,
  thing,
}: Pick<What, "minutes" | "thing"> & { dueIn?: DueIn | null }): When | null {
  if (dueIn) {
    return toDueWhen(dueIn);
  }

  return thing.kind === "language" || minutes > LONG_MINUTES ? { kind: "none" } : null;
}

/** Only whoever runs training gives to everybody. Somebody picked by name has no days counted from their first one. */
export function useDraft({
  from: { group, people },
  picked = [],
  what: { law, minutes, thing },
}: {
  from: GiveFrom;
  picked?: readonly PickedPerson[];
  what: What;
}) {
  const mine = useCompany()?.current;
  const [lawGroup] = law?.groups ?? [];

  return useState<Draft>(() => ({
    everyMonths: lawGroup?.everyMonths ?? null,
    everyone:
      !group &&
      !people &&
      picked.length === 0 &&
      lawGroup?.isEveryone === true &&
      mine !== undefined &&
      runsCompany(mine),
    groupIds: [],
    lawGroup: lawGroup?.id,
    people: picked,
    showOne: false,
    ticked: {},
    when: getFirstWhen({ dueIn: people ? null : lawGroup?.dueIn, minutes, thing }),
    whoeverJoins: true,
  }));
}

/** The dates its law gives this group, in place of the ones there. */
export function toGroup({
  draft,
  from,
  group: { dueIn, everyMonths, id, isEveryone },
  ...what
}: Pick<What, "minutes" | "thing"> & {
  draft: Draft;
  from: GiveFrom;
  group: LawGroup;
}): Partial<Draft> {
  return {
    everyMonths,
    everyone: draft.everyone && isEveryone,
    lawGroup: id,
    when: getFirstWhen({ ...what, dueIn: from.people ? null : dueIn }),
  };
}

export function getLawDueIn({ draft, law }: Pick<What, "law"> & { draft: Draft }): DueIn | null {
  return law?.groups.find(({ id }) => id === draft.lawGroup)?.dueIn ?? null;
}
