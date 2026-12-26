"use client";

import { ChoiceChip, ChoiceChips } from "@zoonk/learn/_components/choice-chips";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { type NamedThing } from "./giving";

export type LawGroup = NonNullable<NamedThing["law"]>["groups"][number];

/** A law gives some people other dates than the rest, so whoever gives it says who these are. */
export function PickLawGroup({
  groups,
  onPick,
  picked,
}: {
  groups?: readonly LawGroup[];
  onPick: (group: LawGroup) => void;
  picked: string | undefined;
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
              pressed={group.id === picked}
            >
              {group.who[locale] ?? group.who.en}
            </ChoiceChip>
          ))}
        </ChoiceChips>
      </div>
    )
  );
}
