import { z } from "zod";
import {
  explanationSchema,
  idSchema,
  labelSchema,
  optionTextSchema,
  promptSchema,
  uniqueIdsSchema,
} from "../../steps/contract/content-schemas";
import { aimForItems, unitSchema } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { issue } from "./_utils/template-helpers";

const GROUPS_TARGET = 3;
const ITEMS_TARGET = 5;

const amountsSchema = z
  .strictObject({
    bars: z.array(z.strictObject({ label: labelSchema, value: z.number() })).min(1),
    limit: z
      .strictObject({
        label: labelSchema,
        side: z
          .enum(["over", "under"])
          .describe(
            "Which bars settle the answer, marked once the learner answers: `under` when an amount has to reach the line (money for a payment), `over` when it mustn't pass it (a spending limit).",
          ),
        value: z.number(),
      })
      .describe("The amount every bar is compared with, drawn as a line across them."),
    unit: unitSchema.optional(),
  })
  .meta({ id: "CaseAmounts" });

const MIN_FACTS = 2;

/** What a case is judged by, drawn under its text. */
const evidenceShape = {
  amounts: amountsSchema
    .optional()
    .describe("For a case that compares amounts: the app draws them as bars."),
  clue: optionTextSchema
    .optional()
    .describe(
      "What settles the answer, lit once the learner answers: one fact's label, or words copied exactly from the quote or the excerpt.",
    ),
  facts: z
    .array(z.strictObject({ label: labelSchema, value: labelSchema }))
    .min(MIN_FACTS)
    .optional()
    .describe(
      "The case as a short record, a few words on each side: what each thing is (`Bought by`) and what it is here (`The shop`). Every case in the practice has the same labels in the same order.",
    ),
  quote: z
    .strictObject({
      mark: optionTextSchema
        .optional()
        .describe("The part the question is about, copied exactly, lit from the start."),
      text: promptSchema,
      title: labelSchema
        .optional()
        .describe("Whose or which text it is, when the screen has another one beside it."),
    })
    .optional()
    .describe("For a case about words or an expression: the words themselves, without formatting."),
};

const categorizeItem = z.strictObject({
  ...evidenceShape,
  groupId: idSchema,
  id: idSchema,
  misses: z.array(z.strictObject({ groupId: idSchema, text: explanationSchema })).optional(),
  name: labelSchema.optional(),
  text: optionTextSchema,
  why: explanationSchema,
});

const categorizeFields = z
  .object({
    example: z.strictObject(evidenceShape).optional(),
    excerpt: promptSchema.regex(/\S/u).optional(),
    excerptTitle: labelSchema.optional(),
    groups: uniqueIdsSchema(
      // Apps installed before practices were guided read a rule.
      z.strictObject({ id: idSchema, label: labelSchema, rule: explanationSchema.default(" ") }),
      { min: 2 },
    ),
    items: uniqueIdsSchema(categorizeItem, { min: 3 }),
  })
  .strict();

const writtenCategorize = z.strictObject({
  example: z
    .strictObject(evidenceShape)
    .optional()
    .describe("The finished case the opening tells, drawn as the learner's cases will be."),
  excerpt: promptSchema
    .regex(/\S/u)
    .optional()
    .describe("A text every case is judged against, without formatting."),
  excerptTitle: labelSchema
    .optional()
    .describe("Which text the excerpt is (`The original`), when cases quote another one."),
  groups: uniqueIdsSchema(
    z.strictObject({
      id: idSchema,
      label: labelSchema.describe("An answer to the prompt in one to three words."),
    }),
    { min: 2 },
  ).describe(aimForItems(GROUPS_TARGET)),
  items: uniqueIdsSchema(
    categorizeItem.extend({
      misses: z
        .array(z.strictObject({ groupId: idSchema, text: explanationSchema }))
        .min(1)
        .describe(
          "One per wrong answer: a sentence that points at the fact to look at again, without saying the right answer.",
        ),
      name: labelSchema.describe("The case in one to three words, for the last screen."),
      text: optionTextSchema.describe(
        "The case in one short sentence. What's drawn under it isn't said again here.",
      ),
      why: explanationSchema.describe("One sentence on why the right answer is right."),
    }),
    { min: 3 },
  ).describe(aimForItems(ITEMS_TARGET)),
});

export const categorizeTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description:
    "Judge a few cases, one per screen, by answering the same short question about each: whose is it, does it fit, does the text say so. Use it to tell apart cases that look alike, to decide what each case calls for, or to check claims against the same picture. Each case is read alone, so it carries every fact its question needs. Cases next to each other differ in the one fact that decides. Never a case that names its own answer. Fills: the question (`prompt`), its two or three short answers (`groups`), and three to five cases with why each answer is right and a line for each wrong one. Cases that compare amounts give them as `amounts` and the app draws the bars. A shared picture stays on every case when the evidence is in it.",
  expected: (fields) => ({
    kind: "assignment",
    pairs: Object.fromEntries(fields.items.map((item) => [item.id, item.groupId])),
  }),
  fields: categorizeFields,
  id: "categorize",
  needsData: false,
  presentation: {
    exercise:
      "The opening over the finished example. Then one screen per case: its text, what it's judged by, the prompt as the question and the answers as buttons. Nothing from another case is on it.",
    result:
      "Each press says why it's right, or what to look at again, and lights the clue. Last, the cases by name under their answers, with the explanation.",
  },
  readAnswer: (fields, answer) => {
    if (
      answer.kind !== "assignment" ||
      Object.keys(answer.pairs).length !== fields.items.length ||
      !fields.items.every((item) =>
        fields.groups.some((group) => group.id === answer.pairs[item.id]),
      )
    ) {
      return null;
    }
  },
  verify: (fields) => {
    const groupIds = new Set(fields.groups.map((group) => group.id));
    const used = new Set(fields.items.map((item) => item.groupId));

    return [
      fields.items.some((item) => !groupIds.has(item.groupId)) &&
        issue("inconsistentFields", "fields.items", "An item points to a group that doesn't exist"),
      fields.groups.some((group) => !used.has(group.id)) &&
        issue("inconsistentFields", "fields.groups", "Every group needs at least one item"),
    ].filter((item) => item !== false);
  },
  writtenFields: writtenCategorize,
});
