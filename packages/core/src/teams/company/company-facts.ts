import { isCountryCode } from "@zoonk/utils/countries";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { z } from "zod";
import { KINDS_OF_WORK } from "../../requirements/requirement-contract";

const MAX_NAME = 80;
const MAX_CITY = 80;
const MAX_SIZE = 5_000_000;

/** What a company says of itself. Its place, size and kinds of work decide which laws reach it. */
export const companyFactsSchema = z.strictObject({
  city: z.string().trim().min(1).max(MAX_CITY).nullable(),
  color: z
    .string()
    .regex(/^#[\da-f]{6}$/iu)
    .nullable(),
  country: z.string().refine((code) => isCountryCode(code)),
  languages: z.array(z.enum(SUPPORTED_LOCALES)).min(1).max(SUPPORTED_LOCALES.length),
  name: z.string().trim().min(1).max(MAX_NAME),
  /** The code after the country's in ISO 3166-2. */
  region: z
    .string()
    .regex(/^[A-Z\d]{1,3}$/u)
    .nullable(),
  size: z.int().min(1).max(MAX_SIZE).nullable(),
  timeZone: z.string().refine((zone) => isValidTimeZone(zone)),
  work: z.array(z.enum(KINDS_OF_WORK)).max(KINDS_OF_WORK.length),
});

export type CompanyFacts = z.infer<typeof companyFactsSchema>;
