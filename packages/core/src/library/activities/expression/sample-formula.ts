import { type NumericDomain } from "@zoonk/utils/plot-scale";
import { evaluateExpression } from "./evaluate-expression";
import { parseExpression } from "./parse-expression";

export type PlotPoint = { x: number; y: number };

const DEFAULT_SAMPLES = 64;

export function sampleFormula({
  domain,
  fixed = {},
  formula,
  samples = DEFAULT_SAMPLES,
  variable,
}: {
  domain: NumericDomain;
  fixed?: Readonly<Record<string, number>>;
  formula: string;
  samples?: number;
  variable: string;
}): PlotPoint[] {
  const parsed = parseExpression(formula);

  if (!parsed.ok) {
    return [];
  }

  const [min, max] = domain;
  const count = Math.max(Math.round(samples), 1);

  return Array.from({ length: count + 1 }, (_, index) => min + ((max - min) * index) / count)
    .map((x) => ({ result: evaluateExpression(parsed.expression, { ...fixed, [variable]: x }), x }))
    .flatMap(({ result, x }) => (result.ok ? [{ x, y: result.value }] : []));
}
