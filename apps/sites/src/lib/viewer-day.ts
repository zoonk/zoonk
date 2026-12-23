import "server-only";
import { getLearnerClock } from "@zoonk/learner-web/lib/learner/learner-clock";
import { type DateTimeFormatOptions } from "next-intl";
import { getFormatter } from "next-intl/server";

type Options = Pick<DateTimeFormatOptions, "dateStyle" | "day" | "month">;

/** Writes a moment as the day it was where the person reading is. In the browser it's `useViewerDay`. */
export async function getViewerDay() {
  const [format, { timeZone }] = await Promise.all([getFormatter(), getLearnerClock()]);

  return (at: Date | string, options: Options) =>
    format.dateTime(new Date(at), { ...options, timeZone });
}
