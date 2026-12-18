import { z } from "zod";
import {
  explanationSchema,
  labelSchema,
  uniqueIdsSchema,
} from "../../steps/contract/content-schemas";
import { identifierSchema } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { combinations, inactiveControls } from "./_utils/combinations";
import { duplicateIssues, issue } from "./_utils/template-helpers";

const fact = z.strictObject({
  id: identifierSchema,
  initial: z.number().int().nonnegative(),
  label: labelSchema,
  options: z.array(labelSchema).min(2),
});

const condition = z.strictObject({
  fact: identifierSchema,
  oneOf: z.array(z.number().int().nonnegative()).min(1),
});

const fieldsSchema = z.strictObject({
  facts: uniqueIdsSchema(fact, { min: 1 }),
  rules: z
    .array(
      z.strictObject({
        basis: explanationSchema,
        limit: explanationSchema,
        name: labelSchema,
        source: labelSchema,
        when: z.array(condition).min(1),
      }),
    )
    .min(1),
});

type Board = z.infer<typeof fieldsSchema>;
type Values = Readonly<Record<string, number>>;

export function matchingRules(fields: Board, values: Values) {
  return fields.rules.filter((rule) =>
    rule.when.every((test) => test.oneOf.some((value) => values[test.fact] === value)),
  );
}

function boardIssues(fields: Board) {
  const choices = fields.facts.map((item) =>
    item.options.map((_, index) => [item.id, index] as const),
  );

  const rows = combinations(choices);

  if (!rows) {
    return [issue("inconsistentFields", "fields.facts", "Use at most 4096 combinations")];
  }

  const results = rows.map((row) => matchingRules(fields, Object.fromEntries(row)));
  const reached = new Set(results.flat());

  return [
    ...inactiveControls(
      fields.facts.map((item) => ({ name: item.id, values: item.options })),
      results.map(([rule]) => rule),
    ),
    ...duplicateIssues(
      fields.rules.map((rule) => rule.name),
      "fields.rules",
      "Rule",
    ),
    ...duplicateIssues(
      fields.facts.map((item) => item.label),
      "fields.facts",
      "Fact",
    ),
    ...fields.facts.flatMap((item) => duplicateIssues(item.options, "fields.facts", "Choice")),
    fields.facts.some((item) => item.initial >= item.options.length) &&
      issue("inconsistentFields", "fields.facts", "Start on a listed choice"),
    fields.rules.some((rule) =>
      rule.when.some((test) =>
        test.oneOf.some(
          (value) =>
            value >= (fields.facts.find((item) => item.id === test.fact)?.options.length ?? 0),
        ),
      ),
    ) && issue("inconsistentFields", "fields.rules", "Use listed facts and zero-based choices"),
    results.some((matched) => matched.length > 1) &&
      issue(
        "inconsistentFields",
        "fields.rules",
        "Several rules apply together. Use a reading instead",
      ),
    (reached.size !== fields.rules.length || !results.some((matched) => matched.length === 0)) &&
      issue(
        "missingInteraction",
        "fields.rules",
        "Each rule must apply somewhere and the board must also reach no match",
      ),
  ].filter((item) => item !== false);
}

export const ruleBoardTemplate = defineActivityTemplate({
  checks: ["choice"],
  choicesNeedValues: true,
  description:
    "Explore when a sentence applies by changing one fact at a time. Cite a lesson sentence verbatim in each rule's basis and name its source and limit. Each when list means all conditions hold. Choices are zero-based indices. Decline if several rules decide together. Never give a verdict. Check a fresh case with inputs for every fact and option values 1 (applies), 0 (does not).",
  family: "model",
  fields: fieldsSchema,
  id: "ruleBoard",
  needsData: false,
  value: (fields, { inputs, output }) => {
    if (
      output !== null ||
      Object.keys(inputs).length !== fields.facts.length ||
      !fields.facts.every((item) => item.options.some((_, index) => index === inputs[item.id]))
    ) {
      return null;
    }

    return Number(matchingRules(fields, inputs).length === 1);
  },
  verify: boardIssues,
});
