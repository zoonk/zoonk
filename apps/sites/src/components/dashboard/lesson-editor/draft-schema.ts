import { StepKind } from "@zoonk/db/enums";
import { z } from "zod";

const contentSchema = z.record(z.string(), z.json());
const pictureSchema = z.object({ id: z.string(), url: z.string() }).nullable();

const screenSchema = z.object({
  content: contentSchema,
  /** The picture is one they asked us to draw, which happens as the lesson is published. */
  isDrawn: z.boolean().default(false),
  kind: z.enum(StepKind),
  picture: pictureSchema,
  /** What the screen said when they started; null for one they added. */
  was: z.object({ content: contentSchema, pictureId: z.string().nullable() }).nullable(),
});

const ideaSchema = z.object({
  from: z.int().optional(),
  key: z.string(),
  label: z.string(),
  text: z.string(),
});

const savedIdeaSchema = z.object({ label: z.string(), text: z.string() });

/** Everything someone wrote over a lesson that isn't live yet, as this device keeps it. */
export const lessonDraftSchema = z.object({
  answers: z.record(
    z.string(),
    z.object({ kind: z.enum(["answer", "buddy"]), text: z.string(), was: z.string() }),
  ),
  ideas: z.object({ list: z.array(ideaSchema), was: z.array(savedIdeaSchema) }).nullable(),
  /** Once screens come, go or move: the order they want, and the lesson's own when they changed it. */
  order: z
    .object({
      base: z.array(z.string()),
      deleted: z.record(z.string(), contentSchema),
      keys: z.array(z.string()),
    })
    .nullable(),
  questions: z.record(
    z.string(),
    z.object({
      content: contentSchema,
      isDeleted: z.boolean().default(false),
      /** Null for one they added. */
      was: contentSchema.nullable(),
    }),
  ),
  screens: z.record(z.string(), screenSchema),
});

export type LessonDraft = z.infer<typeof lessonDraftSchema>;
export type DraftIdea = z.infer<typeof ideaSchema>;
export type ScreenDraft = z.infer<typeof screenSchema>;

export const NO_DRAFT: LessonDraft = {
  answers: {},
  ideas: null,
  order: null,
  questions: {},
  screens: {},
};
