import { type ActivityFormulaExample } from "@zoonk/core/library/activities/activity-expected-answer";
import {
  type FormulaExampleResult,
  readFormula,
  testFormulaExamples,
} from "@zoonk/core/library/activities/templates/_utils/pattern-checks";
import { type ActivityRendererProps } from "../activity-renderer";
import { type RegexResults, countPassing } from "./pattern-results";
import { type PatternStatusState } from "./pattern-status";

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

/** The formula's result for each example, once it can be read with the task's inputs. */
export function formulaResults(fields: Fields, pattern: string): FormulaExampleResult[] | null {
  if (fields.mode !== "formula" || readFormula(pattern, inputNames(fields)).kind !== "readable") {
    return null;
  }

  return testFormulaExamples(pattern, {
    examples: formulaExamples(fields),
    tolerance: fields.tolerance,
  });
}

export type Summary = { passing: number; total: number };

function summarize(results: readonly { passes: boolean }[]): Summary {
  return { passing: countPassing(results), total: results.length };
}

export function passingSummary(
  fields: Fields,
  pattern: string,
  regexResults: RegexResults | null,
): Summary | null {
  if (fields.mode === "formula") {
    const results = formulaResults(fields, pattern);
    return results ? summarize(results) : null;
  }

  return regexResults?.status === "tested"
    ? summarize([...regexResults.shouldMatch, ...regexResults.shouldNotMatch])
    : null;
}

function regexState(results: RegexResults | null): PatternStatusState {
  if (results?.status === "unfinished") {
    return { kind: "unfinishedPattern" };
  }

  return results?.status === "unsafe" ? { kind: "unsafePattern" } : { kind: "none" };
}

/** Regex mode speaks only when a pattern can't run: each list already counts what passes. */
export function patternState({
  fields,
  pattern,
  regexResults,
  summary,
}: {
  fields: Fields;
  pattern: string;
  regexResults: RegexResults | null;
  summary: Summary | null;
}): PatternStatusState {
  if (fields.mode === "regex") {
    return regexState(regexResults);
  }

  if (!pattern.trim()) {
    return { kind: "empty" };
  }

  const reading = readFormula(pattern, inputNames(fields));

  if (reading.kind !== "readable") {
    return reading;
  }

  return summary ? { kind: "passing", ...summary } : { kind: "empty" };
}
