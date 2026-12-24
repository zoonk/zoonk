import { z } from "zod";
import { labelSchema, uniqueIdsSchema } from "../../steps/contract/content-schemas";
import { identifierSchema } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { issue } from "./_utils/template-helpers";

const MAX_ROWS = 8;
const MAX_STEPS = 100;
const MAX_PERIODS = 1000;
const MAX_AMOUNT = 1_000_000_000;
const SCALE = 100;

function cents(value: number) {
  return Math.round(value * SCALE);
}

const amount = z
  .number()
  .nonnegative()
  .max(MAX_AMOUNT)
  .refine((value) => cents(value) / SCALE === value, "Use at most two decimal places");

const rowSchema = z.strictObject({
  edit: z.strictObject({ max: amount, min: amount, step: amount }).optional(),
  id: identifierSchema,
  initial: amount,
  label: labelSchema,
});

const fieldsSchema = z.strictObject({
  derived: z
    .array(
      z.strictObject({
        label: labelSchema,
        periods: z.int().positive().max(MAX_PERIODS),
        row: identifierSchema,
      }),
    )
    .max(MAX_ROWS)
    .optional(),
  rows: uniqueIdsSchema(rowSchema, { max: MAX_ROWS, min: 2 }),
  total: amount,
  unit: z
    .string()
    .regex(/^(?:number|[A-Z]{3})$/u)
    .describe("number or a three-letter currency code"),
});

type Fields = z.output<typeof fieldsSchema>;
type Row = Fields["rows"][number];

function fits(row: Row, value: number) {
  if (!row.edit) {
    return value === row.initial;
  }

  const { min, max, step } = row.edit;

  return (
    value >= min &&
    value <= max &&
    cents(value) / SCALE === value &&
    (cents(value) - cents(min)) % cents(step) === 0
  );
}

function validRow(row: Row) {
  if (!row.edit) {
    return true;
  }

  const { min, max, step } = row.edit;

  return (
    max > min &&
    step > 0 &&
    cents(max) - cents(min) <= MAX_STEPS * cents(step) &&
    fits(row, max) &&
    fits(row, row.initial)
  );
}

function remainder(fields: Fields) {
  return cents(fields.total) - fields.rows.reduce((sum, row) => sum + cents(row.initial), 0);
}

function reachable(fields: Fields) {
  const edits = fields.rows.flatMap((row) => row.edit ?? []);
  const minimum = fields.rows.reduce((sum, row) => sum + cents(row.edit?.min ?? row.initial), 0);
  const goal = cents(fields.total) - minimum;
  const totals = new Set([0]);

  for (const edit of edits) {
    const span = cents(edit.max) - cents(edit.min);
    const increment = cents(edit.step);

    const previous = [...totals];

    for (const total of previous) {
      for (let delta = increment; delta <= span && total + delta <= goal; delta += increment) {
        totals.add(total + delta);
      }
    }

    if (totals.has(goal)) {
      return true;
    }

    if (totals.size > MAX_TOTALS) {
      return false;
    }
  }

  return false;
}

const MAX_TOTALS = 10_000;

function sheetIssues(fields: Fields) {
  if (!fields.rows.every(validRow)) {
    return [
      issue(
        "inconsistentFields",
        "fields.rows",
        "Give editable rows positive steps, at most 100 moves and reachable starting and maximum amounts.",
      ),
    ];
  }

  return [
    ...(fields.derived ?? [])
      .filter((line) => !fields.rows.some((row) => row.id === line.row))
      .map((line) => issue("inconsistentFields", "fields.derived", `Unknown row ${line.row}`)),
    fields.rows.filter((row) => row.edit).length < 2 &&
      issue(
        "missingInteraction",
        "fields.rows",
        "Let the learner choose between at least two rows.",
      ),
    remainder(fields) <= 0 && issue("missingInteraction", "fields.total", "Start below the total."),
    !reachable(fields) &&
      issue("answerMismatch", "fields.total", "The row controls must reach the total exactly."),
  ].filter((item) => item !== false);
}

function readSheet(fields: Fields, inputs: Readonly<Record<string, number>>) {
  const editable = fields.rows.filter((row) => row.edit);

  if (
    editable.length !== Object.keys(inputs).length ||
    !editable.every(
      (row) => Object.hasOwn(inputs, row.id) && fits(row, inputs[row.id] ?? Number.NaN),
    )
  ) {
    return null;
  }

  const amounts = fields.rows.map((row) => ({
    name: row.id,
    value: row.edit ? (inputs[row.id] ?? 0) : row.initial,
  }));

  const total = amounts.reduce((sum, item) => sum + cents(item.value), 0);
  const byId = new Map(amounts.map((item) => [item.name, item.value]));

  const derived = (fields.derived ?? []).map((line) => ({
    label: line.label,
    value: (cents(byId.get(line.row) ?? 0) * line.periods) / SCALE,
  }));

  return {
    complete: total === cents(fields.total),
    readings: {
      amounts,
      derived,
      kind: "sheet" as const,
      remainder: (cents(fields.total) - total) / SCALE,
      total: total / SCALE,
      unit: fields.unit,
    },
    valid: total <= cents(fields.total),
  };
}

export const sheetTemplate = defineActivityTemplate({
  checks: ["explore"],
  description:
    "Build a plan by adjusting amounts across rows until a total is allocated. Start below the total. Keep commitments fixed and let the learner decide where to put the remainder, with multiple editable rows for trade-offs. Give every row an initial amount and editable rows a min, max and step in edit. Use explore with at least two editable rows. Any split that spends the total works. For one missing amount use a math check instead. A derived line multiplies one row by a number of periods.",
  fields: fieldsSchema,
  id: "sheet",
  needsData: false,
  presentation: {
    exercise:
      "The opening. Then one screen: the prompt over the rows, the controls of the ones to decide and what's left of the total, live.",
    result: "The amounts chosen and what follows from them, with the explanation.",
  },
  read: readSheet,
  requiresPractice: true,
  verify: sheetIssues,
});
