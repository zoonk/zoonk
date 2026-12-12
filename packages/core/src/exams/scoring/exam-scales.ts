import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { detectLanguageExam } from "../language-exam";
import { type MockTotal } from "../mocks/mock-view-contract";

export const EXAM_SCALES = ["ap", "sat", "toefl"] as const;

export type ExamScale = (typeof EXAM_SCALES)[number];

type ScaleRule = {
  fromPercent: (percent: number) => number;
  max: number;
  min: number;
  matches: (text: string) => boolean;
  step: number;
};

/** Approximate cutoffs; official AP conversions vary by subject and year. */
const AP_CUTOFFS = { five: 70, four: 55, three: 40, two: 25 } as const;

const AP_PATTERNS = [/(?:^|[\s(])AP®?\s+\p{Lu}/u, /^ap-/u, /\badvanced placement\b/iu];

const SAT_MIN = 400;
const SAT_POINTS_PER_PERCENT = 12;
const TOEFL_MIN = 1;
const TOEFL_PERCENT_PER_BAND = 20;

const SCALE_RULES: Record<ExamScale, ScaleRule> = {
  ap: {
    fromPercent: (percent) =>
      1 + Object.values(AP_CUTOFFS).filter((cutoff) => percent >= cutoff).length,
    matches: (text) => AP_PATTERNS.some((pattern) => pattern.test(text)),
    max: 5,
    min: 1,
    step: 1,
  },
  sat: {
    fromPercent: (percent) => SAT_MIN + SAT_POINTS_PER_PERCENT * percent,
    matches: (text) => /\bsat\b/iu.test(text),
    max: 1600,
    min: SAT_MIN,
    step: 10,
  },
  toefl: {
    fromPercent: (percent) => TOEFL_MIN + percent / TOEFL_PERCENT_PER_BAND,
    matches: (text) => detectLanguageExam(text) === "TOEFL",
    max: 6,
    min: TOEFL_MIN,
    step: 0.5,
  },
};

export function getExamScale({
  blueprint,
  goal,
}: {
  blueprint: { identityKey: string; name: string; officialName?: string | null } | null;
  goal: { title: string } | null;
}): ExamScale | null {
  const texts = [
    blueprint?.officialName ?? blueprint?.name,
    blueprint?.identityKey,
    goal?.title,
  ].filter((text): text is string => Boolean(text));

  return (
    EXAM_SCALES.find((scale) => texts.some((text) => SCALE_RULES[scale].matches(text))) ?? null
  );
}

const ENEM_PATTERN = /\benem\b/iu;

export function isEnemExam({
  blueprint,
  goal,
}: {
  blueprint: { identityKey: string; name: string; officialName?: string | null } | null;
  goal: { title: string } | null;
}): boolean {
  return [blueprint?.officialName ?? blueprint?.name, blueprint?.identityKey, goal?.title].some(
    (text) => text !== undefined && ENEM_PATTERN.test(text),
  );
}

export function isExamScale(value: string | null): value is ExamScale {
  return EXAM_SCALES.some((scale) => scale === value);
}

export function roundToExamScale({ scale, value }: { scale: ExamScale; value: number }): number {
  const { max, min, step } = SCALE_RULES[scale];
  return Math.min(max, Math.max(min, Math.round(value / step) * step));
}

/** Official conversions use test-specific tables; these estimates are approximations. See https://apstudents.collegeboard.org/about-ap-scores and https://satsuite.collegeboard.org/scores/what-scores-mean. */
export function percentToExamScale({
  range,
  scale,
}: {
  range: { high: number; low: number };
  scale: ExamScale;
}): { high: number; low: number } {
  const { fromPercent } = SCALE_RULES[scale];

  return {
    high: roundToExamScale({ scale, value: fromPercent(range.high) }),
    low: roundToExamScale({ scale, value: fromPercent(range.low) }),
  };
}

export type ScoreScale = {
  table?: { scores: number[]; year: number };
  fromPercent: ((percent: number) => number) | null;
  max: number;
  min: number;
  name: string | null;
  passScore: number | null;
  step: number | null;
};

export function getScoreScale({
  blueprint,
  goal,
  structure,
}: {
  blueprint: { identityKey: string; name: string; officialName?: string | null } | null;
  goal: { title: string } | null;
  structure: ExamStructure | null;
}): ScoreScale | null {
  const notice = structure?.mock?.scoring.scale;

  if (notice) {
    const map = notice.fromPercent;

    return {
      fromPercent: map ? (percent) => map.base + map.perPercent * percent : null,
      max: notice.max,
      min: notice.min,
      name: notice.name,
      passScore: notice.passScore,
      step: notice.step,
      table: notice.table,
    };
  }

  const preset = getExamScale({ blueprint, goal });

  if (!preset) {
    return null;
  }

  const { fromPercent, max, min, step } = SCALE_RULES[preset];
  return { fromPercent, max, min, name: null, passScore: null, step };
}

export function toScaleScore({
  scale,
  total,
  year,
}: {
  scale: ScoreScale;
  total: MockTotal | null;
  year: number | null;
}): { score: number | null; range?: { high: number; low: number } } {
  if (!total) {
    return { score: null };
  }

  const midpoint = (total.low + total.high) / 2;

  if (scale.table) {
    const { scores } = scale.table;

    if (scale.table.year !== year || scores.length !== total.max + 1) {
      return { score: null };
    }

    const low = scores[Math.round(total.low)];
    const high = scores[Math.round(total.high)];

    if (low === undefined || high === undefined) {
      return { score: null };
    }

    return {
      score: scores[Math.round(midpoint)] ?? null,
      ...(high !== low && { range: { high, low } }),
    };
  }

  if (!scale.fromPercent) {
    return { score: null };
  }

  const PERCENT = 100;
  const value = scale.fromPercent((Math.max(0, midpoint) / total.max) * PERCENT);
  const stepped = scale.step ? Math.round(value / scale.step) * scale.step : Math.round(value);

  return { score: Math.min(scale.max, Math.max(scale.min, stepped)) };
}

export function isOnExamScale({ scale, score }: { scale: ExamScale; score: number }): boolean {
  const { max, min, step } = SCALE_RULES[scale];
  return score >= min && score <= max && Number.isInteger(score / step);
}
