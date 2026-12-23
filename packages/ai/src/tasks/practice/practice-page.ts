import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";

/** What the other person hides and accepts changes each time, so nobody learns the answer by heart. */
const practiceSecretSchema = z.object({
  /** For a colleague who plays them. */
  cues: z.array(z.object({ if: z.string(), then: z.string() })),
  hides: z.string(),
  limit: z.string(),
});

const practicePersonSchema = z.object({
  about: aimForCharacters(z.string(), 40),
  age: z.int().nullable(),
  gender: z.enum(["man", "woman"]),
  name: z.string(),
  relation: aimForCharacters(z.string(), 40),
});

export const practicePageSchema = z.object({
  goals: z.array(aimForCharacters(z.string(), 40)).length(3),
  offer: z.string(),
  opening: z.string(),
  person: practicePersonSchema,
  secrets: z.array(practiceSecretSchema).min(1),
  starts: z.enum(["listening", "annoyed"]),
  story: z.string(),
  title: aimForCharacters(z.string(), 40),
  wants: z.string(),
  worse: z.array(z.string()),
});

export type PracticePage = z.infer<typeof practicePageSchema>;
export type PracticeSecret = z.infer<typeof practiceSecretSchema>;

/** The page as one practice plays it, with a single secret. */
export type PracticeScene = Omit<PracticePage, "secrets"> & PracticeSecret;
