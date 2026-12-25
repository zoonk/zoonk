import { tables } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { defineOwnChange } from "../access/define-teams-capability";

/**
 * The app, its emails and the lessons they begin from now on. A course they began goes on in its language.
 */
export const pickLanguage = defineOwnChange({
  input: z.strictObject({ language: z.enum(SUPPORTED_LOCALES) }),
  name: "pickLanguage",
  output: z.object({ language: z.enum(SUPPORTED_LOCALES) }),
  run: async ({ db }, { language }) => {
    await db.update(tables.teamsPeople).set({ language });
    return { language };
  },
});
