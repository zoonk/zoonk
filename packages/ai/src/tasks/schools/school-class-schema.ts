import { z } from "zod";

const CLASS_STEP_KINDS = ["start", "activity", "discuss", "practice", "check"] as const;

const whole = z.number().int();
const texts = z.array(z.string());

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order, which is the order a teacher reads. */
const stepSchema = z.object({
  kind: z.enum(CLASS_STEP_KINDS),
  title: z.string(),
  minutes: whole,
  do: z.string(),
  say: z.string().nullable(),
  board: z.string().nullable(),
  watch: z.string(),
});

/** Who needs a thing. The class is the teacher's own, and what's there once. */
export const BRING_FOR = ["class", "group", "pair", "student"] as const;

/** What one of them needs, and never a total: nobody writing it knows how many students there are. */
const bringSchema = z.object({ who: z.enum(BRING_FOR), thing: z.string() });

const activitySchema = z.object({
  title: z.string(),
  /** How many work together: 1 alone, 2 in pairs. Null for the whole class at once. */
  groupSize: whole.nullable(),
  /** Who does what in one of them. */
  groups: z.string(),
  prepare: z.string().nullable(),
  steps: texts,
  question: z.string(),
  answer: z.string(),
  trouble: z.string(),
  safety: z.string().nullable(),
});

const mistakeSchema = z.object({ seen: z.string(), ask: z.string(), noticed: z.string() });
const roomChanges = z.array(z.object({ step: whole, change: z.string() }));

export const schoolClassSchema = z.object({
  title: z.string(),
  goal: z.string(),
  bring: z.array(bringSchema),
  steps: z.array(stepSchema),
  activity: activitySchema,
  mistakes: z.array(mistakeSchema),
  behind: z.string(),
  ahead: z.string(),
  rooms: z.object({ projector: roomChanges, tablets: roomChanges }),
});

/** Five minutes for a parent and their child, on the evening after the class. */
export const atHomeSchema = z.object({ do: z.string(), ask: z.string() });
export type AtHome = z.infer<typeof atHomeSchema>;

/** The class with what goes home after it, which its family reads and its teacher doesn't change. */
export const writtenClassSchema = schoolClassSchema.extend({ atHome: atHomeSchema });
export type WrittenClass = z.infer<typeof writtenClassSchema>;

const strip = z.object({ label: z.string(), parts: whole, shaded: whole });
const crossing = z.object({ column: z.number(), row: z.number() });
const gridLine = z.object({ from: crossing, to: crossing, label: z.string().nullable() });

const gridMark = z.object({
  column: whole,
  row: whole,
  text: z.string().nullable(),
  look: z.string().nullable(),
});

const figureSchema = z.union([
  z.object({ kind: z.literal("strips"), strips: z.array(strip) }),
  z.object({ kind: z.literal("table"), headers: texts, rows: z.array(texts) }),
  z.object({
    kind: z.literal("bars"),
    labels: texts,
    values: z.array(z.number()),
    unit: z.string(),
  }),
  z.object({
    kind: z.literal("grid"),
    columns: whole,
    rows: whole,
    lines: z.array(gridLine),
    marks: z.array(gridMark),
  }),
]);

const cardOption = z.object({ text: z.string(), isCorrect: z.boolean(), shows: z.string() });

const checkQuestionSchema = z.object({
  parts: z.array(whole),
  question: z.string(),
  board: z.string().nullable(),
  figure: figureSchema.nullable(),
  options: z.array(cardOption),
});

const exerciseSchema = z.object({
  parts: z.array(whole),
  text: z.string(),
  items: z.array(z.object({ text: z.string(), options: texts })),
  figure: figureSchema.nullable(),
  room: z.enum(["none", "lines", "box", "squares"]),
  answer: z.string(),
  watch: z.string().nullable(),
});

export const classQuestionsSchema = z.object({
  check: z.array(checkQuestionSchema),
  worksheet: z.object({ title: z.string(), exercises: z.array(exerciseSchema) }),
});
/* oxlint-enable eslint/sort-keys */

/** One class, ready to give in a room with a chalkboard and one phone. */
export type SchoolClass = z.infer<typeof schoolClassSchema>;
export type ClassFigure = z.infer<typeof figureSchema>;
/** The quick check the whole room answers at once, and the worksheet with its key. */
export type ClassQuestions = z.infer<typeof classQuestionsSchema>;
export type CheckQuestion = z.infer<typeof checkQuestionSchema>;
