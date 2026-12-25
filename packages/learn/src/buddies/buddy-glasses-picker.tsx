"use client";

import { Buddy } from "@zoonk/ui/components/buddy";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { cn } from "@zoonk/ui/lib/utils";
import { type BuddyGlasses, type BuddyKind } from "@zoonk/utils/buddy";
import { useExtracted } from "next-intl";
import { CHOICE_CARD_PICKED_CLASS } from "../onboarding/choice-styles";
import { useBuddyGlassesName } from "./buddy-labels";
import { type BuddyLook } from "./buddy-picker";

const OPTION_CLASS = cn(
  "border-border has-focus-visible:ring-ring/50 flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border p-2 pr-3 has-focus-visible:ring-[3px]",
  CHOICE_CARD_PICKED_CLASS,
);

/** The pairs the learner owns, each on their buddy; the collection shows the ones still to earn. */
export function BuddyGlassesPicker({
  kind,
  look,
  onChange,
  options,
  value,
}: {
  kind: BuddyKind;
  look: BuddyLook;
  onChange: (glasses: BuddyGlasses) => void;
  options: BuddyGlasses[];
  value: BuddyGlasses;
}) {
  const t = useExtracted();
  const glassesName = useBuddyGlassesName();

  return (
    <RadioGroup
      aria-label={t("Glasses")}
      className="grid gap-2 @lg/buddy-pane:grid-cols-2"
      onValueChange={(next) => {
        const option = options.find((glasses) => glasses === next);

        if (option) {
          onChange(option);
        }
      }}
      value={value}
    >
      {options.map((glasses) => (
        <RadioGroupOption className={OPTION_CLASS} key={glasses}>
          <Buddy
            beltColor={look.beltColor}
            className="size-12"
            energy={look.energy}
            expression="happy"
            glasses={glasses}
            kind={kind}
            studiedToday={look.studiedToday}
            view="face"
          />

          <span className="flex min-w-0 flex-1 text-sm font-semibold">{glassesName(glasses)}</span>

          <RadioGroupItem value={glasses} />
        </RadioGroupOption>
      ))}
    </RadioGroup>
  );
}
