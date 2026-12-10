"use client";

import { fillGoalForm } from "@/components/public/goal-form";
import { HorizontalScroll, HorizontalScrollContent } from "@zoonk/ui/components/horizontal-scroll";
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
      <span className="min-w-0">{words}</span>
    </button>
  );
}

/** `words` is the goal a chip writes into the goal box; a chip without them only swaps the screen. */
export type SwitchExample = { id: string; label: string; words?: string };

/**
 * A solution's hero: one example goal's screen at a time, and chips that show another one's and
 * write its goal into the goal box. Every screen is in the HTML; the others wait hidden. `scroll`
 * names the row's buttons, read on the server, since a public page's client messages lack them.
 */
export function ExampleSwitchRow({
  examples,
  formId,
  label,
  scroll,
  slides,
}: {
  examples: readonly SwitchExample[];
  formId: string;
  label: string;
  scroll: { left: string; right: string };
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

      <HorizontalScroll
        className="-mx-4 mt-1 -mb-2 [--scroll-inset:--spacing(4)] sm:mx-0 sm:[--scroll-inset:0px]"
        labels={scroll}
      >
        <HorizontalScrollContent
          aria-label={label}
          className="items-center sm:w-auto sm:items-start"
          role="group"
        >
          <span
            aria-hidden="true"
            className="text-muted-foreground text-reading me-1 shrink-0 sm:flex sm:min-h-11 sm:items-center"
          >
            {label}
          </span>
          {/* From `sm` the chips wrap in their own box, so a second row starts under the first chip. */}
          <span className="contents sm:flex sm:min-w-0 sm:flex-1 sm:flex-wrap sm:gap-2">
            {examples.map((example, index) => (
              <button
                aria-pressed={index === shown}
                className={cn(
                  CHIP_CLASS,
                  "shrink-0 whitespace-nowrap sm:shrink sm:whitespace-normal",
                )}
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
          </span>
        </HorizontalScrollContent>
      </HorizontalScroll>
    </div>
  );
}
