"use client";

import { useExtracted } from "next-intl";
import { type Material } from "./send-document";
import { useDailyLimitWords } from "./use-daily-limit-words";

/** Why a website or a file couldn't be added or replaced. */
export function useRefusalWords() {
  const t = useExtracted();
  const limited = useDailyLimitWords();

  return function refusalWords({
    kind,
    status,
  }: {
    kind: Material["kind"];
    status: string;
  }): string {
    const words: Record<string, string | undefined> = {
      invalid:
        kind === "address" ? t("We can’t open that address. Check it and try again.") : undefined,
      limited,
      setupFull: t({
        description:
          "When a company that is still setting up its academy adds more files or websites than we read before it goes live.",
        message: "That’s plenty for a good start. You can add more once your academy is live.",
      }),
      subscriptionNeeded: t("Subscribe to teach from your own files and folders too."),
    };

    return words[status] ?? t("That didn’t go through. Try again.");
  };
}
