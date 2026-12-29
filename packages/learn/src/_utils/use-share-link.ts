"use client";

import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { useExtracted } from "next-intl";

function isAbort(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

/** Opens the device's own share sheet, or copies the link where there's none. */
export function useShareLink() {
  const t = useExtracted();
  const { copy } = useClipboard();

  return async ({ title, url }: { title: string; url: string }) => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (isAbort(error)) {
          return;
        }
      }
    }

    if (await copy(url)) {
      showSuccessToast(t("Link copied"));
    } else {
      showErrorToast(t("We couldn’t copy the link."));
    }
  };
}
