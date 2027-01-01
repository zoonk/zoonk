"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useExtracted } from "next-intl";

export function useLoadFailed(): () => void {
  const t = useExtracted();
  return useChangeSaveFailed(t("That didn’t load. Try again."));
}
