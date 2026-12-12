"use client";

import { BUDDY_NAME_MAX_LENGTH } from "@zoonk/core/profile/buddy-name-limit";
import { Buddy } from "@zoonk/ui/components/buddy";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { cn } from "@zoonk/ui/lib/utils";
import { type BeltColor } from "@zoonk/utils/belt-level";
import { type BuddyGlasses, type BuddyKind } from "@zoonk/utils/buddy";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { CHOICE_CARD_PICKED_CLASS } from "../onboarding/choice-styles";
import { BUDDY_KINDS, BuddyTagline } from "./buddy-labels";
import { useBuddyName, useDefaultBuddyName } from "./use-buddy-name";

export type BuddyChoice = { glasses: BuddyGlasses; kind: BuddyKind; name: string };

export type BuddyLook = { beltColor: BeltColor; energy: number | null; studiedToday?: boolean };

const OPTION_CLASS = cn(
  "border-border has-focus-visible:ring-ring/50 relative flex cursor-pointer flex-col items-center gap-1 rounded-xl border p-3 pt-4 text-center has-focus-visible:ring-[3px]",
  "@max-[16rem]/picker:grid @max-[16rem]/picker:grid-cols-[auto_1fr_auto] @max-[16rem]/picker:gap-x-1.5 @max-[16rem]/picker:p-2 @max-[16rem]/picker:text-left @max-[16rem]/picker:wrap-anywhere",
  CHOICE_CARD_PICKED_CLASS,
);

function BuddyOption({
  choice,
  kind,
  look,
}: {
  choice: BuddyChoice;
  kind: BuddyKind;
  look: BuddyLook;
}) {
  const name = useBuddyName({ kind, name: null });

  return (
    <RadioGroupOption className={OPTION_CLASS}>
      <RadioGroupItem
        className="absolute top-3 right-3 @max-[16rem]/picker:relative @max-[16rem]/picker:inset-auto @max-[16rem]/picker:col-start-3 @max-[16rem]/picker:row-start-1 @max-[16rem]/picker:scroll-mt-4 @max-[16rem]/picker:scroll-mb-16"
        value={kind}
      />
      <Buddy
        beltColor={look.beltColor}
        className="h-23 @max-[16rem]/picker:col-start-1 @max-[16rem]/picker:row-start-1 @max-[16rem]/picker:h-7"
        energy={look.energy}
        expression="happy"
        glasses={choice.kind === kind ? choice.glasses : "round"}
        kind={kind}
        studiedToday={look.studiedToday}
      />
      <span className="text-sm font-semibold">{name}</span>
      <span className="text-muted-foreground text-xs @max-[16rem]/picker:col-span-full">
        <BuddyTagline kind={kind} />
      </span>
    </RadioGroupOption>
  );
}

/** An empty name keeps the buddy's own name in each language. */
export function BuddyPicker({
  choice,
  look,
  onChange,
  showDefaultName = false,
}: {
  choice: BuddyChoice;
  look: BuddyLook;
  onChange: (choice: BuddyChoice) => void;
  showDefaultName?: boolean;
}) {
  const t = useExtracted();
  const nameId = useId();

  const getDefaultName = useDefaultBuddyName();
  const defaultName = getDefaultName(choice.kind);

  return (
    <div className="@container/picker flex flex-col gap-5" data-slot="buddy-picker">
      <RadioGroup
        aria-label={t("Buddy")}
        className="grid grid-cols-2 gap-3 @max-[16rem]/picker:grid-cols-1 @lg/buddy-pane:grid-cols-4"
        onValueChange={(value) => {
          const kind = BUDDY_KINDS.find((item) => item === value);

          if (kind) {
            const name =
              showDefaultName && choice.name === defaultName ? getDefaultName(kind) : choice.name;

            onChange({ ...choice, kind, name });
          }
        }}
        value={choice.kind}
      >
        {BUDDY_KINDS.map((kind) => (
          <BuddyOption choice={choice} key={kind} kind={kind} look={look} />
        ))}
      </RadioGroup>

      <div className="flex flex-col gap-2">
        <Label htmlFor={nameId}>
          {t({
            description:
              "[profile-or-buddy-name] Label for the field where the learner names their buddy.",
            message: "Name",
          })}
        </Label>
        <Input
          autoComplete="off"
          id={nameId}
          maxLength={BUDDY_NAME_MAX_LENGTH}
          onChange={(event) => onChange({ ...choice, name: event.target.value })}
          placeholder={defaultName}
          value={choice.name}
        />
      </div>
    </div>
  );
}
