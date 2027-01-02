"use client";

import { ChoiceChip, ChoiceChips } from "@zoonk/learn/_components/choice-chips";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { type NamedThing } from "./giving";

export type LawGroup = NonNullable<NamedThing["law"]>["groups"][number];

/** A law gives some people other dates than the rest, so whoever gives it says who these are: one of them, or more. */
export function PickLawGroup({
  groups,
  onPick,
  picked,
}: {
  groups?: readonly LawGroup[];
  onPick: (group: LawGroup) => void;
  picked: readonly string[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const id = useId();

  return (
    groups !== undefined &&
    groups.length > 1 && (
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium" id={id}>
          {t({
            description:
              "Over a short list of the kinds of people a law names, such as everybody, whoever leads people and whoever is hired for less than 6 months. Each has dates of its own.",
            message: "Who are they?",
          })}
        </h3>
        <ChoiceChips aria-labelledby={id}>
          {groups.map((group) => (
            <ChoiceChip
              key={group.id}
              onPressedChange={() => onPick(group)}
              pressed={picked.includes(group.id)}
            >
              {group.who[locale] ?? group.who.en}
            </ChoiceChip>
          ))}
        </ChoiceChips>
      </div>
    )
  );
}

/** A class may be for more than one of them, and each gets a record of its own. */
export function PickLawGroups({
  groups,
  onPick,
  picked,
}: {
  groups: readonly LawGroup[];
  onPick: (picked: string[]) => void;
  picked: readonly string[];
}) {
  return (
    <PickLawGroup
      groups={groups}
      onPick={({ id }) =>
        onPick(picked.includes(id) ? picked.filter((one) => one !== id) : [...picked, id])
      }
      picked={picked}
    />
  );
}
