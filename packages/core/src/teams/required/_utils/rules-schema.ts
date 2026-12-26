import { z } from "zod";
import { type LawRules } from "../../../requirements/rules";

const placesSchema = z.array(z.int().nonnegative());

/** Places in the card's own claims, so no reader gets another copy of its words. */
export const rulesSchema = z.object({
  before: placesSchema,
  cost: placesSchema,
  groups: z.array(
    z.object({
      again: placesSchema,
      first: placesSchema,
      holds: placesSchema,
      id: z.string(),
      lasts: placesSchema,
      starts: placesSchema,
    }),
  ),
  keepFor: placesSchema,
  keeps: placesSchema,
  online: placesSchema,
  place: z.object({ country: z.string(), region: z.string().optional() }),
  texts: z.array(z.string()),
}) satisfies z.ZodType<LawRules>;
