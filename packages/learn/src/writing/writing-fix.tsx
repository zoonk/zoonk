"use client";

import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { StepCard, StepHeader, StepTitle } from "../_components/step-card";
import { ESSAY_QUOTE_CLASS } from "../essay/essay-labels";
import { useExample } from "./writing-labels";

type Fix = { example?: string | null; quote?: string | null; text?: string | null };

/**
 * What to change, as the walk's fix screen and an opened row on the full feedback both draw it:
 * the learner's own passage on the amber rule, what to do, and how it could read on the blue one.
 * The example may be a sentence to add, so it's never drawn as the passage's replacement.
 */
export function WritingFixBody({
  example,
  quote,
  size = "screen",
  text,
}: Fix & { size?: "row" | "screen" }) {
  const { label, text: exampleText } = useExample();
  const small = size === "row" && "text-sm";

  if (!quote && !text && !example) {
    return null;
  }

  return (
    <div className={cn("flex flex-col", size === "row" ? "gap-3" : "gap-5")}>
      {quote && (
        <blockquote className={cn(ESSAY_QUOTE_CLASS, "border-warning text-pretty italic", small)}>
          {quote}
        </blockquote>
      )}
      {text && <p className={cn("text-pretty", small)}>{text}</p>}
      {example && (
        <div className={cn(ESSAY_QUOTE_CLASS, "border-success flex flex-col gap-1")}>
          <span className="text-muted-foreground text-sm">{label}</span>
          <p className={cn("text-pretty", small)}>{exampleText(example)}</p>
        </div>
      )}
    </div>
  );
}

/** The fix as a screen: what it's about over its title, then the passage, what to do and an example. */
export function WritingFixCard({
  label,
  title,
  ...fix
}: Fix & { label?: React.ReactNode; title: string }) {
  return (
    <StepCard className="items-stretch gap-6">
      <StepHeader className="gap-3">
        {label}
        <StepTitle>{title}</StepTitle>
      </StepHeader>
      <WritingFixBody {...fix} />
    </StepCard>
  );
}

type Grade = Pick<WritingResult, "criteria" | "nextStep">;

/** The criterion the next step works on, when it's one of the grade's. */
export function getFocusCriterion(grade: Grade): Grade["criteria"][number] | null {
  const step = grade.nextStep;

  return step?.kind === "criterion"
    ? (grade.criteria.find(({ id }) => id === step.criterionId) ?? null)
    : null;
}
