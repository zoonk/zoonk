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

/** Four steps in words. The one that's picked turns dark, as picks do everywhere. */
export function StepPicker({
  level,
  onPick,
  row,
}: {
  level: number | null;
  onPick: (level: number) => void;
  row: ToCheck["rubric"][number];
}) {
  const words = useStepWords(row);

  return (
    <div aria-label={row.criterion} className="flex flex-col gap-1.5" role="group">
      {words.map((said, index) => {
        const step = TOP_LEVEL - index;
        const isPicked = level === step;

        return (
          <button
            aria-pressed={isPicked}
            className={cn(
              "focus-visible:ring-ring/50 flex min-h-11 w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-start transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset",
              isPicked
                ? "bg-foreground text-background border-foreground picked:forced-fill"
                : "hover:bg-muted/60",
            )}
            key={step}
            onClick={() => onPick(step)}
            type="button"
          >
            <span className="flex h-5 items-center">
              <LevelBars isOnDark={isPicked} level={step} size="step" />
            </span>
            <span className="text-sm leading-5 text-pretty">{said}</span>
          </button>
        );
      })}
    </div>
  );
}
