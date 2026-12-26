import { z } from "zod";

/** `SchoolMessage.audience`: whom a message to many went to, as they were that day. */
export const audienceSchema = z
  .object({
    /** The students somebody picked, since what's written to a few is about each of them. None for everyone. */
    childIds: z.array(z.string()).default([]),
    /** Null for the whole school. */
    className: z.string().nullable(),
    /** How many students it's for. */
    count: z.int(),
    /** Everyone in that class, or in the school. */
    isAll: z.boolean(),
    /** What the students are called whom no adult hears about, so somebody tells their family another way. */
    withoutAdult: z.array(z.string()).default([]),
  })
  .meta({ id: "MessageAudience" });
export type MessageAudience = z.output<typeof audienceSchema>;

export function readAudience(stored: unknown): MessageAudience | null {
  return audienceSchema.nullable().parse(stored ?? null);
}

/** To a whole class or school, so it's about nobody. */
export function isLetter({ audience }: { audience: unknown }): boolean {
  return readAudience(audience)?.isAll ?? false;
}

/**
 * Whom a copy's words are about, to ask what their families said about AI. Only a whole class or school is about
 * nobody.
 */
export function listAboutIds({
  audience: stored,
  childIds,
}: {
  audience: unknown;
  /** The copy's own. */
  childIds: readonly string[];
}): string[] {
  return isLetter({ audience: stored })
    ? []
    : [...new Set([...childIds, ...(readAudience(stored)?.childIds ?? [])])];
}
