"use client";

import { CountUp } from "@zoonk/ui/components/count-up";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { Readout } from "./finish-readout";

/** Brain Power earned, as a readout's figure: violet, counting up from the press that earned it. */
export function BrainPowerCount({ delayMs, points }: { delayMs?: number; points: number }) {
  const format = useFormatter();

  return (
    <span className="text-brain-text" data-slot="brain-power-count">
      <CountUp delayMs={delayMs} format={(value) => `+${format.number(value)}`} value={points} />
    </span>
  );
}

/** Brain Power as a stage's readout: counted up on the press that earned it, still when seen again. */
export function StageBrainPower({ arrives, points }: { arrives: boolean; points: number }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <Readout label={t("Brain Power")} size="stage">
      {arrives ? (
        <BrainPowerCount points={points} />
      ) : (
        <span className="text-brain-text">{`+${format.number(points)}`}</span>
      )}
    </Readout>
  );
}

export type AnswerMark = "almost" | "done" | "right" | "wrong";

const MARK_CLASS: Readonly<Record<AnswerMark, string>> = {
  almost: "bg-warning",
  done: "bg-foreground/25",
  right: "bg-success",
  wrong: "bg-destructive/70",
};

/** As many marks as a phone's readout holds at full width; more share the same room, thinner. */
const ROOMY_MARKS = 12;

/**
 * A task's answers as marks in the order they were given, for a readout's figure: blue right,
 * pink-red wrong, amber part-right, neutral where an answer has no verdict. `arrives` fills them in
 * as one meter, once.
 */
export function AnswerMarks({
  arrives = false,
  className,
  delayMs = 0,
  marks,
}: {
  arrives?: boolean;
  className?: string;
  delayMs?: number;
  marks: readonly AnswerMark[];
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-6 max-w-full items-stretch",
        marks.length > ROOMY_MARKS ? "w-28 gap-px" : "gap-1",
        arrives && "animate-fill origin-left",
        className,
      )}
      data-slot="answer-marks"
      style={arrives ? { animationDelay: `${delayMs}ms` } : undefined}
    >
      {marks.map((mark, index) => (
        <span
          className={cn(
            "rounded-meter",
            marks.length > ROOMY_MARKS ? "min-w-0 flex-1" : "w-2.5",
            MARK_CLASS[mark],
          )}
          data-mark={mark}
          // oxlint-disable-next-line react/no-array-index-key -- Marks are positions, not items.
          key={index}
        />
      ))}
    </span>
  );
}

/** How many discs a readout holds before the rest are only in its label. */
const MOST_DISCS = 5;

/**
 * Mistakes fixed in a practice, for a readout's figure in the score's place: one blue check each,
 * five at most; the label under it carries the count.
 */
export function FixedMarks({ className, count }: { className?: string; count: number }) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex items-center gap-1.5", className)}
      data-slot="fixed-marks"
    >
      {Array.from({ length: Math.min(count, MOST_DISCS) }, (_, index) => (
        <span
          className="bg-success text-background flex size-7 items-center justify-center rounded-full"
          key={index}
        >
          <CheckIcon aria-hidden="true" className="size-4" />
        </span>
      ))}
    </span>
  );
}
