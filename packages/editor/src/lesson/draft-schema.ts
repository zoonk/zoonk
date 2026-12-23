import { StepKind } from "@zoonk/db/enums";
import { z } from "zod";

const contentSchema = z.record(z.string(), z.json());

const besideSchema = z.object({
  example: z.string().nullable(),
  hasIcon: z.boolean(),
  source: z.object({ id: z.string(), page: z.int().nullable() }).nullable(),
  underline: z.string().nullable(),
});

const pictureSchema = z.object({ id: z.string(), url: z.string() }).nullable();

/** What a screen says and shows. */
const saidSchema = z.object({
  beside: besideSchema,
  content: contentSchema,
  pictureId: z.string().nullable(),
});

const screenSchema = z.object({
  /** Its frame, underline, icon and source. */
  beside: besideSchema,
  content: contentSchema,
  /** The picture is one they asked us to draw, which happens as the lesson is published. */
  isDrawn: z.boolean().default(false),
  kind: z.enum(StepKind),
  picture: pictureSchema,
  /** What one they added said as they pressed Publish, which can be live without them hearing of it. */
  sent: saidSchema.nullable().default(null),
  /** What the source they picked is called. */
  sourceTitle: z.string().nullable(),
  /** What the screen said when they started; null for one they added. */
  was: saidSchema.nullable(),
});

const ideaSchema = z.object({
  about: z.string(),
  from: z.int().optional(),
  key: z.string(),
  label: z.string(),
  text: z.string(),
});

const savedIdeaSchema = z.object({
  about: z.string().nullable(),
  label: z.string(),
  text: z.string(),
});

const askedSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("answer"), words: z.string() }),
  z.object({ kind: z.literal("buddy"), suggestion: z.enum(["simpler", "deeper", "example"]) }),
]);

const seenAnswersSchema = z.array(z.object({ asked: askedSchema, text: z.string() }));

const answerSchema = z.object({
  asked: askedSchema,
  /** The screen or the practice question it's on. */
  placeId: z.string(),
  /** Blank takes it out. */
  text: z.string(),
  /** Null for one they added. */
  was: z.string().nullable(),
});

/** Everything someone wrote over a lesson that isn't live yet, as this device keeps it. */
export const lessonDraftSchema = z.object({
  answers: z.record(z.string(), answerSchema),
  deletedDrawings: z.array(z.string()),
  ideas: z.object({ list: z.array(ideaSchema), was: z.array(savedIdeaSchema) }).nullable(),
  /** Once screens come, go or move: the order they want, and the lesson's own when they changed it. */
  order: z
    .object({
      base: z.array(z.string()),
      /** All they saw of each screen they deleted. */
      deleted: z.record(z.string(), saidSchema.extend({ answers: seenAnswersSchema })),
      keys: z.array(z.string()),
    })
    .nullable(),
  questions: z.record(
    z.string(),
    z.object({
      content: contentSchema,
      isDeleted: z.boolean().default(false),
      /** What one they added said as they pressed Publish. */
      sent: contentSchema.nullable().default(null),
      /** Null for one they added. */
      was: contentSchema.nullable(),
      /** The explanations they saw on one they deleted. */
      wasAnswers: seenAnswersSchema.default([]),
    }),
  ),
  /** Names their press until they hear what came of it or write more, so it goes live once. */
  requestKey: z.string().nullable().default(null),
  screens: z.record(z.string(), screenSchema),
  topics: z.record(z.string(), z.object({ text: z.string(), was: z.string() })),
});

export type LessonDraft = z.infer<typeof lessonDraftSchema>;
export type AnswerDraft = z.infer<typeof answerSchema>;
export type DraftIdea = z.infer<typeof ideaSchema>;
export type ScreenDraft = z.infer<typeof screenSchema>;

export const NO_DRAFT: LessonDraft = {
  answers: {},
  deletedDrawings: [],
  ideas: null,
  order: null,
  questions: {},
  requestKey: null,
  screens: {},
  topics: {},
};
