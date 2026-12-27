import { z } from "zod";
import { countedThingsSchema } from "../images/counted-things";

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what's heard comes first, then what's seen, then what's touched. */
const pictureSchema = z.object({
  prompt: z.string(),
  alt: z.string(),
  counted: countedThingsSchema.nullable(),
});

const about = { skill: z.number().int(), parts: z.array(z.number().int()) };

const seeScreen = z.object({
  kind: z.literal("see"),
  says: z.string(),
  words: z.string().nullable(),
  picture: pictureSchema,
  ...about,
});

const pickScreen = z.object({
  kind: z.literal("pick"),
  says: z.string(),
  words: z.string().nullable(),
  /** What the question is about, when that isn't only its answers. */
  picture: pictureSchema.nullable(),
  options: z.array(
    z.object({
      says: z.string(),
      picture: pictureSchema,
      isRight: z.boolean(),
      feedback: z.string(),
    }),
  ),
  ...about,
});

/** Nothing to read, write or remember has a kind here, so no writer can ask for it. */
export const heardLessonSchema = z.object({ screens: z.array(z.union([seeScreen, pickScreen])) });
/* oxlint-enable eslint/sort-keys */

/** A lesson for children who don't read yet: a voice says it, and they answer by touching a picture. */
export type HeardLesson = z.infer<typeof heardLessonSchema>;
export type HeardScreen = HeardLesson["screens"][number];
export type HeardOption = Extract<HeardScreen, { kind: "pick" }>["options"][number];
