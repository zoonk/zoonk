import { LANGUAGE_FOCUSES } from "@zoonk/utils/language-focus";
import { z } from "zod";
import { LANGUAGE_AIMS } from "../language/aims/language-aims";
import { CHAPTER_PLACES } from "./path/plan-state";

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

export const addEasyRoundOperationSchema = z
  .object({ id: z.string(), kind: z.literal("addEasyRound") })
  .meta({
    description:
      "Language goals only: a short round comes before any other stop. It only asks to recognize and repeat what the learner has met: lessons they finished, the latest first, and the screens they passed in an open one",
  });

export const moveChaptersOperationSchema = z
  .object({
    easier: z
      .boolean()
      .optional()
      .meta({
        description:
          "Every chapter is from right before where the learner started, brought back because lessons felt too hard. Absent otherwise",
      }),
    kind: z.literal("moveChapters"),
    moves: z
      .array(
        z.object({
          afterCurrent: z
            .boolean()
            .optional()
            .meta({
              description:
                "It waits for the chapter the learner is in the middle of, as one they add back does. Absent for one they ask for, which comes at once",
            }),
          chapterId: z
            .string()
            .optional()
            .meta({
              description:
                "A chapter from before where the learner started, which moves alone. Absent for any other, moved with every chapter that teaches its topics",
            }),
          skillIds: z
            .array(z.string())
            .min(1)
            .meta({ description: "The plan's topics the chapter teaches" }),
          title: z.string(),
          to: z
            .enum(CHAPTER_PLACES)
            .meta({
              description:
                "next: before every other lesson to do. later: at the end of its level. out: not in the plan",
            }),
        }),
      )
      .min(1),
  })
  .meta({
    description:
      "Language goals only: moves whole chapters of the path, in the learner's order. Finished and started lessons stay where they are",
  });
