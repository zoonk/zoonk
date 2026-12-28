import { type ActivityFormulaExample } from "@zoonk/core/library/activities/activity-expected-answer";
import {
  type FormulaExampleResult,
  type FormulaReading,
  readFormula,
  testFormulaExamples,
} from "@zoonk/core/library/activities/templates/_utils/pattern-checks";
import { type ActivityRendererProps } from "../activity-renderer";
import { type RegexResults } from "./pattern-results";

type Fields = ActivityRendererProps<"patternTester">["content"]["fields"];

export function inputNames(fields: Fields): string[] {
  return fields.mode === "formula"
    ? (fields.examples[0]?.inputs.map((input) => input.name) ?? [])
    : [];
}

function formulaExamples(fields: Extract<Fields, { mode: "formula" }>): ActivityFormulaExample[] {
  return fields.examples.map((example) => ({
    inputs: Object.fromEntries(example.inputs.map((input) => [input.name, input.value])),
    output: example.output,
  }));
}

export function formulaResults(fields: Fields, pattern: string): FormulaExampleResult[] | null {
  if (fields.mode !== "formula" || readFormula(pattern, inputNames(fields)).kind !== "readable") {
    return null;
  }

  return testFormulaExamples(pattern, {
    examples: formulaExamples(fields),
    tolerance: fields.tolerance,
  });
}

/** What a tested pattern got wrong: it can't be read yet, or the first example that came out other. */
export type PatternMiss =
  | Exclude<FormulaReading, { kind: "readable" }>
  | { kind: "matched" | "unmatched"; sample: string }
  | { kind: "result"; expected: number; inputs: readonly Input[]; value: number | null }
  | { kind: "unfinished" | "unsafe" };

type Input = { name: string; value: number };

export function formulaMiss(fields: Fields, formula: string): PatternMiss | null {
  if (fields.mode !== "formula") {
    return null;
  }

  const reading = readFormula(formula, inputNames(fields));

  if (reading.kind !== "readable") {
    return reading;
  }

  const results = formulaResults(fields, formula) ?? [];
  const index = results.findIndex(({ passes }) => !passes);
  const result = results[index];

  return result
    ? {
        expected: result.expected,
        inputs: fields.examples[index]?.inputs ?? [],
        kind: "result",
        value: result.value,
      }
    : null;
}

export function regexMiss(results: RegexResults): PatternMiss | null {
  if (results.status === "unfinished" || results.status === "unsafe") {
    return { kind: results.status };
  }

  if (results.status !== "tested") {
    return null;
  }

  const unmatched = results.shouldMatch.find(({ passes }) => !passes);

  if (unmatched) {
    return { kind: "unmatched", sample: unmatched.sample };
  }

  const matched = results.shouldNotMatch.find(({ passes }) => !passes);
  return matched ? { kind: "matched", sample: matched.sample } : null;
}
