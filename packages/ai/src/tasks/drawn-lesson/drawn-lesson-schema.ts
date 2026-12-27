import { z } from "zod";

/** As many as a question of the app takes, and as many small drawings as fit on one screen. */
const MOST_ANSWERS = 5;
const MOST_PLACES = 4;

/** Fields of a drawing's state, as its program names them. */
const stateSchema = z.record(z.string(), z.union([z.boolean(), z.number(), z.string()]));

/** Fields of what's set or what comes out, each with its value or a list of values. */
const ruleSchema = z.record(
  z.string(),
  z.union([
    z.boolean(),
    z.number(),
    z.string(),
    z.array(z.union([z.boolean(), z.number(), z.string()])),
  ]),
);

const answerSchema = z.object({ line: z.string(), word: z.string() });
const triedSchema = answerSchema.extend({ when: ruleSchema });

const drawnCaseSchema = z.object({
  after: z.string(),
  id: z.string(),
  name: z.string(),
  press: z.string(),
  start: stateSchema.optional(),
  state: stateSchema,
  text: z.string(),
  title: z.string(),
});

const drawnTrySchema = z.object({
  ask: z.string(),
  misses: z.array(triedSchema).default([]),
  only: z.array(z.string()).optional(),
  other: answerSchema.optional(),
  start: stateSchema,
  surprise: z.boolean().optional(),
  text: z.string().default(""),
  works: triedSchema,
});

/** A situation, what's asked about it and its answers, one of them right. */
export const examQuestionSchema = z.object({
  answers: z
    .array(z.object({ right: z.boolean(), text: z.string(), why: z.string() }))
    .min(2)
    .max(MOST_ANSWERS),
  ask: z.string(),
  text: z.string(),
});

const writtenQuestionSchema = z.object({
  accepted: z.array(z.string()).default([]),
  answer: z.string(),
  ask: z.string(),
  text: z.string(),
  why: z.string(),
});

const questionSchema = z.object({
  explanation: z.string(),
  places: z
    .array(z.object({ case: z.string(), text: z.string() }))
    .min(2)
    .max(MOST_PLACES),
  put: z
    .array(
      z.object({
        ask: z.string(),
        at: z.int().min(0),
        shows: z.object({ icon: z.string(), text: z.string() }),
        why: z.string(),
      }),
    )
    .min(3),
  text: z.string().default(""),
});

/** What a lesson says before anything is shown, whatever it's taught on. */
export const lessonStartShape = {
  ideas: z
    .array(z.object({ about: z.string(), icon: z.string(), label: z.string(), text: z.string() }))
    .min(3),
  opening: z.object({
    picture: z.array(z.object({ icon: z.string(), label: z.string() })).min(2),
    text: z.string(),
  }),
  title: z.string(),
  uses: z.object({
    rows: z.array(z.object({ does: z.string(), icon: z.string(), name: z.string() })).min(2),
    text: z.string(),
    title: z.string(),
  }),
};

/** The last screens of a lesson for an exam, whatever it's taught on. */
export const examEndShape = {
  questions: z.array(examQuestionSchema).optional(),
  written: z.array(writtenQuestionSchema).optional(),
};

/** What the writer returns: a whole lesson's words, each tied to the drawing's own states. */
export const drawnLessonSchema = z.object({
  ...lessonStartShape,
  ...examEndShape,
  cases: z.array(drawnCaseSchema).min(2),
  first: z.array(z.object({ state: stateSchema, text: z.string(), title: z.string() })).default([]),
  map: z.object({
    names: z
      .array(
        z.object({
          case: z.string(),
          line: z.string().default(""),
          realName: z.string().default(""),
          word: z.string(),
        }),
      )
      .min(1),
    what: z.string(),
  }),
  practice: z.array(drawnTrySchema).default([]),
  question: questionSchema.optional(),
});

export type DrawnLesson = z.infer<typeof drawnLessonSchema>;
export type DrawnTry = DrawnLesson["practice"][number];
export type DrawingRule = z.infer<typeof ruleSchema>;
