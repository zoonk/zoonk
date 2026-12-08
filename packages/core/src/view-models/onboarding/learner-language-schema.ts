import { getContentLocale } from "@zoonk/utils/locale";
import { z } from "zod";

const MIN_LANGUAGE_LENGTH = 2;
const MAX_LANGUAGE_LENGTH = 10;

/** A language tag whose language is one of the app's, since titles and notes are written in it. */
export const learnerLanguageSchema = z
  .string()
  .min(MIN_LANGUAGE_LENGTH)
  .max(MAX_LANGUAGE_LENGTH)
  .refine((language) => getContentLocale(language) !== null, "Choose a supported app language");
