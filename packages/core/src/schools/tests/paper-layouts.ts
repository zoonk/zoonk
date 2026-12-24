import { z } from "zod";
import { countChoices } from "../work/question-choices";
import { type ReadTest } from "./hold-test";
import { tallyQuestion } from "./tally-test";

/** What it takes to draw one row or box of a sheet, to read it, and to say how it went at once. */
const rowSchema = z
  .object({
    /** How many bubbles. None for one answered in writing. */
    choices: z.int(),
    /** Answered with a number, which needs less room than words. */
    isNumber: z.boolean(),
    questionId: z.string(),
    /** The right bubble, from the first. Null for writing, or when the key was wrong. */
    right: z.int().nullable(),
  })
  .meta({ id: "SheetRow" });

/** By version, in the order each one asks. */
export const layoutsSchema = z.record(z.string(), z.array(rowSchema));

export type TestLayouts = z.output<typeof layoutsSchema>;

/** Whoever prints a sheet and whoever reads it work from the same rows. */
export function toLayouts({ content: { questions, versions } }: ReadTest): TestLayouts {
  return Object.fromEntries(
    Object.entries(versions).map(([letter, asked]) => [
      letter,
      asked.flatMap(({ choices, questionId }) => {
        const question = questions.find(({ id }) => id === questionId);

        if (!question) {
          return [];
        }

        const count = countChoices(question);
        const { choices: tallied } = tallyQuestion(question, []);
        const right = choices.findIndex((index) => tallied[index]?.isRight);

        return [
          {
            choices: count,
            isNumber: question.format === "numeric",
            questionId,
            right: count === 0 || question.everyoneGetsPoints || right === -1 ? null : right,
          },
        ];
      }),
    ]),
  );
}
