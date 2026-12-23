"use client";

import { useLearnerClock } from "@zoonk/learn/_utils/learner-clock";
import { type DateTimeFormatOptions, useFormatter } from "next-intl";

type Options = Pick<DateTimeFormatOptions, "dateStyle" | "day" | "month">;

/** Writes a moment as the day it was where the person reading is. On the server it's `getViewerDay`. */
export function useViewerDay() {
  const format = useFormatter();
  const { timeZone } = useLearnerClock();

  return (at: Date | string, options: Options) =>
    format.dateTime(new Date(at), { ...options, timeZone });
}
