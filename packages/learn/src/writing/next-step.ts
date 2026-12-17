import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";

type ZeroKind = WritingResult["zeroKind"];

export type NextStep =
  | { kind: "corrections" }
  | { kind: "done" }
  | { kind: "limit" }
  | { kind: "short" }
  | { example: string | null; kind: "zero"; text: string; zeroKind: ZeroKind }
  | {
      criterionId: string | null;
      example: string | null;
      kind: "criterion";
      quote: string | null;
      text: string;
      title: string | null;
    };

/** With points, full marks on every row; with levels, every criterion complete. */
function isComplete(grade: WritingResult): boolean {
  if (grade.kind === "points") {
    return (
      grade.zeroReason === null &&
      grade.rows.every((row) => (row.range?.low ?? row.earned) >= row.max)
    );
  }

  return grade.criteria.every(({ level }) => level === "complete");
}

/** Every criterion complete: only the language errors cost points, or there's nothing left. */
function afterComplete({ errors }: WritingResult): NextStep {
  return { kind: errors.length > 0 ? "corrections" : "done" };
}

/** The first criterion still short of complete, for answers graded before the grader always named one. */
function weakestCriterion(grade: WritingResult): NextStep {
  const criterion = grade.criteria.find(({ level }) => level !== "complete");

  return {
    criterionId: criterion?.id ?? null,
    example: null,
    kind: "criterion",
    quote: null,
    text: criterion?.comment ?? "",
    title: criterion?.name ?? null,
  };
}

/**
 * The one thing to work on next. "Nothing left" only when every criterion is complete, every line
 * is read and there's nothing to correct; a zeroed answer's step is the rule it broke; text past the
 * limit is the step when nothing else is. A quote is shown only when it's in the text, where it's
 * underlined. Older saved answers have no `kind` or `title`, so the same rules read them.
 */
export function getNextStep({ grade, text }: { grade: WritingResult; text: string }): NextStep {
  const step = grade.nextStep;
  const kind = step?.kind;

  if (kind === "zero" || grade.zeroReason) {
    return {
      example: step?.example ?? null,
      kind: "zero",
      text: step?.text ?? "",
      zeroKind: grade.zeroKind,
    };
  }

  if (kind === "short" || kind === "limit") {
    return { kind };
  }

  if (grade.ignoredFrom !== null && isComplete(grade)) {
    return { kind: "limit" };
  }

  if (!step) {
    return isComplete(grade) ? afterComplete(grade) : weakestCriterion(grade);
  }

  const criterion = grade.criteria.find(({ id }) => id === step.criterionId);

  return {
    criterionId: step.criterionId,
    example: step.example,
    kind: "criterion",
    quote: step.quote && text.includes(step.quote) ? step.quote : null,
    text: step.text,
    title: step.title ?? criterion?.name ?? null,
  };
}
