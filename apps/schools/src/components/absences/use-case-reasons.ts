"use client";

import { useExtracted } from "next-intl";

/** Why something about a child nobody has heard from wasn't saved. */
export function useCaseReasons() {
  const t = useExtracted();

  return {
    isAlarm: t({
      description:
        "Somebody pressed that a child is sick or on the way, and meanwhile the family said they don't know where the child is.",
      message: "Nobody knows where they are now. Look again.",
    }),
    news: null,
    notFound: t("Somebody already closed this one"),
    onThePhone: null,
    wrongDays: t("That day is over."),
  };
}
