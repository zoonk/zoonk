import { z } from "zod";
import { labelSchema } from "../../steps/contract/content-schemas";
import { aimForItems } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { patternEnding } from "./_utils/language";
import { duplicateIssues, issue } from "./_utils/template-helpers";

const CHOICES_TARGET = 6;
const ROWS_TARGET = 8;

const patternTableFields = z
  .object({
    choices: z.array(labelSchema).min(2).describe(aimForItems(CHOICES_TARGET)),
    modelMeaning: labelSchema.optional(),
    modelWord: labelSchema,
    newMeaning: labelSchema.optional(),
    newWord: labelSchema,
    rows: z
      .array(
        z
          .object({
            answer: labelSchema,
            blank: z.boolean(),
            label: labelSchema,
            labelMeaning: labelSchema.optional(),
            model: labelSchema,
          })
          .strict(),
      )
      .min(2)
      .describe(aimForItems(ROWS_TARGET)),
  })
  .strict();

export const patternTableTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description:
    'See a full pattern for a model word, then complete it for a new word by choosing endings, like hablar to comer. Code finds each blank\'s ending from its answer (endings are written without a hyphen, like "éis"). Fills: the pattern rows, the model word, the new word, which cells are blank, the ending choices and, for a learner who reads another language, the meaning of each word and row label ("to speak", "I").',
  expected: (fields) => ({
    kind: "assignment",
    pairs: Object.fromEntries(
      fields.rows.flatMap((row, index) =>
        row.blank ? [[String(index), patternEnding(fields.choices, row.answer) ?? ""]] : [],
      ),
    ),
  }),
  fields: patternTableFields,
  id: "patternTable",
  needsData: false,
  presentation: {
    exercise:
      "The opening over the table with its blanks. Then one screen per blank: the prompt as the question and the word with each ending as an answer.",
    result: "The right form in its place. Last, the full table with the explanation.",
  },
  verify: (fields) =>
    [
      ...duplicateIssues(fields.choices, "fields.choices", "Ending"),
      !fields.rows.some((row) => row.blank) &&
        issue("missingInteraction", "fields.rows", "No cell is left for the learner to complete"),
      fields.rows.some((row) => row.blank && patternEnding(fields.choices, row.answer) === null) &&
        issue(
          "answerMismatch",
          "fields.rows",
          "A blank's answer doesn't end with any offered ending",
        ),
      fields.rows.some(
        (row) => row.blank && patternEnding(fields.choices, row.answer) === row.answer,
      ) && issue("inconsistentFields", "fields.rows", "A blank's ending can't be its whole answer"),
    ].filter((item) => item !== false),
});
