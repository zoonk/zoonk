"use client";

import { useExtracted } from "next-intl";
import { useFormatDuration } from "../_utils/time-format";

export const QUICK_EXPLANATION_MINUTES = 5;

export function useQuickExplanationLabel(): string {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return t("Quick explanation · {time}", { time: formatDuration(QUICK_EXPLANATION_MINUTES) });
}
