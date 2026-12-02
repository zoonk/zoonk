"use client";

import { useExtracted } from "next-intl";

export function useResumeEffectText() {
  const t = useExtracted();

  return t(
    "Your plan picks up from today, starting with the lessons planned for the days you paused.",
  );
}
