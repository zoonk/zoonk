import { modelHasReading, readingPlaces, roundToPlaces } from "../../control-reading";
import { type ActivityCheckTarget, type CheckContent } from "../../define-activity-template";
import { evaluateExpression } from "../../expression/evaluate-expression";
import { parseExpression } from "../../expression/parse-expression";
import { checkTarget } from "../../validate-check";
import { type FormulaModelFields as Fields } from "../formula-model";
import { drawRepotting } from "../repotting";
import { drawShapes, findLabelClash } from "../shapes";
import { MAX_COMBINATIONS, combinations, inactiveControls } from "./combinations";
import { controlIssues, positions } from "./model-controls";
import { withinTolerance } from "./pattern-checks";
import { evaluateOrNull, issue } from "./template-helpers";

type NumericCheck = Extract<CheckContent<Fields>["check"], { kind: "numeric" }>;

const DISPLAY_PRECISION = 6;

export function modelProof({ fields, check, practice: bridge }: CheckContent<Fields>) {
  const problems = controlIssues({ check, fields, practice: bridge });

  if (problems.length > 0 || (!fields.shapes && !bridge)) {
    return problems;
  }

  const practice = bridge ? check : undefined;

  if (practice && practice.kind !== "numeric") {
    return [
      issue(
        "checkNotAllowed",
        "check.kind",
        "Grade the drawing's controls with a numeric target, not a choice.",
      ),
    ];
  }

  const target =
    check?.kind === "choice" || check?.kind === "numeric" ? checkTarget(check) : undefined;

  const entry = fields.variables.find(({ control }) => control === "answer");

  const variables = fields.variables
    .filter((variable) => variable !== entry)
    .map((variable) => ({ ...variable, values: positions(variable) }));

  const events = (fields.events ?? []).map(({ name }) => ({ initial: 0, name, values: [0, 1] }));
  const controls = [...variables, ...events];

  const reachable = ({ name, initial, values }: (typeof controls)[number]) =>
    values.includes(initial) && values.includes(target?.inputs[name] ?? initial);

  if (
    !controls.every((control) => reachable(control)) ||
    Object.keys(target?.inputs ?? {}).some(
      (name) => name !== entry?.name && !controls.some((item) => item.name === name),
    )
  ) {
    return [
      issue(
        "answerMismatch",
        "fields.variables",
        "Initial and check values must be reachable steps on named controls",
      ),
    ];
  }

  if (
    fields.shapes?.items.some(
      ({ when }) =>
        when &&
        !when.values.every((value) =>
          controls.find((item) => item.name === when.name)?.values.includes(value),
        ),
    )
  ) {
    return [
      issue("inconsistentFields", "fields.shapes", "Show shapes only at reachable control values"),
    ];
  }

  const rows = combinations(
    controls.map(({ values, name }) => values.map((value) => [name, value] as const)),
  );

  if (!rows) {
    const counts = controls.map(({ values }) => values.length);
    const total = counts.reduce((product, count) => product * count, 1);

    return [
      issue(
        "inconsistentFields",
        "fields.variables",
        `${counts.join(" × ")} = ${total} drawing combinations including switches. Use at most ${MAX_COMBINATIONS}. Narrow ranges or increase steps, keeping the solution reachable.`,
      ),
    ];
  }

  return compareResults({
    controls,
    fields: drawRepotting(fields),
    initial: Object.fromEntries(controls.map(({ name, initial: value }) => [name, value])),
    practice,
    rows,
    target,
  });
}

function visibleProperty(key: string, value: unknown) {
  if (key === "description") {
    return;
  }

  return typeof value === "number" ? value.toPrecision(DISPLAY_PRECISION) : value;
}

function predictionInputs(
  fields: Fields,
  initial: Record<string, number>,
  target: ActivityCheckTarget | undefined,
  practice: boolean,
) {
  const events = fields.events ?? [];

  const checked = { ...initial, ...target?.inputs };

  const comparison =
    !practice && events.some(({ name }) => checked[name] === 1)
      ? { ...checked, ...Object.fromEntries(events.map(({ name }) => [name, 0])) }
      : initial;

  const asked = target?.output ?? fields.plot?.y ?? fields.outputs[0]?.id;
  const index = fields.outputs.findIndex((output) => output.id === asked);

  return { checked, comparison, index };
}

function meetsTarget(fields: Fields, check: NumericCheck | undefined, result: number) {
  if (!check) {
    return false;
  }

  const value = modelHasReading(fields, check.output)
    ? roundToPlaces(result, readingPlaces(check.answer))
    : result;

  return withinTolerance({ expected: check.answer, tolerance: check.tolerance, value });
}

