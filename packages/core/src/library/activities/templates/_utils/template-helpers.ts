import { type ActivityVariable } from "../../activity-schemas";
import { MAX_ANSWER_ITEMS } from "../../answer-limits";
import {
  type ActivityCheckTarget,
  type ActivityIssue,
  type ActivityIssueCode,
} from "../../define-activity-template";
import { evaluateFormula } from "../../expression/evaluate-expression";

/** Floating-point slack so 0.1 + 0.2 still equals 0.3 when code compares computed numbers. */
const FLOAT_SLACK = 1e-9;

/** Sliders with more positions than this can't be moved precisely on a phone. */
export const MAX_SLIDER_POSITIONS = 1000;

export function issue(code: ActivityIssueCode, path: string, message: string): ActivityIssue {
  return { code, message, path };
}

/**
 * List counts are targets, but a learner's answer lists at most `MAX_ANSWER_ITEMS` items, so an
 * activity must not let a learner make an answer, right or wrong, longer than that.
 */
export function answerCapacityIssues({
  count,
  path,
  what,
}: {
  count: number;
  path: string;
  what: string;
}): ActivityIssue[] {
  return count > MAX_ANSWER_ITEMS
    ? [
        issue(
          "inconsistentFields",
          path,
          `An answer here could list ${count} ${what}, past ${MAX_ANSWER_ITEMS}`,
        ),
      ]
    : [];
}

export function isClose(value: number, expected: number, slack = FLOAT_SLACK): boolean {
  return Math.abs(value - expected) <= slack * Math.max(1, Math.abs(expected));
}

/** Splits UTF-16 code units; use only for ASCII patterns and genotypes. */
export function characters(text: string): string[] {
  return Array.from({ length: text.length }, (_, index) => text.charAt(index));
}

export function evaluateOrNull(formula: string, values: Readonly<Record<string, number>> = {}) {
  const result = evaluateFormula(formula, values);
  return result.ok ? result.value : null;
}

export function duplicateIssues(
  values: readonly string[],
  path: string,
  what: string,
): ActivityIssue[] {
  const duplicates = values.filter((value, index) => values.indexOf(value) !== index);

  return [...new Set(duplicates)].map((value) =>
    issue("inconsistentFields", path, `${what} "${value}" appears more than once`),
  );
}

export function guessScaleIssues(params: {
  max: number;
  min: number;
  scale: "linear" | "log";
  trueValue: number | null;
  trueValuePath: string;
}): ActivityIssue[] {
  const { max, min, trueValue } = params;

  return [
    max <= min && issue("missingInteraction", "fields", "The scale has no range"),
    params.scale === "log" &&
      min <= 0 &&
      issue("inconsistentFields", "fields.min", "A log scale must start above zero"),
    trueValue !== null &&
      (trueValue < min || trueValue > max) &&
      issue("inconsistentFields", params.trueValuePath, "The true value is outside the scale"),
  ].filter((item) => item !== false);
}

export function onGrid(range: { min: number; max: number; step: number }, value: number) {
  const ticks = (value - range.min) / range.step;

  return (
    value >= range.min && value <= range.max && Math.abs(ticks - Math.round(ticks)) <= FLOAT_SLACK
  );
}

export function variableIssues(variable: ActivityVariable, path: string): ActivityIssue[] {
  const positions = (variable.max - variable.min) / variable.step;

  return [
    variable.max <= variable.min &&
      issue("missingInteraction", path, `Slider "${variable.name}" has nothing to move`),
    !onGrid(variable, variable.initial) &&
      issue("inconsistentFields", path, `Slider "${variable.name}" must start on a reachable step`),
    variable.max > variable.min &&
      positions < 1 &&
      issue("missingInteraction", path, `Slider "${variable.name}" step is larger than its range`),
    !("control" in variable && variable.control === "answer") &&
      positions > MAX_SLIDER_POSITIONS &&
      issue("inconsistentFields", path, `Slider "${variable.name}" step is too small to use`),
  ].filter((item) => item !== false);
}

export function resolveSliderValues(
  variables: readonly ActivityVariable[],
  target: ActivityCheckTarget,
): Record<string, number> | null {
  const byName = new Map(variables.map((variable) => [variable.name, variable]));

  const isReachable = Object.entries(target.inputs).every(([name, value]) => {
    const variable = byName.get(name);
    return variable !== undefined && onGrid(variable, value);
  });

  if (!isReachable) {
    return null;
  }

  return {
    ...Object.fromEntries(variables.map((variable) => [variable.name, variable.initial])),
    ...target.inputs,
  };
}

export function toRange(variable: ActivityVariable) {
  return { max: variable.max, min: variable.min, name: variable.name, step: variable.step };
}
