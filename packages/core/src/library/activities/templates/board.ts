import { z } from "zod";
import { labelSchema } from "../../steps/contract/content-schemas";
import { submittedControls } from "../activity-answer-schema";
import { defineActivityTemplate } from "../define-activity-template";
import { issue } from "./_utils/template-helpers";

const MAX_CARDS = 6;
const MAX_DAYS = 10;
const MAX_WORK = 1000;
// Each whole unit divides exactly among any one to six active cards.
const TICKS = 60;
const work = z.int().positive().max(MAX_WORK);
const limit = z.int().positive().max(MAX_CARDS);

const fieldsSchema = z.strictObject({
  capacity: work.describe(
    "Work available each day, divided equally among active cards. Unused shares expire.",
  ),
  cards: z
    .array(z.strictObject({ label: labelSchema, work }))
    .min(2)
    .max(MAX_CARDS)
    .describe("Queue in start order. Use distinct short names and whole units of work."),
  columns: z.strictObject({ active: labelSchema, done: labelSchema, waiting: labelSchema }),
  days: z.int().min(2).max(MAX_DAYS),
  limits: z
    .strictObject({ high: limit, low: limit })
    .describe(
      "Two different caps on active cards. Start at high. Use the card count for no limit. Each cap must yield a different finished count and leave work for the last day.",
    ),
});

type Fields = z.output<typeof fieldsSchema>;

function play(fields: Fields, cap: number, days: number) {
  const sizes = fields.cards.map((card) => card.work * TICKS);
  const remaining = [...sizes];

  for (let day = 0; day < days; day += 1) {
    const active = remaining.flatMap((left, index) => (left > 0 ? [index] : [])).slice(0, cap);

    for (const index of active) {
      remaining[index] = Math.max(
        0,
        (remaining[index] ?? 0) - (fields.capacity * TICKS) / active.length,
      );
    }
  }

  return {
    done: remaining.flatMap((left, index) => (left === 0 ? [index] : [])),
    progress: sizes.map((size, index) => (size - (remaining[index] ?? 0)) / size),
  };
}

function distinct(labels: string[]) {
  const names = labels.map((label) =>
    label.normalize("NFKC").trim().replaceAll(/\s+/gu, " ").toLowerCase(),
  );

  return !names.includes("") && new Set(names).size === names.length;
}

function boardIssues(fields: Fields) {
  const {
    cards,
    columns,
    days,
    limits: { low, high },
  } = fields;

  if (low >= high || high > cards.length) {
    return [
      issue(
        "inconsistentFields",
        "fields.limits",
        "Use low < high, with high at most the number of cards.",
      ),
    ];
  }

  return [
    !distinct(Object.values(columns)) &&
      issue("inconsistentFields", "fields.columns", "Give each column a distinct name."),
    !distinct(cards.map((card) => card.label)) &&
      issue("inconsistentFields", "fields.cards", "Give each card a distinct name."),
    [low, high].some((cap) => play(fields, cap, days - 1).done.length === cards.length) &&
      issue(
        "missingInteraction",
        "fields.days",
        "Shorten the run so work remains on the last day under both limits.",
      ),
    play(fields, low, days).done.length === play(fields, high, days).done.length &&
      issue(
        "missingInteraction",
        "fields.limits",
        "Choose limits and work sizes that change how many cards finish.",
      ),
  ].filter((item) => item !== false);
}

const boardReadings = z.strictObject({
  day: z.int(),
  kind: z.literal("board"),
  limit: z.int(),
  progress: z
    .array(z.number())
    .describe("Fraction completed per card in queue order. Zero means waiting, one means done."),
  runs: z.array(
    z.strictObject({
      done: z.array(z.int()).describe("Zero-based indexes of finished cards in queue order."),
      limit: z.int(),
    }),
  ),
});

export const boardTemplate = defineActivityTemplate({
  checks: ["explore"],
  description:
    "Watch work move over days. Follow individual cards through a board, queue or pipeline. The learner sets the limit, not the columns or card positions. Change the limit on work in progress between runs and compare what finishes with the same capacity. Use for flow through stages over time, never one-time sorting. Each morning the first waiting cards fill open slots. Work is shared equally for the day, and finished cards leave at day's end. Use explore. Explain the sharing rule and invite a comparison without predicting the counts or promising a lower limit always wins.",
  fields: fieldsSchema,
  id: "board",
  needsData: false,
  preview: true,
  read: (fields, inputs) => {
    const { day, limit: cap, previous } = inputs;
    const { low, high } = fields.limits;

    const validLimit = (value: number | undefined): value is number =>
      value === low || value === high;

    if (
      day === undefined ||
      !Number.isInteger(day) ||
      day < 0 ||
      day > fields.days ||
      !validLimit(cap) ||
      (previous !== undefined && (!validLimit(previous) || previous === cap)) ||
      Object.keys(inputs).length !== (previous === undefined ? 2 : 3)
    ) {
      return null;
    }

    const { done, progress } = play(fields, cap, day);
    const complete = day === fields.days;

    const runs = [
      ...(previous === undefined
        ? []
        : [{ done: play(fields, previous, fields.days).done, limit: previous }]),
      ...(complete ? [{ done, limit: cap }] : []),
    ];

    return {
      complete,
      readings: { day, kind: "board" as const, limit: cap, progress, runs },
      valid: true,
    };
  },
  readings: boardReadings,
  retry: ({ limits: { high, low } }, answer) => {
    const cap = submittedControls(answer)?.limit;

    if (cap !== high && cap !== low) {
      return null;
    }

    return {
      inputs: [
        { name: "day", value: 0 },
        { name: "limit", value: cap === high ? low : high },
        { name: "previous", value: cap },
      ],
      kind: "inputs",
    };
  },
  verify: boardIssues,
});
