import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";

export const messageLanguageSchema = z
  .object({
    locale: z.enum(SUPPORTED_LOCALES).meta({ description: "The language the app was switched to" }),
  })
  .strict()
  .meta({ id: "MessageLanguage" });

export type MessageLanguageInput = z.infer<typeof messageLanguageSchema>;
