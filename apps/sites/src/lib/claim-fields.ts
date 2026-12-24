import { z } from "zod";
import { CLAIM_METHODS } from "./claim-methods";

const MAX_FIELD = 320;

/** What someone fills in to take over their company's page. */
export const claimSchema = z.object({
  email: z.string().max(MAX_FIELD).optional(),
  method: z.enum(CLAIM_METHODS),
  slug: z.string().trim().toLowerCase().max(MAX_FIELD),
});

export const finishSchema = z.object({
  language: z.string().max(MAX_FIELD),
  /** Left out when the address they signed in with is what counts. */
  proof: claimSchema.extend({ id: z.string(), token: z.string().max(MAX_FIELD) }).optional(),
  slug: claimSchema.shape.slug,
});
