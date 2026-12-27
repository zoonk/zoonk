import { isSameList } from "@zoonk/utils/same-list";
import { z } from "zod";
import { drawnBoardSchema } from "../../drawings/drawn-contract";
import {
  explanationSchema,
  idSchema,
  labelSchema,
  optionTextSchema,
  promptSchema,
  uniqueIdsSchema,
} from "../../steps/contract/content-schemas";
import { aimForItems, expressionSchema } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { duplicateIssues, evaluateOrNull, isClose, issue } from "./_utils/template-helpers";

const GROUPS_TARGET = 4;
const ITEMS_TARGET = 10;
const PAIRS_TARGET = 6;
const CANDIDATES_TARGET = 4;
const STEPS_TARGET = 6;

const categorizeFields = z
  .object({
    /** With it, each item is answered at once, one tap at a time, so nothing about it is private. */
    drawn: drawnBoardSchema.optional(),
    excerpt: promptSchema.regex(/\S/u).optional(),
    groups: uniqueIdsSchema(
      z.object({ id: idSchema, label: labelSchema, rule: explanationSchema }).strict(),
      { min: 2 },
    ).describe(aimForItems(GROUPS_TARGET)),
    items: uniqueIdsSchema(
      z
        .object({ groupId: idSchema, id: idSchema, text: optionTextSchema, why: explanationSchema })
        .strict(),
      { min: 3 },
    ).describe(aimForItems(ITEMS_TARGET)),
  })
  .strict();

/** A drawn lesson's board is filled by core, so no writer is offered its drawing. */
const writtenCategorizeFields: z.ZodType<z.output<typeof categorizeFields>> = categorizeFields.omit(
  { drawn: true },
);

function drawsWholeBoard({
  drawn,
  groups,
  items,
}: Required<Pick<z.output<typeof categorizeFields>, "drawn" | "groups" | "items">>): boolean {
  return (
    isSameList(
      groups.map(({ id }) => id),
      drawn.endings.map(({ groupId }) => groupId),
    ) &&
    isSameList(
      items.map(({ id }) => id),
      drawn.asks.map(({ itemId }) => itemId),
    )
  );
}

export const categorizeTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description:
    "Sort short text cards (no pictures or cutouts) into named groups, including two contrasting types or the different roles parts play in one example. For decisions, sort whole cases by the action each calls for. Give evidence without naming the group. A shared picture or optional read-only excerpt can supply the evidence for all decisions. Vary cases so each essential detail changes a placement. Test whether a single repeated fragment or counting tokens sorts every card without applying the rule. Require an actual shortcut that works on the whole set before rejecting it. Make each destination label sufficient on its own. Never put a necessary fact only in a group rule. Each item belongs unambiguously to one group. Fills: group names and rules, items with their right group and why each belongs.",
  expected: (fields) => ({
    kind: "assignment",
    pairs: Object.fromEntries(fields.items.map((item) => [item.id, item.groupId])),
  }),
  fields: categorizeFields,
  id: "categorize",
  needsData: false,
  presentation: {
    exercise:
      "Shared picture or excerpt above one card at a time. The bridge previews a card. During sorting only destination labels and prior placements appear, never rules. Submit a group for every card.",
    result: "Placements, corrections and reasons. Rules are for review only.",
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
      fields.drawn &&
        !drawsWholeBoard({ ...fields, drawn: fields.drawn }) &&
        issue(
          "inconsistentFields",
          "fields.drawn",
          "Every group and item is drawn, and only those",
        ),
    ].filter((item) => item !== false && item !== undefined);
  },
  writtenFields: writtenCategorizeFields,
});

const matchPairsFields = z
  .object({
    // Shipped players require this list; generated clients also decode cards cached from older servers.
    distractors: z
      .array(
        z
          .object({
            side: z.enum(["left", "right"]),
            text: optionTextSchema,
            why: explanationSchema,
          })
          .strict(),
      )
      .overwrite(() => [])
      .max(0)
      .default([]),
    pairs: uniqueIdsSchema(
      z
        .object({
          id: idSchema,
          left: optionTextSchema,
          right: optionTextSchema,
          why: explanationSchema.optional(),
        })
        .strict(),
      { min: 2 },
    ).describe(aimForItems(PAIRS_TARGET)),
  })
  .strict();

export const matchPairsTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description:
    "Match each left item to its one right partner, such as a word and its meaning. Every card belongs to exactly one pair. Fills: the pairs and a why for each likely mix-up.",
  expected: (fields) => ({
    kind: "assignment",
    pairs: Object.fromEntries(fields.pairs.map((pair) => [pair.id, pair.id])),
  }),
  fields: matchPairsFields,
  id: "matchPairs",
  needsData: false,
  presentation: {
    exercise: "Two unpaired sets of texts, with the partners shuffled.",
    result: "Pair matches and corrections.",
  },
  verify: (fields) => [
    ...duplicateIssues(
      fields.pairs.map((pair) => pair.left),
      "fields.pairs",
      "Left item",
    ),
    ...duplicateIssues(
      fields.pairs.map((pair) => pair.right),
      "fields.pairs",
      "Right item",
    ),
  ],
});

