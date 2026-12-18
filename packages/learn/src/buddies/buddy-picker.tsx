"use client";

import { BUDDY_NAME_MAX_LENGTH } from "@zoonk/core/profile/buddy-name-limit";
import { Buddy } from "@zoonk/ui/components/buddy";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { cn } from "@zoonk/ui/lib/utils";
import { type BeltColor } from "@zoonk/utils/belt-level";
import { type BuddyGlasses, type BuddyKind } from "@zoonk/utils/buddy";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { CHOICE_CARD_PICKED_CLASS } from "../onboarding/choice-styles";
import { BUDDY_KINDS } from "./buddy-labels";
import { useDefaultBuddyName } from "./use-buddy-name";

export type BuddyChoice = { glasses: BuddyGlasses; kind: BuddyKind; name: string };

export type BuddyLook = { beltColor: BeltColor; energy: number | null; studiedToday?: boolean };

const CARD_CLASS = cn(
  "border-border has-focus-visible:ring-ring/50 has-data-checked:border-foreground relative rounded-xl border has-focus-visible:ring-[3px]",
  CHOICE_CARD_PICKED_CLASS,
);

/** The name's row is as tall as a field, whether it's the field or a word, so choosing moves nothing. */
const NAME_ROW_CLASS = "flex h-10 w-full items-center justify-center";

function NameField({
  id,
  onChange,
  placeholder,
  value,
}: {
  id: string;
  onChange: (name: string) => void;
  placeholder: string;
  value: string;
}) {
  const t = useExtracted();

  const field = {
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => onChange(event.target.value),
    value,
  };

  // A name typed before the page hydrates stays, as in every other field.
  const kept = useKeptTyping(field);

  return (
    <label
      className="border-input bg-background focus-within:border-ring focus-within:ring-ring/50 absolute inset-x-3 bottom-3 flex h-10 cursor-text items-center justify-center gap-1.5 rounded-lg border px-2 focus-within:ring-[3px]"
      htmlFor={id}
    >
      <input
        aria-label={t({
          description:
            "[profile-or-buddy-name] Label for the field where the learner names their buddy.",
          message: "Name",
        })}
        autoComplete="off"
        className="placeholder:text-foreground field-sizing-content max-w-full min-w-[3ch] bg-transparent text-center text-sm font-semibold outline-none"
        id={id}
        maxLength={BUDDY_NAME_MAX_LENGTH}
        placeholder={placeholder}
        {...field}
        {...kept}
      />
      <PencilIcon aria-hidden="true" className="text-muted-foreground size-3.5 shrink-0" />
    </label>
  );
}

function BuddyOption({
  choice,
  kind,
  look,
  onName,
}: {
  choice: BuddyChoice;
  kind: BuddyKind;
  look: BuddyLook;
  onName: (name: string) => void;
}) {
  const nameId = useId();
  const ownName = useDefaultBuddyName()(kind);
  const picked = choice.kind === kind;

  return (
    <div className={CARD_CLASS} data-slot="buddy-option">
      <RadioGroupOption className="flex cursor-pointer flex-col items-center gap-2 p-3 pt-6">
        <RadioGroupItem className="absolute top-3 right-3" value={kind} />
        <Buddy
          beltColor={look.beltColor}
          className="h-23"
          energy={look.energy}
          expression="happy"
          glasses={picked ? choice.glasses : "round"}
          kind={kind}
          studiedToday={look.studiedToday}
        />
        <span className={cn(NAME_ROW_CLASS, "text-sm font-semibold", picked && "sr-only")}>
          {ownName}
        </span>
        {picked && <span aria-hidden="true" className={NAME_ROW_CLASS} />}
      </RadioGroupOption>

      {picked && (
        <NameField id={nameId} onChange={onName} placeholder={ownName} value={choice.name} />
      )}
    </div>
  );
}

/**
 * The four buddies, the chosen one's name a field in its card that reads as the buddy's own name.
 * Choosing another moves the field: a name the learner typed goes with it, an untouched one becomes
 * the new buddy's own. A name left as the buddy's own is saved as none, so it follows the language.
 */
export function BuddyPicker({
  choice,
  look,
  onChange,
}: {
  choice: BuddyChoice;
  look: BuddyLook;
  onChange: (choice: BuddyChoice) => void;
}) {
  const t = useExtracted();
  const ownName = useDefaultBuddyName();

  return (
    <RadioGroup
      aria-label={t("Buddy")}
      className="@container/picker grid grid-cols-2 gap-3 @lg/buddy-pane:grid-cols-4"
      data-slot="buddy-picker"
      onValueChange={(value) => {
        const kind = BUDDY_KINDS.find((item) => item === value);

        if (!kind) {
          return;
        }

        const typed = choice.name.trim();
        const untouched = !typed || typed === ownName(choice.kind);
        onChange({ ...choice, kind, name: untouched ? ownName(kind) : choice.name });
      }}
      value={choice.kind}
    >
      {BUDDY_KINDS.map((kind) => (
        <BuddyOption
          choice={choice}
          key={kind}
          kind={kind}
          look={look}
          onName={(name) => onChange({ ...choice, name })}
        />
      ))}
    </RadioGroup>
  );
}

/** The name to save: none for the buddy's own, so it's said in each language. */
export function useSavedBuddyName(): (choice: Pick<BuddyChoice, "kind" | "name">) => string | null {
  const ownName = useDefaultBuddyName();

  return function savedName({ kind, name }) {
    const typed = name.trim();
    return typed && typed !== ownName(kind) ? typed : null;
  };
}
