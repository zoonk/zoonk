import { z } from "zod";
import { LANGUAGE_AIMS } from "../language/aims/language-aims";
import { LANGUAGE_FOCUSES } from "../language/aims/language-focus";

export const setAimOperationSchema = z
  .object({ aim: z.enum(LANGUAGE_AIMS), kind: z.literal("setAim") })
  .strict()
  .meta({
    description:
      "Language goals only: the level the course goes up to (`languageAim`'s choices on the plan). The plan studies the situations up to that level, sized to the hours it takes from the learner's level, and re-plans from today; it can be undone like any plan change. 422 PLAN_CHANGE_INVALID with reason notLanguage for other goals",
  });

export const setLanguageFocusOperationSchema = z
  .object({ focus: z.enum(LANGUAGE_FOCUSES), kind: z.literal("setLanguageFocus") })
  .strict()
  .meta({
    description:
      "Language goals not studied for a certificate only (the plan's `languageFocus` isn't null): `conversation` leans the plan toward speaking with people, `balanced` gives every skill alike. Re-plans from today; it can be undone like any plan change. 422 PLAN_CHANGE_INVALID with reason notLanguage for other goals",
  });
