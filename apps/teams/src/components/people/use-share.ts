"use client";

import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";

/** Sends a message that's already written: a phone's own sheet picks the chat, and elsewhere it's copied. */
export function useShare(words: string) {
  const t = useExtracted();

  const copy = async () => {
    const { error } = await safeAsync(() => navigator.clipboard.writeText(words));

    if (error) {
      showErrorToast(t("Couldn’t copy it. Select the text and copy it."));
    } else {
      showSuccessToast(t("Copied"));
    }
  };

  const send = async () => {
    if ("share" in navigator) {
      // Closing the phone's own sheet rejects too, and nothing went wrong.
      await safeAsync(() => navigator.share({ text: words }));
    } else {
      await copy();
    }
  };

  return { copy: () => void copy(), send: () => void send() };
}
