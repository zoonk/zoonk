import { createFixedScore } from "@/lib/score";
import { type ClassificationOutcome, type TaskScorer } from "@/lib/types";
import { isJsonObject } from "@zoonk/utils/json";

type ExpectedMinutes = number | { max: number; min: number };

export type ExpectedChange = {
  activities?: string[];
  areas?: string[];
  bias?: string;
  cadence?: string;
  clearDonorRestriction?: true;
  date?: string | null;
  focus?: string;
  kind: string;
  lessons?: number;
  minutes?: ExpectedMinutes;
  objective?: string | null;
  payFrom?: string[] | null;
  revise?: boolean;
  parts?: { area: string; skillIds: string[] }[];
  start?: string;
  topics?: (string | null)[];
  topicsAvoid?: string[];
  weekdays?: number[];
};

export type PlanEditExpected = {
  alternatives?: ExpectedChange[][];
  changes: ExpectedChange[];
  leftOut?: boolean;
};

type GeneratedOperation = Record<string, unknown> & { kind: string };

const FULL = 10;
const MIN_SCORE = 1;
const EXTRA_PENALTY = 3;
const LEFT_OUT_PENALTY = 5;

function parseOutput(output: string): {
  kind: string | null;
  leftOut: number;
  operations: GeneratedOperation[] | null;
  understood: boolean;
} {
  try {
    const parsed: unknown = JSON.parse(output);

    if (!isJsonObject(parsed)) {
      return { kind: null, leftOut: 0, operations: null, understood: false };
    }

    if (typeof parsed.kind === "string" && !Array.isArray(parsed.operations)) {
      const kind = parsed.kind === "clearTargetDate" ? "setTargetDate" : parsed.kind;
      return { kind, leftOut: 0, operations: null, understood: kind !== "none" };
    }

    const operations = (Array.isArray(parsed.operations) ? parsed.operations : []).flatMap(
      (operation: unknown): GeneratedOperation[] =>
        isJsonObject(operation) && typeof operation.kind === "string"
          ? [{ ...operation, kind: operation.kind }]
          : [],
    );

    return {
      kind: operations[0]?.kind ?? "none",
      leftOut: Array.isArray(parsed.leftOut) ? parsed.leftOut.length : 0,
      operations,
      understood: parsed.understood === true,
    };
  } catch {
    return { kind: null, leftOut: 0, operations: null, understood: false };
  }
}

function sameSet(a: unknown, b: readonly (number | string)[]): boolean {
  return Array.isArray(a) && a.length === b.length && b.every((value) => a.includes(value));
}

function matchesMinutes(value: unknown, expected: ExpectedMinutes): boolean {
  if (typeof value !== "number") {
    return false;
  }

  return typeof expected === "number"
    ? value === expected
    : value >= expected.min && value <= expected.max;
}

function matchesParts(value: unknown, expected: NonNullable<ExpectedChange["parts"]>): boolean {
  const parts = Array.isArray(value) ? value.filter((part) => isJsonObject(part)) : [];

  return (
    parts.length === expected.length &&
    expected.every((part) =>
      parts.some(
        (generated) => generated.area === part.area && sameSet(generated.skillIds, part.skillIds),
      ),
    )
  );
}

function avoidsWords(value: unknown, avoid: readonly string[]): boolean {
  const text = JSON.stringify(value ?? []).toLowerCase();
  return avoid.every((word) => !text.includes(word.toLowerCase()));
}

function matchesTopics(value: unknown, expected: NonNullable<ExpectedChange["topics"]>): boolean {
  const topics = Array.isArray(value) ? value.filter((topic) => isJsonObject(topic)) : [];
  const named = topics.every((topic) => typeof topic.name === "string" && topic.name.length > 0);
  const areas = topics.map((topic) => (typeof topic.area === "string" ? topic.area : null));

  return (
    named &&
    areas.length === expected.length &&
    expected.every(
      (area) =>
        areas.filter((generated) => generated === area).length ===
        expected.filter((wanted) => wanted === area).length,
    )
  );
}

function getValue(operation: GeneratedOperation, keys: string[]): unknown {
  return keys.map((key) => operation[key]).find((value) => value !== undefined);
}

