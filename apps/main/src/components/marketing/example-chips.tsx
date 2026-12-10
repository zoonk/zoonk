"use client";

import { fillGoalForm } from "@/components/public/goal-form";
import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode, useState } from "react";
import { CHIP_CLASS } from "./chip-class";

/** A "Try:" chip: fills the page's goal box with an example goal, which the visitor can send or change. */
export function TryChip({
  className,
  formId,
  label,
  words,
}: {
  className?: string;
  formId: string;
  label: string;
  words: string;
}) {
  return (
    <button
      className={cn(CHIP_CLASS, "gap-1.5", className)}
      onClick={() => fillGoalForm({ formId, words })}
      type="button"
    >
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="min-w-0 truncate">{words}</span>
    </button>
  );
}

/** `words` is the goal a chip writes into the goal box; a chip without them only swaps the screen. */
export type SwitchExample = { id: string; label: string; words?: string };

/**
 * A solution's hero: one example goal's screen at a time, and chips that show another one's and
 * write its goal into the goal box. Every screen is in the HTML; the others wait hidden.
 */
export function ExampleSwitch({
  examples,
  formId,
  label,
  slides,
}: {
  examples: readonly SwitchExample[];
  formId: string;
  label: string;
  slides: readonly ReactNode[];
}) {
  const [shown, setShown] = useState(0);

  return (
    <div className="flex min-w-0 flex-col">
      {slides.map((slide, index) => (
        <div hidden={index !== shown} key={examples[index]?.id ?? index}>
          {slide}
        </div>
      ))}

      <div className="mt-1 flex flex-wrap items-center gap-2" role="group" aria-label={label}>
        <span aria-hidden="true" className="text-muted-foreground text-reading me-1">
          {label}
        </span>
        {examples.map((example, index) => (
          <button
            aria-pressed={index === shown}
            className={CHIP_CLASS}
            key={example.id}
            onClick={() => {
              setShown(index);

              if (example.words) {
                fillGoalForm({ formId, words: example.words });
              }
            }}
            type="button"
          >
            {example.label}
          </button>
        ))}
      </div>
    </div>
  );
}
