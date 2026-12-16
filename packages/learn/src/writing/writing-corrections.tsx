"use client";

import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { useExtracted } from "next-intl";
import { AnswerDiffParts } from "../_components/answer-diff-parts";
import { PageSectionDetail, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { StepRow, StepRows } from "../_components/step-card";
import { diffCorrection } from "./diff-correction";

/** Each language error where it happened: the wrong word struck, the right one after it. */
export function WritingCorrections({ errors }: { errors: WritingResult["errors"] }) {
  const t = useExtracted();

  if (errors.length === 0) {
    return null;
  }

  return (
    <section className="flex flex-col gap-1" data-slot="writing-corrections">
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description:
              "The heading over the language errors of a written answer, each shown with its correction.",
            message: "Corrections",
          })}
        </PageSectionTitle>
        <PageSectionDetail>{errors.length}</PageSectionDetail>
      </PageSectionHeader>
      <StepRows>
        {errors.map((error) => (
          <StepRow className="items-start gap-4" key={`${error.start}-${error.quote}`}>
            <span aria-hidden="true" className="min-w-0 flex-1 wrap-break-word">
              <AnswerDiffParts parts={diffCorrection(error)} />
            </span>
            {error.kind && (
              <span
                aria-hidden="true"
                className="text-muted-foreground max-w-2/5 text-xs leading-5"
              >
                {error.kind}
              </span>
            )}
            <span className="sr-only">
              {t({
                description:
                  "Read by screen readers for one correction of a written answer: what the learner wrote, then the corrected passage.",
                message: "You wrote “{quote}”. Correct: “{correction}”",
                values: { correction: error.correction, quote: error.quote },
              })}
              {error.kind && ` (${error.kind})`}
            </span>
          </StepRow>
        ))}
      </StepRows>
    </section>
  );
}
