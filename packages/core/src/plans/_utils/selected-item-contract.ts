import { z } from "zod";
import { unitCallFactSchema } from "./unit-call-fact";

const minutesSchema = z.number().nonnegative();

export const selectedItemFactsSchema = z.object({
  boss: z
    .object({
      kind: z.enum(["call", "recording", "text"]),
      minutes: minutesSchema,
      questions: z.int().nonnegative().nullable(),
      testedKeys: z.array(z.string()),
      testedSkillIds: z.array(z.string()),
      waiting: z.boolean(),
    })
    .optional(),
  subject: z.object({ area: z.string(), extra: z.boolean() }).optional(),
  unitCall: unitCallFactSchema.optional(),
});

export type SavedItemFacts = z.infer<typeof selectedItemFactsSchema>;

export function readSelectedItemFacts(value: unknown): SavedItemFacts | null {
  const parsed = selectedItemFactsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
