import { itemSetViewSchema } from "@zoonk/core/library/items/item-set-view";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  itemCitationSchema,
  questionEntrySchema,
  questionImageSchema,
  questionSelectSchema,
  questionUnitSchema,
  questionVisualSchema,
} from "./common";
import { lessonReplaySchema } from "./lesson-replay";
import { mistakeDrillSchema } from "./mistake-drill";

const idSchema = uuidSchema();

export const studyBlockQuestionSchema = z.object({
  answered: z
    .object({
      blank: z
        .boolean()
        .meta({
          description: "Left blank where a wrong answer cancels a right one: counts as neither",
        }),
      isCorrect: z.boolean(),
    })
    .nullable(),
  capsuleKey: z
    .string()
    .nullable()
    .meta({
      description:
        "The capsule this question belongs to. `wordMeanings` is a question made of the learner's own words and sentences, in their Review or a language practice. Null outside a capsule.",
    }),
  citation: itemCitationSchema.meta({
    description: "The passage it quotes, such as an article of law, with its dated source",
  }),
  context: z.string().nullable(),
  drill: mistakeDrillSchema
    .nullable()
    .meta({ description: "A saved mistake's drill, played the way its cause calls for" }),
  entry: questionEntrySchema
    .nullable()
    .meta({ description: "A math problem's answer box; null for other questions" }),
  format: z
    .enum(["multipleChoice", "trueFalse", "matchPairs", "numeric", "order", "typed"])
    .meta({
      description:
        "numeric: a math problem, answered with a number. Its numbers are drawn for this block, so they stay the same on every visit and change in the next block that asks it. order: put `options` in order, answered with `order`. typed: a short answer (a word, a number, a term), answered with `text`",
    }),
  image: questionImageSchema,
  itemId: idSchema.meta({
    description:
      "Identifies the question when answering the block. On a `wordMeanings` question this identifies the copy saved in the block and has no bank item for tutoring or item reports.",
  }),
  key: z
    .array(z.int().nonnegative())
    .nullable()
    .meta({
      description:
        "For a learning match, the shown right index for each left entry; null otherwise",
    }),
  left: z.array(z.string()).nullable().meta({ description: "Match pairs: the left column" }),
  mistakeId: idSchema.nullable(),
  options: z
    .array(z.string())
    .nullable()
    .meta({ description: "Multiple choice: the options. Order: the steps, shuffled" }),
  question: z.string(),
  quoted: z
    .boolean()
    .meta({
      description:
        "A real past exam question copied as printed, where its organizer allows it, with its source in `citation`",
    }),
  right: z.array(z.string()).nullable().meta({ description: "Match pairs: the right column" }),
  screen: lessonReplaySchema
    .optional()
    .meta({
      description:
        "A lesson's own screen that takes the question's place, bringing back words the learner was taught. Answer it with `POST /study-sessions/{sessionId}/blocks/{blockId}/screen-answers`, or a recording with `POST /steps/{stepId}/spoken-answers`. Either way it is this question's one answer. Absent for a question asked as it is",
    }),
  select: questionSelectSchema
    .nullable()
    .meta({ description: "Multiple choice: how many options to pick; null otherwise" }),
  set: itemSetViewSchema
    .nullable()
    .meta({
      description:
        "The passage, case, chart or recording the question shares with the set's other questions, which the block asks back to back; null for a question on its own",
    }),
  skillId: idSchema,
  unit: questionUnitSchema,
  visual: questionVisualSchema,
});
