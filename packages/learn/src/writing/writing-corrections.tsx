"use client";

import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AnswerDiffParts } from "../_components/answer-diff-parts";
import { StepRow, StepRows } from "../_components/step-card";
import { diffCorrection } from "./diff-correction";
import { useFormatPointsRange } from "./writing-labels";

type Errors = WritingResult["errors"];

/** The walk shows this many, enough to see the kind of slip without a list to wade through. */
export const FIRST_CORRECTIONS = 5;

export function useCorrectionsTitle() {
  const t = useExtracted();

  return t({
    description:
      "The heading over the language errors of a written answer, each shown with its correction.",
    message: "Corrections",
  });
}

/** What the corrections cost where the exam takes points for language, else how many there are. */
export function useCorrectionsCount() {
  const formatRange = useFormatPointsRange();

  return (grade: WritingResult): string =>
    grade.kind === "points" && grade.deduction.high > 0
      ? formatRange(grade.deduction, { kind: "deduction" })
      : String(grade.errors.length);
}

function CorrectionRow({ error }: { error: Errors[number] }) {
  const t = useExtracted();

  return (
    <StepRow className="items-start gap-4">
      <span aria-hidden="true" className="min-w-0 flex-1 wrap-break-word">
        <AnswerDiffParts parts={diffCorrection(error)} />
      </span>
      <span aria-hidden="true" className="text-muted-foreground max-w-2/5 text-xs leading-5">
        {error.kind}
      </span>
      <span className="sr-only">
        {t({
          description:
            "Read by screen readers for one correction of a written answer: what the learner wrote, then the corrected passage.",
          message: "You wrote “{quote}”. Correct: “{correction}”",
          values: { correction: error.correction, quote: error.quote },
        })}
        {` (${error.kind})`}
      </span>
    </StepRow>
  );
}

/**
 * Each language error struck through beside its correction, under its own name, in the order the
 * text has them. `first` shows that many and the rest a tap away, in place.
 */
export function WritingCorrectionList({ errors, first }: { errors: Errors; first?: number }) {
  const t = useExtracted();
  const [all, setAll] = useState(false);
  const ordered = errors.toSorted((one, other) => one.start - other.start);
  const shown = all || first === undefined ? ordered : ordered.slice(0, first);

  return (
    <div className="flex flex-col items-start gap-3">
      <StepRows>
        {shown.map((error) => (
          <CorrectionRow error={error} key={`${error.start}-${error.quote}`} />
        ))}
      </StepRows>
      {shown.length < ordered.length && (
        <Button onClick={() => setAll(true)} size="sm" variant="outline">
          {t("Show all {count, number}", { count: ordered.length })}
        </Button>
      )}
    </div>
  );
}
