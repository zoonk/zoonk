import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";

const FIRST_YEAR = 1900;
const LAST_YEAR = 2100;
const LAST_MONTH = 12;

export const pagePublicationInputSchema = z
  .object({
    birthMonth: z
      .int()
      .min(1)
      .max(LAST_MONTH)
      .optional()
      .meta({ description: "Only for someone who turns 18 this year. Never kept" }),
    birthYear: z
      .int()
      .min(FIRST_YEAR)
      .max(LAST_YEAR)
      .optional()
      .meta({
        description:
          "Needed until `adultOn` is set on the page. Never kept, only the day it makes them surely an adult",
      }),
    language: z
      .enum(SUPPORTED_LOCALES)
      .meta({
        description:
          "The app's language. At their own address, a visitor who asks for none of ours reads the words around theirs in it",
      }),
  })
  .strict()
  .meta({ id: "PagePublicationInput" });

export type PagePublicationInput = z.infer<typeof pagePublicationInputSchema>;
