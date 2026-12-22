import { type CheckContent } from "../../define-activity-template";
import { parseExpression } from "../../expression/parse-expression";
import { type FormulaModelFields as Fields } from "../formula-model";
import { MAX_SLIDER_POSITIONS, isClose, issue, onGrid } from "./template-helpers";

const PRECISION = 14;

export function positions({ min, max, step }: Fields["variables"][number]) {
  const count = (max - min) / step;

  if (!(count >= 1 && count <= MAX_SLIDER_POSITIONS && isClose(count, Math.round(count)))) {
    return [];
  }

  return Array.from({ length: Math.round(count) + 1 }, (_, index) =>
    Number((min + step * index).toPrecision(PRECISION)),
  );
}

const MAX_STEPS = 20;

function distinct(items: { label: string; value: number }[]) {
  return (
    new Set(items.map(({ label }) => label)).size === items.length &&
    new Set(items.map(({ value }) => value)).size === items.length
  );
}

function variableIssues(variable: Fields["variables"][number]) {
  const { choices, control, min, max, step, unit } = variable;
  const stops = choices || control === "stepper" ? positions(variable) : [];

  if (
    choices &&
    (control ||
      unit ||
      !distinct(choices) ||
      choices.length !== stops.length ||
      !choices.every(({ value }) => stops.includes(value)))
  ) {
    return [
      issue(
        "inconsistentFields",
        "fields.variables",
        "Name every position once, without a unit or another control",
      ),
    ];
  }

  if (
    control === "stepper" &&
    (![min, max, step].every((value) => Number.isSafeInteger(value)) ||
      stops.length > MAX_STEPS + 1)
  ) {
    return [
      issue(
        "inconsistentFields",
        "fields.variables",
        "Use a stepper for at most 20 whole-number steps",
      ),
    ];
  }

  return [];
}

function readingIssues(
  item: Fields["outputs"][number],
  entry: Fields["variables"][number] | undefined,
  output: string | undefined,
) {
  if (item.states && (item.unit || !distinct(item.states) || (entry && item.id === output))) {
    return [
      issue(
        "inconsistentFields",
        "fields.outputs",
        "Give states distinct names and values, without a unit or typed answer",
      ),
    ];
  }

  if (entry && item.id === output && item.formula.trim() !== entry.name) {
    return [issue("answerMismatch", "fields.outputs", "Grade the typed variable alone")];
  }

  if (entry) {
    const formula = parseExpression(item.formula);

    if (formula.ok && formula.expression.variables.includes(entry.name) !== (item.id === output)) {
      return [
        issue("answerMismatch", "fields.outputs", "Use the typed answer only in the graded output"),
      ];
    }
  }

  return [];
}

function invalidPot(fields: Fields) {
  const pot = fields.setup?.repotting;
  const [base, fill] = fields.variables;

  return (
    pot &&
    (fields.shapes ||
      fields.setup?.y ||
      fields.plot ||
      fields.compareAt !== undefined ||
      !base ||
      !fill ||
      base.unit !== fill.unit ||
      base.min < 0 ||
      fill.min < 0 ||
      base.step !== 1 ||
      fill.step !== 1 ||
      pot.below.length !== positions(base).length ||
      pot.above.length !== positions(fill).length)
  );
}

function setupIssues({ fields, check, practice }: CheckContent<Fields>) {
  if (fields.shapes?.items.some(({ kind }) => kind === "part")) {
    return [
      issue(
        "inconsistentFields",
        "fields.shapes",
        "Use setup.repotting for the built-in drawing. Its parts cannot be authored.",
      ),
    ];
  }

  if (invalidPot(fields)) {
    return [
      issue(
        "inconsistentFields",
        "fields.setup.repotting",
        "Use only the built-in pot, two nonnegative unit steppers and one description for every stop.",
      ),
    ];
  }

  if (
    fields.setup &&
    ((!fields.setup.repotting && (!fields.shapes || !fields.setup.y)) ||
      !practice ||
      check?.kind !== "numeric" ||
      check.inputs?.length !== 2 ||
      fields.variables.length !== 2 ||
      fields.variables.some((variable) => variable.control !== "stepper") ||
      fields.events?.length ||
      fields.outputs.length !== 1 ||
      fields.outputs[0]?.states)
  ) {
    return [
      issue(
        "inconsistentFields",
        "fields.setup",
        "A height setup needs two steppers, one private output and a complete numeric solution.",
      ),
    ];
  }

  return [];
}

export function controlIssues({ fields, check, practice }: CheckContent<Fields>) {
  const answers = fields.variables.filter(({ control }) => control === "answer");
  const [entry] = answers;
  const output = check?.kind === "numeric" ? (check.output ?? fields.outputs[0]?.id) : undefined;

  const enhanced =
    fields.variables.some(({ control, choices }) => control || choices) ||
    fields.outputs.some(({ states }) => states);

  const setup = setupIssues({ check, fields, practice });

  if (setup.length > 0) {
    return setup;
  }

  if (!enhanced) {
    return [];
  }

  if (!fields.shapes && !fields.setup) {
    return [
      issue(
        "inconsistentFields",
        "fields",
        "Named positions, steppers, answers and states require a drawing",
      ),
    ];
  }

  if (
    entry &&
    (answers.length !== 1 ||
      !practice ||
      check?.kind !== "numeric" ||
      !check.inputs?.some(({ name, value }) => name === entry.name && onGrid(entry, value)))
  ) {
    return [
      issue(
        "answerMismatch",
        "check.inputs",
        "Include one reachable answer in the numeric practice solution",
      ),
    ];
  }

  if (entry && fields.shapes?.items.some(({ when }) => when?.name === entry.name)) {
    return [
      issue("inconsistentFields", "fields.shapes", "The answer must not control the drawing"),
    ];
  }

  return [
    ...fields.variables.flatMap((variable) => variableIssues(variable)),
    ...fields.outputs.flatMap((item) => readingIssues(item, entry, output)),
  ];
}
