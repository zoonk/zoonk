"use client";
import { RadioInput } from "@zoonk/ui/components/radio-input";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { CHOICE_CHIP_CLASS } from "../../_components/choice-chips";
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
        <label className={cn(CHOICE_CHIP_CLASS, "cursor-pointer px-3")} key={minutes}>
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
