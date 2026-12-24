import { parseJsonOrNull } from "@zoonk/utils/json";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const MAX_NEED = 200;
const MAX_TITLE = 80;
const MAX_LESSONS = 6;
const MAX_CHAPTERS = 2;

const titleSchema = z.string().trim().min(1).max(MAX_TITLE);

/** What one sentence opens, before any account. */
export const triedSchema = z.discriminatedUnion("kind", [
  /** A law's course, by its card. */
  z.strictObject({ cardId: z.string(), kind: z.literal("law") }),
  /** One of our ready conversations. */
  z.strictObject({ kind: z.literal("practice"), readyId: z.string() }),
  /** Chapters of zoonk.com's own library. */
  z.strictObject({
    chapterIds: z.array(uuidSchema()).min(1).max(MAX_CHAPTERS),
    courseId: uuidSchema(),
    kind: z.literal("library"),
    title: titleSchema,
  }),
  z.strictObject({ kind: z.literal("language"), language: z.enum(SUPPORTED_LOCALES) }),
  /** A course to write: what it would be called and its lessons, or no lessons when nobody drew them. */
  z.strictObject({
    kind: z.literal("plan"),
    lessons: z.array(titleSchema).max(MAX_LESSONS),
    title: titleSchema,
  }),
]);

export type Tried = z.infer<typeof triedSchema>;

/** What a visitor typed and what it opened, as their browser keeps it until they have a company. */
export const visitSchema = z.strictObject({
  need: z.string().trim().min(1).max(MAX_NEED),
  tried: triedSchema,
});

export type Visit = z.infer<typeof visitSchema>;

/** Theirs to send, so it's read again each time. Null for anything that isn't one. */
export function readVisit(sent: string | undefined): Visit | null {
  if (!sent) {
    return null;
  }

  const parsed = visitSchema.safeParse(parseJsonOrNull(sent));
  return parsed.success ? parsed.data : null;
}

export function toNeed(typed: string): string {
  return typed.replaceAll(/\s+/gu, " ").trim().slice(0, MAX_NEED).trim();
}

/** "to calm angry customers" ends "Our team needs", and as a title it's "Calm angry customers". */
export function toTitle(words: string): string {
  const title = words
    .replace(/^to\s+/iu, "")
    .slice(0, MAX_TITLE)
    .trim();

  return title.charAt(0).toUpperCase() + title.slice(1);
}
