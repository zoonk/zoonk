"use client";

import { useExtracted } from "next-intl";
import { type LessonAudience } from "../_components/audience-mark";

/**
 * One switch, one set of words wherever it's asked (Today's offer, Adjust plan's confirm): who the
 * lessons are written for, as the catalog names it.
 */
export function useAudienceSwitchWords() {
  const t = useExtracted();

  return {
    question: (after: LessonAudience): string =>
      after === "practitioner"
        ? t({
            description:
              "Asks whether the goal's next lessons should be written for people who work in its field, such as doctors",
            message: "Lessons for professionals?",
          })
        : t({
            description:
              "Asks whether the goal's next lessons should be written for anyone, explaining the field's terms",
            message: "Lessons for everyone?",
          }),
    statement: (after: LessonAudience): string =>
      after === "practitioner"
        ? t({
            description:
              "Says the goal's lessons are now written for people who work in its field, such as doctors",
            message: "Lessons for professionals from now on.",
          })
        : t({
            description:
              "Says the goal's lessons are now written for anyone, explaining the field's terms",
            message: "Lessons for everyone from now on.",
          }),
  };
}
