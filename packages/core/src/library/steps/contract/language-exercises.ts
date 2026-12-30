import { z } from "zod";

const MAX_THREAD_LINES = 5;

const threadLineSchema = z
  .object({
    romanization: z.string().optional(),
    speaker: z.enum(["them", "you"]),
    text: z.string().min(1),
    translation: z.string().optional(),
  })
  .strict();

export const replyContentSchema = z
  .object({
    cue: z.string().min(1),
    partner: z.string().min(1),
    thread: z
      .array(threadLineSchema)
      .min(1)
      .max(MAX_THREAD_LINES)
      .refine(
        (lines) =>
          lines.at(-1)?.speaker === "them" &&
          lines.every((line, index) => line.speaker === (index % 2 === 0 ? "them" : "you")),
        "A conversation alternates speakers and ends with their line.",
      ),
  })
  .strict();

const exerciseImageSchema = z.object({ prompt: z.string(), url: z.string().optional() }).strict();

const multipleChoiceOptionSchema = z
  .object({
    feedback: z.string(),
    id: z.string(),
    isCorrect: z.boolean(),
    /** How the text is read, for a learner who can't read its script yet. */
    romanization: z.string().optional(),
    text: z.string(),
  })
  .strict();

export const multipleChoiceContentSchema = z
  .object({
    context: z.string().optional(),
    image: exerciseImageSchema.optional(),
    options: z.array(multipleChoiceOptionSchema).min(1),
    question: z.string().optional(),
  })
  .strict();

const fillBlankChoiceSchema = z.string();

export const fillBlankContentSchema = z
  .object({
    answers: z.array(fillBlankChoiceSchema).min(1),
    distractors: z.array(fillBlankChoiceSchema),
    feedback: z.string(),
    question: z.string().optional(),
    romanizations: z.record(z.string(), z.string()).nullable().optional(),
    template: z.string(),
  })
  .strict();

const matchColumnsPairSchema = z.object({ left: z.string(), right: z.string() }).strict();

export const matchColumnsContentSchema = z
  .object({ pairs: z.array(matchColumnsPairSchema).min(1), question: z.string().optional() })
  .strict();

const alphabetFormSchema = z.object({ label: z.string(), symbol: z.string() }).strict();

export const alphabetContentSchema = z
  .object({
    audioText: z.string(),
    audioUrl: z.string().nullable(),
    forms: z.array(alphabetFormSchema),
    pronunciation: z.string(),
    readingAid: z.string(),
    symbol: z.string(),
  })
  .strict();

export type ExerciseImage = z.infer<typeof exerciseImageSchema>;
export type MultipleChoiceStepContent = z.infer<typeof multipleChoiceContentSchema>;
export type FillBlankStepContent = z.infer<typeof fillBlankContentSchema>;
export type MatchColumnsStepContent = z.infer<typeof matchColumnsContentSchema>;
