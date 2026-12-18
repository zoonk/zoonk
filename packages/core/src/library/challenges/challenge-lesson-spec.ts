import { type CourseLevel } from "@zoonk/db";
import { z } from "zod";
import { CHAPTER_CASE_VARIANTS } from "../steps/contract/chapter-case-content";

const challengeLessonSpecSchema = z.object({
  kind: z.literal("challenge"),
  skills: z.array(z.object({ description: z.string().nullable(), name: z.string().min(1) })).min(1),
  variant: z.enum(CHAPTER_CASE_VARIANTS),
});

export type ChallengeLessonSpec = z.infer<typeof challengeLessonSpecSchema>;

export function getChallengeVariant(level: CourseLevel): ChallengeLessonSpec["variant"] {
  return level === "overview" ? "whatIf" : "work";
}

export function parseChallengeLessonSpec(spec: unknown): ChallengeLessonSpec | null {
  const parsed = challengeLessonSpecSchema.safeParse(spec);
  return parsed.success ? parsed.data : null;
}

export const CHALLENGE_KEY_PREFIX = "challenge:";

export const CHALLENGE_LESSON_KEY_SQL_PATTERN = `(^|:)${CHALLENGE_KEY_PREFIX}[0-9a-f-]{36}$`;

const CHALLENGE_IDENTITY_PATTERN = new RegExp(CHALLENGE_LESSON_KEY_SQL_PATTERN, "u");

export function isChallengeIdentityKey(identityKey: string): boolean {
  return CHALLENGE_IDENTITY_PATTERN.test(identityKey);
}
