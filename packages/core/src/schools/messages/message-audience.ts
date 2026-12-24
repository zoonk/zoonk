import { z } from "zod";

/** `SchoolMessage.audience`: whom a message to many went to, as they were that day. */
export const audienceSchema = z.object({
  /** Null for the whole school. */
  className: z.string().nullable(),
  /** How many students it's for. */
  count: z.int(),
  /** Everyone in that class, or in the school. */
  isAll: z.boolean(),
  /** What the students are called whom no adult hears about, so somebody tells their family another way. */
  withoutAdult: z.array(z.string()).default([]),
});
export type MessageAudience = z.output<typeof audienceSchema>;

export function readAudience(stored: unknown): MessageAudience | null {
  return audienceSchema.nullable().parse(stored ?? null);
}
