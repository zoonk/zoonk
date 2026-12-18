"use client";

import { type SituationInput } from "@zoonk/core/library/steps/contract/simulation-content";
import { Button } from "@zoonk/ui/components/button";
import { MinusIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** One labeled value moved a step at a time: no dragging, every change a button press. */
export function SituationStepper({
  disabled = false,
  input,
  onChange,
  text,
  value,
}: {
  disabled?: boolean;
  input: SituationInput;
  onChange: (value: number) => void;
  text: string;
  value: number;
}) {
  const t = useExtracted();

  const next = (direction: -1 | 1) => {
    const steps = Math.round((value - input.min) / input.step) + direction;
    return Math.min(input.max, Math.max(input.min, input.min + steps * input.step));
  };

  return (
    <div
      className="border-border flex h-14 w-fit items-center gap-1 rounded-2xl border px-1"
      data-slot="situation-stepper"
      role="group"
      aria-label={input.label}
    >
      <Button
        aria-label={t("Less {label}", { label: input.label })}
        disabled={disabled || value <= input.min}
        onClick={() => onChange(next(-1))}
        size="icon"
        variant="ghost"
      >
        <MinusIcon aria-hidden="true" />
      </Button>

      <output
        aria-live="polite"
        className="min-w-20 text-center text-lg font-semibold tabular-nums"
      >
        {text}
      </output>

      <Button
        aria-label={t("More {label}", { label: input.label })}
        disabled={disabled || value >= input.max}
        onClick={() => onChange(next(1))}
        size="icon"
        variant="ghost"
      >
        <PlusIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

export function SituationInputRow(props: React.ComponentProps<typeof SituationStepper>) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-lg">{props.input.label}</span>
      <SituationStepper {...props} />
    </div>
  );
}
