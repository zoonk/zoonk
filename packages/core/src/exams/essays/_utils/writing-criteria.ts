import { type WritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";
import { type WritingResult } from "../writing-contract";
import { getWritingRowDecimals } from "./writing-decimals";
import { type RowMark } from "./writing-marks";
import { type SheetBasis, isKeyedCriterion, topAwardPoints } from "./writing-sheet";
import { type verifiedLimits } from "./writing-sheet-score";

type Criterion = WritingResult["criteria"][number];
type Item = NonNullable<Criterion["items"]>[number];
type Limits = ReturnType<typeof verifiedLimits>;
type Standing = { earned: number; max: number };

const POINTS_TOLERANCE = 1e-9;
const STRONG = { of: 3, parts: 2 } as const;
const PARTIAL = { of: 3, parts: 1 } as const;

function reaches({ earned, max }: Standing, share: typeof STRONG | typeof PARTIAL) {
  return earned * share.of >= max * share.parts - POINTS_TOLERANCE;
}

function toLevel(standing: Standing): Criterion["level"] {
  if (standing.max <= 0 || standing.earned >= standing.max - POINTS_TOLERANCE) {
    return standing.max > 0 ? "complete" : "missing";
  }

  if (reaches(standing, STRONG)) {
    return "strong";
  }

  return reaches(standing, PARTIAL) ? "partial" : "missing";
}

function aspectStanding(marks: readonly RowMark[]): Standing {
  const pointed = marks.every(({ row }) => topAwardPoints(row.awards) !== null);

  return marks.reduce(
    (sum, { row, verified }) => {
      const award = row.awards[verified ?? 0];
      const top = row.awards.length - 1;

      return pointed
        ? {
            earned: sum.earned + (award?.points ?? 0),
            max: sum.max + (topAwardPoints(row.awards) ?? 0),
          }
        : { earned: sum.earned + (verified ?? 0) / top, max: sum.max + 1 };
    },
    { earned: 0, max: 0 },
  );
}

/**
 * How fully a criterion is met, after any verified limit on it: a criterion capped below its
 * maximum is never complete, so the next step can point at the points the cap took. The limit comes
 * back only when it took something.
 */
function criterionStanding({
  grading,
  id,
  limits,
  marks,
}: {
  grading: SheetBasis["grading"];
  id: string;
  limits: Limits;
  marks: readonly RowMark[];
}): Pick<Criterion, "level" | "limit"> {
  const own = marks.filter(({ row }) => row.criterionId === id);
  const scale = own.find(({ row }) => row.kind !== "aspect");

  const standing = scale
    ? { earned: scale.verified ?? scale.reported, max: scale.row.awards.length - 1 }
    : aspectStanding(own);

  const criterion = grading.criteria.find((rule) => rule.id === id);
  const max = criterion && (criterion.points ?? topAwardPoints(criterion.awards ?? []));

  const [lowest] = limits
    .filter(({ criteria }) => criteria.includes(id))
    .toSorted((first, second) => first.max - second.max);

  if (!max || !lowest) {
    return { level: toLevel(standing) };
  }

  const ceiling = standing.max * Math.min(1, lowest.max / max);

  return {
    level: toLevel({ earned: Math.min(standing.earned, ceiling), max: standing.max }),
    ...(standing.earned > ceiling + POINTS_TOLERANCE && { limit: lowest.text }),
  };
}

function aspectMarks(marks: readonly RowMark[], criterionId: string) {
  return marks.filter(({ row }) => row.kind === "aspect" && row.criterionId === criterionId);
}

/**
 * The key's own items under a criterion, in the sheet's order, with where the answer is on each. A
 * criterion the board marks on its own scale has none: there an aspect only restates the criterion.
 */
function criterionItems({
  basis: { aspects, grading },
  id,
  marks,
  passage,
}: {
  basis: SheetBasis;
  id: string;
  marks: readonly RowMark[];
  passage: (quote: string | null) => string | null;
}): Item[] {
  if (grading.criteria.some((criterion) => criterion.id === id && criterion.awards)) {
    return [];
  }

  return aspectMarks(marks, id).map((mark) => {
    const { quote, row, verified } = mark;
    const reached = verified ?? 0;

    // An aspect without steps takes the grader's generic English awards, which no learner reads.
    const steps = aspects[row.aspect ?? -1]?.awards;
    const step = steps?.[reached];
    const full = steps?.at(-1);

    return {
      description: row.text,
      level: toLevel(aspectStanding([mark])),
      met: step?.text ?? null,
      next: full && full !== step ? full.text : null,
      quote: passage(quote),
    };
  });
}

export function buildWritingCriteria({
  basis,
  evidence,
  limits,
  marks,
  passage,
}: {
  basis: SheetBasis;
  evidence: Pick<WritingEvidence, "criteria">;
  limits: Limits;
  marks: readonly RowMark[];
  passage: (quote: string | null) => string | null;
}): Criterion[] {
  const byId = new Map(evidence.criteria.map((criterion) => [criterion.id, criterion]));

  return basis.criteria.map(({ id, name }) => {
    const assessed = byId.get(id);
    const items = criterionItems({ basis, id, marks, passage });

    return {
      comment: assessed?.comment ?? "",
      example: assessed?.example?.trim() || null,
      id,
      ...(items.length > 0 && { items }),
      ...criterionStanding({ grading: basis.grading, id, limits, marks }),
      name,
      quote: passage(assessed?.quote ?? null),
    };
  });
}

/** Adds each item's points where the key's items are what the board's points are added up from. */
export function withItemPoints({
  basis,
  criteria,
  marks,
}: {
  basis: SheetBasis;
  criteria: readonly Criterion[];
  marks: readonly RowMark[];
}): Criterion[] {
  return criteria.map((criterion) => {
    if (!criterion.items || !isKeyedCriterion(basis, criterion.id)) {
      return criterion;
    }

    const own = aspectMarks(marks, criterion.id);

    return {
      ...criterion,
      items: criterion.items.map((item, index) => {
        const mark = own[index];
        const standing = mark && aspectStanding([mark]);

        return standing
          ? { ...item, points: { ...standing, decimals: getWritingRowDecimals(standing) } }
          : item;
      }),
    };
  });
}
