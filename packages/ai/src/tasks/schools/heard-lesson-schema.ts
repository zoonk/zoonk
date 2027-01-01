import { z } from "zod";
import { countedThingsSchema } from "../images/counted-things";

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what's heard comes first, then what's seen, then what's touched. */
export const heardPictureRequestSchema = z.object({
  prompt: z.string(),
  alt: z.string(),
  counted: countedThingsSchema.nullable(),
});

const about = { skill: z.number().int(), parts: z.array(z.number().int()) };

const seeScreen = z.object({
  kind: z.literal("see"),
  says: z.string(),
  words: z.string().nullable(),
  picture: heardPictureRequestSchema,
  ...about,
});

const pickScreen = z.object({
  kind: z.literal("pick"),
  says: z.string(),
  words: z.string().nullable(),
  /** What the question is about, when that isn't only its answers. */
  picture: heardPictureRequestSchema.nullable(),
  options: z.array(
    z.object({
      says: z.string(),
      picture: heardPictureRequestSchema,
      isRight: z.boolean(),
      feedback: z.string(),
    }),
  ),
  /** A child who never met this lesson could be asked it. */
  standsAlone: z.boolean(),
  ...about,
});

/** Nothing to read, write or remember has a kind here, so no writer can ask for it. */
export const heardLessonSchema = z.object({ screens: z.array(z.union([seeScreen, pickScreen])) });
/* oxlint-enable eslint/sort-keys */

/** A lesson for children who don't read yet: a voice says it, and they answer by touching a picture. */
export type HeardLesson = z.infer<typeof heardLessonSchema>;
export type HeardScreen = HeardLesson["screens"][number];
export type HeardPick = Extract<HeardScreen, { kind: "pick" }>;
export type HeardOption = HeardPick["options"][number];