const candidateShape = { id: idSchema, isStrong: z.boolean(), why: explanationSchema };

const argumentFields = z
  .object({
    claim: optionTextSchema,
    evidence: uniqueIdsSchema(
      z.object({ ...candidateShape, citation: labelSchema, quote: optionTextSchema }).strict(),
      { min: 2 },
    ).describe(aimForItems(CANDIDATES_TARGET)),
    reasoning: uniqueIdsSchema(z.object({ ...candidateShape, text: optionTextSchema }).strict(), {
      min: 2,
    }).describe(aimForItems(CANDIDATES_TARGET)),
  })
  .strict();

export const argumentBuilderTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description:
    "Build an argument from a claim, evidence and reasoning, and see why a quote must support the claim. Exactly one evidence and one reasoning option are strong. Fills: the claim, candidate quotes with citations, reasoning options and why each is strong or weak.",
  expected: (fields) => ({
    ids: [...fields.evidence, ...fields.reasoning]
      .filter((item) => item.isStrong)
      .map((item) => item.id),
    kind: "selection",
  }),
  fields: argumentFields,
  id: "argumentBuilder",
  needsData: false,
  presentation: {
    exercise: "Claim and unselected evidence and reasoning options with citations.",
    result: "Strength and why for the selections.",
  },
  verify: (fields) =>
    [
      fields.evidence.filter((item) => item.isStrong).length !== 1 &&
        issue("inconsistentFields", "fields.evidence", "Exactly one quote must be strong"),
      fields.reasoning.filter((item) => item.isStrong).length !== 1 &&
        issue("inconsistentFields", "fields.reasoning", "Exactly one reasoning must be strong"),
    ].filter((item) => item !== false),
});

const findErrorFields = z
  .object({
    author: z.literal("ai").optional(),
    correction: explanationSchema,
    errorStepId: idSchema,
    problem: promptSchema,
    steps: uniqueIdsSchema(
      z
        .object({
          expression: expressionSchema.optional(),
          id: idSchema,
          result: z.number().optional(),
          text: optionTextSchema,
        })
        .strict(),
      { min: 3 },
    ).describe(aimForItems(STEPS_TARGET)),
    why: explanationSchema,
  })
  .strict();

type FindErrorFields = z.output<typeof findErrorFields>;

function wrongMathSteps(fields: FindErrorFields): string[] {
  return fields.steps.flatMap((step) => {
    if (step.expression === undefined || step.result === undefined) {
      return [];
    }

    const computed = evaluateOrNull(step.expression);
    return computed !== null && isClose(computed, step.result) ? [] : [step.id];
  });
}

function findErrorIssues(fields: FindErrorFields) {
  const withMath = fields.steps.filter(
    (step) => step.expression !== undefined || step.result !== undefined,
  );

  const wrong = wrongMathSteps(fields);

  return [
    !fields.steps.some((step) => step.id === fields.errorStepId) &&
      issue("inconsistentFields", "fields.errorStepId", "The wrong step isn't in the list"),
    // Writers tend to put the error in the conclusion, teaching learners to check only the last line.
    fields.steps.at(-1)?.id === fields.errorStepId &&
      issue(
        "inconsistentFields",
        "fields.errorStepId",
        "The mistake is in the last step; make it in an earlier step the conclusion builds on",
      ),
    withMath.some((step) => step.expression === undefined || step.result === undefined) &&
      issue(
        "inconsistentFields",
        "fields.steps",
        "A math step needs both an expression and a result",
      ),
    withMath.length > 0 &&
      (wrong.length !== 1 || wrong[0] !== fields.errorStepId) &&
      issue("answerMismatch", "fields.errorStepId", "The math shows a different wrong step"),
  ].filter((item) => item !== false);
}

export const findErrorTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description:
    'Mark the first faulty step in a chain of reasoning, like a price change that looks symmetric but isn\'t. Steps with math give an expression and the result they claim; code finds the one whose result is wrong. Set author to "ai" for "Spot the AI\'s mistake": the steps are an AI assistant\'s answer to the problem, with one plausible mistake to catch. The wrong step is never the last one: later steps build on it, so the conclusion comes out wrong because of it. Fills: the worked steps, which one is wrong, why and the corrected step.',
  expected: (fields) => ({ ids: [fields.errorStepId], kind: "selection" }),
  fields: findErrorFields,
  id: "findError",
  needsData: false,
  presentation: {
    exercise: "The problem over the ordered steps. Tapping a step answers.",
    result: "Error location, why and correction.",
  },
  verify: (fields) => findErrorIssues(fields),
});
