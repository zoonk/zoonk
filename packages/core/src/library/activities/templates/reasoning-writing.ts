import { z } from "zod";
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

const PAIRS_TARGET = 6;
const CANDIDATES_TARGET = 4;
const STEPS_TARGET = 6;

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
    "Say which partner goes with each item, one item at a time, such as what a word means or which tool does a job. Every item has one right partner. Fills: the pairs, each with a why.",
  expected: (fields) => ({
    kind: "assignment",
    pairs: Object.fromEntries(fields.pairs.map((pair) => [pair.id, pair.id])),
  }),
  fields: matchPairsFields,
  id: "matchPairs",
  needsData: false,
  presentation: {
    exercise:
      "The opening over the first pair, already matched. Then one screen per other pair: its left side, the prompt as the question and three right sides as answers.",
    result:
      "The pair's why. A wrong press shows what that answer goes with. Last, every pair with the explanation.",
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
    exercise:
      "The opening over the claim. Then the claim, the app's “Which quote shows this?” and every quote to press. Then “Why does it show this?” and every reason to press.",
    result:
      "The quote's or the reason's `why`. Last, the claim with its proof and its reason, and the explanation.",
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
    exercise:
      "The opening. Then the problem, the prompt as the question and the numbered steps to press.",
    result:
      "Why that step is wrong, with the correction under it. Pressing any other step says it's right. Last, the steps with the explanation.",
  },
  verify: (fields) => findErrorIssues(fields),
});
