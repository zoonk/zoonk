"use client";

import { useExtracted } from "next-intl";

/** Why a sentence wasn't made into a conversation. */
export function useStopText() {
  const t = useExtracted();

  return (stop: string): string =>
    stop === "unclear"
      ? t("Say who you’re talking to and what about")
      : t(
          "This one needs words checked for your country, so we don’t make it up. Talk to whoever handles it at your company first.",
        );
}
