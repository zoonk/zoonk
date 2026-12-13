"use client";
import { getNumberFormatter } from "@zoonk/utils/localized-number";
import { useExtracted } from "next-intl";
import { useAppLocale } from "../../_utils/locale";

const SECONDS_PER_MINUTE = 60;

export function useCallDuration() {
  const locale = useAppLocale();

  return (seconds: number) => {
    const showSeconds = seconds > 0 && seconds < SECONDS_PER_MINUTE;
    const value = showSeconds ? seconds : Math.floor(seconds / SECONDS_PER_MINUTE);
    const unit = showSeconds ? "second" : "minute";
    return getNumberFormatter(locale, { style: "unit", unit, unitDisplay: "short" }).format(value);
  };
}

export function useCallTimeLeft(seconds?: number) {
  const t = useExtracted();
  const duration = useCallDuration();

  return seconds === undefined ? undefined : t("{time} left", { time: duration(seconds) });
}
