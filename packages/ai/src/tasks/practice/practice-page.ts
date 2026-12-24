import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";

const SHORT_LINE = 40;

/** What the other person hides and accepts changes each time, so nobody learns the answer by heart. */
const practiceSecretSchema = z.object({
  /** For a colleague who plays them. */
  cues: z.array(z.object({ moment: z.string(), reply: z.string() })),
  hides: z.string(),
  limit: z.string(),
});

const practicePersonSchema = z.object({
  about: aimForCharacters(z.string(), SHORT_LINE),
  age: z.int().nullable(),
  gender: z.enum(["man", "woman"]),
  name: z.string(),
  relation: aimForCharacters(z.string(), SHORT_LINE),
});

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

/** What a model writes. In all of them the right answer is behind a question. */
export const writtenPracticePageSchema = practicePageSchema.omit({ needsAsking: true });

export type PracticePage = z.infer<typeof practicePageSchema>;

/** The page as one practice plays it, with a single secret. */
export const practiceSceneSchema = practicePageSchema
  .omit({ secrets: true })
  .extend(practiceSecretSchema.shape);

export type PracticeScene = z.infer<typeof practiceSceneSchema>;