function matches(operation: GeneratedOperation, expected: ExpectedChange): boolean {
  const checks = [
    operation.kind === expected.kind,
    expected.lessons === undefined || operation.lessons === expected.lessons,
    expected.objective === undefined || operation.objective === expected.objective,
    expected.payFrom === undefined ||
      (expected.payFrom === null
        ? operation.payFrom === undefined
        : sameSet(operation.payFrom, expected.payFrom)),
    expected.revise === undefined || operation.revise === expected.revise,
    expected.minutes === undefined || matchesMinutes(operation.minutes, expected.minutes),
    expected.weekdays === undefined || sameSet(operation.weekdays, expected.weekdays),
    expected.areas === undefined || sameSet(operation.areas, expected.areas),
    expected.activities === undefined || sameSet(operation.activities, expected.activities),
    expected.bias === undefined || operation.bias === expected.bias,
    expected.cadence === undefined || operation.cadence === expected.cadence,
    expected.focus === undefined || operation.focus === expected.focus,
    expected.clearDonorRestriction === undefined || operation.clearDonorRestriction === true,
    expected.start === undefined || operation.start === expected.start,
    expected.parts === undefined || matchesParts(operation.parts, expected.parts),
    expected.topics === undefined || matchesTopics(operation.topics, expected.topics),
    expected.topicsAvoid === undefined || avoidsWords(operation.topics, expected.topicsAvoid),
    expected.date === undefined ||
      getValue(operation, ["startDate", "targetDate"]) === expected.date,
  ];

  return checks.every(Boolean);
}

function compare({
  expected,
  operations,
}: {
  expected: ExpectedChange[];
  operations: GeneratedOperation[];
}) {
  const unused = [...operations];

  const missing = expected.filter((change) => {
    const index = unused.findIndex((operation) => matches(operation, change));

    if (index === -1) {
      return true;
    }

    unused.splice(index, 1);
    return false;
  });

  return { extra: unused, missing };
}

function scoreComparison({
  expected,
  operations,
}: {
  expected: ExpectedChange[];
  operations: GeneratedOperation[];
}) {
  const { extra, missing } = compare({ expected, operations });
  const matched = expected.length - missing.length;

  const score = Math.max(
    MIN_SCORE,
    Math.round((FULL * matched) / expected.length) - EXTRA_PENALTY * extra.length,
  );

  const problems = [
    ...missing.map((change) => `Missing ${JSON.stringify(change)}.`),
    ...extra.map((operation) => `Unexpected ${JSON.stringify(operation)}.`),
  ];

  return { problems, score };
}

export const scorePlanEditIntent: TaskScorer<PlanEditExpected> = ({ output, testCase }) => {
  const expected = testCase.expected;

  if (!expected) {
    throw new Error(`Test case ${testCase.id} needs expected values.`);
  }

  const generated = parseOutput(output);

  const classification: ClassificationOutcome = {
    expected: expected.changes[0]?.kind ?? "none",
    predicted: generated.kind,
  };

  if (generated.operations === null) {
    const right = generated.kind === classification.expected;

    return {
      ...createFixedScore({
        conclusion: right ? "None" : `Expected ${classification.expected}.`,
        score: right ? FULL : MIN_SCORE,
      }),
      classification,
    };
  }

  if (expected.changes.length === 0) {
    const right = !generated.understood && generated.operations.length === 0;

    return {
      ...createFixedScore({
        conclusion: right ? "None" : "Expected no plan change.",
        score: right ? FULL : MIN_SCORE,
      }),
      classification,
    };
  }

  const results = [expected.changes, ...(expected.alternatives ?? [])].map((changes) =>
    scoreComparison({ expected: changes, operations: generated.operations ?? [] }),
  );

  const best = results.toSorted((a, b) => b.score - a.score)[0] ?? {
    problems: ["No changes"],
    score: MIN_SCORE,
  };

  const missedLeftOut = expected.leftOut === true && generated.leftOut === 0;

  const problems = [
    ...best.problems,
    missedLeftOut && "Expected the rest of the request in leftOut.",
  ];

  return {
    ...createFixedScore({
      conclusion: problems.filter(Boolean).join(" ") || "None",
      score: Math.max(MIN_SCORE, best.score - (missedLeftOut ? LEFT_OUT_PENALTY : 0)),
    }),
    classification,
  };
};
