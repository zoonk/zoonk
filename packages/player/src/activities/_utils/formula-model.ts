import { checkActivityAnswer } from "@zoonk/core/library/activities/activity-answers";
import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import {
  type PlotPoint,
  sampleFormula,
} from "@zoonk/core/library/activities/expression/sample-formula";
import { niceDomain } from "@zoonk/utils/plot-scale";
import { computeActivityValue } from "./compute-activity-value";
import { controlAnswer } from "./practice-controls";
import { type SnapRange, snapToStep } from "./snap-value";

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

export function practiceTarget({
  axis,
  content,
  isCorrect,
  values,
}: {
  axis: SnapRange & { name: string };
  content: ActivityStepContent;
  isCorrect: boolean | null;
  values: ModelValues;
}): PlotPoint | null {
  const { check } = content;

  if (isCorrect !== false || check.kind !== "numeric") {
    return null;
  }

  const near = values[axis.name] ?? axis.min;
  const at = (x: number) => ({ ...values, [axis.name]: x });

  const x = Array.from({ length: Math.round((axis.max - axis.min) / axis.step) + 1 }, (_, index) =>
    snapToStep(axis.min + index * axis.step, axis),
  )
    .filter((stop) => checkActivityAnswer(content, controlAnswer(at(stop))))
    .reduce<number | null>(
      (best, stop) =>
        best === null || Math.abs(stop - near) < Math.abs(best - near) ? stop : best,
      null,
    );

  const y =
    x === null ? null : computeActivityValue(content, { inputs: at(x), output: check.output });

  return x === null || y === null ? null : { x, y };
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
