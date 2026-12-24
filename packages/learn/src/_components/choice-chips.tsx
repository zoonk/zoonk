"use client";

import { RadioInput } from "@zoonk/ui/components/radio-input";
import { Toggle, toggleVariants } from "@zoonk/ui/components/toggle";
import { cn } from "@zoonk/ui/lib/utils";
import { useId } from "react";

/** The look of a pick, for a chip that isn't a control picked by pressing it (`CHOICE_CHIP_CLASS` draws it by itself on one that is). */
export const PICKED_CHIP_CLASS =
  "bg-selected-tint text-foreground hover:bg-selected-tint contrast-more:border-input border-transparent forced-colors:border-[Highlight]";

/**
 * One choice among a few: a soft line and a quiet label, and once picked a soft fill in the line's
 * place, never a ring (craft X2). It draws the pick of whatever wears it: a pressed button, or a
 * label around a radio or a checkbox.
 */
export const CHOICE_CHIP_CLASS = cn(
  toggleVariants({ size: "control", variant: "outline" }),
  "picked:bg-selected-tint picked:text-foreground picked:hover:bg-selected-tint contrast-more:picked:border-input picked:border-transparent has-focus-visible:border-ring has-focus-visible:ring-ring/50 has-focus-visible:ring-[3px]",
);

const CHIPS_CLASS = "flex flex-wrap gap-2";

/** A choice of several: each press adds one or takes it back. */
export function ChoiceChips({
  className,
  label,
  ...props
}: React.ComponentProps<"div"> & { label?: string }) {
  return <div aria-label={label} className={cn(CHIPS_CLASS, className)} role="group" {...props} />;
}

export function ChoiceChip(props: Omit<React.ComponentProps<typeof Toggle>, "size" | "variant">) {
  return <Toggle size="control" variant="outline" {...props} />;
}

type RadioOption<Value extends string> = { label: React.ReactNode; value: Value };

/** A choice of one. `onPick` also hears a press on the one that's already picked. */
export function RadioChips<Value extends string>({
  className,
  label,
  onPick,
  options,
  value: picked,
}: {
  className?: string;
  label: string;
  onPick: (value: Value) => void;
  options: readonly RadioOption<Value>[];
  value: Value | null;
}) {
  const name = useId();

  return (
    <div aria-label={label} className={cn(CHIPS_CLASS, className)} role="radiogroup">
      {options.map(({ label: words, value }) => (
        <label className={cn(CHOICE_CHIP_CLASS, "cursor-pointer")} key={value}>
          <RadioInput
            checked={value === picked}
            className="sr-only"
            name={name}
            onChange={() => onPick(value)}
            onClick={value === picked ? () => onPick(value) : undefined}
            value={value}
          />
          {words}
        </label>
      ))}
    </div>
  );
}
