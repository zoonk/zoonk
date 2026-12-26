"use client";

import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { type DecidedPoint } from "@zoonk/core/schools/writing/writing-points";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { LevelBars } from "./level-bars";
import { StepPicker } from "./step-picker";

const MAX_REASON = 300;

/** One thing a text is read for: its passage, why, then the four steps, which only the teacher sets. */
export function PointRow({
  isActive,
  isMissing,
  isOpen,
  onChange,
  onFocus,
  onGrade,
  onToggle,
  passage,
  point: { id, level, reason },
  row,
}: {
  isActive: boolean;
  /** They tried to send it, and this one still waits for them. */
  isMissing: boolean;
  isOpen: boolean;
  onChange: (change: Partial<DecidedPoint>) => void;
  onGrade: (level: number | null) => void;
  onFocus: () => void;
  onToggle: () => void;
  /** The words it's about. */
  passage: string;
  point: DecidedPoint;
  row: ToCheck["rubric"][number];
}) {
  const t = useExtracted();
  const { criterion } = row;

  return (
    <li className="scroll-mt-20 scroll-mb-28 border-b last:border-b-0" data-point={id}>
      <button
        aria-expanded={isOpen}
        className="focus-visible:ring-ring/50 hover:bg-muted/50 data-active:bg-muted -mx-3 flex w-[calc(100%+(--spacing(6)))] flex-col gap-1.5 rounded-xl px-3 py-4 text-start outline-none focus-visible:ring-[3px]"
        data-active={isActive || undefined}
        onClick={onToggle}
        type="button"
      >
        <span className="flex w-full items-center justify-between gap-4">
          <span className="text-base font-semibold">{criterion}</span>
          {isMissing ? (
            <span className="text-warning-text shrink-0 text-sm font-medium">
              {t({
                description:
                  "Beside a point of a rubric the teacher left out, when they try to send a text graded on the others.",
                message: "Not graded yet",
              })}
            </span>
          ) : (
            <LevelBars level={level} />
          )}
        </span>
      </button>
      {!isOpen && reason && (
        <p className="text-muted-foreground -mt-2 pb-4 text-sm leading-5 text-pretty">{reason}</p>
      )}
      {isOpen && (
        <div className="flex flex-col gap-3 pb-5" onFocus={onFocus}>
          {/* On a phone the text itself is off the screen by now. */}
          {passage && (
            <p className="bg-muted/60 line-clamp-4 rounded-xl px-3 py-2 text-sm leading-6 wrap-anywhere lg:hidden">
              {passage}
            </p>
          )}
          <Textarea
            aria-label={t({
              description: "Why a text got what it got for one point, in words its student reads.",
              message: "Why, for {point}",
              values: { point: criterion },
            })}
            className="min-h-11 text-sm"
            maxLength={MAX_REASON}
            onChange={(event) => onChange({ reason: event.target.value })}
            placeholder={t({ description: "Placeholder: why a text got this.", message: "Why" })}
            value={reason}
          />
          <StepPicker isMissing={isMissing} level={level} onPick={onGrade} row={row} />
        </div>
      )}
    </li>
  );
}
