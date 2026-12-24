import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { defineOwnChange } from "../access/define-teams-capability";

/**
 * What somebody reads at this company: the app, its emails and the lessons they begin from now on. A course they
 * began goes on in its language.
 */
export const pickLanguage = defineOwnChange({
  input: z.strictObject({ language: z.enum(SUPPORTED_LOCALES) }),
  name: "pickLanguage",
  output: z.object({ language: z.enum(SUPPORTED_LOCALES) }),
  run: async ({ db }, { language }) => {
    await db.teamsPerson.updateMany({ data: { language } });
    return { language };
  },
});
