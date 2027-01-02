"use client";

import { MAX_ESSAY_CHARACTERS } from "@zoonk/core/exams/essays/essay-limits";
import { type WritingPrompt } from "@zoonk/core/exams/essays/writing-contract";
import { countWritingLines } from "@zoonk/core/exams/essays/writing-lines";
import { Meter, MeterFill, MeterTick } from "@zoonk/ui/components/meter";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { countWords } from "@zoonk/utils/string";
import { useExtracted, useFormatter } from "next-intl";
import { useId } from "react";
import { ESSAY_FIELD_CLASS } from "../essay/essay-labels";
import { useWritingCount, useWritingLimits } from "./use-writing-length";

const COUNT_CLASS = "font-mono text-xs tabular-nums";

/**
 * "about 23 of 20–30 lines" under a meter that fills as the answer grows, with a tick at the exam's
 * minimum, warning once it's past the most the exam takes; the words written where the question has no
 * length. Kept in view while the answer is written, since it says how much is left.
 * `meter={false}` leaves the meter to a header that already draws the task's own.
 */
export function WritingLineCount({
  className,
  id,
  meter = true,
  text,
  writing,
}: {
  className?: string;
  id: string;
  meter?: boolean;
  text: string;
  writing: WritingPrompt;
}) {
  const t = useExtracted();
  const formatLimits = useWritingLimits();
  const formatCount = useWritingCount();
  const length = writing.answerLength;
  const unit = length?.unit ?? "words";

  const { estimatedLines, ignoredFrom } = countWritingLines({
    charactersPerLine: writing.charactersPerLine,
    limit: writing.lines,
    maxCharactersPerLine: writing.maxCharactersPerLine,
    text,
  });

  const usedLines = text.trim() ? estimatedLines : 0;
  const used = unit === "lines" ? usedLines : countWords(text);
  const max = length?.max ?? null;
  const over = max !== null && used > max;

  const countLine = () => {
    if (!over || !length || unit === "words") {
      return formatCount({ length, unit, used });
    }

    const values = { lines: formatLimits(length), used: String(used) };

    if (ignoredFrom !== null) {
      return t({
        description:
          "The approximate line count of a written answer so far past its limit that no handwriting would fit it; the exam's graders won't read its end.",
        message: "about {used} of {lines} lines · the end won’t be read",
        values,
      });
    }

    return t({
      description:
        "The approximate line count of a written answer past its limit at a typical handwriting size; it's still graded in full, since small handwriting could fit it.",
      message: "about {used} of {lines} lines · may not fit on paper",
      values,
    });
  };

  // A minimum with no maximum would draw a full bar for an answer that has only begun.
  const isDrawn = meter && max !== null;

  const count = (
    <p
      aria-live={unit === "lines" ? "polite" : undefined}
      className={cn(
        COUNT_CLASS,
        over ? "text-warning-text" : "text-muted-foreground",
        !isDrawn && className,
      )}
      id={id}
    >
      {countLine()}
    </p>
  );

  if (!isDrawn) {
    return count;
  }

  return (
    <div className={cn("flex flex-col gap-1.5", className)} data-slot="writing-line-count">
      <div className="relative">
        <Meter className="h-1">
          <MeterFill className={over ? "bg-warning" : "bg-success"} share={used / max} />
        </Meter>
        {length?.min && <MeterTick share={length.min / max} />}
      </div>
      {count}
    </div>
  );
}

/** A copy restored from before the field had its limit: it says what to cut instead of failing to save. */
function TooLong({ text }: { text: string }) {
  const t = useExtracted();
  const format = useFormatter();
  const over = text.length - MAX_ESSAY_CHARACTERS;

  if (over <= 0) {
    return null;
  }

  return (
    <p className="text-destructive-text text-sm" role="alert">
      {t("This answer is {count} characters too long. Shorten it to save and grade it.", {
        count: format.number(over),
      })}
    </p>
  );
}

/**
 * The field fills the screen, described by its count (`countId`), which the screen keeps in view.
 * It takes no more than the server saves and grades, and no edits while `readOnly`.
 */
export function WritingEditor({
  countId,
  label,
  onChange,
  maxLength = MAX_ESSAY_CHARACTERS,
  readOnly = false,
  text,
}: {
  countId: string;
  label: string;
  onChange: (text: string) => void;
  maxLength?: number;
  readOnly?: boolean;
  text: string;
}) {
  const id = useId();

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-2" data-slot="writing-editor">
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <div className="min-h-0 flex-1">
        <Textarea
          dir="auto"
          aria-describedby={countId}
          className={cn(
            ESSAY_FIELD_CLASS,
            "whole-lines field-sizing-fixed h-full min-h-0 overscroll-contain [--field-borders:2px] [--field-padding:0.75rem]",
          )}
          id={id}
          maxLength={maxLength}
          onChange={(event) => onChange(event.target.value)}
          readOnly={readOnly}
          spellCheck={false}
          value={text}
        />
      </div>
      <TooLong text={text} />
    </section>
  );
}
