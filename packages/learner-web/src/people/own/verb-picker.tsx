"use client";

import { Toggle } from "@zoonk/ui/components/toggle";
import {
  INTEREST_ICONS,
  INTEREST_KINDS,
  type InterestKind,
} from "@zoonk/ui/patterns/person-page/interests";
import { useInterestNames } from "../use-interest-names";

/** What someone does with the thing they like. */
export function VerbPicker({
  onChange,
  value,
}: {
  onChange: (verb: InterestKind) => void;
  value: InterestKind;
}) {
  const names = useInterestNames();

  return (
    <div className="grid grid-cols-6 gap-1">
      {INTEREST_KINDS.map((verb) => {
        const Icon = INTEREST_ICONS[verb];

        return (
          <Toggle
            className="text-muted-foreground h-auto min-w-0 flex-col px-0 py-2.5 text-xs"
            key={verb}
            onPressedChange={() => onChange(verb)}
            pressed={verb === value}
            type="button"
          >
            <span className="flex min-w-0 flex-col items-center gap-1.5">
              <Icon aria-hidden="true" className="size-5!" />
              {names[verb]}
            </span>
          </Toggle>
        );
      })}
    </div>
  );
}
