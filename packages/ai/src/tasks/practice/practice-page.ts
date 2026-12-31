import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";

const SHORT_LINE = 40;

/** What the other person hides and accepts changes each time, so nobody learns the answer by heart. */
const practiceSecretSchema = z.object({
  cues: z.array(z.object({ moment: z.string(), reply: z.string() })),
  hides: z.string(),
  limit: z.string(),
});

/** Who is drawn by hand: the people of our own practices, by the practice's id. Never take one out. */
export const PRACTICE_FACES = [
  "first-call",
  "hard-feedback",
  "no-to-a-raise",
  "refund-after-45-days",
  "sofa-arrived-torn",
  "strangers-address",
  "told-about-harassment",
  "too-expensive",
] as const;

export type PracticeFaceName = (typeof PRACTICE_FACES)[number];

/** What somebody could say of them at a glance. Our code draws them from it, and picks what it doesn't say. */
const practiceLookSchema = z.object({
  beard: z.boolean(),
  glasses: z.boolean(),
  hair: z.enum(["bald", "bun", "curly", "long", "medium", "ponytail", "short", "wavy"]).nullable(),
  hairColor: z.enum(["black", "blond", "brown", "gray", "red", "white"]).nullable(),
});

export type PracticeLook = z.infer<typeof practiceLookSchema>;

const writtenPersonSchema = z.object({
  about: aimForCharacters(z.string(), SHORT_LINE),
  age: z.int().nullable(),
  gender: z.enum(["man", "woman"]),
  look: practiceLookSchema,
  name: z.string(),
  relation: aimForCharacters(z.string(), SHORT_LINE),
});

/** Whoever practices sees all of it: what they hide and accept is never in here. */
export const practicePersonSchema = writtenPersonSchema
  .partial({ look: true })
  .extend({ face: z.enum(PRACTICE_FACES).optional() });

export type PracticePerson = z.infer<typeof practicePersonSchema>;

export const practicePageSchema = z.object({
  goals: z.array(aimForCharacters(z.string(), SHORT_LINE)).length(3),
  /** Whether the right answer is behind a question, so whoever offers everything without asking doesn't win. */
  needsAsking: z.boolean().default(true),
  offer: z.string(),
  opening: z.string(),
  person: practicePersonSchema,
  secrets: z.array(practiceSecretSchema).min(1),
  starts: z.enum(["listening", "annoyed"]),
  story: z.string(),
  title: aimForCharacters(z.string(), SHORT_LINE),
  wants: z.string(),
  worse: z.array(z.string()),
});

export const writtenPracticePageSchema = practicePageSchema
  .omit({ needsAsking: true })
  .extend({ person: writtenPersonSchema });

export type PracticePage = z.infer<typeof practicePageSchema>;

export const practiceSceneSchema = practicePageSchema
  .omit({ secrets: true })
  .extend(practiceSecretSchema.shape);

export type PracticeScene = z.infer<typeof practiceSceneSchema>;
