"use client";

import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { type DecidedPoint } from "@zoonk/core/schools/writing/writing-points";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { StepPicker } from "./step-picker";

const MAX_REASON = 300;

/** One thing to judge: four steps in words, and why, which its student reads. */
export function PointStep({
  isMissing,
  onGrade,
  onReason,
  place: { at, of },
  point: { level, reason },
  row,
}: {
  /** They tried to send it, and this one still waits for them. */
  isMissing: boolean;
  onGrade: (level: number | null) => void;
  onReason: (reason: string) => void;
  /** Which of the points it is, from 0. */
  place: { at: number; of: number };
  point: DecidedPoint;
  row: ToCheck["rubric"][number];
}) {
  const t = useExtracted();
  const { criterion } = row;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-base font-semibold text-pretty">{criterion}</h2>
        {isMissing && (
          <span className="text-warning-text shrink-0 text-sm font-medium">
            {t({
              description:
                "Beside a point of a rubric the teacher left out, when they try to send a text graded on the others.",
              message: "Not graded yet",
            })}
          </span>
        )}
      </div>
      <StepPicker isMissing={isMissing} level={level} onPick={onGrade} row={row} />
      <Textarea
        aria-label={t({
          description: "Why a text got what it got for one point, in words its student reads.",
          message: "Why, for {point}",
          values: { point: criterion },
        })}
        className="min-h-11 text-sm"
        maxLength={MAX_REASON}
        onChange={(event) => onReason(event.target.value)}
        placeholder={t({ description: "Placeholder: why a text got this.", message: "Why" })}
        value={reason}
      />
      {of > 1 && (
        <span aria-hidden="true" className="flex gap-1.5" data-slot="point-place">
          {Array.from({ length: of }, (_, index) => (
            <span
              className={cn(
                "h-1.5 flex-1 rounded-full forced-color-adjust-none",
                index <= at ? "bg-foreground" : "bg-surface-3",
              )}
              key={index}
            />
          ))}
        </span>
      )}
    </section>
  );
}
