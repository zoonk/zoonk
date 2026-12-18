import { type WritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";
import { type SavedWritingResult } from "../writing-contract";

type Feedback = Extract<SavedWritingResult, { kind: "levels" }>;
type PointRow = Extract<SavedWritingResult, { kind: "points" }>["rows"][number];
const LEVEL_GAP = { complete: 0, missing: 3, partial: 2, strong: 1 };

export function writingRuleNextStep(kind: "limit" | "short" | "zero") {
  return { criterionId: "", example: null, kind, quote: null, text: "", title: null };
}

/**
 * A zeroed answer's step is the rule it broke. Where the grader read the answer and found it on
 * another topic or in another form, its own step says how to start on what was asked.
 */
export function zeroNextStep(
  { nextStep }: Pick<WritingEvidence, "nextStep">,
  zeroQuote: string | null,
) {
  return {
    ...writingRuleNextStep("zero"),
    ...(zeroQuote && nextStep && { example: nextStep.example, text: nextStep.text.trim() }),
  };
}

export function withSavedNextStep<Grade extends SavedWritingResult>(grade: Grade): Grade {
  const { nextStep, ignoredFrom } = grade;

  if (nextStep?.kind) {
    return grade;
  }

  if (grade.zeroReason) {
    return { ...grade, nextStep: writingRuleNextStep("zero") };
  }

  const target = nextStep && grade.criteria.find(({ id }) => id === nextStep.criterionId);

  if (nextStep && target && target.level !== "complete") {
    return { ...grade, nextStep: { ...nextStep, kind: "criterion" } };
  }

  return ignoredFrom === null ? grade : { ...grade, nextStep: writingRuleNextStep("limit") };
}

/**
 * The grader's own step while its criterion is still short; else text past the line limit; else the
 * criterion furthest from full marks, in its own words.
 */
export function selectNextStep(
  { criteria, ignoredFrom, nextStep }: Pick<Feedback, "criteria" | "ignoredFrom" | "nextStep">,
  examples: readonly { example?: string | null; id: string }[],
  rows?: readonly PointRow[],
): Feedback["nextStep"] {
  const pointGaps = new Map(rows?.map((row) => [row.id, row.max - (row.range?.low ?? row.earned)]));

  const gap = ({ id, level }: Feedback["criteria"][number]) =>
    rows ? (pointGaps.get(id) ?? 0) : LEVEL_GAP[level];

  const remaining = criteria.filter(
    (criterion) => criterion.level !== "complete" && gap(criterion) > 0,
  );

  if (nextStep && remaining.some(({ id }) => id === nextStep.criterionId)) {
    return nextStep;
  }

  if (ignoredFrom !== null) {
    return writingRuleNextStep("limit");
  }

  const [criterion] = remaining.toSorted((first, second) => gap(second) - gap(first));

  if (!criterion) {
    return null;
  }

  return {
    criterionId: criterion.id,
    example: examples.find(({ id }) => id === criterion.id)?.example ?? null,
    kind: "criterion",
    quote: criterion.quote,
    text: criterion.comment,
    title: null,
  };
}

/**
 * The step a grade's reader works on: the grader's own, or for answers graded before it always
 * named one, the rule the answer broke, the line limit, or the criterion furthest from full marks.
 */
export function findNextStep(grade: SavedWritingResult): SavedWritingResult["nextStep"] {
  const saved = withSavedNextStep(grade).nextStep;

  return saved?.kind
    ? saved
    : selectNextStep(
        { ...grade, nextStep: null },
        grade.criteria,
        grade.kind === "points" ? grade.rows : undefined,
      );
}
