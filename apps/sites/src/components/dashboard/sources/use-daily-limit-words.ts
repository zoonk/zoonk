"use client";

import { useExtracted } from "next-intl";

/** Why another website can't be read now. */
export function useDailyLimitWords(): string {
  const t = useExtracted();
  return t("That’s all the websites we can read today. Try again tomorrow.");
}
