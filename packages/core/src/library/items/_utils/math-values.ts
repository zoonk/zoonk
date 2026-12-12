import { type GeneratedMathProblem, type NumericEntry } from "@zoonk/ai/tasks/items/item-schemas";
import { formatMathAnswer, isAttachedUnit, splitMoneyUnit } from "@zoonk/utils/math-answer";
import { evaluateFormula } from "../../activities/expression/evaluate-expression";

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

export function answerDigits(entry?: NumericEntry): number | undefined {
  if (entry?.kind === "integer") {
    return 0;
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
  const result = values[RESULT_PLACEHOLDER];
  let template = text;

  if (unit && result !== undefined && (splitMoneyUnit(unit) || isAttachedUnit(unit))) {
    const symbol = RegExp.escape(unit);
    const written = new RegExp(String.raw`(?:${symbol}\s*\{result\}|\{result\}\s*${symbol})`, "gu");

    template = text.replaceAll(written, () =>
      formatMathAnswer({ language, maximumFractionDigits, unit, value: result }),
    );
  }

  return template.replaceAll(PLACEHOLDER, (placeholder, name: string) => {
    const value = Object.hasOwn(values, name) ? values[name] : undefined;

    return value === undefined
      ? placeholder
      : formatMathAnswer({
          language,
          maximumFractionDigits: name === RESULT_PLACEHOLDER ? maximumFractionDigits : undefined,
          unit: null,
          value,
        });
  });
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
    maximumFractionDigits: result?.ok && result.value === answer ? answerDigits(entry) : undefined,
    text: step.text,
    unit,
    values: result?.ok ? { ...values, [RESULT_PLACEHOLDER]: result.value } : values,
  });
}
