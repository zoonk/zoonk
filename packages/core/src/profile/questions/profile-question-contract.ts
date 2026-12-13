import {
  AddressForm,
  LearnerConditionKind,
  LearningNeed,
  type ProfileQuestion,
} from "@zoonk/db/enums";
import { z } from "zod";
import { MAX_MEMORY_STATEMENT_LENGTH } from "../../memory/memory-limits";
import { normalizeProfileFavorites } from "./profile-favorites";
import { PROFILE_OPTION_IDS } from "./profile-option-ids";
import {
  MAX_CONDITION_NOTE_LENGTH,
  MAX_PROFILE_FAVORITES_LENGTH,
  MAX_PROFILE_JOB_LENGTH,
  MAX_PROFILE_SUBJECT_LENGTH,
  MAX_PROFILE_TOOL_PICKS,
  PROFILE_QUESTIONS,
} from "./profile-question-rules";

export const profileQuestionSchema = z
  .enum(PROFILE_QUESTIONS)
  .meta({ description: "The optional question about the learner", id: "ProfileQuestion" });

const declined = z
  .boolean()
  .default(false)
  .meta({ description: "Declines this question and removes its saved answer" });

const optionalText = (limit: number, description: string) =>
  z.string().trim().max(limit).nullable().default(null).meta({ description });

const picksAnswer = <T extends z.ZodType<string>>(optionId: T) =>
  z
    .object({
      declined,
      favorites: z
        .string()
        .overwrite(normalizeProfileFavorites)
        .max(MAX_PROFILE_FAVORITES_LENGTH)
        .default("")
        .meta({
          description:
            "Favorites separated by commas, semicolons or line breaks; at most 120 characters",
        }),
      picks: z.array(optionId).default([]).meta({ description: "Distinct option ids" }),
    })
    .strict();

const studySchema = z
  .object({
    field: z
      .enum(PROFILE_OPTION_IDS.studies)
      .meta({ description: "Field studied, past or present" }),
    subject: optionalText(MAX_PROFILE_SUBJECT_LENGTH, "Course or subject; required for other"),
  })
  .strict();

const conditionSchema = z
  .object({
    condition: z
      .enum(LearnerConditionKind)
      .meta({ description: "Condition the learner consents to save" }),
    note: optionalText(
      MAX_CONDITION_NOTE_LENGTH,
      "Own words for other; omitted for every other condition",
    ),
  })
  .strict();

export const profileAnswerInputSchema = z
  .discriminatedUnion("question", [
    z
      .object({
        answer: z
          .object({
            declined,
            job: optionalText(MAX_PROFILE_JOB_LENGTH, "Current job, at most 80 characters"),
            status: z
              .enum(PROFILE_OPTION_IDS.work)
              .nullable()
              .default(null)
              .meta({ description: "The learner's current work or study status" }),
          })
          .strict(),
        question: z.literal("work"),
      })
      .strict(),
    z
      .object({
        answer: picksAnswer(z.string()).extend({
          picks: z
            .array(z.string().trim().min(1).max(MAX_PROFILE_FAVORITES_LENGTH))
            .max(MAX_PROFILE_TOOL_PICKS)
            .default([])
            .meta({ description: "Distinct tool names or general tool option ids" }),
        }),
        question: z.literal("tools"),
      })
      .strict(),
    z
      .object({
        answer: z
          .object({
            declined,
            studies: z.array(studySchema).default([]).meta({ description: "Distinct fields" }),
          })
          .strict(),
        question: z.literal("studies"),
      })
      .strict(),
    z
      .object({
        answer: picksAnswer(z.enum(PROFILE_OPTION_IDS.watch)),
        question: z.literal("watch"),
      })
      .strict(),
    z
      .object({
        answer: picksAnswer(z.enum(PROFILE_OPTION_IDS.listen)),
        question: z.literal("listen"),
      })
      .strict(),
    z
      .object({ answer: picksAnswer(z.enum(PROFILE_OPTION_IDS.play)), question: z.literal("play") })
      .strict(),
    z
      .object({ answer: picksAnswer(z.enum(PROFILE_OPTION_IDS.read)), question: z.literal("read") })
      .strict(),
    z
      .object({
        answer: picksAnswer(z.enum(PROFILE_OPTION_IDS.activities)),
        question: z.literal("activities"),
      })
      .strict(),
    z
      .object({
        answer: z
          .object({
            conditions: z
              .array(conditionSchema)
              .default([])
              .meta({
                description: "The consented set, replacing every previously saved condition",
              }),
            consented: z
              .boolean()
              .default(false)
              .meta({
                description:
                  "Explicit consent to store these conditions under this question version",
              }),
            declined,
          })
          .strict(),
        question: z.literal("conditions"),
      })
      .strict(),
    z
      .object({
        answer: z
          .object({
            declined,
            needs: z
              .array(z.enum(LearningNeed))
              .default([])
              .meta({ description: "Learning supports, replacing the saved set" }),
            note: optionalText(
              MAX_MEMORY_STATEMENT_LENGTH,
              "Own words for the tutor, up to 300 characters; stored only with memory enabled",
            ),
            soundEffects: z
              .boolean()
              .optional()
              .meta({
                description:
                  "Whether reward sound effects are enabled; omission leaves the setting unchanged",
              }),
          })
          .strict(),
        question: z.literal("learningSupport"),
      })
      .strict(),
    z
      .object({
        answer: z
          .object({
            declined,
            form: z
              .enum(AddressForm)
              .nullable()
              .default(null)
              .meta({
                description:
                  "How words about the learner agree in languages that mark gender; required unless declined",
              }),
          })
          .strict(),
        question: z.literal("addressForm"),
      })
      .strict(),
  ])
  .meta({
    description: "A complete replacement for one optional profile answer",
    id: "ProfileAnswerInput",
  });

export type ProfileAnswerInput = z.infer<typeof profileAnswerInputSchema>;
export type ProfileQuestionView = {
  id: ProfileQuestion;
  version: number;
  status: "answered" | "declined" | null;
  options: { id: string; label: string; description: string | null }[];
  saved: { picks: string[]; text: string; studies: { field: string; subject: string | null }[] };
};
export type ProfileQuestionsView = { memoryEnabled: boolean; questions: ProfileQuestionView[] };
