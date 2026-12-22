"use client";

import { useExtracted } from "next-intl";

/** The words a problem finishes, such as "I want to" before "stop my chain slipping". */
export function useWantLabel(): string {
  const t = useExtracted();
  return t("I want to");
}

export function WantLabel() {
  return useWantLabel();
}
