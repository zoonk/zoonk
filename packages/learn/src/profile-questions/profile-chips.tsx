"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CHOICE_CHIP_CLASS, ChoiceChip, PICKED_CHIP_CLASS } from "../_components/choice-chips";

type ChipOption = { id: string; label: string; pressed: boolean };

export function ProfileChips({
  label,
  onToggle,
  options,
}: {
  label: string;
  onToggle: (id: string) => void;
  options: ChipOption[];
}) {
  return (
    <fieldset className="flex flex-col">
      <legend className="sr-only">{label}</legend>

      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <ChoiceChip
            key={option.id}
            onPressedChange={() => onToggle(option.id)}
            pressed={option.pressed}
          >
            {option.label}
          </ChoiceChip>
        ))}
      </div>
    </fieldset>
  );
}

export function SuggestionChips({
  label,
  onPick,
  suggestions,
}: {
  label: string;
  onPick: (suggestion: string) => void;
  suggestions: readonly string[];
}) {
  return (
    <fieldset className="flex flex-col">
      <legend className="sr-only">{label}</legend>

      <div className="flex flex-wrap gap-2">
        {suggestions.map((suggestion) => (
          <Button
            size="lg"
            icon={<PlusIcon aria-hidden="true" />}
            key={suggestion}
            onClick={() => onPick(suggestion)}
            type="button"
            variant="outline"
          >
            {suggestion}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

/** What the learner typed, each as a picked chip they can remove. */
export function TypedChips({
  items,
  onRemove,
}: {
  items: string[];
  onRemove: (item: string) => void;
}) {
  const t = useExtracted();

  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li
          className={cn(CHOICE_CHIP_CLASS, PICKED_CHIP_CLASS, "max-w-full gap-1 py-0 pr-1")}
          key={item}
        >
          <span className="min-w-0 py-2 wrap-break-word">{item}</span>
          <Button
            aria-label={t({
              description:
                "Removes a tool the learner typed. {tool} is its name, such as Photoshop.",
              message: "Remove {tool}",
              values: { tool: item },
            })}
            className="shrink-0"
            icon={<XIcon aria-hidden="true" />}
            onClick={() => onRemove(item)}
            size="icon-sm"
            type="button"
            variant="ghost"
          />
        </li>
      ))}
    </ul>
  );
}
