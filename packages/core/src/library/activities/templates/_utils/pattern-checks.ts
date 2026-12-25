import { acceptedSamples } from "#regex-examples";
import { type ActivityFormulaExample } from "../../activity-expected-answer";
import { type ActivityTolerance } from "../../activity-schemas";
import { evaluateFormula } from "../../expression/evaluate-expression";
import { type WrittenMath } from "../../expression/expression-tokens";
import { parseExpression } from "../../expression/parse-expression";
import { characters, isClose } from "./template-helpers";

export const MAX_PATTERN_LENGTH = 200;
const RELATIVE_TOLERANCE_SLACK = 1e-9;

type ScanState = {
  closedRiskyGroup: boolean;
  escaped: boolean;
  groups: boolean[];
  inClass: boolean;
  unsafe: boolean;
};

function markInnermost(groups: readonly boolean[]): boolean[] {
  return groups.length === 0 ? [...groups] : [...groups.slice(0, -1), true];
}

function isRepeat(char: string): boolean {
  return char === "*" || char === "+" || char === "{";
}

function closeGroup(state: ScanState): ScanState {
  const risky = state.groups.at(-1) ?? false;
  const outer = state.groups.slice(0, -1);

  return { ...state, closedRiskyGroup: risky, groups: risky ? markInnermost(outer) : outer };
}

function scanPlainChar(state: ScanState, char: string): ScanState {
  const plain = { ...state, closedRiskyGroup: false };

  if (char === "[") {
    return { ...plain, inClass: true };
  }

  if (char === "(") {
    return { ...plain, groups: [...state.groups, false] };
  }

  if (char === ")") {
    return closeGroup(state);
  }

  if (isRepeat(char)) {
    return state.closedRiskyGroup
      ? { ...state, unsafe: true }
      : { ...plain, groups: markInnermost(state.groups) };
  }

  return char === "|" ? { ...plain, groups: markInnermost(state.groups) } : plain;
}

function scanChar(state: ScanState, char: string): ScanState {
  if (state.unsafe) {
    return state;
  }

  if (state.escaped) {
    return { ...state, closedRiskyGroup: false, escaped: false };
  }

  if (char === "\\") {
    return { ...state, closedRiskyGroup: false, escaped: true };
  }

  if (state.inClass) {
    return { ...state, closedRiskyGroup: false, inClass: char !== "]" };
  }

  return scanPlainChar(state, char);
}

export function compileSafeRegex(pattern: string): RegExp | null {
  const initial: ScanState = {
    closedRiskyGroup: false,
    escaped: false,
    groups: [],
    inClass: false,
    unsafe: false,
  };

  const scanned = characters(pattern).reduce((state, char) => scanChar(state, char), initial);

  if (pattern.length > MAX_PATTERN_LENGTH || scanned.unsafe || /\\[1-9k]/u.test(pattern)) {
    return null;
  }

  try {
    return new RegExp(pattern, "u");
    // oxlint-disable-next-line zoonk/no-silent-catch -- A pattern the model wrote that doesn't compile is a failed check, not a failure.
  } catch {
    return null;
  }
}

/** Whether a pattern accepts each sample, or null for one that's invalid or too slow to run. */
export function patternAccepts(pattern: string, samples: readonly string[]): boolean[] | null {
  const regex = compileSafeRegex(pattern);
  return regex && acceptedSamples(regex, samples);
}

export function regexPassesExamples(
  pattern: string,
  {
    shouldMatch,
    shouldNotMatch,
  }: { shouldMatch: readonly string[]; shouldNotMatch: readonly string[] },
): boolean {
  const accepted = patternAccepts(pattern, [...shouldMatch, ...shouldNotMatch]);
  return accepted?.every((isIn, index) => isIn === index < shouldMatch.length) ?? false;
}

function allowedDistance(expected: number, tolerance: ActivityTolerance): number {
  return tolerance.kind === "absolute" ? tolerance.value : tolerance.value * Math.abs(expected);
}

