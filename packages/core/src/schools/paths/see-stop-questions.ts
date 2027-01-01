import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { listQuestionTexts } from "../work/given-rows";
import { copyBankQuestions } from "../work/practice-questions";
import { toJson } from "../work/to-json";

const MOST_SEEN = 20;

/** What a practice would ask, for whoever is about to give it. It says nothing of which answer is right. */
export const seeStopQuestions = defineSchoolRead({
  area: "work",
  forChangers: true,
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    itemIds: z.array(uuidSchema()).min(1).max(MOST_SEEN),
  }),
  isOnPhone: true,
  load: ({ itemIds }) => copyBankQuestions(itemIds),
  name: "seeStopQuestions",
  needsLessons: true,
  output: z.array(
    z
      .object({
        id: z.string(),
        /** Empty for one that's answered with a number or an order. */
        options: z.array(z.string()),
        text: z.string(),
      })
      .meta({ id: "StopQuestion" }),
  ),
  // oxlint-disable-next-line typescript/require-await -- The bank is everyone's, and who may ask was checked before.
  run: async ({ loaded }) => {
    const questions = loaded.map(({ question }) => question);
    const texts = listQuestionTexts({ content: toJson({ questions }) });

    return questions.map((question) => ({
      id: question.id,
      options:
        question.format === "multipleChoice"
          ? question.content.options.map(({ text }) => text)
          : [],
      text: texts.get(question.id) ?? "",
    }));
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
