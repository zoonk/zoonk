import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const MAX_COMPANY_NAME = 120;
export const MAX_COMPANY_LINE = 300;
const MAX_PRODUCTS = 50;

const nameSchema = z.string().trim().min(1).max(MAX_COMPANY_NAME);

/**
 * What someone fixed in what we understood of their company. Their browser keeps it until they show
 * the company is theirs, and sends it with that.
 */
export const companyCorrectionsSchema = z.object({
  added: z.array(nameSchema).max(MAX_PRODUCTS),
  line: z.string().trim().min(1).max(MAX_COMPANY_LINE).optional(),
  name: nameSchema.optional(),
  removed: z.array(uuidSchema()).max(MAX_PRODUCTS),
});

export type CompanyCorrections = z.infer<typeof companyCorrectionsSchema>;
