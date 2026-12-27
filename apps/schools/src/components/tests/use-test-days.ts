"use client";

import { showComingDay } from "@/lib/school-clock";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

type Days = {
  day: string;
  /** The day it opens, for one that stays open until `day`. */
  opensOn: string | null;
  today: string;
};

/** When a test is: its day, its first and last before it opens, and how long there still is once it did. */
export function useTestDays() {
  const t = useExtracted();
  const locale = useAppLocale();

  return ({ day, opensOn, today }: Days) => {
    const last = showComingDay({ day, locale, today });

    if (!opensOn || day <= today) {
      return last;
    }

    return opensOn > today
      ? `${showComingDay({ day: opensOn, locale, today })} – ${last}`
      : t({
          description: "How long a test stays open. {day} is a weekday or a date.",
          message: "Until {day}",
          values: { day: last },
        });
  };
}

/** The same, for a page the server draws. */
export function TestDays(days: Days) {
  return useTestDays()(days);
}
