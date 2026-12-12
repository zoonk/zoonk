import {
  type FormatCount,
  type QuestionFormat,
} from "@zoonk/ai/tasks/research/extract-question-formats";
import { type ExamStructure } from "./blueprint-contract";

const PERCENT = 100;

const SHARED_KINDS: ReadonlySet<QuestionFormat["kind"]> = new Set([
  "multipleChoice",
  "trueFalse",
  "shortAnswer",
  "numeric",
]);

type CountedFormat = {
  count: FormatCount | null;
  kind: QuestionFormat["kind"];
  sections?: readonly string[];
};

export function isObjectiveFormat(kind: QuestionFormat["kind"]): boolean {
  return SHARED_KINDS.has(kind);
}

function isSameMeasure(count: FormatCount, other: FormatCount): boolean {
  return count.per === other.per && count.unit === other.unit;
}

function toScopeKey(format: CountedFormat): string {
  return JSON.stringify((format.sections ?? []).toSorted());
}

/**
 * Shares of the questions of the parts a format is asked in. A percent given only for the other
 * formats ("about 75% … the remainder use …") leaves the rest to the uncounted ones.
 */
function getScopeShares(formats: readonly CountedFormat[]): (number | null)[] {
  const counted = formats.flatMap(({ count }) => (count && count.value > 0 ? [count] : []));
  const [measure] = counted;

  if (!measure || counted.some((count) => !isSameMeasure(count, measure))) {
    return formats.map(() => null);
  }

  const counts = formats.map(({ count }) => (count && count.value > 0 ? count.value : null));
  const sum = counted.reduce((total, count) => total + count.value, 0);
  const uncounted = formats.length - counted.length;

  if (uncounted === 0) {
    const whole = measure.unit === "percent" ? Math.max(PERCENT, sum) : sum;
    return counts.map((count) => (count ?? 0) / whole);
  }

  const rest = PERCENT - sum;

  return measure.unit === "percent" && rest > 0
    ? counts.map((count) => (count ?? rest / uncounted) / PERCENT)
    : formats.map(() => null);
}

/**
 * Each objective format's share of the exam's questions when every one is counted; otherwise of
 * the parts it's asked in, so a section that counts its formats keeps its mix.
 */
export function getFormatShares(formats: readonly CountedFormat[]): (number | null)[] {
  const objective = formats.filter((format) => isObjectiveFormat(format.kind));
  const isCounted = objective.every(({ count }) => count && count.value > 0);
  const whole = getScopeShares(objective);

  // A format asked in every part belongs to each part's mix, so no part's own counts are complete.
  const isScoped = objective.every((format) => (format.sections ?? []).length > 0);

  const scopes =
    (isCounted && whole.every((share) => share !== null)) || !isScoped
      ? [objective]
      : [...Map.groupBy(objective, (format) => toScopeKey(format)).values()];

  const shares = new Map<CountedFormat, number | null>();

  for (const scope of scopes) {
    const scoped = scope === objective ? whole : getScopeShares(scope);
    scope.forEach((format, index) => shares.set(format, scoped[index] ?? null));
  }

  return formats.map((format) => shares.get(format) ?? null);
}

export function isFormatShare(share: number | null | undefined): share is number {
  return typeof share === "number" && share > 0 && share <= 1;
}

export function toFormatDetails(format: {
  entry: ExamStructure["formats"][number]["entry"];
  sections: string[];
  select: ExamStructure["formats"][number]["select"];
}) {
  return {
    ...(format.entry ? { entry: format.entry } : {}),
    ...(format.sections.length > 0 ? { sections: format.sections } : {}),
    ...(format.select && format.select !== 1 ? { select: format.select } : {}),
  };
}