function drawingIssues(
  drawing: NonNullable<ReturnType<typeof drawShapes>>,
  unnamed: number,
  values: Record<string, number>,
) {
  if (unnamed !== -1) {
    return [
      issue(
        "inconsistentFields",
        `fields.outputs.${unnamed}.states`,
        `Name the state reached at ${JSON.stringify(values)}`,
      ),
    ];
  }

  const clash = findLabelClash(drawing);

  if (clash) {
    return [
      issue(
        "inconsistentFields",
        "fields.shapes",
        `${clash[1]} covers ${clash[0]} at ${JSON.stringify(values)}: move one apart`,
      ),
    ];
  }

  return [];
}

const DRAWING_HEIGHT = 200;

function currentDrawing(fields: Fields, values: Record<string, number>) {
  if (!validPosition(fields, values)) {
    return null;
  }

  return fields.shapes ? drawShapes(fields.shapes, values) : [];
}

function validPosition(fields: Fields, values: Record<string, number>) {
  if (!fields.setup?.y) {
    return true;
  }

  const y = evaluateOrNull(fields.setup.y, values);
  return y !== null && y >= 0 && y <= DRAWING_HEIGHT;
}

function relevantResult({
  fields,
  practice,
  answer,
  image,
  outputs,
}: {
  fields: Fields;
  practice: NumericCheck | undefined;
  answer: number | undefined;
  image: string;
  outputs: (ReturnType<typeof evaluateExpression> | null)[];
}) {
  if (fields.setup && answer !== undefined) {
    return String(meetsTarget(fields, practice, answer));
  }

  return JSON.stringify([
    image,
    outputs.map((out) => (out?.ok ? out.value.toPrecision(DISPLAY_PRECISION) : null)),
  ]);
}

function compareResults({
  fields,
  practice,
  rows,
  target,
  initial,
  controls,
}: {
  fields: Fields;
  practice: NumericCheck | undefined;
  rows: (readonly [string, number])[][];
  target: ActivityCheckTarget | undefined;
  initial: Record<string, number>;
  controls: { name: string; values: number[] }[];
}) {
  const formulas = fields.outputs.map((output) => parseExpression(output.formula));
  const drawings = new Set<string>();
  const results: string[] = [];

  const { checked, comparison, index } = predictionInputs(
    fields,
    initial,
    target,
    Boolean(practice),
  );

  const predictions = new Set<string>();
  const entry = fields.variables.find(({ control }) => control === "answer");

  const states = fields.outputs.map(
    ({ states: names }) => names && new Set(names.map(({ value }) => value)),
  );

  for (const row of rows) {
    const drawingValues = Object.fromEntries(row);
    const values = entry ? { ...drawingValues, [entry.name]: entry.initial } : drawingValues;

    const drawing = currentDrawing(fields, drawingValues);

    const outputs = formulas.map((formula) =>
      formula.ok ? evaluateExpression(formula.expression, values) : null,
    );

    if (!drawing || outputs.some((result) => !result?.ok)) {
      return [
        issue(
          "formulaFails",
          "fields",
          `Undefined output or drawing outside 320 × 200 at ${JSON.stringify(values)}`,
        ),
      ];
    }

    const problems = drawingIssues(
      drawing,
      outputs.findIndex((result, i) => result?.ok && states[i]?.has(result.value) === false),
      values,
    );

    if (problems.length > 0) {
      return problems;
    }

    const image = JSON.stringify(drawing, visibleProperty);
    drawings.add(image);
    const answer = outputs[index];

    results.push(
      relevantResult({
        answer: answer?.ok ? answer.value : undefined,
        fields,
        image,
        outputs,
        practice,
      }),
    );

    const start = row.every(([name, value]) => comparison[name] === value);

    if (answer?.ok) {
      if (start && meetsTarget(fields, practice, answer.value)) {
        return [
          issue("answerMismatch", "check.inputs", "The starting controls already meet the target."),
        ];
      }

      if (start || row.every(([name, value]) => checked[name] === value)) {
        predictions.add(answer.value.toPrecision(DISPLAY_PRECISION));
      }
    }
  }

  return [
    ...inactiveControls(controls, results),

    fields.shapes !== undefined &&
      drawings.size < 2 &&
      issue("missingInteraction", "fields", "The controls must change the result and any drawing"),
    !entry &&
      target !== undefined &&
      Object.keys(target.inputs).length > 0 &&
      predictions.size < 2 &&
      issue(
        "answerMismatch",
        "check.inputs",
        "The starting prediction and check must show different results",
      ),
  ].filter((item) => item !== false);
}
