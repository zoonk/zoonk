"use client";

import { showErrorToast } from "@zoonk/ui/components/toast";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { useExtracted } from "next-intl";

/** Copies words that are on screen, and says to select them where the browser won't copy. */
export function useCopy() {
  const t = useExtracted();
  const { copy, isCopied } = useClipboard();

  return {
    copy: async (text: string): Promise<boolean> => {
      const isDone = await copy(text);

      if (!isDone) {
        showErrorToast(
          t({
            description:
              "When the browser refuses to copy something that's on screen, such as an address.",
            message: "That didn’t copy. Select it instead.",
          }),
        );
      }

      return isDone;
    },
    isCopied,
  };
}
