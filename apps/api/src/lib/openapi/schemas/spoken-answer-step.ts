import { z } from "zod";
import { serializedStepSchema, wordBankOptionSchema } from "./language-exercise";

/** What a spoken screen adds to its content: the ways to answer it. */
export const spokenAnswerShape = {
  fromMemory: z
    .object({
      tiles: z
        .array(wordBankOptionSchema)
        .meta({
          description:
            '"I can\'t talk now": the bank to build the same line from instead; answer it with a `reading` answer',
        }),
    })
    .optional()
    .meta({
      description:
        "Set when the learner has already met the whole line: the screen shows its `translation` and keeps `targetText`, `romanization` and the recording covered until they ask to see them, which the recording then says with `usedHelp`. Absent when the line is shown",
    }),
  listening: serializedStepSchema
    .nullable()
    .meta({
      description:
        '"I can\'t talk now": the same sentence as a listening exercise to play instead; answer it with a `listening` answer. Null without a sentence behind the screen',
    }),
};
