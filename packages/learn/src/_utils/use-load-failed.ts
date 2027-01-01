"use client";

import { useExtracted } from "next-intl";
import { useChangeSaveFailed } from "../_components/save-error";

export function useLoadFailed(): () => void {
  const t = useExtracted();
  return useChangeSaveFailed(t("That didn’t load. Try again."));
}
