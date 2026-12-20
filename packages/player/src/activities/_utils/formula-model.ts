import { niceDomain } from "@zoonk/utils/plot-scale";
import { type PlotPoint, sampleFormula } from "./sample-formula";

type Variable = { initial: number; max: number; min: number; name: string };

export type ModelValues = Readonly<Record<string, number>>;

export function startingValues(variables: readonly Variable[]): Record<string, number> {
  return Object.fromEntries(variables.map((variable) => [variable.name, variable.initial]));
}

export function othersMoved({
  except,
  values,
  variables,
}: {
  except: string;
  values: ModelValues;
  variables: readonly Variable[];
}): boolean {
  return variables.some(
    (variable) => variable.name !== except && values[variable.name] !== variable.initial,
  );
}

export function outputCurve({
  formula,
  values,
  variable,
}: {
  formula: string;
  values: ModelValues;
  variable: Variable;
}): PlotPoint[] {
  return sampleFormula({
    domain: [variable.min, variable.max],
    fixed: values,
    formula,
    variable: variable.name,
  });
}

/**
 * Where a drawn curve reaches `y`, on its straight segments, so the point sits on the line as drawn.
 * When it reaches `y` more than once, the place nearest `near` wins; null when it never does.
 */
export function curvePointAt({
  near,
  points,
  y,
}: {
  near: number;
  points: readonly PlotPoint[];
  y: number;
}): PlotPoint | null {
  const xs = points.slice(1).flatMap((to, index) => {
    const from = points[index];

    if (!from || (from.y - y) * (to.y - y) > 0) {
      return [];
    }

    return [from.y === to.y ? from.x : from.x + ((y - from.y) * (to.x - from.x)) / (to.y - from.y)];
  });

  const x = xs.reduce<number | null>(
    (best, candidate) =>
      best === null || Math.abs(candidate - near) < Math.abs(best - near) ? candidate : best,
    null,
  );

  return x === null ? null : { x, y };
}

export function eventCombinations(names: readonly string[]): Record<string, number>[] {
  return names.reduce<Record<string, number>[]>(
    (combinations, name) =>
      combinations.flatMap((combination) => [
        { ...combination, [name]: 0 },
        { ...combination, [name]: 1 },
      ]),
    [{}],
  );
}

export function stableDomain(curves: readonly (readonly PlotPoint[])[]) {
  return niceDomain(curves.flatMap((curve) => curve.map((point) => point.y)));
}