export function withinTolerance({
  expected,
  tolerance,
  value,
}: {
  expected: number;
  tolerance: ActivityTolerance;
  value: number;
}): boolean {
  const allowed = allowedDistance(expected, tolerance);
  const distance = Math.abs(value - expected);
  const slack = RELATIVE_TOLERANCE_SLACK * Math.max(Math.abs(expected), Math.abs(value), allowed);

  return distance <= allowed + slack || isClose(value, expected);
}

/** How far from the answer still counts, as one number every app can compare with. */
export function toleranceDistance(expected: number, tolerance: ActivityTolerance): number {
  const allowed = allowedDistance(expected, tolerance);
  return allowed + RELATIVE_TOLERANCE_SLACK * Math.max(Math.abs(expected), allowed);
}

function stripFormulaSign(formula: string): string {
  return formula.trim().replace(/^=/u, "");
}

const CELL = /^[A-Z]{1,3}\d+$/iu;

/** Inputs named like spreadsheet cells (A1, B2) mean a spreadsheet formula; others are algebra. */
export function isSpreadsheetFormula(names: readonly string[]): boolean {
  return names.length > 0 && names.every((name) => CELL.test(name));
}

function writtenWith(names: readonly string[]): WrittenMath {
  return { names, notation: isSpreadsheetFormula(names) ? "spreadsheet" : "math" };
}

export type FormulaExampleResult = { expected: number; passes: boolean; value: number | null };

type StoredFormulaExample = { inputs: readonly { name: string; value: number }[]; output: number };

export function formulaExamples({
  examples,
}: {
  examples: readonly StoredFormulaExample[];
}): ActivityFormulaExample[] {
  return examples.map(({ inputs, output }) => ({
    inputs: Object.fromEntries(inputs.map(({ name, value }) => [name, value])),
    output,
  }));
}

/**
 * What a formula gives for each example. An algebra formula reads as a person writes math
 * (`5(p + 2)`, `5p`, `5 × p`) as well as with `*`; a spreadsheet formula reads as a spreadsheet does.
 */
export function testFormulaExamples(
  formula: string,
  expected: { examples: readonly ActivityFormulaExample[]; tolerance: ActivityTolerance },
): FormulaExampleResult[] {
  const source = stripFormulaSign(formula);
  const names = Object.keys(expected.examples[0]?.inputs ?? {});

  return expected.examples.map((example) => {
    const result = source ? evaluateFormula(source, example.inputs, writtenWith(names)) : null;

    const value = result?.ok ? result.value : null;

    return {
      expected: example.output,
      passes:
        value !== null &&
        withinTolerance({ expected: example.output, tolerance: expected.tolerance, value }),
      value,
    };
  });
}

export function formulaPassesExamples(
  formula: string,
  expected: { examples: readonly ActivityFormulaExample[]; tolerance: ActivityTolerance },
): boolean {
  return testFormulaExamples(formula, expected).every((result) => result.passes);
}

export type FormulaReading =
  | { kind: "openBracket" }
  | { kind: "readable" }
  | { kind: "unfinished" }
  | { kind: "unknownName"; name: string }
  | { kind: "unreadable"; readUpTo: string };

function countOf(text: string, char: string): number {
  return text.split(char).length - 1;
}

function readFailure({ formula, position }: { formula: string; position: number }): FormulaReading {
  const typed = formula.trim();
  const source = stripFormulaSign(formula);

  if (position < source.length) {
    const sign = typed.length - source.length;
    return { kind: "unreadable", readUpTo: typed.slice(0, sign + position).trimEnd() };
  }

  return countOf(source, "(") > countOf(source, ")")
    ? { kind: "openBracket" }
    : { kind: "unfinished" };
}

/** Whether a formula can be read with these input names, and if not, where it stops making sense. */
export function readFormula(formula: string, names: readonly string[]): FormulaReading {
  const parsed = parseExpression(stripFormulaSign(formula), writtenWith(names));

  if (!parsed.ok) {
    return readFailure({ formula, position: parsed.error.position });
  }

  const unknown = parsed.expression.variables.find((variable) => !names.includes(variable));
  return unknown ? { kind: "unknownName", name: unknown } : { kind: "readable" };
}
