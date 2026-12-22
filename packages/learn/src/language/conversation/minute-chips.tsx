"use client";
import { RadioInput } from "@zoonk/ui/components/radio-input";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { useFormatDuration } from "../../_utils/time-format";

export function MinuteChips({
  choices,
  controls,
  onChange,
  selected,
}: {
  choices: number[];
  controls: string;
  onChange: (minutes: number) => void;
  selected: number;
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const name = useId();

  return (
    <fieldset className="grid grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] gap-1.5">
      <legend className="mb-2 text-sm font-medium">{t("Call length")}</legend>
      {choices.map((minutes) => (
        <label
          className={cn(
            "border-input text-muted-foreground min-h-control flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium transition-colors duration-150 motion-reduce:transition-none",
            "hover:bg-muted/60 has-focus-visible:ring-ring/50 has-focus-visible:ring-[3px]",
            "has-checked:bg-selected-tint has-checked:forced-fill has-checked:text-foreground has-checked:hover:bg-selected-tint contrast-more:has-checked:border-input has-checked:border-transparent",
          )}
          key={minutes}
        >
          <RadioInput
            aria-controls={controls}
            checked={selected === minutes}
            className="sr-only"
            name={name}
            onChange={() => onChange(minutes)}
            value={minutes}
          />
          <span className="tabular-nums">{formatDuration(minutes)}</span>
        </label>
      ))}
    </fieldset>
  );
}
