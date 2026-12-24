import { companyCorrectionsSchema } from "@zoonk/core/brands/pages/corrections-contract";
import { z } from "zod";
import { CLAIM_METHODS } from "./claim-methods";

const MAX_FIELD = 320;

/** What someone fills in to show a company is theirs. */
export const claimSchema = z.object({
  email: z.string().max(MAX_FIELD).optional(),
  method: z.enum(CLAIM_METHODS),
});

export const finishSchema = z.object({
  corrections: companyCorrectionsSchema,
  /** Left out when the address they signed in with is what counts. */
  proof: claimSchema.extend({ id: z.string(), token: z.string().max(MAX_FIELD) }).optional(),
});
