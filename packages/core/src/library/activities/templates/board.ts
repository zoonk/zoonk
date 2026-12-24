import { z } from "zod";
import { labelSchema, optionTextSchema } from "../../steps/contract/content-schemas";
import { submittedControls } from "../activity-answer-schema";
import { defineActivityTemplate } from "../define-activity-template";
import { words } from "./_utils/practice-words";
import { issue } from "./_utils/template-helpers";

const MAX_CARDS = 6;
const MAX_DAYS = 10;
const MAX_WORK = 1000;
// Each whole unit divides exactly among any one to six active cards.
const TICKS = 60;
const work = z.int().positive().max(MAX_WORK);
const limit = z.int().positive().max(MAX_CARDS);

const columnSchema = z
  .strictObject({ active: labelSchema, done: labelSchema, waiting: labelSchema })
  .meta({ id: "BoardColumns" });

const stage = z.enum(["waiting", "active", "done"]);

const placement = z
  .strictObject({
    cards: z
      .array(
        z.strictObject({
          accepts: z
            .array(stage)
            .min(1)
            .max(2)
            .describe("Every column justified by the state. Use the column keys."),
          label: labelSchema,
          reason: optionTextSchema
            .trim()
            .min(1)
            .describe("Why that fact puts the card there. Shown after a miss."),
          state: optionTextSchema
            .trim()
            .min(1)
            .describe("One short fact about this job now. Never quote the column name."),
        }),
      )
      .min(2)
      .max(MAX_CARDS)
      .describe("Give distinct short names in mixed order. Aim for three cards."),
    columns: columnSchema,
    mode: z.literal("place"),
  })
  .meta({ id: "BoardPlacement" });

const run = z
  .strictObject({
    capacity: work.describe(
      "Work available each day, divided equally among active cards. Unused shares expire.",
    ),
    cards: z
      .array(z.strictObject({ label: labelSchema, work }))
      .min(2)
      .max(MAX_CARDS)
      .describe("Queue in start order. Use distinct short names and whole units of work."),
    columns: columnSchema,
    days: z.int().min(2).max(MAX_DAYS),
    limits: z
      .strictObject({ high: limit, low: limit })
      .describe(
        "Two different caps on active cards. Start at high. Use the card count for no limit. Each cap must yield a different finished count and leave work for the last day.",
      ),
  })
  .meta({ id: "BoardRun" });

type Fields = z.output<typeof run>;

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

function readRun(fields: Fields, inputs: Readonly<Record<string, number>>) {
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
}

function placementIssues({ cards, columns }: z.output<typeof placement>) {
  const names = Object.values(columns).map((label) => {
    const name = words(label);

    return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(name)
      ? name
      : ` ${name} `;
  });

  return [
    stage.options.some((key) => cards.every((card) => card.accepts.includes(key))) &&
      issue("missingInteraction", "fields.cards", "No single column should accept every card."),
    cards.some((card) => new Set(card.accepts).size !== card.accepts.length) &&
      issue("inconsistentFields", "fields.cards", "List each accepted column once."),
    cards.some(({ label, state }) =>
      [label, state].some((text) => names.some((name) => ` ${words(text)} `.includes(name))),
    ) &&
      issue(
        "missingInteraction",
        "fields.cards",
        "Describe each job without naming a column in its label or state.",
      ),
  ].filter((item) => item !== false);
}

export const boardTemplate = defineActivityTemplate({
  checks: ["explore", "interaction"],
  checksFor: (fields) => ("mode" in fields ? ["interaction"] : ["explore"]),
  description:
    "Build or update a three-column work board (such as Kanban) by placing real tickets under the named stages in order. For seeing or building a board, showing where work stands or moving cards as states change, use mode place and interaction. The learner picks each card then a column and can move it again. Supply the headings, never ask the learner to type or arrange them. Give short concrete status updates that require inference, no column names on cards. Accept every defensible position. No single column may fit all cards. For watching work flow over days under a limit use the other fields and explore. Compare two limits. Each morning the first waiting cards fill open slots. Work is shared equally for the day, and finished cards leave at day's end. Explain the sharing rule without predicting counts or promising a lower limit always wins.",
  expected: (fields, submitted) => {
    if (!("mode" in fields)) {
      return null;
    }

    const pairs = fields.cards.map(({ accepts }, index) => {
      const choice = submitted?.kind === "assignment" ? submitted.pairs[index] : undefined;
      return [String(index), accepts.find((key) => key === choice) ?? accepts[0] ?? ""] as const;
    });

    return { kind: "assignment", pairs: Object.fromEntries(pairs) };
  },
  fields: z.union([placement, run]),
  id: "board",
  needsData: false,
  presentation: {
    exercise:
      "Placing: the opening over the empty board. Then one screen per card: its label, its `state`, the app's “Where does it go?” and the three column names as answers. Watching: the board on day zero with one button that runs the days under the high limit, then one that runs them under the low one.",
    result:
      "Placing: the card's `reason`, after a right press and a wrong one alike. Last, the finished board with the explanation. Watching: how many finished, then the board to try.",
  },
  read: (fields, inputs) => ("mode" in fields ? null : readRun(fields, inputs)),
  readAnswer: (fields, answer) => {
    if ("mode" in fields) {
      if (
        answer.kind !== "assignment" ||
        Object.keys(answer.pairs).length !== fields.cards.length ||
        !fields.cards.every((_, index) => stage.safeParse(answer.pairs[index]).success)
      ) {
        return null;
      }

      return;
    }

    const inputs = submittedControls(answer);
    return inputs ? readRun(fields, inputs) : null;
  },
  requiresPractice: true,
  retry: (fields, answer) => {
    if ("mode" in fields) {
      return null;
    }

    const { high, low } = fields.limits;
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
  verify: (fields) => {
    const { cards, columns } = fields;

    return [
      !distinct(Object.values(columns)) &&
        issue("inconsistentFields", "fields.columns", "Give each column a distinct name."),
      !distinct(cards.map((card) => card.label)) &&
        issue("inconsistentFields", "fields.cards", "Give each card a distinct name."),
      ...("mode" in fields ? placementIssues(fields) : boardIssues(fields)),
    ].filter((item) => item !== false);
  },
});
