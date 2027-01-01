import { z } from "zod";
import { answerTimeZoneSchema } from "../../learner/contract";

/** Only a validated replacement changes the scope. The public choice and history keep their usual shape. */
export const REPLACES_EXAM_SUBJECT = Symbol("replacesExamSubject");

const MAX_NAME_LENGTH = 300;
const MAX_PICKED_OPTIONS = 20;

export const examChoicePickSchema = z
  .object({
    group: z
      .string()
      .min(1)
      .max(MAX_NAME_LENGTH)
      .meta({ description: "The notice's name for the choice group, such as Foreign language" }),
    subjects: z
      .array(z.string().min(1).max(MAX_NAME_LENGTH))
      .min(1)
      .max(MAX_PICKED_OPTIONS)
      .meta({
        description:
          "The options the learner takes, by name: from one to the choice's `take` of its subjects, or one option's whole `fixedPick`",
      }),
  })
  .strict()
  .meta({ id: "ExamChoicePick" });

export const examChoiceInputSchema = examChoicePickSchema
  .extend({ timeZone: answerTimeZoneSchema })
  .strict()
  .meta({ id: "ExamChoiceInput" });

export type ExamChoiceInput = z.infer<typeof examChoiceInputSchema>;

export const examChoiceViewSchema = z
  .object({
    group: z.string(),
    leftOut: z
      .object({
        examPoints: z.number().int().nullable(),
        examQuestions: z.number().int().nullable(),
        name: z.string(),
        points: z.number().int().nullable(),
        questions: z.number().int().nullable(),
      })
      .meta({
        description:
          "Kept for installed clients. Only the name of the test or choice is populated. The counts are always null.",
      }),
    options: z.array(
      z.object({
        fixedPick: z
          .array(z.string())
          .nullable()
          .meta({
            description:
              "The options a candidate who takes this one takes, itself included and no other, in the notice's order: itself alone when it fills every place, or the options it's taken together with. Null when it combines with any other option, up to `take`",
          }),
        name: z.string(),
        shortName: z.string().nullable(),
      }),
    ),
    replacesOthers: z
      .boolean()
      .optional()
      .meta({
        description:
          "True when its options are different exams, such as a selection's jobs: the choices listed after it belong to the picked one, so a client asks none of them once the learner picks another",
      }),
    required: z
      .boolean()
      .meta({
        description:
          "True when the options make up the whole exam (each a whole version candidates sit one of), so the plan has nothing to study until one is picked; false when the rest of the exam can be studied while it waits",
      }),
    section: z
      .string()
      .optional()
      .meta({ description: "The exam heading shared by all the options, when there is one." }),
    subjects: z
      .array(z.string())
      .meta({
        description: "The options the learner picked, in the notice's order; empty while unpicked",
      }),
    take: z
      .number()
      .int()
      .min(1)
      .meta({
        description:
          "How many of the options each candidate takes; a pick has one to this many, or is one option's whole `fixedPick`",
      }),
    unavailable: z
      .array(z.string())
      .optional()
      .meta({
        description:
          "Previously selected options or a stated subject that could not be matched to the current exam. A subject replacement uses the original subject as the group.",
      }),
  })
  .meta({ id: "ExamChoice" });

export type ExamChoiceView = z.infer<typeof examChoiceViewSchema>;
