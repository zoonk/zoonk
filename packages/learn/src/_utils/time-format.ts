"use client";

import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { formatDuration } from "@zoonk/utils/duration";
import { useExtracted } from "next-intl";
import { useAppLocale } from "./locale";

const SECONDS_PER_MINUTE = 60;

export function useFormatDuration() {
  const locale = useAppLocale();

  return (totalMinutes: number): string =>
    formatDuration({ locale, totalSeconds: totalMinutes * SECONDS_PER_MINUTE });
}

export function useStudyTimeFact(seconds: number): string | null {
  const t = useExtracted();
  const locale = useAppLocale();

  if (seconds <= 0) {
    return null;
  }

  return t("{time} studied", { time: formatDuration({ locale, totalSeconds: seconds }) });
}

/** Takes a time of day as "13:30". */
export function useFormatTimeOfDay() {
  const locale = useAppLocale();

  return (time: string): string => formatTimeOfDay({ locale, time });
}
