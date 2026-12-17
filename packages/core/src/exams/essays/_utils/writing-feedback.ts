import { type WritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";
import { type z } from "zod";
import { type SavedWritingResult, type writtenItemSchema } from "../writing-contract";
import { buildWritingCriteria, withItemPoints } from "./writing-criteria";
import { getWritingDecimals, getWritingRowDecimals } from "./writing-decimals";
import { verifyWritingErrors } from "./writing-errors";
import { markWritingRows } from "./writing-marks";
import { selectNextStep, writingRuleNextStep, zeroNextStep } from "./writing-next-step";
import { createWritingQuoteLookup } from "./writing-quotes";
import { isComputableSheet } from "./writing-sheet";
import { roundWritingRange, scoreWritingSheet, verifiedLimits } from "./writing-sheet-score";
import { verifiedWritingZero } from "./writing-zero";

type Basis = z.infer<typeof writtenItemSchema>;
type Feedback = Omit<Extract<SavedWritingResult, { kind: "levels" }>, "kind">;

export function buildWritingFeedback({
  basis,
  eligible,
  evidence,
  ignoredFrom,
  previousNextSteps,
}: {
  basis: Pick<Basis, "aspects" | "criteria" | "grading">;
  eligible: string;
  evidence: WritingEvidence;
  ignoredFrom: number | null;
  previousNextSteps: readonly string[];
}): Feedback {
  const assessed = new Set(evidence.criteria.map(({ id }) => id));
  const lookup = createWritingQuoteLookup(eligible);
  const marks = markWritingRows({ basis, eligible, evidence });
  const limits = verifiedLimits({ eligible, evidence, sheet: basis.grading });

  const passage = (quote: string | null) => {
    const span = lookup.locateUnique(quote);
    return span && eligible.slice(span.start, span.end);
  };

  const criteria = buildWritingCriteria({ basis, evidence, limits, marks, passage });

  const next = evidence.nextStep;

  const nextStep =
    next && next.text.trim()
      ? {
          ...next,
          kind: "criterion" as const,
          quote: passage(next.quote),
          title: next.title?.trim() || null,
        }
      : null;

  const prior = new Set(previousNextSteps);
  const addressed = criteria.filter(({ id }) => prior.has(id) && assessed.has(id));

  const resolved = ({ level, quote }: Feedback["criteria"][number]) =>
    quote !== null && (level === "strong" || level === "complete");

  return {
    criteria,
    errors: verifyWritingErrors(eligible, evidence.errors),
    ignoredFrom,
    nextStep,
    progress:
      addressed.length > 0
        ? {
            fixed: addressed.filter((criterion) => resolved(criterion)).map(({ id }) => id),
            persists: addressed.filter((criterion) => !resolved(criterion)).map(({ id }) => id),
          }
        : null,
  };
}

function getLanguagePenalty({
  basis,
  errorCount,
  estimatedLines,
}: {
  basis: Basis;
  errorCount: number;
  estimatedLines: number;
}) {
  const { language } = basis.grading;
  const applicableLines = Math.max(1, Math.min(estimatedLines, basis.lines ?? estimatedLines));
  const penalty = (language?.factor ?? 0) * errorCount;
  const perLine = language?.method === "errorsPerLine";

  return {
    high: penalty / (perLine ? Math.max(1, applicableLines - 1) : 1),
    low: penalty / (perLine ? applicableLines : 1),
  };
}

export function applyWritingArithmetic({
  basis,
  context,
  eligible,
  estimatedLines,
  evidence,
  feedback,
  numeric,
  belowWordFloor = false,
}: {
  basis: Basis;
  belowWordFloor?: boolean;
  context: string | null;
  eligible: string;
  estimatedLines: number;
  evidence: WritingEvidence;
  feedback: Feedback;
  numeric: boolean;
}): SavedWritingResult {
  const zero = verifiedWritingZero({ basis, context, eligible, evidence });

  const levels = (): SavedWritingResult => {
    if (zero) {
      return {
        ...feedback,
        kind: "levels",
        nextStep: zeroNextStep(evidence, zero.quote),
        zeroKind: zero.kind,
        ...(zero.quote && { zeroQuote: zero.quote }),
        zeroReason: zero.reason,
      };
    }

    return {
      ...feedback,
      kind: "levels",
      nextStep:
        belowWordFloor && feedback.ignoredFrom === null
          ? writingRuleNextStep("short")
          : selectNextStep(feedback, evidence.criteria),
      zeroReason: null,
    };
  };

  const { grading, points } = basis;

  if (!numeric || points === null || !isComputableSheet(basis)) {
    return levels();
  }

  if (belowWordFloor && !zero) {
    return levels();
  }

  const marks = markWritingRows({ basis, eligible, evidence });

  const score = scoreWritingSheet({ basis, eligible, evidence, marks, zero: zero !== null });

  if (!score) {
    return levels();
  }

  const rows = score.scores.map(({ id, max, range }) => ({
    decimals: getWritingRowDecimals({ earned: range.low, max, range }),
    earned: range.low,
    id,
    max,
    ...(range.low !== range.high && { range }),
  }));

  const { content } = score;

  const penalty = getLanguagePenalty({ basis, errorCount: feedback.errors.length, estimatedLines });

  const deduction = {
    high: Math.min(content.high, penalty.high),
    low: Math.min(content.low, penalty.low),
  };

  const total = roundWritingRange({
    range: zero
      ? { high: 0, low: 0 }
      : {
          high: Math.max(0, content.high - penalty.low),
          low: Math.max(0, content.low - penalty.high),
        },
    rounding: grading.rounding,
    stage: "total",
  });

  const within = (value: number) => Math.min(points, Math.max(0, value));

  return {
    ...feedback,
    ...(zero
      ? { zeroKind: zero.kind, ...(zero.quote && { zeroQuote: zero.quote }) }
      : { criteria: withItemPoints({ basis, criteria: feedback.criteria, marks }) }),
    content,
    decimals: getWritingDecimals(points, [grading]),
    deduction,
    kind: "points",
    max: points,
    nextStep: zero
      ? zeroNextStep(evidence, zero.quote)
      : selectNextStep(feedback, evidence.criteria, rows),
    rows,
    total: { high: within(total.high), low: within(total.low) },
    zeroReason: zero?.reason ?? null,
  };
}
