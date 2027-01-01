import { z } from "zod";

/** As many as a question of the app takes, and as many small drawings as fit on one screen. */
const MOST_ANSWERS = 5;
const MOST_PLACES = 4;

/** Words a screen can't do without. An empty one would leave a screen no app can read. */
export const saidSchema = z.string().trim().min(1);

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

const answerSchema = z.object({ line: saidSchema, word: saidSchema });
const triedSchema = answerSchema.extend({ when: ruleSchema });

const drawnCaseSchema = z.object({
  after: saidSchema,
  id: saidSchema,
  name: saidSchema,
  press: saidSchema,
  start: stateSchema.optional(),
  state: stateSchema,
  text: saidSchema,
  title: saidSchema,
});

const drawnTrySchema = z.object({
  ask: saidSchema,
  misses: z.array(triedSchema).default([]),
  only: z.array(saidSchema).optional(),
  other: answerSchema.optional(),
  start: stateSchema,
  surprise: z.boolean().optional(),
  text: z.string().default(""),
  works: triedSchema,
});

/** A situation, what's asked about it and its answers, one of them right. */
export const examQuestionSchema = z.object({
  answers: z
    .array(z.object({ right: z.boolean(), text: saidSchema, why: saidSchema }))
    .min(2)
    .max(MOST_ANSWERS),
  ask: saidSchema,
  text: z.string().default(""),
});

const writtenQuestionSchema = z.object({
  accepted: z.array(saidSchema).default([]),
  answer: saidSchema,
  ask: saidSchema,
  text: z.string().default(""),
  why: saidSchema,
});

const questionSchema = z.object({
  explanation: saidSchema,
  places: z
    .array(z.object({ case: saidSchema, text: saidSchema }))
    .min(2)
    .max(MOST_PLACES),
  put: z
    .array(
      z.object({
        ask: saidSchema,
        at: z.int().min(0),
        shows: z.object({ icon: saidSchema, text: saidSchema }),
        why: saidSchema,
      }),
    )
    .min(3),
  text: z.string().default(""),
});

/** What a lesson says before anything is shown, whatever it's taught on. */
export const lessonStartShape = {
  ideas: z
    .array(z.object({ about: saidSchema, icon: saidSchema, label: saidSchema, text: saidSchema }))
    .min(3),
  opening: z.object({
    picture: z.array(z.object({ icon: saidSchema, label: saidSchema })).min(2),
    text: saidSchema,
  }),
  title: saidSchema,
  uses: z.object({
    rows: z.array(z.object({ does: saidSchema, icon: saidSchema, name: saidSchema })).min(2),
    text: saidSchema,
    title: saidSchema,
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
  /** What the words on its drawing say instead, by what the program writes. */
  drawn: z.record(z.string(), saidSchema).optional(),
  first: z.array(z.object({ state: stateSchema, text: saidSchema, title: saidSchema })).default([]),
  map: z.object({
    names: z
      .array(
        z.object({
          case: saidSchema,
          line: z.string().default(""),
          realName: z.string().default(""),
          word: saidSchema,
        }),
      )
      .min(1),
    what: saidSchema,
  }),
  practice: z.array(drawnTrySchema).default([]),
  question: questionSchema.optional(),
});

export type DrawnLesson = z.infer<typeof drawnLessonSchema>;
export type DrawnTry = DrawnLesson["practice"][number];
export type DrawingRule = z.infer<typeof ruleSchema>;
