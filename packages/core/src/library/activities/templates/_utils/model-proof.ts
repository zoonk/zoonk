import {
  type ActivityContentFor,
  type ActivityStepContent,
  type ExploreActivityContent,
} from "../../activity-templates";
import { type ActivityCheckTarget } from "../../define-activity-template";
import { evaluateExpression } from "../../expression/evaluate-expression";
import { parseExpression } from "../../expression/parse-expression";
import { drawShapes, findLabelClash } from "../shapes";
import { combinations, inactiveControls } from "./combinations";
import { withinTolerance } from "./pattern-checks";
import { MAX_SLIDER_POSITIONS, isClose, issue } from "./template-helpers";

type NumericCheck = Extract<ActivityStepContent["check"], { kind: "numeric" }>;
type Fields = ActivityContentFor<"formulaModel">["fields"];

const PRECISION = 14;
const DISPLAY_PRECISION = 6;

function positions({ min, max, step }: Fields["variables"][number]) {
  const count = (max - min) / step;

  if (!(count >= 1 && count <= MAX_SLIDER_POSITIONS && isClose(count, Math.round(count)))) {
    return [];
  }

  return Array.from({ length: Math.round(count) + 1 }, (_, index) =>
    Number((min + step * index).toPrecision(PRECISION)),
  );
}

export function modelProof(
  content: ActivityStepContent | ExploreActivityContent,
  checkTarget: (
    check: Extract<ActivityStepContent["check"], { kind: "choice" | "numeric" }>,
  ) => ActivityCheckTarget,
) {
  if (content.template !== "formulaModel" || !content.fields.shapes) {
    return [];
  }

  const { fields } = content;
  const practice = "practice" in content && content.practice ? content.check : undefined;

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
    "check" in content && (content.check.kind === "choice" || content.check.kind === "numeric")
      ? checkTarget(content.check)
      : undefined;

  const variables = fields.variables.map((variable) => ({
    ...variable,
    values: positions(variable),
  }));

  const events = (fields.events ?? []).map(({ name }) => ({ initial: 0, name, values: [0, 1] }));
  const controls = [...variables, ...events];

  const reachable = ({ name, initial, values }: (typeof controls)[number]) =>
    values.includes(initial) && values.includes(target?.inputs[name] ?? initial);

  if (
    !controls.every((control) => reachable(control)) ||
    Object.keys(target?.inputs ?? {}).some((name) => !controls.some((item) => item.name === name))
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
    return [
      issue("inconsistentFields", "fields.variables", "Use at most 4096 stepped combinations"),
    ];
  }

  return compareResults({
    controls,
    fields,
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

function meetsTarget(check: NumericCheck | undefined, value: number) {
  return check && withinTolerance({ expected: check.answer, tolerance: check.tolerance, value });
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

  for (const row of rows) {
    const values = Object.fromEntries(row);
    const drawing = fields.shapes ? drawShapes(fields.shapes, values) : [];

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

    const image = JSON.stringify(drawing, visibleProperty);
    drawings.add(image);

    const result = JSON.stringify([
      image,
      outputs.map((out) => (out?.ok ? out.value.toPrecision(DISPLAY_PRECISION) : null)),
    ]);

    results.push(result);

    const start = row.every(([name, value]) => comparison[name] === value);
    const answer = outputs[index];

    if (answer?.ok) {
      if (start && meetsTarget(practice, answer.value)) {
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
