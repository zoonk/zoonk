import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { itemImageSchema } from "../../library/items/item-image";
import { defineSchoolRead } from "../access/define-school-capability";
import { shaped } from "../access/shaped";
import { showWithAnswer } from "../tests/show-asked";
import { copyBankQuestions } from "./practice-questions";

const MOST_SEEN = 20;

const choiceSchema = z
  .object({
    isRight: z.boolean(),
    /** What a child who doesn't read yet touches. */
    picture: itemImageSchema.nullable(),
    /** Null for true and false, whose words are the app's. */
    text: z.string().nullable(),
  })
  .meta({ id: "PracticeChoice" });

/** What a practice would ask, with its answers, for whoever is about to give it. */
export const seePracticeQuestions = defineSchoolRead({
  area: "work",
  forChangers: true,
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    itemIds: z.array(uuidSchema()).min(1).max(MOST_SEEN),
  }),
  isOnPhone: true,
  load: ({ itemIds }) => copyBankQuestions(itemIds),
  name: "seePracticeQuestions",
  needsLessons: true,
  output: z.array(
    z
      .object({
        audioUrl: z.string().nullable(),
        choices: z.array(choiceSchema),
        itemId: z.string(),
        language: z.string(),
        support: shaped("QuestionSupport"),
        text: z.string(),
      })
      .meta({ id: "PracticeQuestionWithAnswer" }),
  ),
  run: async ({ loaded }) => loaded.map(({ question }) => showWithAnswer(question)),
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
