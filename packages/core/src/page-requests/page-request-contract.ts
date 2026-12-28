import { PageRequestKind } from "@zoonk/db/enums";
import { ANY_COUNTRY, isCountryCode } from "@zoonk/utils/countries";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";

const MAX_NAME_LENGTH = 120;
const MAX_URL_LENGTH = 2000;

/** What staff ask for: enough to tell the subject or the exam apart, and never what to write. */
export const pageRequestInputSchema = z
  .strictObject({
    country: z
      .string()
      .refine((country) => country === ANY_COUNTRY || isCountryCode(country))
      .nullable(),
    kind: z.enum(PageRequestKind),
    language: z.enum(SUPPORTED_LOCALES),
    name: z.string().trim().min(2).max(MAX_NAME_LENGTH),
    noticeUrl: z
      .url({ protocol: /^https?$/u })
      .max(MAX_URL_LENGTH)
      .nullable(),
  })
  .refine((input) => input.kind === "course" || input.country !== null, {
    error: "Exams by the same name are different exams in different countries",
    path: ["country"],
  });

export type PageRequestInput = z.infer<typeof pageRequestInputSchema>;
