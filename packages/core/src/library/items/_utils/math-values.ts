import { type GeneratedMathProblem, type NumericEntry } from "@zoonk/ai/tasks/items/item-schemas";
import { MAX_FRACTION_DIGITS } from "@zoonk/utils/localized-number";
import { formatMathAnswer, isAttachedUnit, splitMoneyUnit } from "@zoonk/utils/math-answer";
import { evaluateFormula } from "../../activities/expression/evaluate-expression";
import { matchesEntry } from "./numeric-entry";

const PLACEHOLDER = /\{(?<name>[A-Z_a-z]\w*)\}/gu;

export const RESULT_PLACEHOLDER = "result";

const DEFAULT_LANGUAGE = "en";

export type MathValues = Record<string, number>;

export function getValues(math: GeneratedMathProblem): MathValues {
  return Object.fromEntries(math.variables.map((variable) => [variable.name, variable.value]));
}

export function getPlaceholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].flatMap((match) => match.groups?.name ?? []);
}

const MIN_FRACTION_PLACES = 3;

export function answerDigits(value: number, entry?: NumericEntry): number | undefined {
  if (entry?.kind === "integer") {
    return 0;
  }

  if (entry?.kind === "fraction") {
    for (let places = MIN_FRACTION_PLACES; places < MAX_FRACTION_DIGITS; places += 1) {
      const rounded = Number(value.toFixed(places));

      if (
        rounded !== 0 &&
        matchesEntry({
          entry,
          expected: value,
          tolerance: { kind: "absolute", value: 0 },
          value: rounded,
        })
      ) {
        return places;
      }
    }

    return MAX_FRACTION_DIGITS;
  }

  return entry?.kind === "decimals" ? (entry.places ?? 0) : undefined;
}

export function fillMathText({
  language = DEFAULT_LANGUAGE,
  maximumFractionDigits,
  text,
  unit,
  values,
}: {
  language?: string;
  maximumFractionDigits?: number;
  text: string;
  unit?: string | null;
  values: Readonly<MathValues>;
}): string {
  let template = text;

  function fill(placeholder: string, name: string, writtenUnit: string | null) {
    const value = Object.hasOwn(values, name) ? values[name] : undefined;

    return value === undefined
      ? placeholder
      : formatMathAnswer({
          language,
          maximumFractionDigits:
            name === RESULT_PLACEHOLDER ? maximumFractionDigits : MAX_FRACTION_DIGITS,
          unit: writtenUnit,
          value,
        });
  }

  if (unit && (splitMoneyUnit(unit) || isAttachedUnit(unit))) {
    const symbol = RegExp.escape(unit);

    const before = new RegExp(String.raw`${symbol}\s*${PLACEHOLDER.source}`, "gu");
    const after = new RegExp(String.raw`${PLACEHOLDER.source}\s*${symbol}`, "gu");
    const withUnit = (match: string, name: string) => fill(match, name, unit);

    template = text.replaceAll(before, withUnit).replaceAll(after, withUnit);
  }

  return template.replaceAll(PLACEHOLDER, (match, name: string) => fill(match, name, null));
}

export function fillMathStep({
  answer,
  entry,
  language,
  step,
  unit,
  values,
}: {
  answer?: number;
  entry?: NumericEntry;
  language?: string;
  step: GeneratedMathProblem["steps"][number];
  unit?: string | null;
  values: Readonly<MathValues>;
}): string {
  const result = step.expression ? evaluateFormula(step.expression, values) : null;

  return fillMathText({
    language,
    maximumFractionDigits:
      result?.ok && result.value === answer ? answerDigits(answer, entry) : undefined,
    text: step.text,
    unit,
    values: result?.ok ? { ...values, [RESULT_PLACEHOLDER]: result.value } : values,
  });
}
