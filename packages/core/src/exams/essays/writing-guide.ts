import { selectNextStep, withSavedNextStep } from "./_utils/writing-next-step";
import { type SavedWritingResult, type WritingGuide, type WritingResult } from "./writing-contract";

type Criterion = SavedWritingResult["criteria"][number];
type NextStep = WritingResult["nextStep"];

/** With points, the row's sure part reaches its maximum; with levels, the criterion is complete. */
function hasFullMarks(grade: SavedWritingResult, criterion: Criterion): boolean {
  if (grade.kind === "levels") {
    return criterion.level === "complete";
  }

  const row = grade.rows.find(({ id }) => id === criterion.id);
  return row !== undefined && (row.range?.low ?? row.earned) >= row.max;
}

/**
 * The step a grade's reader works on: the grader's own, or for answers graded before it always
 * named one, the rule the answer broke, the line limit, or the criterion furthest from full marks.
 * A quote is kept only where it's a passage of the graded text.
 */
function settleNextStep(grade: SavedWritingResult, text: string): NextStep {
  const saved = withSavedNextStep(grade).nextStep;

  const step = saved?.kind
    ? saved
    : selectNextStep(
        { ...grade, nextStep: null },
        grade.criteria,
        grade.kind === "points" ? grade.rows : undefined,
      );

  if (!step?.kind) {
    return null;
  }

  return {
    criterionId: step.criterionId,
    example: step.example,
    kind: step.kind,
    quote: step.quote && text.includes(step.quote) ? step.quote : null,
    text: step.text,
    title: step.title ?? null,
  };
}

/**
 * The comment that goes with the score: what a criterion with full marks earned (the first in the
 * rubric's order), else the comment on the criterion the next step works on, unless the step says
 * the same words.
 */
function getOpening(
  grade: SavedWritingResult,
  nextStep: NextStep,
): Extract<WritingGuide["steps"][number], { kind: "score" }>["comment"] {
  const earned = grade.criteria.find(
    (criterion) => criterion.comment.trim() && hasFullMarks(grade, criterion),
  );

  if (earned) {
    return { criterionId: earned.id, earned: true };
  }

  const focus =
    nextStep?.kind === "criterion"
      ? grade.criteria.find(({ id }) => id === nextStep.criterionId)
      : undefined;

  const comment = focus?.comment.trim();

  return focus && comment && comment !== nextStep?.text.trim()
    ? { criterionId: focus.id, earned: false }
    : null;
}

function getGuide(grade: SavedWritingResult, nextStep: NextStep): WritingGuide {
  if (nextStep?.kind === "zero") {
    return { steps: [{ comment: null, kind: "score" }, { kind: "zero" }] };
  }

  if (nextStep?.kind === "short") {
    return { steps: [{ kind: "short" }] };
  }

  const comment = getOpening(grade, nextStep);

  // Levels have no number to show, so their score opens the walk only with what a criterion earned.
  const scored = grade.kind === "points" || comment?.earned === true;

  return {
    steps: [
      ...(scored ? [{ comment, kind: "score" as const }] : []),
      ...(nextStep?.kind === "criterion" ? [{ kind: "fix" as const }] : []),
      ...(nextStep?.kind === "limit" ? [{ kind: "limit" as const }] : []),
      ...(grade.errors.length > 0 ? [{ kind: "corrections" as const }] : []),
    ],
  };
}

/**
 * A saved grade as every client reads it, built from the grade and the text it graded: its next
 * step settled and the walk its result takes. Nothing here is saved, so older answers read the same.
 */
export function deliverWritingGrade({
  grade,
  text,
}: {
  grade: SavedWritingResult;
  text: string;
}): WritingResult {
  const nextStep = settleNextStep(grade, text);
  return { ...grade, guide: getGuide(grade, nextStep), nextStep };
}
