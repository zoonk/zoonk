"use client";

import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { TOP_LEVEL } from "@zoonk/core/schools/writing/writing-points";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { LevelBars } from "./level-bars";

/** What each step looks like, the top one first: the rubric's words, or how much of the teacher's own is there. */
export function useStepWords({
  description,
  steps,
}: Pick<ToCheck["rubric"][number], "description" | "steps">): string[] {
  const t = useExtracted();

  const under = steps ?? [
    t({
      description: "How much of what a teacher reads a text for is in it: one part is missing.",
      message: "All but one part",
    }),
    t({
      description: "How much of what a teacher reads a text for is in it: a part of it.",
      message: "Some of it",
    }),
    t({
      description: "How much of what a teacher reads a text for is in it: nothing so far.",
      message: "Not there yet",
    }),
  ];

  const top =
    description ||
    t({
      description: "How much of what a teacher reads a text for is in it: everything.",
      message: "All of it",
    });

  return [top, ...under];
}

/** Four steps in words, one tap each. Pressing the one that's set takes it back. */
export function StepPicker({
  isMissing,
  level,
  onPick,
  row,
}: {
  /** They tried to send it, and this one still waits for them. */
  isMissing: boolean;
  level: number | null;
  onPick: (level: number | null) => void;
  row: ToCheck["rubric"][number];
}) {
  const words = useStepWords(row);

  return (
    <div aria-label={row.criterion} className="flex flex-col gap-1.5" role="group">
      {words.map((said, index) => {
        const step = TOP_LEVEL - index;
        const isSet = level === step;

        return (
          <button
            aria-pressed={isSet}
            className={cn(
              "focus-visible:ring-ring/50 hover:bg-muted/60 flex min-h-11 w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-start transition-colors outline-none focus-visible:ring-[3px]",
              isSet && "border-foreground bg-muted/60",
              isMissing && "border-warning",
            )}
            key={step}
            onClick={({ detail }) => {
              // The next point opens under the finger, so a double tap would grade that one too.
              if (detail < 2) {
                onPick(isSet ? null : step);
              }
            }}
            type="button"
          >
            <span className="flex h-5 items-center">
              <LevelBars level={step} size="step" />
            </span>
            <span className="text-sm leading-5 text-pretty">{said}</span>
          </button>
        );
      })}
    </div>
  );
}
