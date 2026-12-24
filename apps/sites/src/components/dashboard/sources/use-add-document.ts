"use client";

import { type DocumentUse } from "@zoonk/core/brands/documents/contract";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { type Material, sendDocument } from "./send-document";
import { useDailyLimitWords } from "./use-daily-limit-words";

/** Adds a document and says why when it can't. Null then. */
export function useAddDocument() {
  const t = useExtracted();
  const limited = useDailyLimitWords();

  return async function addDocument(material: Material, use: DocumentUse) {
    const { data } = await safeAsync(() => sendDocument({ material, use }));

    if (data?.status === "added" || data?.status === "alreadyAdded") {
      return data;
    }

    const words: Record<string, string | undefined> = {
      invalid:
        material.kind === "address"
          ? t("We can’t open that address. Check it and try again.")
          : undefined,
      limited,
      setupFull: t({
        description:
          "When a company that is still setting up its academy adds more files or websites than we read before it goes live.",
        message: "That’s plenty for a good start. You can add more once your academy is live.",
      }),
      subscriptionNeeded: t("Subscribe to teach from your own files and folders too."),
    };

    showErrorToast(words[data?.status ?? "failed"] ?? t("That didn’t go through. Try again."));

    return null;
  };
}
